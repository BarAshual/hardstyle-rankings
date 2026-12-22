import { useState } from "react";
import type { RevealResult } from "./domain/reveal";
import { groupPlaylists } from "./domain/soundtrack";
import { rankOf, type RankMethod } from "./domain/wrapped";

const officialSeasonId = import.meta.env.VITE_OFFICIAL_2026_SEASON_ID || "5811d7cb-931a-4be8-957f-f5b1129fdc97";
const links = {
  strengthened: { countdown: import.meta.env.VITE_GROUP_STRENGTHENED_COUNTDOWN_URL || groupPlaylists.strengthened.countdown, top30: import.meta.env.VITE_GROUP_STRENGTHENED_TOP30_URL || groupPlaylists.strengthened.top30 },
  dry: { countdown: import.meta.env.VITE_GROUP_DRY_COUNTDOWN_URL || groupPlaylists.dry.countdown, top30: import.meta.env.VITE_GROUP_DRY_TOP30_URL || groupPlaylists.dry.top30 },
};
export function GroupSpotify({ result }: { result: RevealResult }) {
  const [method, setMethod] = useState<RankMethod>("strengthened");
  if (!officialSeasonId || result.seasonId !== officialSeasonId) return null;
  const top100 = result.tracks.filter(t => rankOf(t, method) <= 100).length;
  const top30 = result.tracks.filter(t => rankOf(t, method) <= 30).length;
  return <section className="group-spotify"><h3>Open in Spotify</h3><p>Listen to the group ranking. Turn shuffle off for the countdown.</p><label>Ranking <select value={method} onChange={e => setMethod(e.target.value as RankMethod)}><option value="strengthened">Strengthened</option><option value="dry">Dry</option></select></label><div><a href={links[method].countdown} target="_blank" rel="noreferrer">Top 100 countdown · {top100} tracks · winner last ↗</a><a href={links[method].top30} target="_blank" rel="noreferrer">Top 30 · {top30} tracks · winner first ↗</a></div><small>Counts include every track tied at the cutoff. Check playlist access with a separate listener before release.</small></section>;
}
