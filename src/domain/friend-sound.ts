import type { RankedTrack, RevealResult } from "./reveal";
import { choiceOf, rankOf, ranked, type RankMethod } from "./wrapped";

export type FriendKind = "our" | "double" | "hidden";
export const friendNames: Record<FriendKind, string> = { our: "Our Sound", double: "Double Super Likes", hidden: "Our Hidden Gems" };
const love = (t: RankedTrack, id: string) => ["LIKE", "SUPER_LIKE"].includes(choiceOf(t, id) ?? "");
export function friendTracks(result: RevealResult, mine: string, friend: string, method: RankMethod, kind: FriendKind) {
  if (mine === friend || !result.members.some(m => m.id === mine) || !result.members.some(m => m.id === friend)) return [];
  const shared = ranked(result.tracks.filter(t => love(t, mine) && love(t, friend)), method);
  if (kind === "our") return shared;
  if (kind === "double") return shared.filter(t => choiceOf(t, mine) === "SUPER_LIKE" && choiceOf(t, friend) === "SUPER_LIKE");
  return shared.filter(t => rankOf(t, method) > 100);
}
export function sharedArtists(tracks: RankedTrack[]) {
  const counts = new Map<string, number>();
  for (const t of tracks) for (const a of new Set(t.artists)) counts.set(a, (counts.get(a) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
