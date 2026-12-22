import { useEffect, useMemo, useRef, useState } from "react";
import type { RevealResult } from "./domain/reveal";
import { buildWrapped, choiceOf, personalities, rankOf, type RankMethod, type WrappedCard } from "./domain/wrapped";
import { dimensions, renderWrapped, type Format } from "./wrapped-render";
import { WrappedVideo } from "./WrappedVideo";
import { zipFiles } from "./zip-files";

const saveBlob = (blob: Blob, name: string) => { const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
const png = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error("PNG export failed")), "image/png"));
export function WrappedGallery({ result, accountId, onClose }: { result: RevealResult; accountId: string; onClose: () => void }) {
  const preferenceKey = `hardstyle.wrapped.preferences.${accountId}.${result.seasonId}`;
  const saved = useRef<{ theme?: WrappedCard["accent"] | "original"; headlines?: Record<string, string>; nameOn?: boolean; personality?: number; exampleId?: string } | null>(null);
  if (!saved.current) { try { saved.current = JSON.parse(localStorage.getItem(preferenceKey) ?? "{}"); } catch { saved.current = {}; } }
  const [method, setMethod] = useState<RankMethod>("strengthened");
  const [format, setFormat] = useState<Format>("story");
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState(0);
  const [nameOn, setNameOn] = useState(saved.current?.nameOn ?? false);
  const [theme, setTheme] = useState<WrappedCard["accent"] | "original">(saved.current?.theme ?? "original");
  const [headlines, setHeadlines] = useState<Record<string, string>>(saved.current?.headlines ?? {});
  const [personality, setPersonality] = useState(saved.current?.personality ?? 0);
  const [exampleId, setExampleId] = useState(saved.current?.exampleId ?? "");
  const [showUnpopular, setShowUnpopular] = useState(false);
  const [selectedKinds, setSelectedKinds] = useState<Set<string>>(() => new Set(["hero", "lineup", "year", "room", "wildcard", "soulmate", "personality"]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const nativeShare = Boolean(navigator.canShare?.({ files: [new File([""], "wrapped.png", { type: "image/png" })] }));
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(document.activeElement as HTMLElement);
  const cards = useMemo(() => buildWrapped(result, accountId, method), [result, accountId, method]);
  const visible = cards.filter(c => c.kind !== "unpopular" || showUnpopular);
  const base = visible[Math.min(index, visible.length - 1)];
  const eligiblePersonalities = useMemo(() => personalities(result, accountId, method), [result, accountId, method]);
  const tied = useMemo(() => { const examples = base.kind === "wildcard" ? result.tracks.filter(t => choiceOf(t, accountId) === "SUPER_LIKE").sort((a, b) => rankOf(b, method) - rankOf(a, method)) : base.kind === "unpopular" ? result.tracks.filter(t => choiceOf(t, accountId) === "PASS").sort((a, b) => rankOf(a, method) - rankOf(b, method)) : []; return examples.filter(t => rankOf(t, method) === rankOf(examples[0], method)); }, [base.kind, result, accountId, method]);
  const chosen = tied.find(t => t.id === exampleId) ?? tied[0];
  const active: WrappedCard = useMemo(() => { const card: WrappedCard = { ...base, accent: theme === "original" ? base.accent : theme, ...(base.kind === "personality" && eligiblePersonalities[personality] ? { title: eligiblePersonalities[personality].title.toUpperCase(), headline: eligiblePersonalities[personality].headline, lines: [eligiblePersonalities[personality].evidence] } : {}), ...(chosen ? { headline: chosen.title, lines: base.kind === "wildcard" ? [chosen.artists.join(", "), `THE GROUP PUT IT AT #${rankOf(chosen, method)}`] : [chosen.artists.join(", "), `I PASSED ON OUR #${rankOf(chosen, method)}`] } : {}) }; if (card.kind === "hero" || card.kind === "personality") card.headline = headlines[card.kind] ?? card.headline; return card; }, [base, theme, eligiblePersonalities, personality, chosen, method, headlines]);
  const nickname = nameOn ? result.members.find(m => m.id === accountId)?.nickname ?? "" : "";
  const pages = active.kind === "year" ? Math.max(1, Math.ceil((active.lines.length - 1) / 2)) : 1;
  useEffect(() => { const origin = returnFocus.current; const overflow = document.body.style.overflow; document.body.style.overflow = "hidden"; close.current?.focus(); return () => { document.body.style.overflow = overflow; origin?.focus(); }; }, []);
  useEffect(() => { try { localStorage.setItem(preferenceKey, JSON.stringify({ theme, headlines, nameOn, personality, exampleId })); } catch { /* Storage is optional. */ } }, [preferenceKey, theme, headlines, nameOn, personality, exampleId]);
  useEffect(() => {
    if (!canvas.current || !active.available) return;
    let done = false;
    document.fonts.ready.then(() => { if (!done && canvas.current) renderWrapped(canvas.current, active, format, nickname, page, method); });
    return () => { done = true; };
  }, [active, format, nickname, page, method]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "Tab") { const focusable = [...dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), summary, a[href]') ?? []]; if (!focusable.length) return; const first = focusable[0], last = focusable.at(-1)!; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; if (e.key === "ArrowRight") setIndex(i => Math.min(i + 1, visible.length - 1)); if (e.key === "ArrowLeft") setIndex(i => Math.max(0, i - 1)); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [onClose, visible.length]);
  const filename = `hardstyle-2026-${active.kind}-${format}.png`;
  const exportPng = async (share: boolean) => { if (!canvas.current || !active.available || busy) return; setBusy(true); setError(""); try { const blob = await png(canvas.current); if (share && navigator.canShare?.({ files: [new File([blob], filename, { type: "image/png" })] })) await navigator.share({ files: [new File([blob], filename, { type: "image/png" })] }); else saveBlob(blob, filename); } catch (e) { if (e instanceof Error && e.name !== "AbortError") setError("Could not export this image. Please try again."); } finally { setBusy(false); } };
  const decorate = (card: WrappedCard): WrappedCard => {
    const resultCard = { ...card, accent: theme === "original" ? card.accent : theme, headline: (card.kind === "hero" || card.kind === "personality") ? headlines[card.kind] ?? card.headline : card.headline };
    if (card.kind === "personality" && eligiblePersonalities[personality]) { const p = eligiblePersonalities[personality]; resultCard.title = p.title.toUpperCase(); resultCard.lines = [p.evidence]; resultCard.headline = headlines.personality ?? p.headline; }
    const track = result.tracks.find(t => t.id === exampleId);
    if (track && card.kind === "wildcard" && choiceOf(track, accountId) === "SUPER_LIKE" && rankOf(track, method) === Math.max(...result.tracks.filter(t => choiceOf(t, accountId) === "SUPER_LIKE").map(t => rankOf(t, method)))) { resultCard.headline = track.title; resultCard.lines = [track.artists.join(", "), `THE GROUP PUT IT AT #${rankOf(track, method)}`]; }
    if (track && card.kind === "unpopular" && choiceOf(track, accountId) === "PASS" && rankOf(track, method) === Math.min(...result.tracks.filter(t => choiceOf(t, accountId) === "PASS").map(t => rankOf(t, method)))) { resultCard.headline = track.title; resultCard.lines = [track.artists.join(", "), `I PASSED ON OUR #${rankOf(track, method)}`]; }
    return resultCard;
  };
  const exportZip = async () => { if (busy) return; setBusy(true); setError(""); try { await document.fonts.ready; const files: { name: string; blob: Blob }[] = []; for (const card of visible.filter(c => c.available && selectedKinds.has(c.kind))) { const pageCount = card.kind === "year" ? Math.max(1, Math.ceil((card.lines.length - 1) / 2)) : 1; for (let p = 0; p < pageCount; p++) { const exportCanvas = document.createElement("canvas"); renderWrapped(exportCanvas, decorate(card), format, nickname, p, method); files.push({ name: `hardstyle-2026-${card.kind}${p ? `-${p + 1}` : ""}-${format}.png`, blob: await png(exportCanvas) }); } } if (!files.length) throw new Error("Choose at least one available card."); saveBlob(await zipFiles(files), `hardstyle-2026-wrapped-${format}.zip`); } catch { setError("Could not build the ZIP. Choose an available card and try again."); } finally { setBusy(false); } };
  let touchX = 0;
  return <div ref={dialog} className="wrapped-overlay" role="dialog" aria-modal="true" aria-label="Share My Wrapped" onTouchStart={e => { touchX = e.touches[0].clientX; }} onTouchEnd={e => { const delta = e.changedTouches[0].clientX - touchX; if (Math.abs(delta) > 60) setIndex(i => Math.max(0, Math.min(visible.length - 1, i + (delta < 0 ? 1 : -1)))); }}>
    <div className="wrapped-head"><div><span className="eyebrow">HARDSTYLE / 2026</span><h2>Share My Wrapped</h2></div><button ref={close} onClick={onClose} aria-label="Close Wrapped gallery">✕</button></div>
    <div className="wrapped-body"><div className="wrapped-preview">{active.available ? <canvas ref={canvas} width={dimensions(format).width} height={dimensions(format).height} aria-label={`${active.title} preview`} /> : <div className="wrapped-unavailable"><h3>{active.title}</h3><p>{active.reason}</p></div>}</div>
      <div className="wrapped-panel"><div className="wrapped-card-step"><p className="wrapped-position" aria-live="polite">Card {index + 1} of {visible.length} · {active.title}</p><p>Swipe the preview or use the arrows to explore your cards.</p></div>
        <div className="wrapped-buttons wrapped-nav"><button disabled={index === 0} onClick={() => { setIndex(index - 1); setPage(0); }}>← Back</button><button disabled={index === visible.length - 1} onClick={() => { setIndex(index + 1); setPage(0); }}>Next card →</button></div>
        {pages > 1 && <div className="wrapped-buttons wrapped-page-nav"><button disabled={page === 0} onClick={() => setPage(page - 1)}>←</button><span>Page {page + 1} of {pages}</span><button disabled={page === pages - 1} onClick={() => setPage(page + 1)}>→</button></div>}
        <fieldset className="wrapped-choice"><legend>Where will you share it?</legend><label><input type="radio" name="wrapped-format" value="story" checked={format === "story"} onChange={() => setFormat("story")} /><span><strong>Story</strong><small>Full-screen on Instagram or WhatsApp</small></span></label><label><input type="radio" name="wrapped-format" value="feed" checked={format === "feed"} onChange={() => setFormat("feed")} /><span><strong>Post</strong><small>Portrait image for your feed</small></span></label></fieldset>
        {active.kind === "unpopular" && <p className="wrapped-privacy-note">This card shows a track you passed on. Share it only if you want to.</p>}
        <div className="wrapped-buttons wrapped-main-actions">{nativeShare && <button disabled={!active.available || busy} onClick={() => exportPng(true)}>Share this card ↗</button>}<button disabled={!active.available || busy} onClick={() => exportPng(false)}>Save this card</button></div>{!nativeShare && <p className="wrapped-share-help">Save the image, then post it from your photos or downloads.</p>}{error && <p role="alert">{error}</p>}
        <details className="wrapped-customize"><summary>Make it yours <span>Color, name and more</span></summary><div className="wrapped-customize-inner">
          <fieldset className="wrapped-color-options"><legend>Choose a color</legend>{([["original", "Stage colors"], ["lime", "Lime"], ["ember", "Coral"], ["blue", "Blue"], ["violet", "Purple"]] as const).map(([value, label]) => <button key={value} type="button" className={`wrapped-color wrapped-color-${value}`} aria-pressed={theme === value} onClick={() => setTheme(value)}><span aria-hidden="true" />{label}</button>)}</fieldset>
          <label className="wrapped-switch"><input type="checkbox" checked={nameOn} onChange={e => setNameOn(e.target.checked)} /><span>Put my nickname on the card</span></label>
          {(active.kind === "hero" || active.kind === "personality") && <label>Card headline <input value={active.headline} maxLength={active.kind === "hero" ? 32 : 70} onChange={e => setHeadlines(previous => ({ ...previous, [active.kind]: e.target.value }))} /><small>This is the big text on your card.</small></label>}
          {eligiblePersonalities.length > 1 && active.kind === "personality" && <label>Pick your personality <select value={personality} onChange={e => setPersonality(Number(e.target.value))}>{eligiblePersonalities.map((p, i) => <option key={p.title} value={i}>{p.title}</option>)}</select></label>}
          {tied.length > 1 && <label>Pick the featured song <select value={chosen?.id} onChange={e => setExampleId(e.target.value)}>{tied.map(t => <option key={t.id} value={t.id}>{t.title} · #{rankOf(t, method)}</option>)}</select><small>These songs share the same rank.</small></label>}
          <label>Ranking version <select value={method} onChange={e => setMethod(e.target.value as RankMethod)}><option value="strengthened">Strengthened</option><option value="dry">Dry</option></select><small>The song positions may change when you switch rankings. Me vs. the Room always uses the Strengthened Top 100.</small></label>
          <label className="wrapped-switch"><input type="checkbox" checked={showUnpopular} onChange={e => setShowUnpopular(e.target.checked)} /><span>Show my Unpopular Opinion card</span></label>
        </div></details>
        <details className="wrapped-collection"><summary>Save several cards <span>Pick the ones you want</span></summary><div className="wrapped-collection-inner">{visible.map(c => <label key={c.kind}><input type="checkbox" checked={selectedKinds.has(c.kind)} disabled={!c.available} onChange={() => setSelectedKinds(previous => { const next = new Set(previous); if (next.has(c.kind)) next.delete(c.kind); else next.add(c.kind); return next; })} />{c.title}{!c.available ? ` · ${c.reason}` : ""}</label>)}<button disabled={busy} onClick={exportZip}>Download selected cards</button><small>Downloads one ZIP file with your images.</small></div></details>
        <WrappedVideo cards={visible.filter(c => c.kind === "hero" || selectedKinds.has(c.kind)).map(decorate)} nickname={nickname} method={method} />
      </div></div>
  </div>;
}
