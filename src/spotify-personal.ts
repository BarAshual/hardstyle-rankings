import type { RankedTrack } from "./domain/reveal";
import { spotifyTrackId } from "./domain/soundtrack";

type Token = { access_token: string; refresh_token?: string; expires_at: number };
let token: Token | null = null;
let creationBusy = false;
let pending: { fingerprint: string; marker: string; playlistId?: string; uncertain?: boolean } | null = null;
const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined;
const redirect = () => `${location.origin}/spotify-callback.html`;
const random = (size: number) => Array.from(crypto.getRandomValues(new Uint8Array(size)), b => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"[b % 66]).join("");
const base64url = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const spotifyConfigured = () => Boolean(clientId && /^[a-f0-9]{32}$/i.test(clientId));
export const spotifyConnected = () => Boolean(token);
export function disconnectSpotify() { token = null; }
export async function connectSpotify() {
  if (!spotifyConfigured()) throw new Error("Spotify creation is not configured yet.");
  const verifier = random(64), state = random(32);
  const challenge = base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const auth = new URL("https://accounts.spotify.com/authorize");
  for (const [key, value] of Object.entries({ client_id: clientId!, response_type: "code", redirect_uri: redirect(), scope: "playlist-modify-private playlist-read-private", code_challenge_method: "S256", code_challenge: challenge, state })) auth.searchParams.set(key, value);
  const popup = window.open(auth, "hardstyle-spotify", "popup,width=510,height=720");
  if (!popup) throw new Error("Allow the Spotify connection popup and try again.");
  const code = await new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => { cleanup(); reject(new Error("Spotify connection timed out.")); }, 120000);
    const check = setInterval(() => { if (popup.closed) { cleanup(); reject(new Error("Spotify connection closed.")); } }, 500);
    const receive = (e: MessageEvent) => { if (e.origin !== location.origin || e.source !== popup || e.data?.type !== "hardstyle-spotify-callback") return; cleanup(); popup.close(); if (e.data.state !== state || !e.data.code) reject(new Error("Spotify authorization could not be verified.")); else resolve(e.data.code); };
    const cleanup = () => { clearTimeout(timeout); clearInterval(check); window.removeEventListener("message", receive); };
    window.addEventListener("message", receive);
  });
  const body = new URLSearchParams({ client_id: clientId!, grant_type: "authorization_code", code, redirect_uri: redirect(), code_verifier: verifier });
  const response = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  if (!response.ok) throw new Error("Spotify authorization failed.");
  const data = await response.json();
  token = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: Date.now() + data.expires_in * 1000 };
  try { await spotifyRequest("/me"); } catch (error) { disconnectSpotify(); throw error; } // Detect allowlist denial before creation.
}
async function refresh() {
  if (!token?.refresh_token || !clientId) throw new Error("Connect Spotify again.");
  const body = new URLSearchParams({ client_id: clientId, grant_type: "refresh_token", refresh_token: token.refresh_token });
  const response = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  if (!response.ok) { disconnectSpotify(); throw new Error("Connect Spotify again."); }
  const data = await response.json();
  token = { access_token: data.access_token, refresh_token: data.refresh_token ?? token.refresh_token, expires_at: Date.now() + data.expires_in * 1000 };
}
async function spotifyRequest(path: string, init: RequestInit = {}) {
  if (!token) throw new Error("Connect Spotify first.");
  if (Date.now() >= token.expires_at - 30000) await refresh();
  const response = await fetch(`https://api.spotify.com/v1${path}`, { ...init, headers: { Authorization: `Bearer ${token!.access_token}`, ...(init.body ? { "Content-Type": "application/json" } : {}) } });
  if (response.status === 401) { disconnectSpotify(); throw new Error("Spotify authorization expired. Connect again."); }
  if (response.status === 403) throw new Error("Spotify denied access. Check this listener's allowlist entry and the app owner's Premium status.");
  if (response.status === 429) { const wait = response.headers.get("Retry-After"); throw new Error(wait ? `Spotify is limiting requests. Wait ${wait} seconds before trying again.` : "Spotify quota or rate limit reached. Try again later."); }
  if (!response.ok) throw new Error(`Spotify request failed (${response.status}).`);
  return response.json();
}
async function playlistIds(id: string) {
  const ids: string[] = []; let offset = 0; let total = Infinity;
  while (offset < total) { const data = await spotifyRequest(`/playlists/${encodeURIComponent(id)}/items?limit=50&offset=${offset}`); total = data.total; ids.push(...data.items.map((entry: { item?: { uri?: string }; track?: { uri?: string } }) => entry.item?.uri ?? entry.track?.uri ?? "")); offset += data.items.length; if (!data.items.length) break; }
  return ids;
}
async function findByMarker(marker: string): Promise<string | null> {
  let offset = 0, total = Infinity;
  while (offset < total) { const data = await spotifyRequest(`/me/playlists?limit=50&offset=${offset}`); total = data.total; const found = data.items.find((item: { description?: string }) => item.description?.includes(marker)); if (found?.id) return found.id; offset += data.items.length; if (!data.items.length) break; }
  return null;
}
export async function createSpotifyPlaylist(name: string, tracks: RankedTrack[], onProgress: (message: string) => void) {
  if (creationBusy) throw new Error("Playlist creation is already in progress.");
  const uris = [...new Set(tracks.map(t => spotifyTrackId(t.spotify_url)).filter((id): id is string => Boolean(id)))].map(id => `spotify:track:${id}`);
  if (!uris.length) throw new Error("No selected tracks have verified Spotify links.");
  creationBusy = true;
  try {
    const fingerprint = `${name}\u0000${uris.join(",")}`;
    if (pending && pending.fingerprint !== fingerprint) throw new Error("Finish or check the previous Spotify playlist before starting a different one.");
    if (!pending) pending = { fingerprint, marker: `Hardstyle job ${random(16)}` };
    onProgress("Checking private playlist…");
    let playlistId: string | undefined = pending.playlistId ?? (await findByMarker(pending.marker)) ?? undefined;
    if (!playlistId) {
      if (pending.uncertain) throw new Error("Spotify has not confirmed the earlier creation attempt. Check your playlists before starting another.");
      // A failed create request can be ambiguous. Preserve the marker and require
      // a fresh read before any retry, rather than blindly posting a duplicate.
      try { const playlist = await spotifyRequest("/me/playlists", { method: "POST", body: JSON.stringify({ name, public: false, description: `My Hardstyle 2026 · ${pending.marker}` }) }); if (!playlist?.id || playlist.public !== false) throw new Error("private_playlist_unconfirmed"); playlistId = playlist.id; }
      catch { pending.playlistId = undefined; pending.uncertain = true; throw new Error("Spotify did not confirm creation. Check your playlists before retrying; the app will look for this attempt first."); }
    }
    if (!playlistId) throw new Error("Spotify playlist identity was not confirmed.");
    pending.playlistId = playlistId;
    let actual = await playlistIds(playlistId);
    if (actual.some((uri, i) => uri !== uris[i])) throw new Error("This playlist has a different order. Check it in Spotify before retrying.");
    for (let offset = actual.length; offset < uris.length; offset += 100) {
      const batch = uris.slice(offset, offset + 100);
      onProgress(`Adding ${Math.min(offset + batch.length, uris.length)} of ${uris.length} tracks…`);
      try { await spotifyRequest(`/playlists/${encodeURIComponent(playlistId)}/items`, { method: "POST", body: JSON.stringify({ uris: batch }) }); }
      catch (error) { actual = await playlistIds(playlistId); if (batch.every((uri, index) => actual[offset + index] === uri)) continue; throw error; }
    }
    const final = await playlistIds(playlistId);
    if (final.length !== uris.length || final.some((uri, index) => uri !== uris[index])) throw new Error("Playlist was created, but its final order needs checking in Spotify.");
    pending = null;
    return `https://open.spotify.com/playlist/${playlistId}`;
  } finally { creationBusy = false; }
}
