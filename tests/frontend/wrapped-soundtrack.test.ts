import { describe, expect, it } from "vitest";
import { calculateReveal, type RevealInput } from "../../src/domain/reveal";
import { buildWrapped, personalities } from "../../src/domain/wrapped";
import { friendTracks } from "../../src/domain/friend-sound";
import { orderedTrackList, personalPlaylist, spotifyTrackId } from "../../src/domain/soundtrack";
import { videoScenes } from "../../src/WrappedVideo";

function fixture(size: number, mine: (i: number) => "PASS" | "LIKE" | "SUPER_LIKE" | null, friend: (i: number) => "PASS" | "LIKE" | "SUPER_LIKE" | null) {
  const data: RevealInput = { seasonId: "synthetic", seasonName: "Fictional 2026", members: [{ id: "a", nickname: "Guest A" }, { id: "b", nickname: "Guest B" }], tracks: Array.from({ length: size }, (_, i) => ({ id: `t${String(i).padStart(3, "0")}`, title: `Fictional ${i}`, artists: ["Demo Artist"] })), votes: [] };
  data.tracks.forEach((t, i) => { const a = mine(i), b = friend(i); if (a) data.votes.push({ memberId: "a", trackId: t.id, choice: a }); if (b) data.votes.push({ memberId: "b", trackId: t.id, choice: b }); });
  return calculateReveal(data);
}

describe("personal Wrapped evidence", () => {
  it("compares the Strengthened Top 100, including ties, and keeps unrated separate from PASS", () => {
    const result = fixture(35, i => i === 0 ? "SUPER_LIKE" : i < 10 ? "LIKE" : null, () => null);
    const room = buildWrapped(result, "a", "strengthened").find(c => c.kind === "room")!;
    expect(room.headline).toBe("10 / 35");
    expect(room.kicker).toContain("STRENGTHENED TOP 100");
    expect(room.lines[1]).toContain("25 unrated");
    expect(buildWrapped(result, "a", "dry").find(c => c.kind === "room")).toEqual(room);
  });
  it("requires both ratings and coverage before a personality title", () => {
    const result = fixture(100, i => i < 59 ? "LIKE" : null, () => null);
    expect(personalities(result, "a", "strengthened")).toEqual([]);
    const enough = fixture(100, i => i < 60 ? "LIKE" : null, () => null);
    expect(personalities(enough, "a", "strengthened").some(p => p.title === "The Hardstyle Addict")).toBe(true);
  });
  it("keeps a soulmate anonymous and an unpopular opinion optional", () => {
    const result = fixture(100, i => i < 50 ? "LIKE" : "PASS", i => i < 50 ? "LIKE" : "PASS");
    const cards = buildWrapped(result, "a", "strengthened");
    expect(cards.find(c => c.kind === "soulmate")?.lines.join(" ")).not.toContain("Guest B");
    expect(cards.find(c => c.kind === "unpopular")?.private).toBe(true);
    expect(Object.keys(cards[0]).sort()).toEqual(["accent", "available", "headline", "kicker", "kind", "lines", "private", "reason", "title"]);
    expect(JSON.stringify(cards)).not.toMatch(/memberId|accountId|email|spotify_url|https:\/\//);
  });
  it("features up to six solo Super Likes before filling from the rest", () => {
    const result = fixture(10, () => "SUPER_LIKE", i => i < 7 ? "SUPER_LIKE" : "LIKE");
    const lineup = buildWrapped(result, "a", "strengthened").find(c => c.kind === "lineup")!;
    expect(lineup.lines).toHaveLength(6);
    expect(lineup.lines.slice(0, 3).map(line => line.includes("Fictional 7") || line.includes("Fictional 8") || line.includes("Fictional 9"))).toEqual([true, true, true]);
    expect(lineup.kicker).toContain("10 TOTAL");
  });
});

describe("soundtrack selections", () => {
  it("does not infer a vote from missing data and preserves the Top 100 boundary tie", () => {
    const result = fixture(110, i => i < 105 ? "LIKE" : null, () => null);
    const top = personalPlaylist(result, "a", "strengthened", "top100");
    expect(top).toHaveLength(105); // Every loved track has the same group rank.
    expect(personalPlaylist(result, "a", "strengthened", "hidden")).toHaveLength(0);
  });
  it("uses exact track links and reverses stable ranked order for countdown", () => {
    expect(spotifyTrackId("https://open.spotify.com/track/1234567890123456789012?si=x")).toBe("1234567890123456789012");
    expect(spotifyTrackId("https://example.com/track/1234567890123456789012")).toBeNull();
    const result = fixture(3, () => "LIKE", i => i === 0 ? "SUPER_LIKE" : null);
    const best = orderedTrackList(result.tracks, "strengthened", false);
    expect(orderedTrackList(result.tracks, "strengthened", true).map(t => t.id)).toEqual([best[1].id, best[2].id, best[0].id]);
  });
  it("limits shared selections to two eligible, distinct members", () => {
    const result = fixture(3, i => i === 0 ? "SUPER_LIKE" : "LIKE", i => i === 0 ? "SUPER_LIKE" : i === 1 ? "PASS" : null);
    expect(friendTracks(result, "a", "b", "strengthened", "our")).toHaveLength(1);
    expect(friendTracks(result, "a", "b", "strengthened", "double")).toHaveLength(1);
    expect(friendTracks(result, "a", "a", "strengthened", "our")).toHaveLength(0);
    expect(friendTracks(result, "a", "outsider", "strengthened", "our")).toHaveLength(0);
  });
});

it("allocates 20 seconds and four full seconds to the final hero", () => {
  const cards = buildWrapped(fixture(60, () => "LIKE", () => null), "a", "strengthened");
  const scenes = videoScenes(cards, "");
  expect(scenes.reduce((n, s) => n + s.duration, 0)).toBeCloseTo(20);
  expect(scenes.at(-1)?.duration).toBe(4);
  expect(scenes.at(-1)?.title).toBe("Final poster");
});
