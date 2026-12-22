import type { RankedTrack, RevealResult } from "./reveal";
import { choiceOf, rankOf, ranked, type RankMethod } from "./wrapped";

export type PlaylistKind = "absolute" | "year" | "top100" | "hidden" | "against";
export const playlistNames: Record<PlaylistKind, string> = { absolute: "My Absolute Favorites", year: "My Hardstyle 2026", top100: "My Top 100", hidden: "My Hidden Gems", against: "Against the Crowd" };
export function spotifyTrackId(url?: string | null) { const m = url?.match(/^https:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]{22})(?:[/?#]|$)/); return m?.[1] ?? null; }
export function personalPlaylist(result: RevealResult, id: string, method: RankMethod, kind: PlaylistKind): RankedTrack[] {
  const loves = ranked(result.tracks.filter(t => ["LIKE", "SUPER_LIKE"].includes(choiceOf(t, id) ?? "")), method);
  if (kind === "absolute") return loves.filter(t => choiceOf(t, id) === "SUPER_LIKE");
  if (kind === "year") return loves;
  if (kind === "top100") { const boundary = loves[99] ? rankOf(loves[99], method) : Infinity; return loves.filter(t => rankOf(t, method) <= boundary); }
  if (kind === "hidden") return loves.filter(t => rankOf(t, method) > 100);
  // Require at least 5 actual ratings before calling a song against the crowd.
  return loves.filter(t => t.rated >= 5 && t.pass * 2 > t.rated);
}
export function orderedTrackList(tracks: RankedTrack[], method: RankMethod, countdown: boolean, excluded = new Set<string>()) {
  const selected = ranked(tracks.filter(t => !excluded.has(t.id)), method);
  return countdown ? selected.sort((a, b) => rankOf(b, method) - rankOf(a, method) || a.id.localeCompare(b.id)) : selected;
}
export function trackListText(tracks: RankedTrack[], method: RankMethod, countdown: boolean) {
  return [`Hardstyle 2026 · ${method === "dry" ? "Dry" : "Strengthened"} group ranking · ${countdown ? "countdown" : "best first"}`, "", ...orderedTrackList(tracks, method, countdown).map(t => `#${rankOf(t, method)}\t${t.title}\t${t.artists.join(", ")}\t${t.spotify_url ?? "No Spotify link"}`)].join("\n");
}
export const groupPlaylists = {
  strengthened: { countdown: "https://open.spotify.com/playlist/7lqU11JCciaLL70NOpnJVU", top30: "https://open.spotify.com/playlist/7xxOwMAbDD82KskUXimafj" },
  dry: { countdown: "https://open.spotify.com/playlist/4Qg6ALnhBt1TnNKwTXmX6H", top30: "https://open.spotify.com/playlist/0AaAkOrBtrcsM6710FDZZO" },
};
