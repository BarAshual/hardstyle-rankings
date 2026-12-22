export const REVEAL_RESULT_VERSION = "reveal-v1";
export const TASTE_RESULT_VERSION = "taste-love-v2";
export type Choice = "PASS" | "LIKE" | "SUPER_LIKE";
export type RevealMember = { id: string; nickname: string };
export type RevealTrack = { id: string; title: string; artists: string[]; artwork_url?: string | null; spotify_url?: string | null };
export type RevealVote = { memberId: string; trackId: string; choice: Choice };
export type RevealInput = {
  seasonId: string;
  seasonName: string;
  members: RevealMember[];
  tracks: RevealTrack[];
  votes: RevealVote[];
};
export type RankedTrack = RevealTrack & {
  pass: number; like: number; superLike: number; rated: number;
  strengthened: number; dry: number; strengthenedRank: number; dryRank: number;
  voters: Record<Choice, RevealMember[]>;
};
export type TastePair = {
  first: RevealMember; second: RevealMember; jointlyRated: number;
  loveUnion: number; loveIntersection: number; slUnion: number; slIntersection: number;
  score: number | null; scoreNumerator: number; scoreDenominator: number;
  displayedPercent: number | null; titleEligible: boolean;
};
export type InsightKind =
  | "taste_twins" | "taste_opposites" | "divisive" | "against_world"
  | "star_performer" | "artist_affinity" | "lone_pass" | "sl_counterfactual"
  | "unexpected_shared_love" | "identity_three" | "close_margin"
  | "generous" | "selective" | "star_cluster" | "no_stars_all"
  | "ranking_boost";
export type Insight = {
  id: string; kind: InsightKind; title: string; question: string;
  answer: string; evidence: string; clue?: string;
  memberIds: string[]; trackIds: string[];
  /** Reveal only after every referenced top-30 track. 31 means no top-30 spoiler. */
  unlockRank: number;
  afterPodium?: boolean;
  strength: number;
  priorityRatings?: number;
};
export type DivisiveResult = { tracks: RankedTrack[]; ranks: Record<string, number>; omittedBoundaryTies: number };
export type RevealResult = {
  version: typeof REVEAL_RESULT_VERSION;
  tasteVersion: typeof TASTE_RESULT_VERSION;
  seasonId: string; seasonName: string; members: RevealMember[];
  tracks: RankedTrack[]; top30: RankedTrack[]; pairs: TastePair[];
  tasteTwinWinners: TastePair[]; tasteOppositeWinners: TastePair[];
  divisive: DivisiveResult; insights: Insight[]; showInsights: Insight[];
};

