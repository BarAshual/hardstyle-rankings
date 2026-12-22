import type { RankedTrack, RevealResult, TastePair } from "./reveal";

export type RankMethod = "strengthened" | "dry";
export type WrappedKind = "hero" | "lineup" | "year" | "room" | "wildcard" | "soulmate" | "unpopular" | "personality";
export type WrappedCard = { kind: WrappedKind; title: string; kicker: string; headline: string; lines: string[]; accent: "lime" | "ember" | "blue" | "violet"; available: boolean; reason?: string; private?: boolean };
export const rankOf = (track: RankedTrack, method: RankMethod) => method === "dry" ? track.dryRank : track.strengthenedRank;
export const choiceOf = (track: RankedTrack, accountId: string) => (track.voters.SUPER_LIKE.some(m => m.id === accountId) ? "SUPER_LIKE" : track.voters.LIKE.some(m => m.id === accountId) ? "LIKE" : track.voters.PASS.some(m => m.id === accountId) ? "PASS" : null);
export const ranked = (tracks: RankedTrack[], method: RankMethod) => [...tracks].sort((a, b) => rankOf(a, method) - rankOf(b, method) || a.id.localeCompare(b.id));
const loved = (track: RankedTrack, id: string) => ["LIKE", "SUPER_LIKE"].includes(choiceOf(track, id) ?? "");
const label = (track: RankedTrack, method: RankMethod) => `#${rankOf(track, method)}  ${track.title} — ${track.artists.join(", ")}`;
export type Personality = { title: string; headline: string; evidence: string };
export function personalities(result: RevealResult, accountId: string, method: RankMethod, minRated = 50, minCoverage = .6): Personality[] {
  const mine = result.tracks.filter(t => choiceOf(t, accountId));
  if (mine.length < minRated || mine.length / result.tracks.length < minCoverage) return [];
  const stars = mine.filter(t => choiceOf(t, accountId) === "SUPER_LIKE");
  const loves = mine.filter(t => loved(t, accountId));
  const top30 = result.tracks.filter(t => rankOf(t, method) <= 30);
  const out: Personality[] = [];
  const outside = stars.filter(t => rankOf(t, method) > 100).length;
  if (stars.length >= 3 && outside * 2 >= stars.length) out.push({ title: "The Believer", headline: "I found my own headliners.", evidence: `${outside} of ${stars.length} Super Likes ranked outside our Top 100` });
  const artistCounts = new Map<string, number>();
  for (const t of loves) for (const artist of new Set(t.artists)) artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + 1);
  for (const [artist, count] of artistCounts) if (count >= 5 && count / loves.length >= .2) out.push({ title: "The Superfan", headline: `I kept coming back to ${artist}.`, evidence: `${count} distinct loved tracks · ${Math.round(count / loves.length * 100)}% of my loves` });
  if (loves.length / mine.length <= .1) out.push({ title: "The Gatekeeper", headline: "I saved my love for a few.", evidence: `${loves.length} of ${mine.length} rated tracks loved` });
  if (loves.length / mine.length >= .8) out.push({ title: "The Hardstyle Addict", headline: "I loved almost all of it.", evidence: `${loves.length} of ${mine.length} rated tracks loved` });
  if (top30.length && top30.every(t => choiceOf(t, accountId))) {
    const topLoves = top30.filter(t => loved(t, accountId)).length;
    const topPasses = top30.filter(t => choiceOf(t, accountId) === "PASS").length;
    if (topLoves / top30.length >= .8) out.push({ title: "The Crowd Pleaser", headline: "I was with the room.", evidence: `${topLoves} of ${top30.length} Top 30 tracks loved` });
    if (topPasses / top30.length >= .6) out.push({ title: "The Rebel", headline: "I heard it differently.", evidence: `${topPasses} of ${top30.length} Top 30 tracks passed on` });
  }
  return out;
}
export function buildWrapped(result: RevealResult, accountId: string, method: RankMethod): WrappedCard[] {
  const mine = result.tracks.filter(t => choiceOf(t, accountId));
  const loves = ranked(mine.filter(t => loved(t, accountId)), method);
  const stars = ranked(mine.filter(t => choiceOf(t, accountId) === "SUPER_LIKE"), method);
  const soloStars = stars.filter(t => t.superLike === 1);
  const lineup = [...soloStars, ...stars.filter(t => t.superLike !== 1)].slice(0, 6);
  const top = result.tracks.filter(t => rankOf(t, method) <= 30);
  const roomTop = result.tracks.filter(t => t.strengthenedRank <= 100);
  const roomBacked = roomTop.filter(t => loved(t, accountId)).length;
  const roomUnrated = roomTop.filter(t => !choiceOf(t, accountId)).length;
  const backed = top.filter(t => loved(t, accountId)).length;
  const wildcard = [...stars].sort((a, b) => rankOf(b, method) - rankOf(a, method))[0];
  const pass = ranked(mine.filter(t => choiceOf(t, accountId) === "PASS"), method)[0];
  const pair: TastePair | undefined = result.pairs.filter(p => p.titleEligible && (p.first.id === accountId || p.second.id === accountId)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0];
  const artistCounts = new Map<string, number>();
  for (const t of loves) for (const artist of new Set(t.artists)) artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + 1);
  const artistTop = [...artistCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const bestArtistCount = artistTop[0]?.[1] ?? 0;
  const person = personalities(result, accountId, method)[0];
  const shared = pair ? ranked(result.tracks.filter(t => loved(t, pair.first.id) && loved(t, pair.second.id)), method) : [];
  const card = (kind: WrappedKind, title: string, kicker: string, headline: string, lines: string[], accent: WrappedCard["accent"], reason?: string, isPrivate = false): WrappedCard => ({ kind, title, kicker, headline, lines, accent, available: !reason, reason, private: isPrivate });
  return [
    card("hero", "MY TILOZ RECAP", "THE YEAR THAT HIT DIFFERENT", "MY TILOZ RECAP", [stars.length ? (stars.length > 3 ? "FROM MY SUPER LIKES" : "MY SUPER LIKES") : "MY LIKES", ...((stars.length ? stars : loves).slice(0, 3).map(t => label(t, method))), `${mine.length} RATED  /  ${loves.length} LOVED  /  ${backed} TOP 30`], "lime"),
    card("lineup", "MY LINEUP", `MY SUPER LIKES / ${stars.length} TOTAL`, stars.length ? "MY LINEUP" : "NO HEADLINERS YET", lineup.map(t => label(t, method)), "lime", stars.length ? undefined : "You gave no eligible track a Super Like."),
    card("year", "MY YEAR IN HARDSTYLE", "THE NUMBERS", `${mine.length} TRACKS RATED`, [`${loves.length} LOVED  /  ${stars.length} SUPER LIKED`, ...artistTop.filter(([, n]) => n === bestArtistCount).map(([artist, n]) => `${artist} · ${n} distinct loved tracks`)], "violet"),
    card("room", "ME VS. THE ROOM", "OUR STRENGTHENED TOP 100 / INCLUDING TIES", `${roomBacked} / ${roomTop.length}`, [`I backed ${roomBacked} of our ${roomTop.length} Top 100 tracks.`, `${roomUnrated} unrated · Strengthened ranking`], "blue"),
    card("wildcard", "MY WILDCARD", "A SUPER LIKE OF MINE", wildcard ? wildcard.title : "MY WILDCARD", wildcard ? [wildcard.artists.join(", "), `THE GROUP PUT IT AT #${rankOf(wildcard, method)}`] : [], "ember", wildcard ? undefined : "No eligible Super Like to feature."),
    card("soulmate", "MY HARDSTYLE SOULMATE", "ANONYMOUS TASTE MATCH", pair ? `${pair.displayedPercent?.toFixed(1)}% MATCH` : "NO MATCH YET", pair ? [`${pair.jointlyRated} tracks rated by both`, `${shared.length} shared loves`, ...shared.slice(0, 2).map(t => t.title)] : [], "violet", pair ? undefined : "No match met the similarity evidence threshold."),
    card("unpopular", "MY UNPOPULAR OPINION", "OPTIONAL / PRIVATE UNTIL CHOSEN", pass ? pass.title : "NO PASS TO SHOW", pass ? [pass.artists.join(", "), `I PASSED ON OUR #${rankOf(pass, method)}`] : [], "ember", pass ? undefined : "You did not pass on an eligible track.", true),
    card("personality", person?.title.toUpperCase() ?? "MY HARDSTYLE PERSONALITY", "MY YEAR / MY WAY", person?.headline ?? "NO TITLE YET", person ? [person.evidence] : [], "blue", person ? undefined : "Needs 50 ratings, 60% catalog coverage and a qualifying rule."),
  ];
}
