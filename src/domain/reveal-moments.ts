import type { Insight, RankedTrack, RevealResult } from "./reveal";

export type RevealMoment =
  | { id: string; kind: "ranking"; tracks: RankedTrack[] }
  | { id: string; kind: "insight"; story: Insight }
  | { id: string; kind: "quiz_bundle"; stories: Insight[]; memberId: string; clueTrackIds: string[]; sharedArtist?: string }
  | { id: string; kind: "theme_bundle"; stories: Insight[]; title: string; clueTrackIds: string[] };

const identityQuizKinds = new Set<Insight["kind"]>(["lone_pass", "star_performer", "against_world"]);
function bundleKey(moment: RevealMoment): string | null {
  if (moment.kind !== "insight" || !identityQuizKinds.has(moment.story.kind) ||
    moment.story.memberIds.length !== 1 || moment.story.trackIds.length !== 1) return null;
  return `${moment.story.kind}:${moment.story.memberIds[0]}`;
}
function bundleAdjacent(moments: RevealMoment[], result: RevealResult): RevealMoment[] {
  const composed: RevealMoment[] = [];
  const trackById = new Map(result.tracks.map(track => [track.id, track]));
  for (let index = 0; index < moments.length;) {
    const key = bundleKey(moments[index]);
    let end = index + 1;
    if (key) while (end < moments.length && bundleKey(moments[end]) === key) end++;
    if (!key || end - index < 3) { composed.push(moments[index]); index++; continue; }
    const stories = moments.slice(index, end).map(moment => (moment as Extract<RevealMoment, { kind: "insight" }>).story);
    const artistCounts = new Map<string, number>();
    for (const story of stories) for (const artist of new Set(trackById.get(story.trackIds[0])?.artists.filter(Boolean) ?? []))
      artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + 1);
    const sharedArtist = [...artistCounts].filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
    const ordered = sharedArtist ? [...stories].sort((a, b) =>
      Number(Boolean(trackById.get(b.trackIds[0])?.artists.includes(sharedArtist))) -
      Number(Boolean(trackById.get(a.trackIds[0])?.artists.includes(sharedArtist)))) : stories;
    composed.push({ id: `bundle:${stories.map(story => story.id).join("|")}`, kind: "quiz_bundle",
      stories, memberId: stories[0].memberIds[0], clueTrackIds: ordered.slice(0, 3).map(story => story.trackIds[0]), sharedArtist });
    index = end;
  }
  // When no other kind or ranking can break a long run, keep the remaining
  // stories as evidence cards in one themed moment instead of repeating the
  // same question indefinitely. This does not imply a shared voter.
  const paced: RevealMoment[] = [];
  for (let index = 0; index < composed.length;) {
    const first = composed[index];
    if (first.kind !== "insight") { paced.push(first); index++; continue; }
    let end = index + 1;
    while (end < composed.length && composed[end].kind === "insight" &&
      (composed[end] as Extract<RevealMoment, { kind: "insight" }>).story.kind === first.story.kind) end++;
    if (end - index < 3) { paced.push(first); index++; continue; }
    const stories = composed.slice(index, end).map(moment => (moment as Extract<RevealMoment, { kind: "insight" }>).story);
    paced.push({ id: `theme:${stories.map(story => story.id).join("|")}`, kind: "theme_bundle",
      stories, title: first.story.title,
      clueTrackIds: [...new Set(stories.flatMap(story => story.trackIds))].slice(0, 3) });
    index = end;
  }
  return paced;
}

function noveltyPenalty(candidate: Insight, recent: Insight[]): number {
  let penalty = 0;
  for (let distance = 0; distance < Math.min(3, recent.length); distance++) {
    const prior = recent[recent.length - 1 - distance];
    const weight = 3 - distance;
    if (candidate.kind === prior.kind) penalty += 4 * weight;
    if (candidate.memberIds.some(id => prior.memberIds.includes(id))) penalty += 3 * weight;
    if (candidate.trackIds.some(id => prior.trackIds.includes(id))) penalty += 2 * weight;
  }
  return penalty;
}

/** Spread every selected story through eligible ranking beats without changing results. */
export function buildMoments(result: RevealResult): RevealMoment[] {
  const groups: RankedTrack[][] = [];
  for (const track of result.top30) {
    const last = groups.at(-1);
    if (last?.[0].strengthenedRank === track.strengthenedRank) last.push(track);
    else groups.push([track]);
  }
  const moments: RevealMoment[] = [];
  const stories = result.showInsights.filter(s => !s.afterPodium);
  const used = new Set<string>();
  const recent: Insight[] = [];
  const sourceOrder = new Map(result.showInsights.map((story, index) => [story.id, index]));
  const choose = (pool: Insight[]) => [...pool].sort((a, b) =>
    noveltyPenalty(a, recent) - noveltyPenalty(b, recent) ||
    (sourceOrder.get(a.id) ?? 0) - (sourceOrder.get(b.id) ?? 0) || a.id.localeCompare(b.id))[0];
  const place = (story: Insight) => {
    moments.push({ id: story.id, kind: "insight", story });
    used.add(story.id);
    recent.push(story);
  };
  const rankedGroups = groups.reverse();
  // One data-led opening moment is safe before the countdown only if it does
  // not reference a top-30 track. The rest can be paced among ranking beats.
  if (rankedGroups.length) {
    const opening = stories.filter(story => story.unlockRank > 30);
    if (opening.length) place(choose(opening));
  }
  let lastStoryRankSlot = Number.NEGATIVE_INFINITY;
  for (const [slot, group] of rankedGroups.entries()) {
    moments.push({ id: `rank:${group[0].strengthenedRank}`, kind: "ranking", tracks: group });
    const eligible = () => stories.filter(story => !used.has(story.id) && story.unlockRank >= group[0].strengthenedRank);
    const available = eligible();
    if (!available.length) continue;
    const remainingSlots = rankedGroups.length - slot;
    const perSlot = Math.ceil(available.length / remainingSlots);
    const spacing = Math.max(1, Math.floor(remainingSlots / available.length));
    const count = perSlot > 1 ? perSlot : slot - lastStoryRankSlot >= spacing ? 1 : 0;
    for (let index = 0; index < count; index++) {
      const next = choose(eligible());
      if (!next) break;
      place(next);
      lastStoryRankSlot = slot;
    }
  }
  const remaining = () => result.showInsights.filter(story => !used.has(story.id));
  while (remaining().length) place(choose(remaining()));
  return bundleAdjacent(moments, result);
}