const loved = (choice?: Choice) => choice === "LIKE" || choice === "SUPER_LIKE";
const percent = (part: number, total: number) => total ? part / total : 0;
const enough = (part: number, total: number) => total > 0 && part * 10 >= total * 7;
const stableTrack = (a: RevealTrack, b: RevealTrack) => a.id.localeCompare(b.id);
const stableMember = (a: RevealMember, b: RevealMember) => a.id.localeCompare(b.id);
export function strengthenedScore(like: number, superLike: number): number {
  return superLike > 0 ? like + 5 * superLike + Math.min(like + superLike - 1, 5) : like;
}
export function dryScore(like: number, superLike: number): number { return like + 7 * superLike; }
function rankTracks(tracks: RankedTrack[], method: "strengthened" | "dry") {
  const sorted = [...tracks].sort((a, b) => b[method] - a[method] || stableTrack(a, b));
  let lastScore: number | undefined;
  let rank = 0;
  sorted.forEach((track, index) => {
    if (track[method] !== lastScore) rank = index + 1;
    track[method === "strengthened" ? "strengthenedRank" : "dryRank"] = rank;
    lastScore = track[method];
  });
  return sorted;
}
function divisionDistance(track: RankedTrack): number {
  return Math.abs(track.like + track.superLike - track.pass) / track.rated;
}
function compareDivision(a: RankedTrack, b: RankedTrack): number {
  return Math.abs(a.like + a.superLike - a.pass) * b.rated -
    Math.abs(b.like + b.superLike - b.pass) * a.rated;
}
function sharedWinners<T>(items: T[], value: (item: T) => number | null, highest = true): T[] {
  const eligible = items.filter(item => value(item) !== null);
  if (!eligible.length) return [];
  const best = highest ? Math.max(...eligible.map(item => value(item)!)) : Math.min(...eligible.map(item => value(item)!));
  return eligible.filter(item => value(item) === best);
}
function add(list: Insight[], insight: Insight) { list.push(insight); }
function compareInsight(a: Insight, b: Insight) {
  return b.strength - a.strength || (b.priorityRatings ?? 0) - (a.priorityRatings ?? 0) || a.id.localeCompare(b.id);
}
function insight(kind: InsightKind, key: string, title: string, question: string, answer: string,
  evidence: string, members: string[], tracks: RankedTrack[], strength: number,
  extra: Partial<Pick<Insight, "clue" | "afterPodium" | "priorityRatings">> = {}): Insight {
  return { id: `${kind}:${key}`, kind, title, question, answer, evidence,
    memberIds: [...new Set(members)].sort(), trackIds: tracks.map(t => t.id).sort(),
    unlockRank: tracks.length ? Math.min(...tracks.map(t => t.strengthenedRank)) : 31,
    strength, ...extra };
}

