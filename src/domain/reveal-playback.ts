import type { RevealMoment } from "./reveal-moments";
import type { RankedTrack, RevealMember, RevealResult } from "./reveal";

export type ChapterId = "opening" | "numbers" | "group" | "artists" | "countdown" | "finale";
export type ShowBeat = { id: string; kind: "motion"; durationMs: number } |
  { id: string; kind: "question" | "clue" | "guess" | "answer" | "page"; page?: number };
export type ScenePayload =
  | { kind: "ranking"; rank: number; score: number; tracks: RankedTrack[] }
  | { kind: "statistic"; track: RankedTrack; liked: number; rated: number; eligible: number }
  | { kind: "guess_dj"; clues: RankedTrack[]; answers: RevealMember[] }
  | { kind: "story"; tracks: RankedTrack[]; members: RevealMember[]; sourceIds: string[] };
export type ShowScene = RevealMoment & { chapterId: ChapterId; beats: ShowBeat[]; payload: ScenePayload };
export type Playback = { sceneId: string; beatId: string; paused: boolean; motionDone: boolean };
export type PlaybackAction = { type: "advance" | "back" | "replay" | "skip" | "reveal_answer" | "toggle_pause" | "motion_done" } |
  { type: "jump"; chapterId: ChapterId };

const PAGE_SIZE = 3;
const CARD_SIZE = 4;
function chapter(moment: RevealMoment): ChapterId {
  if (moment.kind === "ranking") return moment.tracks[0].strengthenedRank === 1 ? "finale" : "countdown";
  const kind = moment.kind === "insight" ? moment.story.kind : moment.stories[0]?.kind;
  if (kind === "artist_affinity") return "artists";
  if (kind === "no_stars_all" || kind === "divisive" || kind === "close_margin") return "numbers";
  return "group";
}
function pages(moment: RevealMoment, result: RevealResult): number {
  if (moment.kind === "ranking") return Math.ceil(moment.tracks.length / CARD_SIZE);
  if (moment.kind === "quiz_bundle" || moment.kind === "theme_bundle") return Math.ceil(moment.stories.length / PAGE_SIZE);
  if (moment.story.kind === "divisive") return Math.ceil(result.divisive.tracks.filter(track => moment.story.trackIds.includes(track.id)).length / CARD_SIZE);
  return 1;
}
/** Presentation metadata over the established RevealMoment model. No scoring or eligibility changes. */
export function buildShowScenes(moments: RevealMoment[], result: RevealResult): ShowScene[] {
  const trackById = new Map(result.tracks.map(track => [track.id, track]));
  const memberById = new Map(result.members.map(member => [member.id, member]));
  let countdownStarted = false;
  let finaleStarted = false;
  return moments.flatMap(moment => {
    const stories = moment.kind === "insight" ? [moment.story] : moment.kind === "ranking" ? [] : moment.stories;
    if (moment.kind === "ranking" && (!moment.tracks.length || moment.tracks.some(track => !trackById.has(track.id)))) return [];
    if (stories.some(story => story.trackIds.some(id => !trackById.has(id)) || story.memberIds.some(id => !memberById.has(id)))) return [];
    if (moment.kind === "quiz_bundle" && (!moment.stories.length || !memberById.has(moment.memberId) || moment.clueTrackIds.some(id => !trackById.has(id)))) return [];
    if (moment.kind === "theme_bundle" && (!moment.stories.length || moment.clueTrackIds.some(id => !trackById.has(id)))) return [];
    let payload: ScenePayload;
    if (moment.kind === "ranking") payload = { kind: "ranking", rank: moment.tracks[0].strengthenedRank,
      score: moment.tracks[0].strengthened, tracks: moment.tracks };
    else if (moment.kind === "insight" && moment.story.kind === "no_stars_all" && moment.story.trackIds.length === 1) {
      const track = trackById.get(moment.story.trackIds[0]);
      if (!track) return [];
      payload = { kind: "statistic", track, liked: track.like, rated: track.rated, eligible: result.members.length };
    } else if (moment.kind === "insight" && moment.story.kind === "identity_three") {
      const clues = moment.story.trackIds.map(id => trackById.get(id));
      const answers = moment.story.memberIds.map(id => memberById.get(id));
      if (clues.length !== 3 || clues.some(track => !track) || !answers.length || answers.some(member => !member)) return [];
      payload = { kind: "guess_dj", clues: clues as RankedTrack[], answers: answers as RevealMember[] };
    } else payload = { kind: "story", tracks: [...new Set(stories.flatMap(story => story.trackIds))].map(id => trackById.get(id)!),
      members: [...new Set(stories.flatMap(story => story.memberIds))].map(id => memberById.get(id)!), sourceIds: stories.map(story => story.id) };
    const beats: ShowBeat[] = [
      { id: "entrance", kind: "motion", durationMs: 450 },
      { id: "question", kind: "question" },
    ];
    if (moment.kind === "insight" && moment.story.kind === "identity_three") {
      beats.push({ id: "clue:2", kind: "clue" }, { id: "clue:3", kind: "clue" }, { id: "guess", kind: "guess" });
    } else if (moment.kind === "insight" && moment.story.kind === "star_performer" && moment.story.memberIds.length === 1 &&
      result.tracks.some(track => track.id !== moment.story.trackIds[0] && track.voters.SUPER_LIKE.some(member => member.id === moment.story.memberIds[0]))) {
      beats.push({ id: "clue", kind: "clue" });
    } else if (moment.kind === "insight" && moment.story.clue) beats.push({ id: "clue", kind: "clue" });
    beats.push({ id: "answer", kind: "answer", page: 0 });
    for (let page = 1; page < pages(moment, result); page++) beats.push({ id: `page:${page}`, kind: "page", page });
    if (moment.kind === "ranking") {
      countdownStarted = true;
      if (moment.tracks[0].strengthenedRank === 1) finaleStarted = true;
    }
    const chapterId = finaleStarted ? "finale" : countdownStarted ? "countdown" : chapter(moment);
    return [{ ...moment, chapterId, beats, payload }];
  });
}
export function firstPlayback(scenes: ShowScene[]): Playback | null {
  return scenes[0] ? { sceneId: scenes[0].id, beatId: scenes[0].beats[0].id, paused: false, motionDone: false } : null;
}
export function currentBeat(scenes: ShowScene[], state: Playback) {
  const scene = scenes.find(item => item.id === state.sceneId);
  return scene ? { scene, beat: scene.beats.find(item => item.id === state.beatId) } : null;
}
export function reducePlayback(scenes: ShowScene[], state: Playback, action: PlaybackAction): Playback {
  const index = scenes.findIndex(item => item.id === state.sceneId);
  if (index < 0) return firstPlayback(scenes) ?? state;
  const scene = scenes[index];
  const beatIndex = scene.beats.findIndex(beat => beat.id === state.beatId);
  if (beatIndex < 0) return { ...state, beatId: scene.beats[0].id, motionDone: false };
  if (action.type === "toggle_pause") return { ...state, paused: !state.paused };
  if (action.type === "motion_done") return state.paused || scene.beats[beatIndex].kind !== "motion" || state.motionDone ? state : { ...state, beatId: scene.beats[beatIndex + 1].id, motionDone: false };
  if (action.type === "jump") {
    const target = scenes.find(item => item.chapterId === action.chapterId);
    return target ? { sceneId: target.id, beatId: target.beats[0].id, paused: state.paused, motionDone: false } : state;
  }
  if (action.type === "reveal_answer") return { ...state, beatId: "answer", motionDone: true };
  if (action.type === "replay") return { ...state, beatId: scene.beats[0].id, motionDone: false };
  if (action.type === "skip") return scenes[index + 1] ? { sceneId: scenes[index + 1].id, beatId: scenes[index + 1].beats[0].id, paused: state.paused, motionDone: false } : state;
  if (action.type === "back") {
    if (beatIndex > 0) return { ...state, beatId: scene.beats[beatIndex - 1].id, motionDone: false };
    const previous = scenes[index - 1];
    return previous ? { sceneId: previous.id, beatId: previous.beats.at(-1)!.id, paused: state.paused, motionDone: true } : state;
  }
  if (state.paused) return state;
  if (scene.beats[beatIndex].kind === "motion" && !state.motionDone) return { ...state, motionDone: true };
  if (beatIndex < scene.beats.length - 1) return { ...state, beatId: scene.beats[beatIndex + 1].id, motionDone: false };
  const next = scenes[index + 1];
  return next ? { sceneId: next.id, beatId: next.beats[0].id, paused: false, motionDone: false } : state;
}
export function readPlayback(key: string, scenes: ShowScene[]): Playback | null {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null") as Playback;
    if (stored && typeof stored.sceneId === "string" && typeof stored.beatId === "string" && typeof stored.paused === "boolean" &&
      currentBeat(scenes, stored)?.beat) return { ...stored, paused: true, motionDone: true };
  } catch { /* Inaccessible storage leaves a fresh show. */ }
  return null;
}
