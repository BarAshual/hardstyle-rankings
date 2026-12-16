import { describe, expect, it } from "vitest";
import { buildMoments } from "../../src/domain/reveal-moments";
import type { Insight, RankedTrack, RevealResult } from "../../src/domain/reveal";

function sample(rankCount: number, stories: Insight[]): RevealResult {
  const top30 = Array.from({ length: rankCount }, (_, index) => ({
    id: `track-${index + 1}`, strengthenedRank: index + 1,
  })) as RankedTrack[];
  return { tracks: top30, top30, showInsights: stories } as RevealResult;
}
function story(index: number, overrides: Partial<Insight> = {}): Insight {
  return { id: `story-${String(index).padStart(3, "0")}`, kind: "artist_affinity", title: "Artist affinity",
    question: "Who loved this artist?", answer: "Guest One", evidence: "Synthetic evidence",
    memberIds: ["guest-one"], trackIds: [], unlockRank: 31, strength: 1,
    ...overrides };
}
function longestRun(items: ReturnType<typeof buildMoments>, key: (item: (typeof items)[number]) => string): number {
  let longest = 0, current = 0, prior = "";
  for (const item of items) {
    const value = key(item);
    current = value && value === prior ? current + 1 : 1;
    longest = Math.max(longest, current);
    prior = value;
  }
  return longest;
}
function sourceIds(items: ReturnType<typeof buildMoments>): string[] {
  return items.flatMap(item => item.kind === "insight" ? [item.story.id] :
    item.kind === "ranking" ? [] : item.stories.map(story => story.id));
}

describe("deterministic show composition", () => {
  it("spreads seven same-person stories through a 35-track-style countdown", () => {
    const input = sample(30, Array.from({ length: 7 }, (_, index) => story(index)));
    const before = JSON.stringify(input);
    const moments = buildMoments(input);
    expect(buildMoments(input)).toEqual(moments);
    expect(JSON.stringify(input)).toBe(before);
    expect(moments.filter(item => item.kind === "insight").map(item => item.id)).toHaveLength(7);
    expect(longestRun(moments, item => item.kind === "insight" ? `${item.story.kind}:${item.story.memberIds.join(",")}` : item.id)).toBe(1);
    const storyPositions = moments.map((item, index) => item.kind === "insight" ? index : -1).filter(index => index >= 0);
    expect(storyPositions.at(-1)! - storyPositions[0]).toBeGreaterThan(15);
  });

  it("preserves every story, delays referenced tracks, and keeps dry comparisons after the podium", () => {
    const input = sample(30, [
      story(0, { trackIds: ["track-20"], unlockRank: 20 }),
      story(1, { kind: "lone_pass", memberIds: ["guest-two"], trackIds: ["track-9"], unlockRank: 9 }),
      story(2, { kind: "ranking_boost", afterPodium: true, trackIds: ["track-1"], unlockRank: 1 }),
      story(3, { memberIds: ["guest-three"], unlockRank: 31 }),
    ]);
    const moments = buildMoments(input);
    const rankPosition = new Map(moments.flatMap((item, index) => item.kind === "ranking" ? item.tracks.map(track => [track.id, index] as const) : []));
    const insightMoments = moments.filter(item => item.kind === "insight");
    expect(new Set(insightMoments.map(item => item.id))).toEqual(new Set(input.showInsights.map(item => item.id)));
    for (const item of insightMoments) for (const trackId of item.story.trackIds)
      expect(moments.indexOf(item)).toBeGreaterThan(rankPosition.get(trackId)!);
    expect(moments.indexOf(insightMoments.find(item => item.story.afterPodium)!)).toBeGreaterThan(rankPosition.get("track-1")!);
  });

  it("keeps a large repeat-heavy pool bounded between ranking beats", () => {
    const moments = buildMoments(sample(30, Array.from({ length: 100 }, (_, index) => story(index))));
    expect(new Set(sourceIds(moments)).size).toBe(100);
    expect(longestRun(moments, item => item.kind === "insight" ? item.story.kind : item.id)).toBeLessThanOrEqual(2);
  });

  it("chooses a different insight type and person when both are available", () => {
    const moments = buildMoments(sample(0, [
      story(0), story(1),
      story(2, { kind: "lone_pass", memberIds: ["guest-two"] }),
      story(3, { kind: "lone_pass", memberIds: ["guest-two"] }),
    ]));
    expect(moments.map(item => item.id)).toEqual(["story-000", "story-002", "story-001", "story-003"]);
  });

  it("turns seven same-person track quizzes into one answer with every source story retained", () => {
    const stories = Array.from({ length: 7 }, (_, index) => story(index, {
      kind: "lone_pass", trackIds: [`track-${index + 1}`], unlockRank: 1,
    }));
    const input = sample(1, stories);
    input.tracks = stories.map((item, index) => ({ id: item.trackIds[0], artists: index < 2 ? ["Shared Artist"] : [`Artist ${index}`] })) as RankedTrack[];
    const moments = buildMoments(input);
    const bundle = moments.find(item => item.kind === "quiz_bundle");
    expect(bundle?.kind).toBe("quiz_bundle");
    if (bundle?.kind !== "quiz_bundle") return;
    expect(bundle.memberId).toBe("guest-one");
    expect(bundle.stories.map(item => item.id)).toEqual(stories.map(item => item.id));
    expect(bundle.clueTrackIds).toHaveLength(3);
    expect(bundle.sharedArtist).toBe("Shared Artist");
    expect(moments.filter(item => item.kind === "insight")).toHaveLength(0);
  });

  it("keeps different people and kinds as separate quizzes", () => {
    const input = sample(1, [
      story(0, { kind: "lone_pass", trackIds: ["track-1"], unlockRank: 1 }),
      story(1, { kind: "lone_pass", memberIds: ["guest-two"], trackIds: ["track-2"], unlockRank: 1 }),
      story(2, { kind: "star_performer", trackIds: ["track-3"], unlockRank: 1 }),
    ]);
    expect(buildMoments(input).filter(item => item.kind === "quiz_bundle")).toHaveLength(0);
  });

  it("uses a themed sequence when seven same-kind stories cannot be interleaved", () => {
    const stories = Array.from({ length: 7 }, (_, index) => story(index));
    const moments = buildMoments(sample(1, stories));
    const theme = moments.find(item => item.kind === "theme_bundle");
    expect(theme?.kind).toBe("theme_bundle");
    if (theme?.kind !== "theme_bundle") return;
    expect(theme.stories.map(item => item.id)).toEqual(stories.slice(1).map(item => item.id));
    expect(theme.clueTrackIds).toHaveLength(0);
    expect(new Set(sourceIds(moments))).toEqual(new Set(stories.map(item => item.id)));
  });
});