/** Pure calculation over an already authorized, frozen season projection. */
export function calculateReveal(input: RevealInput): RevealResult {
  if (!input.seasonId || !input.seasonName) throw new Error("Season identity required");
  const members = [...input.members].sort(stableMember);
  const tracks = [...input.tracks].sort(stableTrack);
  const memberMap = new Map(members.map(m => [m.id, m]));
  const trackMap = new Map(tracks.map(t => [t.id, t]));
  if (memberMap.size !== members.length || trackMap.size !== tracks.length) throw new Error("Duplicate result identity");
  const ballots = new Map<string, Map<string, Choice>>(members.map(m => [m.id, new Map()]));
  for (const vote of input.votes) {
    const ballot = ballots.get(vote.memberId);
    if (!ballot || !trackMap.has(vote.trackId) || !["PASS", "LIKE", "SUPER_LIKE"].includes(vote.choice) || ballot.has(vote.trackId))
      throw new Error("Invalid or duplicate current result vote");
    ballot.set(vote.trackId, vote.choice);
  }
  const ranked: RankedTrack[] = tracks.map(track => {
    const voters: Record<Choice, RevealMember[]> = { PASS: [], LIKE: [], SUPER_LIKE: [] };
    for (const member of members) {
      const choice = ballots.get(member.id)!.get(track.id);
      if (choice) voters[choice].push(member);
    }
    const pass = voters.PASS.length, like = voters.LIKE.length, superLike = voters.SUPER_LIKE.length;
    return { ...track, pass, like, superLike, rated: pass + like + superLike,
      strengthened: strengthenedScore(like, superLike), dry: dryScore(like, superLike),
      strengthenedRank: 0, dryRank: 0, voters };
  });
  rankTracks(ranked, "dry");
  const ordered = rankTracks(ranked, "strengthened");
  const top30 = ordered.filter(t => t.strengthenedRank <= 30);

  const pairs: TastePair[] = [];
  for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
    const first = members[i], second = members[j];
    const a = ballots.get(first.id)!, b = ballots.get(second.id)!;
    let jointlyRated = 0, loveUnion = 0, loveIntersection = 0, slUnion = 0, slIntersection = 0;
    for (const track of tracks) {
      const av = a.get(track.id), bv = b.get(track.id);
      if (!av || !bv) continue;
      jointlyRated++;
      if (loved(av) || loved(bv)) loveUnion++;
      if (loved(av) && loved(bv)) loveIntersection++;
      if (av === "SUPER_LIKE" || bv === "SUPER_LIKE") slUnion++;
      if (av === "SUPER_LIKE" && bv === "SUPER_LIKE") slIntersection++;
    }
    const scoreNumerator = slUnion ? 3 * loveIntersection * slUnion + slIntersection * loveUnion : 3 * loveIntersection;
    const scoreDenominator = slUnion ? 4 * loveUnion * slUnion : 4 * loveUnion;
    const score = loveUnion ? scoreNumerator / scoreDenominator : null;
    const displayedPercent = score === null ? null : Number((2n * BigInt(scoreNumerator) * 1000n + BigInt(scoreDenominator)) / (2n * BigInt(scoreDenominator))) / 10;
    pairs.push({ first, second, jointlyRated, loveUnion, loveIntersection, slUnion, slIntersection,
      score, scoreNumerator, scoreDenominator, displayedPercent,
      titleEligible: loveUnion >= 30 && enough(jointlyRated, tracks.length) && score !== null });
  }
  const titlePairs = pairs.filter(p => p.titleEligible);
  const tasteTwinWinners = sharedWinners(titlePairs, p => p.displayedPercent);
  const tasteOppositeWinners = titlePairs.filter(pair => titlePairs.every(other =>
    pair.scoreNumerator * other.scoreDenominator <= other.scoreNumerator * pair.scoreDenominator));
  const divisiveEligible = ordered.filter(t => t.like + t.superLike >= 3 && t.pass >= 3)
    .sort((a, b) => compareDivision(a, b) || b.rated - a.rated || stableTrack(a, b));
  const divisiveTracks = divisiveEligible.slice(0, 10);
  const boundary = divisiveTracks.at(-1);
  const omittedBoundaryTies = boundary ? divisiveEligible.slice(10).filter(t => compareDivision(t, boundary) === 0 && t.rated === boundary.rated).length : 0;
  const divisiveRanks: Record<string, number> = {};
  let lastDivisive: RankedTrack | undefined, divisiveRank = 0;
  divisiveTracks.forEach((track, index) => {
    if (!lastDivisive || compareDivision(track, lastDivisive) !== 0 || track.rated !== lastDivisive.rated)
      divisiveRank = index + 1;
    divisiveRanks[track.id] = divisiveRank;
    lastDivisive = track;
  });
  const divisive = { tracks: divisiveTracks, ranks: divisiveRanks, omittedBoundaryTies };
  const candidates: Insight[] = [];
  const names = (list: RevealMember[]) => list.map(m => m.nickname).join(", ");
  if (tasteTwinWinners.length) add(candidates, insight("taste_twins", "winners", "Taste twins", "Which pair or pairs shared the most taste?", tasteTwinWinners.map(p => names([p.first, p.second])).join(" / "), tasteTwinWinners.map(p => `${p.displayedPercent?.toFixed(1)}% across ${p.jointlyRated} jointly rated tracks`).join("; "), tasteTwinWinners.flatMap(p => [p.first.id, p.second.id]), [], tasteTwinWinners[0].score ?? 0));
  if (tasteOppositeWinners.length) add(candidates, insight("taste_opposites", "winners", "Taste opposites", "Which pair or pairs had the least love overlap?", tasteOppositeWinners.map(p => names([p.first, p.second])).join(" / "), tasteOppositeWinners.map(p => `${p.displayedPercent?.toFixed(1)}% across ${p.jointlyRated} jointly rated tracks`).join("; "), tasteOppositeWinners.flatMap(p => [p.first.id, p.second.id]), [], 1 - (tasteOppositeWinners[0].score ?? 0)));
  const divisiveBest = divisiveTracks[0];
  if (divisiveBest) {
    const winners = divisiveTracks.filter(t => compareDivision(t, divisiveBest) === 0 && t.rated === divisiveBest.rated);
    add(candidates, insight("divisive", "winners", "This divided us", "Which track or tracks split the room?", winners.map(t => t.title).join(" / "), `${divisiveBest.like + divisiveBest.superLike} loved; ${divisiveBest.pass} passed${omittedBoundaryTies ? `; ${omittedBoundaryTies} more tied at the ten-track boundary` : ""}`, [], winners, 1 - divisionDistance(divisiveBest)));
  }
  for (const track of ordered) {
    if (track.superLike === 1 && enough(track.rated, members.length) && track.pass * 4 >= track.rated * 3)
      add(candidates, insight("against_world", track.id, "Against the World", "Who backed this track alone?", names(track.voters.SUPER_LIKE), `${track.pass}/${track.rated} passed`, track.voters.SUPER_LIKE.map(m => m.id), [track], percent(track.pass, track.rated), { priorityRatings: track.rated }));
    if (track.superLike && track.strengthenedRank <= 30) add(candidates, insight("star_performer", track.id, "Behind the star", "Who gave this track a Super Like?", names(track.voters.SUPER_LIKE), `${track.superLike} Super Like${track.superLike === 1 ? "" : "s"}`, track.voters.SUPER_LIKE.map(m => m.id), [track], track.superLike === 1 ? 2 : 1));
    if (track.pass === 1 && track.rated > 1 && enough(track.rated, members.length) && track.like + track.superLike === track.rated - 1)
      add(candidates, insight("lone_pass", track.id, "Missing from the picture", "Who alone passed on this track?", names(track.voters.PASS), `${track.rated - 1} loved; one passed`, track.voters.PASS.map(m => m.id), [track], track.rated));
    if (track.superLike >= 2) add(candidates, insight("star_cluster", track.id, "Stars aligned", "Which track gathered the most stars?", track.title, `${track.superLike} Super Likes`, track.voters.SUPER_LIKE.map(m => m.id), [track], track.superLike));
    if (!track.superLike && enough(track.rated, members.length) && track.like * 4 >= track.rated * 3)
      add(candidates, insight("no_stars_all", track.id, "No stars, still loved", "How many liked it?", track.title, `${track.like}/${track.rated} liked`, track.voters.LIKE.map(m => m.id), [track], track.like));
    const boost = track.dryRank - track.strengthenedRank;
    if (boost > 0) add(candidates, insight("ranking_boost", track.id, "The ranking shift", "Which track rose most between methods?", track.title, `Dry #${track.dryRank}; strengthened #${track.strengthenedRank}`, [], [track], boost, { afterPodium: true }));
    for (const member of track.voters.SUPER_LIKE) {
      const after = strengthenedScore(track.like + 1, track.superLike - 1);
      const newRank = 1 + ranked.filter(other => other.id !== track.id && other.strengthened > after).length;
      const fall = newRank - track.strengthenedRank;
      if (fall > 0) add(candidates, insight("sl_counterfactual", `${track.id}:${member.id}`, "Without your star", "How far would this track fall if one star became a Like?", track.title, `From #${track.strengthenedRank} to #${newRank} if ${member.nickname}'s Super Like became Like`, [member.id], [track], fall));
    }
  }
  // Artist credits count for every credited artist, including collaborations.
  const artists = new Map<string, RankedTrack[]>();
  for (const track of ordered) for (const artist of new Set(track.artists)) artists.set(artist, [...(artists.get(artist) ?? []), track]);
  for (const [artist, artistTracks] of artists) {
    if (artistTracks.length < 5) continue;
    const eligible: { member: RevealMember; rated: number; love: number }[] = [];
    for (const member of members) {
      const ballot = ballots.get(member.id)!;
      const rated = artistTracks.filter(t => ballot.has(t.id)).length;
      if (!enough(rated, artistTracks.length)) continue;
      eligible.push({ member, rated, love: artistTracks.filter(t => loved(ballot.get(t.id))).length });
    }
    if (!eligible.length || eligible.every(x => x.love === 0)) continue;
    const best = eligible.filter(x => eligible.every(y => x.love * y.rated >= y.love * x.rated));
    add(candidates, insight("artist_affinity", artist, "Your artist", `Who loved ${artist} most?`, names(best.map(x => x.member)), best.map(x => `${x.member.nickname}: ${x.love}/${x.rated}`).join("; "), best.map(x => x.member.id), [], best[0].love / best[0].rated));
  }
  const coverage = members.map(member => {
    const ballot = ballots.get(member.id)!; const rated = ballot.size;
    return { member, rated, loves: [...ballot.values()].filter(loved).length };
  }).filter(x => enough(x.rated, tracks.length));
  for (const [kind, highest] of [["generous", true], ["selective", false]] as const) {
    const winners = coverage.filter(x => coverage.every(y => highest ? x.loves * y.rated >= y.loves * x.rated : x.loves * y.rated <= y.loves * x.rated));
    if (winners.length) add(candidates, insight(kind, kind, highest ? "Love without limits" : "Selective taste", highest ? "Who loved the highest share?" : "Who was most selective?", names(winners.map(x => x.member)), winners.map(x => `${x.member.nickname}: ${x.loves}/${x.rated}`).join("; "), winners.map(x => x.member.id), [], highest ? percent(winners[0].loves, winners[0].rated) : 1 - percent(winners[0].loves, winners[0].rated)));
  }
  // Shared love for pairs eligible as taste opposites, preferring shared stars.
  for (const pair of tasteOppositeWinners) {
    const a = ballots.get(pair.first.id)!, b = ballots.get(pair.second.id)!;
    const shared = ordered.filter(t => loved(a.get(t.id)) && loved(b.get(t.id)))
      .sort((x, y) => Number(b.get(y.id) === "SUPER_LIKE" && a.get(y.id) === "SUPER_LIKE") - Number(b.get(x.id) === "SUPER_LIKE" && a.get(x.id) === "SUPER_LIKE") || x.strengthenedRank - y.strengthenedRank || stableTrack(x, y));
    if (shared[0]) add(candidates, insight("unexpected_shared_love", `${pair.first.id}:${pair.second.id}:${shared[0].id}`, "Unexpected shared love", `Which track did ${pair.first.nickname} and ${pair.second.nickname} both love?`, shared[0].title, `${pair.first.nickname} and ${pair.second.nickname} both loved it`, [pair.first.id, pair.second.id], [shared[0]], 1 - (pair.score ?? 0)));
  }
  // A three-track fingerprint must identify exactly one member.
  for (const member of members) {
    // Tracks with the same set of Super Like supporters are interchangeable
    // for this test. Keep the first three in rank order: a later fourth
    // cannot form an earlier valid triple than those already retained.
    const signatureCount = new Map<string, number>();
    const starred = ordered.filter(t => {
      if (ballots.get(member.id)!.get(t.id) !== "SUPER_LIKE") return false;
      const signature = members.map(m => ballots.get(m.id)!.get(t.id) === "SUPER_LIKE" ? "1" : "0").join("");
      const count = signatureCount.get(signature) ?? 0;
      signatureCount.set(signature, count + 1);
      return count < 3;
    });
    let found: RankedTrack[] | undefined;
    outer: for (let i = 0; i < starred.length; i++) for (let j = i + 1; j < starred.length; j++) for (let k = j + 1; k < starred.length; k++) {
      const combo = [starred[i], starred[j], starred[k]];
      if (members.filter(m => combo.every(t => ballots.get(m.id)!.get(t.id) === "SUPER_LIKE")).length === 1) { found = combo; break outer; }
    }
    if (found) add(candidates, insight("identity_three", member.id, "Whose choices?", "Who starred all three tracks?", member.nickname, found.map(t => t.title).join(" / "), [member.id], found, 1));
  }
  const topGroups = ordered.filter(t => t.strengthenedRank <= 10).filter((t, i, arr) => i === 0 || t.strengthened !== arr[i - 1].strengthened);
  const gaps = topGroups.slice(1).map((t, i) => ({ first: topGroups[i], second: t, gap: topGroups[i].strengthened - t.strengthened })).filter(x => x.gap > 0);
  const minGap = gaps.length ? Math.min(...gaps.map(x => x.gap)) : null;
  for (const gap of gaps.filter(x => x.gap === minGap)) add(candidates, insight("close_margin", `${gap.first.id}:${gap.second.id}`, "So close", "How many points separated these neighbors?", `${gap.gap} point${gap.gap === 1 ? "" : "s"}`, `${gap.first.title}: ${gap.first.strengthened}; ${gap.second.title}: ${gap.second.strengthened}`, [], [gap.first, gap.second], 1 / gap.gap));
  const rankedKinds = new Set<InsightKind>(["star_cluster", "no_stars_all", "ranking_boost", "sl_counterfactual"]);
  const insights = candidates.filter(candidate => !rankedKinds.has(candidate.kind) ||
    !candidates.some(other => other.kind === candidate.kind && other.strength > candidate.strength))
    .sort((a, b) => a.kind.localeCompare(b.kind) || compareInsight(a, b));
  const showPool = insights.filter(candidate => {
    if (candidate.strength <= 0) return false;
    return true;
  });
  const combinedKinds = new Set<InsightKind>(["against_world", "star_cluster", "no_stars_all", "ranking_boost", "sl_counterfactual", "close_margin"]);
  const grouped = new Map<InsightKind, Insight[]>();
  for (const item of showPool) if (combinedKinds.has(item.kind)) grouped.set(item.kind, [...(grouped.get(item.kind) ?? []), item]);
  const combinedShowPool = showPool.filter(item => !combinedKinds.has(item.kind));
  for (const items of grouped.values()) {
    items.sort(compareInsight);
    const best = items[0];
    const winners = items.filter(item => item.strength === best.strength && (item.priorityRatings ?? 0) === (best.priorityRatings ?? 0));
    // Equal-strength stories keep their own identity and evidence. Joining
    // titles into one answer makes them unreadable and loses track association.
    combinedShowPool.push(...winners);
  }
  return { version: REVEAL_RESULT_VERSION, tasteVersion: TASTE_RESULT_VERSION,
    seasonId: input.seasonId, seasonName: input.seasonName, members, tracks: ordered,
    top30, pairs, tasteTwinWinners, tasteOppositeWinners, divisive,
    insights, showInsights: selectShowInsights(combinedShowPool) };
}

