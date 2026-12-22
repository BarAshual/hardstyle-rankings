import { useEffect, useRef, useState } from "react";
import { useAuth } from "./auth";
import type { RevealResult } from "./domain/reveal";
import { friendNames, friendTracks, sharedArtists, type FriendKind } from "./domain/friend-sound";
import { rankOf, type RankMethod, type WrappedCard } from "./domain/wrapped";
import { trackListText } from "./domain/soundtrack";
import { renderWrapped } from "./wrapped-render";

export function FriendSound({ result, accountId }: { result: RevealResult; accountId: string }) {
  const { api } = useAuth();
  const friends = result.members.filter(m => m.id !== accountId);
  const [friendId, setFriendId] = useState(friends[0]?.id ?? "");
  const [kind, setKind] = useState<FriendKind>("our");
  const [method, setMethod] = useState<RankMethod>("strengthened");
  const [consents, setConsents] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mine = consents.includes(accountId), theirs = consents.includes(friendId), mutual = mine && theirs;
  const tracks = friendTracks(result, accountId, friendId, method, kind);
  const all = friendTracks(result, accountId, friendId, method, "our");
  const double = friendTracks(result, accountId, friendId, method, "double");
  const artists = sharedArtists(all);
  const pair = result.pairs.find(p => [p.first.id, p.second.id].includes(accountId) && [p.first.id, p.second.id].includes(friendId));
  const friend = friends.find(m => m.id === friendId);
  const refresh = async () => { if (!api.friendShareConsents) return; try { setConsents(await api.friendShareConsents(result.seasonId, accountId)); } catch { setConsents([]); } };
  useEffect(() => { let active = true; if (api.friendShareConsents) api.friendShareConsents(result.seasonId, accountId).then(ids => { if (active) setConsents(ids); }).catch(() => { if (active) setConsents([]); }); return () => { active = false; }; }, [api, result.seasonId, accountId]);
  const changeConsent = async () => { if (!api.setFriendShareConsent || busy) return; setBusy(true); try { await api.setFriendShareConsent(result.seasonId, accountId, !mine); await refresh(); } catch { setStatus("Could not update sharing consent."); } finally { setBusy(false); } };
  const validate = async () => { if (!api.friendShareConsents) return false; const current = await api.friendShareConsents(result.seasonId, accountId); setConsents(current); return current.includes(accountId) && current.includes(friendId); };
  const card = (): WrappedCard => ({ kind: "soulmate", title: "OUR SOUND", kicker: "TWO TASTES / ONE STAGE", headline: `${all.length} SHARED LOVES`, lines: [`${double.length} Double Super Likes`, ...all.slice(0, 3).map(t => `#${rankOf(t, method)} ${t.title}`)], accent: "violet", available: true });
  const exportCard = async () => { setStatus(""); if (!(await validate()) || !canvas.current) { setStatus("Both members must allow shared exports."); return; } await document.fonts.ready; renderWrapped(canvas.current, card(), "story", "", 0, method); canvas.current.toBlob(b => { if (!b) { setStatus("Card export failed."); return; } const url = URL.createObjectURL(b); const a = document.createElement("a"); a.href = url; a.download = "hardstyle-2026-our-sound.png"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); }, "image/png"); };
  const download = async () => { setStatus(""); if (!(await validate())) { setStatus("Both members must allow shared exports."); return; } const blob = new Blob([trackListText(tracks, method, false)], { type: "text/plain;charset=utf-8" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `hardstyle-2026-${kind}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  return <section className="friend-sound"><h3>Our Sound</h3><p>See the songs you and a friend both loved.</p><div className="soundtrack-options"><label>Choose a friend <select value={friendId} onChange={e => setFriendId(e.target.value)}>{friends.map(f => <option key={f.id} value={f.id}>{f.nickname}</option>)}</select></label></div>
    {friend && <><p>{all.length} shared loves · {double.length} Double Super Likes · {pair?.displayedPercent?.toFixed(1) ?? "—"}% similarity</p><p>Shared favorite artists: {artists.slice(0, 3).map(([a, n]) => `${a} (${n})`).join(", ") || "—"}</p><ol>{all.slice(0, 5).map(t => <li key={t.id}>#{rankOf(t, method)} {t.title} — {t.artists.join(", ")}</li>)}</ol></>}
    <details className="soundtrack-tune"><summary>Change our mix <span>Playlist type and ranking</span></summary><div className="soundtrack-tune-inner"><label>Which songs? <select value={kind} onChange={e => setKind(e.target.value as FriendKind)}>{(["our", "double", "hidden"] as const).map(k => <option key={k} value={k}>{friendNames[k]}</option>)}</select></label><label>Ranking version <select value={method} onChange={e => setMethod(e.target.value as RankMethod)}><option value="strengthened">Strengthened</option><option value="dry">Dry</option></select></label></div></details>
    <label className="friend-consent"><input type="checkbox" checked={mine} disabled={!api.setFriendShareConsent || busy} onChange={changeConsent} /><span>Let me and consenting friends save our shared songs</span></label><p className="friend-consent-help">Your choice is off by default and you can turn it off again. {theirs ? `${friend?.nickname ?? "Your friend"} has also allowed it.` : `${friend?.nickname ?? "Your friend"} needs to allow it before either of you can save or share.`}</p>
    <canvas ref={canvas} width="1080" height="1920" hidden aria-hidden="true" /><div className="soundtrack-actions"><button disabled={!mutual || !tracks.length} onClick={exportCard}>Save our card</button><button disabled={!mutual || !tracks.length} onClick={download}>Save our song list</button></div>
    {status && <p role="status">{status}</p>}
  </section>;
}
