import { describe, expect, it } from "vitest";
import { calculateReveal, dryScore, strengthenedScore, type RevealInput } from "../../src/domain/reveal";

const member = (id: string) => ({ id, nickname: id });
const track = (id: string) => ({ id, title: id, artists: ["Artist"] });
const base = (members: string[], tracks: string[]): RevealInput => ({
  seasonId: "season", seasonName: "Synthetic", members: members.map(member),
  tracks: tracks.map(track), votes: [],
});
const vote = (input: RevealInput, memberId: string, trackId: string, choice: "PASS" | "LIKE" | "SUPER_LIKE") =>
  input.votes.push({ memberId, trackId, choice });

it("calculates a frozen 1,332-track season with ten incomplete voters", () => {
  const data = base(Array.from({ length: 10 }, (_, index) => `m${index}`),
    Array.from({ length: 1332 }, (_, index) => `t${index}`));
  for (const [index, item] of data.tracks.entries()) {
    for (const [memberIndex, person] of data.members.entries()) {
      if (index % 4 === 0 && memberIndex >= 8) continue;
      vote(data, person.id, item.id, memberIndex % 3 === 0 ? "SUPER_LIKE" : memberIndex % 3 === 1 ? "LIKE" : "PASS");
    }
  }
  const result = calculateReveal(data);
  expect(result.tracks).toHaveLength(1332);
  expect(result.tracks.find(item => item.id === "t0")?.rated).toBe(8);
  expect(result.tracks.find(item => item.id === "t1")?.rated).toBe(10);
  expect(result.tracks.filter(item => item.strengthenedRank === 1).length).toBeGreaterThan(1);
});

describe("approved score and ranking", () => {
  it("uses distinct LIKE and SL counts and the bounded support bonus", () => {
    expect([strengthenedScore(0, 1), strengthenedScore(3, 1), strengthenedScore(5, 1), strengthenedScore(0, 2), strengthenedScore(4, 2), strengthenedScore(10, 0)])
      .toEqual([5, 11, 15, 11, 19, 10]);
    expect([dryScore(0, 1), dryScore(3, 1), dryScore(5, 1), dryScore(0, 2), dryScore(4, 2), dryScore(10, 0)])
      .toEqual([7, 10, 12, 14, 18, 10]);
  });
  it("keeps shared ranks and the complete top-30 boundary tie", () => {
    const data = base(["a"], Array.from({ length: 31 }, (_, i) => `t${String(i).padStart(2, "0")}`));
    vote(data, "a", "t00", "SUPER_LIKE");
    const result = calculateReveal(data);
    expect(result.tracks[0].strengthenedRank).toBe(1);
    expect(result.tracks.slice(1).every(t => t.strengthenedRank === 2)).toBe(true);
    expect(result.top30).toHaveLength(31);
    expect(result.tracks[1].voters.PASS).toEqual([]); // missing remains missing
  });
  it("recalculates counterfactual rank without changing the supplied ballot", () => {
    const data = base(["a", "b", "c"], ["x", "y"]);
    vote(data, "a", "x", "SUPER_LIKE"); vote(data, "b", "y", "LIKE"); vote(data, "c", "y", "LIKE");
    const before = structuredClone(data.votes);
    const result = calculateReveal(data);
    expect(result.insights.find(i => i.kind === "sl_counterfactual")?.evidence).toContain("#2");
    expect(data.votes).toEqual(before);
  });
});

describe("taste v2 and eligibility", () => {
  it("contributes zero for an empty SL union but leaves empty love undefined", () => {
    const data = base(["a", "b"], ["x", "y"]);
    vote(data, "a", "x", "LIKE"); vote(data, "b", "x", "LIKE");
    vote(data, "a", "y", "PASS"); vote(data, "b", "y", "PASS");
    const pair = calculateReveal(data).pairs[0];
    expect(pair.score).toBe(.75);
    expect(pair.slUnion).toBe(0);
    const empty = base(["a", "b"], ["x"]);
    vote(empty, "a", "x", "PASS"); vote(empty, "b", "x", "PASS");
    expect(calculateReveal(empty).pairs[0].score).toBeNull();
  });
  it("requires joint 70% coverage and 30 in love union; ties use displayed precision", () => {
    const data = base(["a", "b", "c"], Array.from({ length: 40 }, (_, i) => `t${i}`));
    for (let i = 0; i < 30; i++) for (const m of ["a", "b", "c"]) vote(data, m, `t${i}`, "LIKE");
    const result = calculateReveal(data);
    expect(result.pairs.every(p => p.titleEligible)).toBe(true);
    expect(result.tasteTwinWinners).toHaveLength(3);
    expect(result.showInsights.find(i => i.kind === "taste_twins")?.answer).toContain("a, b / a, c / b, c");
    const below = base(["a", "b"], Array.from({ length: 44 }, (_, i) => `t${i}`));
    for (let i = 0; i < 30; i++) for (const m of ["a", "b"]) vote(below, m, `t${i}`, "LIKE");
    expect(calculateReveal(below).pairs[0].titleEligible).toBe(false); // ceil(30.8) = 31
  });
});

