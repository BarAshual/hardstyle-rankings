import { useEffect, useMemo, useState } from "react";
import type { RevealResult } from "./domain/reveal";
import { orderedTrackList, personalPlaylist, playlistNames, spotifyTrackId, trackListText, type PlaylistKind } from "./domain/soundtrack";
import { rankOf, type RankMethod } from "./domain/wrapped";

const kinds: PlaylistKind[] = ["absolute", "year", "top100", "hidden", "against"];
const descriptions: Record<PlaylistKind, string> = {
  absolute: "The songs you gave a Super Like.",
  year: "Every song you liked or gave a Super Like.",
  top100: "Your favorites that made the group Top 100.",
  hidden: "Songs you loved outside the group Top 100.",
  against: "Songs you loved that most listeners passed on.",
};
export function PersonalSoundtrack({ result, accountId }: { result: RevealResult; accountId: string }) {
  const [kind, setKind] = useState<PlaylistKind>("absolute");
  const [method, setMethod] = useState<RankMethod>("strengthened");
  const [countdown, setCountdown] = useState(true);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const tracks = useMemo(() => personalPlaylist(result, accountId, method, kind), [result, accountId, method, kind]);
  const selected = orderedTrackList(tracks, method, countdown, excluded);
  const missing = selected.filter(t => !spotifyTrackId(t.spotify_url));
  const displayName = name.trim() || `${result.members.find(m => m.id === accountId)?.nickname ?? "My"} | ${playlistNames[kind]} 2026`;
  const download = () => { const blob = new Blob([trackListText(selected, method, countdown)], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `hardstyle-2026-${kind}-track-list.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  const copy = async () => { try { await navigator.clipboard.writeText(trackListText(selected, method, countdown)); setCopyError(""); setCopied(true); } catch { setCopied(false); setCopyError("Could not copy the list. Try saving it instead."); } };
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 2500); return () => clearTimeout(timer); }, [copied]);
  useEffect(() => { setCopied(false); setCopyError(""); }, [kind, method, countdown, excluded]);
  return <section className="personal-soundtrack"><h3>Your Soundtrack</h3><p>Turn the songs you loved into a playlist. Start with a mix that feels like you.</p>
    <fieldset className="playlist-picker"><legend>Pick your mix</legend>{kinds.map(k => <label key={k} className={kind === k ? "is-picked" : ""}><input type="radio" name="personal-playlist-kind" value={k} checked={kind === k} onChange={() => { setKind(k); setExcluded(new Set()); setName(""); }} /><span><strong>{playlistNames[k]}</strong><small>{descriptions[k]}</small></span></label>)}</fieldset>
    <p className="soundtrack-summary"><strong>{selected.length} songs in your mix</strong>{missing.length > 0 ? ` · ${missing.length} can't be added to Spotify yet` : ""}</p>
    <details className="soundtrack-tune"><summary>Fine-tune your playlist <span>Order, name and ranking</span></summary><div className="soundtrack-tune-inner">
      <label>Song order <select value={countdown ? "countdown" : "best"} onChange={e => setCountdown(e.target.value === "countdown")}><option value="countdown">Countdown · favorites last</option><option value="best">Favorites first</option></select></label>
      <label>Ranking version <select value={method} onChange={e => setMethod(e.target.value as RankMethod)}><option value="strengthened">Strengthened</option><option value="dry">Dry</option></select></label>
      <label>Playlist name <input value={name} onChange={e => setName(e.target.value)} placeholder={displayName} maxLength={100} /></label>
      <small>Songs follow the group's ranking. Songs tied at the same rank keep a consistent order.</small>
    </div></details>
    <details className="soundtrack-review"><summary>Review the songs <span>Remove any you don't want</span></summary><ol className="soundtrack-tracks">{orderedTrackList(tracks, method, countdown).map(t => <li key={t.id}><label><input type="checkbox" checked={!excluded.has(t.id)} onChange={() => setExcluded(previous => { const next = new Set(previous); if (next.has(t.id)) next.delete(t.id); else next.add(t.id); return next; })} />{t.artwork_url && <img src={t.artwork_url} alt="" loading="lazy" />}<span>#{rankOf(t, method)} · {t.title} — {t.artists.join(", ")}</span></label>{t.spotify_url && <a href={t.spotify_url} target="_blank" rel="noreferrer">Open song ↗</a>}{!spotifyTrackId(t.spotify_url) && <small>Unavailable on Spotify</small>}</li>)}</ol></details>
    <div className="soundtrack-actions"><button disabled={selected.length === 0} onClick={download}>Save my song list</button><button className={`soundtrack-copy${copied ? " is-copied" : ""}`} disabled={selected.length === 0} onClick={copy} aria-label={copied ? "Text copied" : "Copy text"}><span className="soundtrack-copy-icon" aria-hidden="true">{copied ? "✓" : "⧉"}</span><span>{copied ? "Copied!" : "Copy text"}</span></button></div>
    <span className="sr-only" role="status">{copied ? "Song list copied to clipboard." : copyError}</span>{copyError && <p className="soundtrack-copy-error">{copyError}</p>}
  </section>;
}