/** Stable two-pass ordering: category and person diversity first, then quality. */
export function selectShowInsights(candidates: Insight[], limit = Number.POSITIVE_INFINITY): Insight[] {
  const selected: Insight[] = [], usedKinds = new Set<InsightKind>();
  const memberUse = new Map<string, number>(), trackUse = new Map<string, number>();
  const pool = [...candidates].sort(compareInsight);
  for (let pass = 0; pass < 2 && selected.length < limit; pass++) {
    for (const candidate of pool) {
      if (selected.length >= limit) break;
      if (selected.some(x => x.id === candidate.id)) continue;
      if (pass === 0 && usedKinds.has(candidate.kind)) continue;
      if (candidate.memberIds.some(id => (memberUse.get(id) ?? 0) >= 2) && pass === 0) continue;
      if (candidate.trackIds.some(id => (trackUse.get(id) ?? 0) >= 2) && pass === 0) continue;
      selected.push(candidate); usedKinds.add(candidate.kind);
      candidate.memberIds.forEach(id => memberUse.set(id, (memberUse.get(id) ?? 0) + 1));
      candidate.trackIds.forEach(id => trackUse.set(id, (trackUse.get(id) ?? 0) + 1));
    }
  }
  return selected.sort((a, b) => Number(a.afterPodium) - Number(b.afterPodium) || b.unlockRank - a.unlockRank || a.id.localeCompare(b.id));
}