describe("insight evidence and selection", () => {
  it("keeps equally supported no-star tracks as separate show stories", () => {
    const data = base(Array.from({ length: 7 }, (_, index) => `m${index}`), ["first", "second"]);
    for (const item of data.tracks) for (let index = 0; index < 7; index++)
      vote(data, `m${index}`, item.id, index === 6 ? "PASS" : "LIKE");
    const result = calculateReveal(data);
    const stories = result.showInsights.filter(item => item.kind === "no_stars_all");
    expect(stories.map(item => item.trackIds)).toEqual([["first"], ["second"]]);
    expect(stories.map(item => item.answer)).toEqual(["first", "second"]);
    expect(stories.every(item => !item.id.includes("co-winners"))).toBe(true);
  });
  it("does not drop equally supported stories at the old twelve-story limit", () => {
    const data = base(Array.from({ length: 7 }, (_, index) => `m${index}`), Array.from({ length: 13 }, (_, index) => `t${index}`));
    for (const item of data.tracks) for (let index = 0; index < 7; index++)
      vote(data, `m${index}`, item.id, index === 6 ? "PASS" : "LIKE");
    const stories = calculateReveal(data).showInsights.filter(item => item.kind === "no_stars_all");
    expect(stories).toHaveLength(13);
    expect(new Set(stories.map(item => item.trackIds[0])).size).toBe(13);
  });
  it("uses actual ratings for no-star coverage and likes without treating missing votes as PASS", () => {
    const members = Array.from({ length: 7 }, (_, index) => `m${index}`);
    const storyFor = (likes: number, passes: number) => {
      const data = base(members, ["track"]);
      for (let index = 0; index < likes; index++) vote(data, `m${index}`, "track", "LIKE");
      for (let index = likes; index < likes + passes; index++) vote(data, `m${index}`, "track", "PASS");
      return calculateReveal(data);
    };
    const fiveOfFive = storyFor(5, 0);
    expect(fiveOfFive.insights.find(item => item.kind === "no_stars_all")?.evidence).toBe("5/5 liked");
    expect(fiveOfFive.tracks[0].voters.PASS).toEqual([]);
    expect(storyFor(4, 1).insights.some(item => item.kind === "no_stars_all")).toBe(true);
    expect(storyFor(3, 2).insights.some(item => item.kind === "no_stars_all")).toBe(false);
    expect(storyFor(4, 0).insights.some(item => item.kind === "no_stars_all")).toBe(false);
  });
  it("caps divisive at ten and reports omitted exact boundary ties", () => {
    const data = base(Array.from({ length: 6 }, (_, i) => `m${i}`), Array.from({ length: 11 }, (_, i) => `t${i}`));
    for (const t of data.tracks) for (let i = 0; i < 6; i++) vote(data, `m${i}`, t.id, i < 3 ? "LIKE" : "PASS");
    const result = calculateReveal(data);
    expect(result.divisive.tracks).toHaveLength(10);
    expect(result.divisive.omittedBoundaryTies).toBe(1);
    expect(result.insights.find(i => i.kind === "divisive")?.evidence).toContain("1 more tied");
  });
  it("requires actual ratings for Against the World, not missing opposition", () => {
    const data = base(Array.from({ length: 10 }, (_, i) => `m${i}`), ["x"]);
    vote(data, "m0", "x", "SUPER_LIKE");
    for (let i = 1; i < 6; i++) vote(data, `m${i}`, "x", "PASS");
    expect(calculateReveal(data).insights.some(i => i.kind === "against_world")).toBe(false);
    vote(data, "m6", "x", "PASS");
    expect(calculateReveal(data).insights.some(i => i.kind === "against_world")).toBe(true);
  });
  it("uses stable selection with no invented stories and schedules dry comparisons last", () => {
    expect(calculateReveal(base(["a"], [])).showInsights).toEqual([]);
    const data = base(["a", "b"], ["x", "y"]);
    vote(data, "a", "x", "SUPER_LIKE"); vote(data, "b", "y", "LIKE");
    const result = calculateReveal(data);
    expect(calculateReveal(structuredClone(data)).showInsights).toEqual(result.showInsights);
    const boostIndex = result.showInsights.findIndex(i => i.kind === "ranking_boost");
    if (boostIndex >= 0) expect(result.showInsights.slice(boostIndex).every(i => i.afterPodium)).toBe(true);
  });
  it("qualifies performer, lone Pass, artist affinity, generosity and selectivity from actual ratings", () => {
    const data = base(Array.from({ length: 10 }, (_, i) => `m${i}`), Array.from({ length: 5 }, (_, i) => `t${i}`));
    for (let i = 0; i < 5; i++) {
      vote(data, "m0", `t${i}`, i === 0 ? "SUPER_LIKE" : "LIKE");
      vote(data, "m1", `t${i}`, "PASS");
    }
    for (let i = 2; i < 7; i++) vote(data, `m${i}`, "t0", "LIKE");
    const result = calculateReveal(data);
    const kinds = new Set(result.insights.map(i => i.kind));
    for (const kind of ["star_performer", "lone_pass", "artist_affinity", "generous", "selective"] as const)
      expect(kinds.has(kind)).toBe(true);
    expect(result.insights.find(i => i.kind === "star_performer" && i.trackIds.includes("t0"))?.answer).toBe("m0");
    expect(result.insights.find(i => i.kind === "lone_pass")?.answer).toBe("m1");
    expect(result.insights.find(i => i.kind === "artist_affinity")?.answer).toBe("m0");
    const below = base(Array.from({ length: 10 }, (_, i) => `m${i}`), ["x"]);
    for (let i = 0; i < 6; i++) vote(below, `m${i}`, "x", i === 0 ? "PASS" : "LIKE");
    expect(calculateReveal(below).insights.some(i => i.kind === "lone_pass")).toBe(false);
  });
  it("finds opposites, their real shared love, and a unique three-star identity", () => {
    const data = base(["a", "b"], Array.from({ length: 30 }, (_, i) => `t${i}`));
    for (let i = 0; i < 30; i++) {
      vote(data, "a", `t${i}`, i <= 15 ? i < 3 ? "SUPER_LIKE" : "LIKE" : "PASS");
      vote(data, "b", `t${i}`, i >= 15 ? "LIKE" : "PASS");
    }
    const result = calculateReveal(data);
    expect(result.pairs[0].titleEligible).toBe(true);
    for (const kind of ["taste_opposites", "unexpected_shared_love", "identity_three"])
      expect(result.insights.some(i => i.kind === kind)).toBe(true);
    expect(result.insights.find(i => i.kind === "unexpected_shared_love")?.answer).toBe("t15");
    expect(result.insights.find(i => i.kind === "identity_three")?.answer).toBe("a");
  });
  it("uses actual highest star/Like counts, positive top margins and genuine method shifts", () => {
    const data = base(Array.from({ length: 8 }, (_, i) => `m${i}`), ["a", "b", "c"]);
    for (let i = 0; i < 6; i++) vote(data, `m${i}`, "a", i === 0 ? "SUPER_LIKE" : "LIKE");
    vote(data, "m0", "b", "SUPER_LIKE"); vote(data, "m1", "b", "SUPER_LIKE");
    for (let i = 0; i < 6; i++) vote(data, `m${i}`, "c", "LIKE");
    const result = calculateReveal(data);
    expect(result.insights.filter(i => i.kind === "star_cluster").map(i => i.trackIds[0])).toEqual(["b"]);
    expect(result.insights.filter(i => i.kind === "no_stars_all").map(i => i.trackIds[0])).toEqual(["c"]);
    expect(result.insights.some(i => i.kind === "ranking_boost")).toBe(true);
    expect(result.insights.some(i => i.kind === "close_margin")).toBe(true);
    expect(result.insights.filter(i => i.kind === "ranking_boost").every(i => i.afterPodium)).toBe(true);
  });
});
