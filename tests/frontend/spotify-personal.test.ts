import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { calculateReveal, type RevealInput } from "../../src/domain/reveal";

const response = (data: unknown, status = 200, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: new Headers(headers), json: async () => data });
const trackId = "1234567890123456789012";
function track() {
  const data: RevealInput = { seasonId: "synthetic", seasonName: "Fictional 2026", members: [{ id: "a", nickname: "Guest" }], tracks: [{ id: "track", title: "Fictional Song", artists: ["Demo"], spotify_url: `https://open.spotify.com/track/${trackId}` }], votes: [{ memberId: "a", trackId: "track", choice: "SUPER_LIKE" }] };
  return calculateReveal(data).tracks[0];
}
async function authorize(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("VITE_SPOTIFY_CLIENT_ID", "a".repeat(32));
  const popup = { closed: false, close: vi.fn() };
  vi.spyOn(window, "open").mockImplementation((url) => {
    const state = new URL(String(url)).searchParams.get("state");
    queueMicrotask(() => { const event = new MessageEvent("message", { data: { type: "hardstyle-spotify-callback", code: "synthetic-code", state }, origin: location.origin }); Object.defineProperty(event, "source", { value: popup }); window.dispatchEvent(event); });
    return popup as unknown as Window;
  });
  vi.stubGlobal("fetch", fetchMock);
  const service = await import("../../src/spotify-personal");
  await service.connectSpotify();
  return service;
}
beforeEach(() => vi.resetModules());
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("refuses an OAuth grant whose listener is not allowlisted", async () => {
  const fetchMock = vi.fn(async (url: string) => String(url).includes("accounts.spotify.com") ? response({ access_token: "fake", refresh_token: "fake-refresh", expires_in: 3600 }) : response({}, 403));
  await expect(authorize(fetchMock)).rejects.toThrow("allowlist");
  const service = await import("../../src/spotify-personal");
  expect(service.spotifyConnected()).toBe(false);
});

it("creates a private playlist once and verifies exact track order", async () => {
  const uris: string[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const target = String(url), method = init?.method ?? "GET";
    if (target.includes("accounts.spotify.com")) return response({ access_token: "fake", refresh_token: "fake-refresh", expires_in: 3600 });
    if (target.endsWith("/me")) return response({ id: "listener" });
    if (target.includes("/me/playlists") && method === "GET") return response({ items: [], total: 0 });
    if (target.includes("/me/playlists") && method === "POST") { expect(JSON.parse(String(init?.body)).public).toBe(false); return response({ id: "playlist", public: false }); }
    if (target.includes("/playlists/playlist/items") && method === "POST") { uris.push(...JSON.parse(String(init?.body)).uris); return response({ snapshot_id: "snapshot" }, 201); }
    if (target.includes("/playlists/playlist/items")) return response({ items: uris.map(uri => ({ item: { uri } })), total: uris.length });
    throw new Error(`Unexpected mock request ${target}`);
  });
  const service = await authorize(fetchMock);
  const first = service.createSpotifyPlaylist("Fictional", [track()], () => {});
  await expect(service.createSpotifyPlaylist("Fictional", [track()], () => {})).rejects.toThrow("already in progress");
  await expect(first).resolves.toBe("https://open.spotify.com/playlist/playlist");
  expect(uris).toEqual([`spotify:track:${trackId}`]);
});

it("reconciles an uncertain item append before retrying", async () => {
  const uris: string[] = []; let appends = 0;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const target = String(url), method = init?.method ?? "GET";
    if (target.includes("accounts.spotify.com")) return response({ access_token: "fake", refresh_token: "fake-refresh", expires_in: 3600 });
    if (target.endsWith("/me")) return response({ id: "listener" });
    if (target.includes("/me/playlists") && method === "GET") return response({ items: [], total: 0 });
    if (target.includes("/me/playlists") && method === "POST") return response({ id: "playlist", public: false });
    if (target.includes("/playlists/playlist/items") && method === "POST") { appends++; uris.push(...JSON.parse(String(init?.body)).uris); throw new TypeError("response lost after server write"); }
    if (target.includes("/playlists/playlist/items")) return response({ items: uris.map(uri => ({ item: { uri } })), total: uris.length });
    throw new Error(`Unexpected mock request ${target}`);
  });
  const service = await authorize(fetchMock);
  await expect(service.createSpotifyPlaylist("Fictional", [track()], () => {})).resolves.toContain("playlist/playlist");
  expect(appends).toBe(1);
});

it("surfaces Spotify throttling without creating a playlist", async () => {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    void _init;
    const target = String(url);
    if (target.includes("accounts.spotify.com")) return response({ access_token: "fake", refresh_token: "fake-refresh", expires_in: 3600 });
    if (target.endsWith("/me")) return response({ id: "listener" });
    return response({}, 429, { "Retry-After": "12" });
  });
  const service = await authorize(fetchMock);
  await expect(service.createSpotifyPlaylist("Fictional", [track()], () => {})).rejects.toThrow("Wait 12 seconds");
  expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes("/me/playlists") && init?.method === "POST")).toBe(false);
});

it("disconnects on an expired Spotify authorization", async () => {
  const fetchMock = vi.fn(async (url: string) => {
    const target = String(url);
    if (target.includes("accounts.spotify.com")) return response({ access_token: "fake", refresh_token: "fake-refresh", expires_in: 3600 });
    if (target.endsWith("/me")) return response({ id: "listener" });
    return response({}, 401);
  });
  const service = await authorize(fetchMock);
  await expect(service.createSpotifyPlaylist("Fictional", [track()], () => {})).rejects.toThrow("expired");
  expect(service.spotifyConnected()).toBe(false);
});

it("refuses a playlist when all exact catalog links are missing", async () => {
  const fetchMock = vi.fn(async (url: string) => String(url).includes("accounts.spotify.com") ? response({ access_token: "fake", refresh_token: "fake-refresh", expires_in: 3600 }) : response({ id: "listener" }));
  const service = await authorize(fetchMock);
  const withoutLink = { ...track(), spotify_url: null };
  await expect(service.createSpotifyPlaylist("Fictional", [withoutLink], () => {})).rejects.toThrow("verified Spotify links");
  expect(fetchMock.mock.calls.filter(([url]) => String(url).includes("/me/playlists"))).toHaveLength(0);
});
