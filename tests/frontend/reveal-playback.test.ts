import { beforeEach, describe, expect, it } from "vitest";
import { calculateReveal, type RevealInput } from "../../src/domain/reveal";
import { buildMoments } from "../../src/domain/reveal-moments";
import { buildShowScenes, currentBeat, firstPlayback, readPlayback, reducePlayback } from "../../src/domain/reveal-playback";

function fixture() {
  const input: RevealInput = {
    seasonId: "season", seasonName: "Synthetic", members: [{ id: "a", nickname: "A" }, { id: "b", nickname: "B" }],
    tracks: [{ id: "one", title: "One", artists: ["Artist"] }, { id: "two", title: "Two", artists: ["Artist"] }],
    votes: [
      { memberId: "a", trackId: "one", choice: "SUPER_LIKE" }, { memberId: "b", trackId: "one", choice: "LIKE" },
      { memberId: "a", trackId: "two", choice: "PASS" }, { memberId: "b", trackId: "two", choice: "LIKE" },
    ],
  };
  const result = calculateReveal(input);
  return buildShowScenes(buildMoments(result), result);
}

beforeEach(() => localStorage.clear());
describe("Reveal playback contract", () => {
  it("builds repeatable scene and beat IDs from the existing moments", () => {
    const a = fixture(), b = fixture();
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(1);
    expect(new Set(a.map(scene => scene.id)).size).toBe(a.length);
    expect(a.every(scene => scene.beats[0].kind === "motion" && scene.beats.some(beat => beat.id === "answer"))).toBe(true);
    expect(a.filter(scene => scene.kind === "ranking").every(scene => {
      const payload = scene.payload;
      return payload.kind === "ranking" && payload.tracks.every(track => track.strengthenedRank === payload.rank);
    })).toBe(true);
  });
  it("omits a scene with a missing result reference instead of rendering a false answer", () => {
    const input: RevealInput = { seasonId: "s", seasonName: "Synthetic", members: [{ id: "m", nickname: "M" }],
      tracks: [{ id: "t", title: "T", artists: [] }], votes: [] };
    const result = calculateReveal(input);
    const invalid = { id: "bad", kind: "ranking" as const, tracks: [{ ...result.tracks[0], id: "missing" }] };
    expect(buildShowScenes([invalid], result)).toEqual([]);
  });
  it("automates only motion, and a manual advance during motion finishes it", () => {
    const scenes = fixture(), initial = firstPlayback(scenes)!;
    const interrupted = reducePlayback(scenes, initial, { type: "advance" });
    expect(interrupted.beatId).toBe("entrance");
    expect(interrupted.motionDone).toBe(true);
    expect(reducePlayback(scenes, interrupted, { type: "motion_done" })).toEqual(interrupted);
    const question = reducePlayback(scenes, initial, { type: "motion_done" });
    expect(question.beatId).toBe("question");
    expect(reducePlayback(scenes, question, { type: "motion_done" })).toEqual(question);
  });
  it("pauses, goes backward, replays, skips and jumps without leaking a held answer", () => {
    const scenes = fixture();
    const question = reducePlayback(scenes, firstPlayback(scenes)!, { type: "motion_done" });
    const paused = reducePlayback(scenes, question, { type: "toggle_pause" });
    expect(reducePlayback(scenes, paused, { type: "advance" })).toEqual(paused);
    const resumed = reducePlayback(scenes, paused, { type: "toggle_pause" });
    const answer = reducePlayback(scenes, resumed, { type: "advance" });
    expect(currentBeat(scenes, answer)?.beat?.kind).toBe("answer");
    expect(reducePlayback(scenes, question, { type: "reveal_answer" }).beatId).toBe("answer");
    expect(reducePlayback(scenes, answer, { type: "back" }).beatId).toBe("question");
    expect(reducePlayback(scenes, answer, { type: "replay" }).beatId).toBe("entrance");
    expect(reducePlayback(scenes, answer, { type: "skip" }).sceneId).toBe(scenes[1].id);
    const jumped = reducePlayback(scenes, answer, { type: "jump", chapterId: scenes.at(-1)!.chapterId });
    expect(jumped.sceneId).toBe(scenes.find(scene => scene.chapterId === scenes.at(-1)!.chapterId)?.id);
  });
  it("restores only a valid scene and beat and holds playback after refresh", () => {
    const scenes = fixture();
    localStorage.setItem("valid", JSON.stringify({ sceneId: scenes[0].id, beatId: "answer", paused: false, motionDone: false }));
    expect(readPlayback("valid", scenes)).toMatchObject({ sceneId: scenes[0].id, beatId: "answer", paused: true });
    localStorage.setItem("invalid", JSON.stringify({ sceneId: scenes[0].id, beatId: "missing", paused: false }));
    expect(readPlayback("invalid", scenes)).toBeNull();
  });
});
