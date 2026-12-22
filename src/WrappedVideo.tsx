import { useEffect, useRef, useState } from "react";
import type { WrappedCard } from "./domain/wrapped";
import { renderWrapped } from "./wrapped-render";

type Scene = { title: string; card: WrappedCard; duration: number };
export function videoScenes(cards: WrappedCard[], nickname: string): Scene[] {
  const find = (kind: WrappedCard["kind"]) => cards.find(c => c.kind === kind && c.available);
  const hero = find("hero"); if (!hero) return [];
  const intro: WrappedCard = { ...hero, title: "INTRO", kicker: "THE YEAR THAT HIT DIFFERENT", headline: nickname ? `${nickname.toLocaleUpperCase()}'S YEAR` : "MY HARDSTYLE YEAR", lines: [], kind: "hero" };
  const sequence = [{ title: "Season", card: intro, weight: 3 }, { title: "My numbers", card: find("year"), weight: 3 }, { title: "My lineup", card: find("lineup"), weight: 4 }, { title: "My personality", card: find("personality"), weight: 3 }, { title: "Me vs. the Room", card: find("room"), weight: 3 }].filter((s): s is { title: string; card: WrappedCard; weight: number } => Boolean(s.card));
  const totalWeight = sequence.reduce((n, s) => n + s.weight, 0);
  return [...sequence.map(s => ({ title: s.title, card: s.card, duration: 16 * s.weight / totalWeight })), { title: "Final poster", card: hero, duration: 4 }];
}
export function WrappedVideo({ cards, nickname, method }: { cards: WrappedCard[]; nickname: string; method: string }) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState("");
  const [url, setUrl] = useState("");
  const [videoType, setVideoType] = useState("video/webm");
  const canvas = useRef<HTMLCanvasElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  const scenes = videoScenes(cards, nickname);
  useEffect(() => () => { cancel.current?.(); if (url) URL.revokeObjectURL(url); }, [url]);
  async function run(record: boolean) {
    if (!canvas.current || playing) return;
    await document.fonts.ready;
    const c = canvas.current, context = c.getContext("2d"); if (!context) return;
    c.width = 1080; c.height = 1920;
    const prerendered = scenes.map(s => { const offscreen = document.createElement("canvas"); renderWrapped(offscreen, s.card, "story", nickname, 0, method); return offscreen; });
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const type = typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported("video/mp4") ? "video/mp4" : "video/webm";
    if (record && (typeof MediaRecorder === "undefined" || !c.captureStream || !MediaRecorder.isTypeSupported(type))) { setStatus("Video export is unavailable in this browser. PNG cards remain available."); return; }
    let recorder: MediaRecorder | undefined; let chunks: Blob[] = []; let cancelled = false;
    if (record) { recorder = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 5_000_000 }); recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); }; recorder.onstop = () => { if (!cancelled && chunks.length) { const next = URL.createObjectURL(new Blob(chunks, { type })); setUrl(next); setVideoType(type); setStatus(`Video ready · 20 seconds · 1080 × 1920 · ${type === "video/mp4" ? "MP4" : "WebM"}`); } chunks = []; }; recorder.start(); }
    setPlaying(true); setStatus(record ? "Exporting 20-second recap…" : "Previewing recap…");
    let frame = 0, stopped = false; const start = performance.now();
    const finish = () => { stopped = true; cancelAnimationFrame(frame); if (recorder?.state === "recording") recorder.stop(); setPlaying(false); cancel.current = null; };
    cancel.current = () => { cancelled = true; finish(); };
    const draw = (now: number) => {
      if (stopped) return;
      const elapsed = Math.min(20, (now - start) / 1000);
      let sceneIndex = 0, at = elapsed;
      while (sceneIndex < scenes.length - 1 && at >= scenes[sceneIndex].duration) { at -= scenes[sceneIndex].duration; sceneIndex++; }
      const scene = scenes[sceneIndex];
      context.clearRect(0, 0, 1080, 1920);
      context.drawImage(prerendered[sceneIndex], 0, 0);
      if (!reduced) { const fade = Math.min(1, at / .45); context.fillStyle = `rgba(17,17,20,${Math.max(0, 1 - fade)})`; context.fillRect(0, 0, 1080, 1920); const beam = (elapsed * 120) % 1500; const glow = context.createLinearGradient(beam - 300, 0, beam + 300, 0); glow.addColorStop(0, "#d5ff4100"); glow.addColorStop(.5, "#d5ff410e"); glow.addColorStop(1, "#d5ff4100"); context.fillStyle = glow; context.fillRect(0, 0, 1080, 1920); }
      setStatus(record ? `Exporting ${Math.floor(elapsed)} / 20 seconds · ${scene.title}` : `Preview · ${scene.title} · ${Math.floor(elapsed)} / 20 seconds`);
      if (elapsed >= 20) finish(); else frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  }
  const download = () => { if (!url) return; const a = document.createElement("a"); a.href = url; a.download = `hardstyle-2026-recap.${videoType.includes("mp4") ? "mp4" : "webm"}`; a.click(); };
  const share = async () => { if (!url) return; try { const blob = await (await fetch(url)).blob(); const ext = blob.type.includes("mp4") ? "mp4" : "webm"; const file = new File([blob], `hardstyle-2026-recap.${ext}`, { type: blob.type }); if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }); else download(); } catch (e) { if (!(e instanceof Error && e.name === "AbortError")) setStatus("Sharing failed. Save the video instead."); } };
  return <div className="wrapped-video"><button onClick={() => setOpen(!open)}>{open ? "Close video" : "Animated Wrapped ↗"}</button>{open && <div><p>20-second silent recap. The final hero stays on screen for four seconds. No music is included.</p><canvas ref={canvas} width="1080" height="1920" aria-label="Animated Wrapped preview" /><div className="wrapped-buttons"><button disabled={playing} onClick={() => void run(false).catch(() => setStatus("Video preview failed."))}>Preview / replay</button><button disabled={playing} onClick={() => void run(true).catch(() => setStatus("Video export failed. PNG cards remain available."))}>Export video</button><button disabled={!playing} onClick={() => { cancel.current?.(); setStatus("Video cancelled."); }}>Cancel</button>{url && <><button onClick={download}>Save video</button><button onClick={() => void share()}>Share video</button></>}</div><p role="status">{status}</p>{url && <video controls playsInline src={url} aria-label="Exported Wrapped video" />}</div>}</div>;
}
