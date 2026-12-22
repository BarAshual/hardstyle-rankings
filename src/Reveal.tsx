import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "./auth";
import { Artwork } from "./Artwork";
import { calculateReveal, REVEAL_RESULT_VERSION, type Insight, type RankedTrack, type RevealInput, type RevealResult } from "./domain/reveal";
import { buildMoments } from "./domain/reveal-moments";
import { buildShowScenes, currentBeat, firstPlayback, readPlayback, reducePlayback, type Playback, type PlaybackAction, type ChapterId } from "./domain/reveal-playback";
import { WrappedGallery } from "./WrappedGallery";
import { GroupSpotify } from "./GroupSpotify";
import { PersonalSoundtrack } from "./PersonalSoundtrack";
import { FriendSound } from "./FriendSound";

type Mode = "show" | "full" | "personal";
const SHOW_VERSION = "show-v7";
function resultSignature(result: RevealResult): string {
  const contract = JSON.stringify({
    tracks: result.tracks.map(t => [t.id, t.title, t.strengthened, t.dry, t.pass, t.like, t.superLike]),
    stories: result.showInsights.map(s => [s.id, s.answer, s.evidence]),
  });
  let hash = 2166136261;
  for (let i = 0; i < contract.length; i++) hash = Math.imul(hash ^ contract.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}
function progressKey(account: string, season: string, rehearsal: boolean, signature: string) {
  return `hardstyle.show.${account}.${season}.${rehearsal ? "rehearsal" : "live"}.${REVEAL_RESULT_VERSION}.${SHOW_VERSION}.${signature}`;
}
function saveProgress(key: string, progress: Playback) {
  try {
    // Retain only presentation state. Old result/show versions cannot resume.
    const prefix = key.slice(0, key.lastIndexOf(`.${REVEAL_RESULT_VERSION}.`));
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const name = localStorage.key(i);
      if (name?.startsWith(prefix + ".") && name !== key) localStorage.removeItem(name);
    }
    localStorage.setItem(key, JSON.stringify(progress));
  } catch { /* Private mode can still run the show without persistence. */ }
}
function rehearsalData(seasonId: string): RevealInput {
  const members = Array.from({ length: 8 }, (_, i) => ({ id: `synthetic-${i}`, nickname: `Guest ${i + 1}` }));
  const tracks = Array.from({ length: 40 }, (_, i) => ({ id: `synthetic-track-${String(i).padStart(2, "0")}`, title: `Rehearsal Track ${i + 1}`, artists: [`Demo Artist ${i % 6 + 1}`] }));
  const votes: RevealInput["votes"] = [];
  for (let i = 0; i < tracks.length; i++) for (let j = 0; j < members.length; j++) {
    if ((i * 7 + j * 11) % 23 === 0) continue;
    const n = (i * 17 + j * 31 + (i % 7) * j) % 19;
    votes.push({ trackId: tracks[i].id, memberId: members[j].id,
      choice: n < 2 ? "SUPER_LIKE" : n < 10 ? "LIKE" : "PASS" });
  }
  return { seasonId, seasonName: "Synthetic rehearsal", members, tracks, votes };
}
function VoteBreakdown({ track, members }: { track: RankedTrack; members: RevealResult["members"] }) {
  const rated = new Set(Object.values(track.voters).flat().map(m => m.id));
  const missing = members.filter(m => !rated.has(m.id));
  return <div className="reveal-breakdown">
    {(["SUPER_LIKE", "LIKE", "PASS"] as const).map(choice => <p key={choice}>
      <strong>{choice === "SUPER_LIKE" ? "Super Like" : choice === "LIKE" ? "Like" : "Pass"} ({track.voters[choice].length})</strong>{" "}
      {track.voters[choice].map(m => m.nickname).join(", ") || "—"}
    </p>)}
    <p>Not rated ({missing.length}): {missing.map(m => m.nickname).join(", ") || "—"}</p>
  </div>;
}
function seasonLabel(name: string) {
  return name.match(/20\d{2}/)?.[0] ?? name;
}
function ResultArtwork({ track }: { track: RankedTrack }) {
  return <span className="reveal-list-art"><Artwork track={{ artwork_url: track.artwork_url ?? null }} /></span>;
}
function TrackIdentity({ track }: { track: RankedTrack }) {
  return <span className="result-track-name"><strong>{track.title}</strong><small>{track.artists.join(", ")}</small></span>;
}
const RESULTS_PAGE_SIZE = 10;
function superLikeList(tracks: RankedTrack[], season: string) {
  const ordered = [...tracks].sort((a, b) => a.strengthenedRank - b.strengthenedRank || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  return [`MY SUPER LIKES · ${season}`, `${ordered.length} tracks · Strengthened ranking`, "", ...ordered.map(t => `#${t.strengthenedRank}  ${t.title} — ${t.artists.join(", ")}`)].join("\n");
}
function downloadText(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function ResultsPager({ label, page, total, onPage }: { label: string; page: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.ceil(total / RESULTS_PAGE_SIZE);
  if (pages <= 1) return null;
  const first = page * RESULTS_PAGE_SIZE + 1;
  return <nav className="results-pager" aria-label={`${label} pages`}>
    <span>{first}–{Math.min(first + RESULTS_PAGE_SIZE - 1, total)} of {total}</span>
    <div><button disabled={page === 0} onClick={e => { onPage(page - 1); e.currentTarget.closest("nav")?.previousElementSibling?.scrollIntoView?.({ block: "start" }); }} aria-label={`Previous ${label} page`}>← Previous</button>
      <span>Page {page + 1} of {pages}</span>
      <button disabled={page >= pages - 1} onClick={e => { onPage(page + 1); e.currentTarget.closest("nav")?.previousElementSibling?.scrollIntoView?.({ block: "start" }); }} aria-label={`Next ${label} page`}>Next →</button></div>
  </nav>;
}
function ResultStory({ story, tracks }: { story: Insight; tracks: RankedTrack[] }) {
  const referenced = story.trackIds.map(id => tracks.find(t => t.id === id)).filter((t): t is RankedTrack => Boolean(t));
  const answerIsTrack = referenced.length === 1 && story.answer === referenced[0].title;
  const answer = story.kind === "divisive" ? `${referenced.length} ${referenced.length === 1 ? "track" : "tracks"} split the room` : story.answer;
  return <article className="result-story-card">
    <div className="result-story-top"><span className="result-story-mark" aria-hidden="true">✦</span><h3>{story.title}</h3></div>
    <p className="result-story-question">{story.question}</p>
    <p className="result-story-answer">{answer}</p>
    {answerIsTrack && <p className="result-story-artist">{referenced[0].artists.join(", ")}</p>}
    {referenced.length > 0 && !answerIsTrack && <div className="result-story-tracks"><span>{referenced.length === 1 ? "The track" : "The tracks"}</span><ul>{referenced.map(t => <li key={t.id}>{t.title}<small>{story.kind === "divisive" ? `${t.like + t.superLike} loved · ${t.pass} passed` : story.kind === "close_margin" ? `#${t.strengthenedRank} · ${t.strengthened} points` : t.artists.join(", ")}</small></li>)}</ul></div>}
    {story.kind !== "identity_three" && story.kind !== "close_margin" && <p className="result-story-evidence">{story.evidence}</p>}
  </article>;
}
function FullResults({ result }: { result: RevealResult }) {
  const [method, setMethod] = useState<"strengthened" | "dry">("strengthened");
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  const [moreDivisive, setMoreDivisive] = useState(false);
  const [storiesPage, setStoriesPage] = useState(0);
  const ordered = useMemo(() => [...result.tracks].sort((a, b) => b[method] - a[method] || a.id.localeCompare(b.id)), [result, method]);
  const filtered = ordered.filter(t => `${t.title} ${t.artists.join(" ")}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <section className="reveal-results full-results">
    <div className="result-heading"><p className="eyebrow">Hardstyle rankings · {seasonLabel(result.seasonName)}</p><h2>The final ranking.</h2><p>Your year in Hardstyle. Every vote counted.</p><small>Every eligible track, including ties and tracks with no ratings.</small></div><GroupSpotify result={result} />
    <div className="result-toolbar">
      <div className="reveal-controls result-segments" role="group" aria-label="Ranking method">
        <button aria-pressed={method === "strengthened"} onClick={() => setMethod("strengthened")}>Strengthened</button>
        <button aria-pressed={method === "dry"} onClick={() => setMethod("dry")}>Dry</button>
      </div>
      <div className="result-search"><label htmlFor="result-search">Search tracks or artists</label>
        <input id="result-search" type="search" placeholder="Search the ranking" value={query} onChange={e => setQuery(e.target.value)} /></div>
    </div>
    <p className="result-count">{filtered.length} {filtered.length === 1 ? "track" : "tracks"} · ranked by {method === "strengthened" ? "strengthened" : "dry"} score</p>
    <ol className="reveal-list">{filtered.map(t => <li key={t.id}>
      <button className="reveal-track" data-rank={method === "strengthened" ? t.strengthenedRank : t.dryRank} aria-expanded={opened === t.id} onClick={() => setOpened(opened === t.id ? null : t.id)}>
        <span className="result-rank">#{method === "strengthened" ? t.strengthenedRank : t.dryRank}</span>
        <ResultArtwork track={t} />
        <TrackIdentity track={t} />
        <span className="result-score"><strong>{t[method]}</strong><small>points</small></span><span className="result-expand" aria-hidden="true">{opened === t.id ? "−" : "+"}</span>
      </button>
      {opened === t.id && <div className="reveal-track-detail"><p>Strengthened #{t.strengthenedRank} · {t.strengthened} points. Dry #{t.dryRank} · {t.dry} points.</p><VoteBreakdown track={t} members={result.members} /></div>}
    </li>)}</ol>
    <h2>Stories from this season</h2>
    {result.insights.length ? <><div className="reveal-story-grid">{result.insights.slice(storiesPage * RESULTS_PAGE_SIZE, (storiesPage + 1) * RESULTS_PAGE_SIZE).map(story => <ResultStory key={story.id} story={story} tracks={result.tracks} />)}</div><ResultsPager label="season stories" page={storiesPage} total={result.insights.length} onPage={setStoriesPage} /></> : <p>No insight met its evidence rules this season.</p>}
    <h2>The tracks that divided us</h2>
    {result.divisive.tracks.length ? <>
      <div className="reveal-divisive-hero"><p className="eyebrow">Most divisive{result.divisive.tracks.filter(t => result.divisive.ranks[t.id] === 1).length > 1 ? " · shared place" : ""}</p>
        <h3>{result.divisive.tracks[0].title}</h3><p>{result.divisive.tracks[0].artists.join(", ")}</p>
        <p>{result.divisive.tracks[0].like + result.divisive.tracks[0].superLike} loved · {result.divisive.tracks[0].pass} passed</p>
        <div className="reveal-split" aria-label="Voting split"><span style={{ width: `${100 * result.divisive.tracks[0].superLike / result.divisive.tracks[0].rated}%` }} /><span style={{ width: `${100 * result.divisive.tracks[0].like / result.divisive.tracks[0].rated}%` }} /><span style={{ width: `${100 * result.divisive.tracks[0].pass / result.divisive.tracks[0].rated}%` }} /></div>
      </div>
      {result.divisive.tracks.length > 1 && <><button className="reveal-more-divisive" aria-expanded={moreDivisive} onClick={() => setMoreDivisive(!moreDivisive)}>{moreDivisive ? "Hide" : "More tracks that divided us"}</button><ol className={moreDivisive ? "reveal-divisive-list open" : "reveal-divisive-list"}>{result.divisive.tracks.slice(1).map(t => <li key={t.id}>#{result.divisive.ranks[t.id]} {t.title} · {t.artists.join(", ")} — {t.superLike} Super Like, {t.like} Like, {t.pass} Pass</li>)}</ol></>}
      {result.divisive.omittedBoundaryTies > 0 && <p>{result.divisive.omittedBoundaryTies} more tied at the ten-track boundary.</p>}
    </> : <p>No tracks split us into two strong camps this year.</p>}
  </section>;
}
function PersonalResults({ result, accountId }: { result: RevealResult; accountId: string }) {
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [method, setMethod] = useState<"strengthened" | "dry">("strengthened");
  const [choiceFilter, setChoiceFilter] = useState<"ALL" | "PASS" | "LIKE" | "SUPER_LIKE">("ALL");
  const [starsPage, setStarsPage] = useState(0);
  const [lovedPage, setLovedPage] = useState(0);
  const [choicesPage, setChoicesPage] = useState(0);
  const [storiesPage, setStoriesPage] = useState(0);
  const [starListMessage, setStarListMessage] = useState("");
  const mine = result.tracks.filter(t => Object.values(t.voters).some(list => list.some(m => m.id === accountId)));
  const byChoice = (choice: "PASS" | "LIKE" | "SUPER_LIKE") => mine.filter(t => t.voters[choice].some(m => m.id === accountId));
  const stars = byChoice("SUPER_LIKE");
  const lovedTracks = [...byChoice("LIKE"), ...stars].sort((a, b) => b[method] - a[method] || a.id.localeCompare(b.id));
  const sharedLoves = lovedTracks.filter(t => t.like + t.superLike > 1);
  const uniqueLoves = lovedTracks.filter(t => t.like + t.superLike === 1);
  const matches = result.pairs.filter(p => p.first.id === accountId || p.second.id === accountId).filter(p => p.score !== null).sort((a, b) => b.score! - a.score!);
  const stories = result.insights.filter(i => i.memberIds.includes(accountId));
  const choices = [...mine].sort((a, b) => b[method] - a[method] || a.id.localeCompare(b.id)).filter(t => choiceFilter === "ALL" || t.voters[choiceFilter].some(m => m.id === accountId));
  const eligibleMatches = matches.filter(p => p.titleEligible);
  const closest = eligibleMatches.filter(p => p.score === eligibleMatches[0]?.score);
  const choiceOf = (t: RankedTrack) => (["SUPER_LIKE", "LIKE", "PASS"] as const).find(choice => t.voters[choice].some(m => m.id === accountId));
  const votePercent = (count: number) => mine.length ? Math.round(count * 1000 / mine.length) / 10 : 0;
  const likes = byChoice("LIKE").length;
  const passes = byChoice("PASS").length;
  return <section className="reveal-results personal-results"><div className="result-heading"><p className="eyebrow">Your Hardstyle {seasonLabel(result.seasonName)}</p><h2><span>Your year.</span>{" "}<span>Your sound.</span></h2><p>A closer look at the music that defined your year.</p><button className="wrapped-open" onClick={() => setWrappedOpen(true)}>Share My Wrapped ↗</button>{stars.length > 0 && <div className="personal-hero-art" aria-hidden="true"><ResultArtwork track={stars[0]} /></div>}</div>
    {wrappedOpen && <WrappedGallery result={result} accountId={accountId} onClose={() => setWrappedOpen(false)} />}
    <section className="personal-numbers"><h3>Your year in numbers</h3><div className="personal-stat-grid">
      <div className="personal-stat star-stat"><span aria-hidden="true">★</span><strong>{stars.length}</strong><span>Super Likes</span><small>{votePercent(stars.length).toFixed(1)}% of your votes</small></div>
      <div className="personal-stat"><span aria-hidden="true">♫</span><strong>{mine.length}<small> / {result.tracks.length}</small></strong><span>Tracks rated</span></div>
      <div className="personal-stat"><span aria-hidden="true">♥</span><strong>{likes}</strong><span>Likes</span><small>{votePercent(likes).toFixed(1)}% of your votes</small></div>
      <div className="personal-stat"><span aria-hidden="true">↷</span><strong>{passes}</strong><span>Passed</span><small>{votePercent(passes).toFixed(1)}% of your votes</small></div>
    </div><div className="personal-vote-mix" role="img" aria-label={`Vote mix: ${votePercent(stars.length).toFixed(1)}% Super Likes, ${votePercent(likes).toFixed(1)}% Likes, ${votePercent(passes).toFixed(1)}% Passed`}><span style={{ width: `${votePercent(stars.length)}%` }} /><span style={{ width: `${votePercent(likes)}%` }} /><span style={{ width: `${votePercent(passes)}%` }} /></div></section>
    <section className="personal-section"><h3>Your musical connection</h3>{closest.length ? <div className="taste-highlight"><span className="taste-avatar" aria-hidden="true">{closest.length === 1 ? (closest[0].first.id === accountId ? closest[0].second.nickname : closest[0].first.nickname).trim().slice(0, 2).toUpperCase() : "✦"}</span><div><small>Your closest taste match{closest.length > 1 ? "es" : ""}</small><strong>{closest.map(p => p.first.id === accountId ? p.second.nickname : p.first.nickname).join(" · ")}</strong></div>{closest[0].displayedPercent !== null && <span className="taste-percent">{closest[0].displayedPercent.toFixed(1)}%</span>}</div> : <p>No eligible match yet.</p>}
    {matches.length > 0 && <details className="result-details"><summary>All taste matches</summary><ol>{matches.map(p => {
      const examples = result.tracks.filter(t => [p.first.id, p.second.id].every(id => t.voters.LIKE.some(m => m.id === id) || t.voters.SUPER_LIKE.some(m => m.id === id))).slice(0, 3);
      return <li key={`${p.first.id}:${p.second.id}`}>{p.first.id === accountId ? p.second.nickname : p.first.nickname}: {p.displayedPercent?.toFixed(1)}% · {p.jointlyRated} jointly rated {p.titleEligible ? "" : "· below title threshold"}{examples.length > 0 && <small> · Shared loves: {examples.map(t => t.title).join(", ")}</small>}</li>;
    })}</ol></details>}</section>
    <PersonalSoundtrack result={result} accountId={accountId} />
    <FriendSound result={result} accountId={accountId} />
    <section className="personal-section"><h3>Your Super Likes</h3>{stars.length ? <><p>Every track you gave a Super Like. Save the full list or copy it to share in a message.</p><div className="superlike-list-actions"><button onClick={() => { downloadText(superLikeList(stars, seasonLabel(result.seasonName)), "my-super-likes-2026.txt"); setStarListMessage("Full list saved."); }}>Download full list</button><button onClick={async () => { try { await navigator.clipboard.writeText(superLikeList(stars, seasonLabel(result.seasonName))); setStarListMessage("Full list copied. Paste it into a message to share."); } catch { setStarListMessage("Could not copy the list. Try downloading it instead."); } }}>Copy list to share</button></div><p role="status" aria-live="polite">{starListMessage}</p><div className="personal-gallery">{stars.slice(starsPage * RESULTS_PAGE_SIZE, (starsPage + 1) * RESULTS_PAGE_SIZE).map(t => <article className="personal-gallery-card" key={t.id}><ResultArtwork track={t} /><span className="superlike-mark" aria-label="Super Like">★ Super Like</span><TrackIdentity track={t} /><small className="personal-gallery-meta"><span>Strengthened #{t.strengthenedRank} · Dry #{t.dryRank}</span><span>{t.like + t.superLike - 1} other members loved it</span></small></article>)}</div><ResultsPager label="Super Likes" page={starsPage} total={stars.length} onPage={setStarsPage} /></> : <p>No Super Likes in the eligible catalog.</p>}</section>
    <section className="personal-section"><h3>Shared and unique loves</h3><div className="love-highlights"><article className="love-highlight shared"><span aria-hidden="true">♧</span><strong>{sharedLoves.length}</strong><h4>Shared Loves</h4><p>Music that brought you together.</p><details><summary>See tracks</summary><ul>{sharedLoves.map(t => <li key={t.id}>{t.title} · {t.artists.join(", ")}</li>)}</ul></details></article><article className={`love-highlight unique${uniqueLoves.length ? "" : " is-empty"}`}><span aria-hidden="true">✦</span><strong>{uniqueLoves.length}</strong><h4>Unique Loves</h4><p>Your own distinctive taste.</p><details><summary>See tracks</summary><ul>{uniqueLoves.map(t => <li key={t.id}>{t.title} · {t.artists.join(", ")}</li>)}</ul></details></article></div></section>
    <section className="personal-section"><h3>Your stories</h3>{stories.length ? <><div className="reveal-story-grid">{stories.slice(storiesPage * RESULTS_PAGE_SIZE, (storiesPage + 1) * RESULTS_PAGE_SIZE).map(s => <ResultStory key={s.id} story={s} tracks={result.tracks} />)}</div><ResultsPager label="your stories" page={storiesPage} total={stories.length} onPage={setStoriesPage} /></> : <p>No story involving you met its evidence rules.</p>}</section>
    <section className="personal-section"><h3>Explore your choices</h3><div className="reveal-controls result-segments" role="group" aria-label="Personal ranking method"><button aria-pressed={method === "strengthened"} onClick={() => { setMethod("strengthened"); setLovedPage(0); setChoicesPage(0); }}>Strengthened</button><button aria-pressed={method === "dry"} onClick={() => { setMethod("dry"); setLovedPage(0); setChoicesPage(0); }}>Dry</button></div>
    <h4>Highest ranked tracks you loved</h4><ol className="personal-track-list">{lovedTracks.slice(lovedPage * RESULTS_PAGE_SIZE, (lovedPage + 1) * RESULTS_PAGE_SIZE).map(t => <li key={t.id}><span className="result-rank">#{method === "strengthened" ? t.strengthenedRank : t.dryRank}</span><ResultArtwork track={t} /><TrackIdentity track={t} /></li>)}</ol><ResultsPager label="loved tracks" page={lovedPage} total={lovedTracks.length} onPage={setLovedPage} />
    <h4>All your choices by result</h4><label htmlFor="personal-choice-filter">Choice</label><select id="personal-choice-filter" value={choiceFilter} onChange={e => { setChoiceFilter(e.target.value as typeof choiceFilter); setChoicesPage(0); }}><option value="ALL">All</option><option value="SUPER_LIKE">Super Like</option><option value="LIKE">Like</option><option value="PASS">Pass</option></select>
    <ol className="personal-track-list">{choices.slice(choicesPage * RESULTS_PAGE_SIZE, (choicesPage + 1) * RESULTS_PAGE_SIZE).map(t => <li key={t.id}><span className="result-rank">#{method === "strengthened" ? t.strengthenedRank : t.dryRank}</span><ResultArtwork track={t} /><TrackIdentity track={t} /><span className={`choice-badge ${choiceOf(t)?.toLowerCase()}`}>{choiceOf(t) === "SUPER_LIKE" ? "★ Super Like" : choiceOf(t) === "LIKE" ? "♥ Like" : "↷ Pass"}</span></li>)}</ol><ResultsPager label="all choices" page={choicesPage} total={choices.length} onPage={setChoicesPage} /></section>
  </section>;
}
const RANK_PAGE_SIZE = 4;
function RankingReveal({ tracks, page, onNext, onBack }: { tracks: RankedTrack[]; page: number; onNext: () => void; onBack: () => void }) {
  const pageCount = Math.ceil(tracks.length / RANK_PAGE_SIZE);
  const first = page * RANK_PAGE_SIZE;
  const shown = tracks.slice(first, first + RANK_PAGE_SIZE);
  const rank = tracks[0].strengthenedRank;
  const points = tracks[0].strengthened;
  return <div className="reveal-ranking-answer">
    <h3>#{rank}</h3>
    <p>{tracks.length === 1 ? "One track takes this rank" : `${tracks.length} tracks share this rank`} · {points} {points === 1 ? "point" : "points"}</p>
    <div className="reveal-rank-gallery" aria-label="Revealed ranking tracks">{shown.map(track => <div className="reveal-rank-card" key={track.id}>
      <span className="reveal-track-art"><Artwork track={{ artwork_url: track.artwork_url ?? null }} /></span>
      <span><strong>{track.title.trim() || "Untitled track"}</strong><small>{track.artists.filter(Boolean).join(", ") || "Artist unavailable"}</small></span>
    </div>)}</div>
    {pageCount > 1 && <nav className="reveal-rank-pages" aria-label="Tied ranking pages">
      <button disabled={page === 0} onClick={onBack}>Previous tracks</button>
      <span>Page {page + 1} of {pageCount} · tracks {first + 1}–{first + shown.length} of {tracks.length}</span>
      <button disabled={page === pageCount - 1} onClick={onNext}>Next tracks</button>
    </nav>}
  </div>;
}
function TrackCards({ tracks, label, detail }: { tracks: RankedTrack[]; label: string; detail?: (track: RankedTrack) => string }) {
  return <div className="reveal-rank-gallery" aria-label={label}>{tracks.map(track => <div className="reveal-rank-card" key={track.id}>
    <span className="reveal-track-art"><Artwork track={{ artwork_url: track.artwork_url ?? null }} /></span>
    <span><strong>{track.title.trim() || "Untitled track"}</strong>
      <small>{track.artists.filter(Boolean).join(", ") || "Artist unavailable"}</small>
      {detail && <small>{detail(track)}</small>}</span>
  </div>)}</div>;
}
const BUNDLE_PAGE_SIZE = 3;
function QuizBundle({ moment, result, page }: { moment: Extract<ReturnType<typeof buildMoments>[number], { kind: "quiz_bundle" }>; result: RevealResult; page: number }) {
  const first = page * BUNDLE_PAGE_SIZE;
  const stories = moment.stories.slice(first, first + BUNDLE_PAGE_SIZE);
  const member = result.members.find(candidate => candidate.id === moment.memberId);
  return <div className="reveal-bundle-answer">
    <h3>{member?.nickname ?? "Member unavailable"}</h3>
    <p>{moment.stories.length} verified {moment.stories.length === 1 ? "story" : "stories"} from this member · {moment.sharedArtist ? `${moment.sharedArtist} appears on multiple tracks` : "each track has its own vote evidence"}</p>
    <div className="reveal-rank-gallery" aria-label="Stories behind this answer">{stories.map(story => {
      const track = result.tracks.find(candidate => candidate.id === story.trackIds[0]);
      return <div className="reveal-rank-card" key={story.id}>
        <span className="reveal-track-art"><Artwork track={{ artwork_url: track?.artwork_url ?? null }} /></span>
        <span><strong>{track?.title.trim() || "Untitled track"}</strong><small>{track?.artists.filter(Boolean).join(", ") || "Artist unavailable"}</small><small>{story.evidence}</small></span>
      </div>;
    })}</div>
    {moment.stories.length > BUNDLE_PAGE_SIZE && <p className="reveal-bundle-page">Evidence {first + 1}–{first + stories.length} of {moment.stories.length}</p>}
  </div>;
}
type ThemeMoment = Extract<ReturnType<typeof buildMoments>[number], { kind: "theme_bundle" }>;
function themeQuestion(moment: ThemeMoment): string {
  switch (moment.stories[0].kind) {
    case "star_performer": return "Who gave each track a Super Like?";
    case "ranking_boost": return "Which tracks climbed in the strengthened ranking?";
    case "no_stars_all": return "How many listeners liked each track without a Super Like?";
    case "star_cluster": return "Which tracks drew the most Super Likes?";
    case "lone_pass": return "Who alone passed on each track?";
    case "against_world": return "Who backed each track when most passed?";
    default: return `What happened in these ${moment.title.toLocaleLowerCase()} stories?`;
  }
}
function ThemeBundle({ moment, result, page }: { moment: ThemeMoment; result: RevealResult; page: number }) {
  const first = page * BUNDLE_PAGE_SIZE;
  const stories = moment.stories.slice(first, first + BUNDLE_PAGE_SIZE);
  const kind = moment.stories[0].kind;
  const tracks = moment.stories.map(story => result.tracks.find(track => track.id === story.trackIds[0]));
  const firstTrack = tracks[0];
  const sameRanks = kind === "ranking_boost" && firstTrack && tracks.every(track =>
    track?.dryRank === firstTrack.dryRank && track.strengthenedRank === firstTrack.strengthenedRank);
  const rise = firstTrack ? firstTrack.dryRank - firstTrack.strengthenedRank : 0;
  return <div className="reveal-theme-answer">
    {kind === "ranking_boost" ? <>
      {sameRanks && <h3>↑ {rise} {rise === 1 ? "place" : "places"}</h3>}
      <p>{sameRanks ? `${moment.stories.length} tracks moved from dry #${firstTrack.dryRank} to strengthened #${firstTrack.strengthenedRank}.` : "These tracks rank higher under the strengthened method."}</p>
      <p className="reveal-method-note">The votes are the same. The methods award Super Likes differently; strengthened also includes a capped group-support bonus.</p>
    </> : kind === "star_performer" ? <p>Each track received a Super Like. Here is who gave it.</p>
      : <p>Here is the result for each track or question.</p>}
    <div className="reveal-rank-gallery" aria-label="Results in this theme">{stories.map(story => {
      const track = story.trackIds.length === 1 ? result.tracks.find(candidate => candidate.id === story.trackIds[0]) : undefined;
      const detail = kind === "star_performer" ? `Super Liked by ${story.answer}`
        : kind === "ranking_boost" && track ? sameRanks ? undefined : `Dry #${track.dryRank} → strengthened #${track.strengthenedRank}`
        : kind === "no_stars_all" && track ? `${track.like}/${track.rated} liked · no Super Likes`
        : kind === "star_cluster" && track ? `${track.superLike} Super Likes`
        : ["star_cluster", "no_stars_all", "ranking_boost", "sl_counterfactual", "unexpected_shared_love"].includes(story.kind) && track ? undefined : story.answer;
      return <div className="reveal-rank-card" key={story.id}>
        {track && <span className="reveal-track-art"><Artwork track={{ artwork_url: track.artwork_url ?? null }} /></span>}
        <span><strong>{track?.title.trim() || story.question}</strong>
          {track && <small>{track.artists.filter(Boolean).join(", ") || "Artist unavailable"}</small>}
          {detail && <small>{detail}</small>}
          {kind !== "ranking_boost" && kind !== "star_performer" && kind !== "no_stars_all" && kind !== "star_cluster" && <small>{story.evidence}</small>}</span>
      </div>;
    })}</div>
    {moment.stories.length > BUNDLE_PAGE_SIZE && <p className="reveal-bundle-page">Results {first + 1}–{first + stories.length} of {moment.stories.length}</p>}
  </div>;
}
export function GroupShow({ result, accountId, rehearsal, onFull }: { result: RevealResult; accountId: string; rehearsal: boolean; onFull: () => void }) {
  const moments = useMemo(() => buildShowScenes(buildMoments(result), result), [result]);
  const key = progressKey(accountId, result.seasonId, rehearsal, resultSignature(result));
  const [playback, setPlayback] = useState<Playback | null>(() => readPlayback(key, moments));
  const [started, setStarted] = useState(false);
  const [restart, setRestart] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const stageRef = useRef<HTMLElement>(null);
  const dispatch = useCallback((action: PlaybackAction) => setPlayback(previous => {
    const next = reducePlayback(moments, previous ?? firstPlayback(moments)!, action);
    saveProgress(key, next);
    return next;
  }), [moments, key]);
  const start = () => { const initial = firstPlayback(moments); if (initial) { setPlayback(initial); saveProgress(key, initial); setStarted(true); } };
  if (!moments.length) return <section className="reveal-show"><h2>No ranking moments yet</h2><p>This synthetic or revealed season has no eligible tracks or stories.</p><button onClick={onFull}>Full results</button></section>;
  if (!started) return <section className="reveal-show reveal-intro">
    <div className="reveal-intro-copy">
      <p className="eyebrow">The room is ready · {moments.length} moments</p>
      <h2>{rehearsal ? "Synthetic rehearsal" : "Group reveal"}</h2>
      <p>One season. One room. Every reveal lands when you decide.</p>
      <p className="fine">The host controls each clue, answer and next step.</p>
      <div className="reveal-intro-actions">
        {playback && <button className="primary" onClick={() => setStarted(true)}>Continue show <span aria-hidden="true">→</span></button>}
        <button onClick={() => { if (playback) setRestart(true); else start(); }}>Start {playback ? "again" : "show"}</button>
        <button onClick={onFull}>Full results</button>
      </div>
      {restart && <div role="alertdialog" aria-label="Restart confirmation"><p>Restart this show from the beginning?</p><button onClick={() => { start(); setRestart(false); }}>Confirm restart</button><button onClick={() => setRestart(false)}>Cancel</button></div>}
    </div>
  </section>;
  const active = playback ?? firstPlayback(moments)!;
  const currentScene = currentBeat(moments, active)!;
  const moment = currentScene.scene;
  const beat = currentScene.beat!;
  const current = { index: moments.findIndex(item => item.id === moment.id),
    phase: beat.kind === "answer" || beat.kind === "page" ? "answer" as const : beat.kind === "clue" || beat.kind === "guess" ? "clue" as const : "question" as const,
    page: beat.kind === "page" ? beat.page ?? 0 : beat.id === "clue:3" || beat.kind === "guess" ? 1 : 0 };
  const story = moment.kind === "insight" ? moment.story : undefined;
  const storyTracks = story ? result.tracks.filter(track => story.trackIds.includes(track.id)) : [];
  const rankedStoryTracks = [...storyTracks].sort((a, b) => a.strengthenedRank - b.strengthenedRank || a.id.localeCompare(b.id));
  const divisiveTracks = story?.kind === "divisive" ? result.divisive.tracks.filter(track => story.trackIds.includes(track.id)) : [];
  const bundlePages = moment.kind === "ranking" ? Math.ceil(moment.tracks.length / RANK_PAGE_SIZE)
    : moment.kind === "quiz_bundle" || moment.kind === "theme_bundle" ? Math.ceil(moment.stories.length / BUNDLE_PAGE_SIZE)
    : story?.kind === "divisive" ? Math.ceil(divisiveTracks.length / RANK_PAGE_SIZE) : 1;
  const answerPage = Math.min(current.page ?? 0, bundlePages - 1);
  // Insight IDs refer to the same authorized result projection as the ranking.
  const contextTrack = moment.kind === "insight" && moment.story.trackIds.length === 1
    ? result.tracks.find(track => track.id === moment.story.trackIds[0]) : undefined;
  const knownTrack = story && ["against_world", "star_performer", "lone_pass", "no_stars_all", "sl_counterfactual"].includes(story.kind);
  const themeShowsTrackClues = moment.kind === "theme_bundle" && ["star_performer", "lone_pass", "against_world", "no_stars_all"].includes(moment.stories[0].kind);
  const identityThree = story?.kind === "identity_three";
  const identityCount = identityThree ? current.phase === "question" ? 1 : current.phase === "clue" ? 2 + Math.min(current.page ?? 0, 1) : 3 : 0;
  const starVoter = moment.kind === "insight" && moment.story.kind === "star_performer" && contextTrack?.superLike === 1
    ? contextTrack.voters.SUPER_LIKE[0] : undefined;
  const otherStar = starVoter ? result.tracks.find(track => track.id !== contextTrack?.id && track.voters.SUPER_LIKE.some(member => member.id === starVoter.id)) : undefined;
  const clue = moment.kind === "insight" ? moment.story.kind === "star_performer"
    ? otherStar ? `The same member also Super Liked ${otherStar.title.trim() || "another untitled track"}.` : undefined
    : moment.story.clue : undefined;
  const question = moment.kind === "ranking" ? `Which ${moment.tracks.length > 1 ? "tracks share" : "track takes"} #${moment.tracks[0].strengthenedRank}?`
    : moment.kind === "quiz_bundle" ? "Who links these tracks?"
    : moment.kind === "theme_bundle" ? themeQuestion(moment)
    : moment.payload.kind === "statistic" ? "How many liked it?"
    : moment.story.kind === "star_performer" && contextTrack && contextTrack.superLike > 1 ? "Who gave this track Super Likes?" : moment.story.question;
  const next = () => {
    if (beat.id === moment.beats.at(-1)?.id && current.index === moments.length - 1 ) onFull();
    else dispatch({ type: "advance" });
  };
  const back = () => dispatch({ type: "back" });
  const skipClue = () => dispatch({ type: "reveal_answer" });
  const toggleFullscreen = () => {
    const operation = document.fullscreenElement ? document.exitFullscreen?.() : stageRef.current?.requestFullscreen?.();
    void operation?.catch(() => { /* The show remains usable when fullscreen is unavailable. */ });
  };
  return <section className="reveal-show" aria-live="polite" ref={stageRef} tabIndex={-1}>
    <div className="reveal-show-meta"><p className="eyebrow">{rehearsal ? "Synthetic rehearsal" : result.seasonName}</p><p>Moment <strong>{String(current.index + 1).padStart(2, "0")}</strong> / {String(moments.length).padStart(2, "0")}</p></div>
    <div className="reveal-progress" role="progressbar" aria-label="Show progress" aria-valuenow={current.index + 1} aria-valuemin={1} aria-valuemax={moments.length}><span style={{ width: `${100 * (current.index + 1) / moments.length}%` }} /></div>
    <div className={`reveal-stage reveal-stage-${current.phase}`} key={moment.id}>
      <div className="reveal-stage-top"><span>{moment.kind === "ranking" ? "The ranking" : "The story"}</span><span>{moment.kind === "ranking" ? `#${moment.tracks[0].strengthenedRank}` : "✦"}</span></div>
      <div className="reveal-stage-content">
        <h2>{moment.kind === "ranking" ? "The ranking" : moment.kind === "quiz_bundle" ? "One answer, several tracks" : moment.kind === "theme_bundle" ? moment.title : moment.story.title}</h2>
        {moment.kind === "theme_bundle" && <p className="reveal-question reveal-question-theme">{question}</p>}
        {(moment.kind === "quiz_bundle" || themeShowsTrackClues) && current.phase !== "answer" && <div className="reveal-rank-gallery reveal-bundle-clues" aria-label="Tracks in this question">{moment.clueTrackIds.map(id => {
          const track = result.tracks.find(candidate => candidate.id === id);
          return <div className="reveal-rank-card" key={id}><span className="reveal-track-art"><Artwork track={{ artwork_url: track?.artwork_url ?? null }} /></span><span><strong>{track?.title.trim() || "Untitled track"}</strong><small>{track?.artists.filter(Boolean).join(", ") || "Artist unavailable"}</small></span></div>;
        })}</div>}
        {story?.kind === "close_margin" && current.phase !== "answer" && <TrackCards tracks={rankedStoryTracks} label="Tracks in this question" />}
        {identityThree && current.phase !== "answer" && <TrackCards tracks={(moment.payload.kind === "guess_dj" ? moment.payload.clues : rankedStoryTracks).slice(0, identityCount)} label="Super Liked track clues" />}
        {contextTrack && knownTrack && <div className="reveal-track-identity" aria-label="Track in this story">
          <div className="reveal-track-art"><Artwork track={{ artwork_url: contextTrack.artwork_url ?? null }} /></div>
          <div><strong>{contextTrack.title.trim() || "Untitled track"}</strong><span>{contextTrack.artists.filter(Boolean).join(", ") || "Artist unavailable"}</span></div>
        </div>}
        {moment.kind !== "theme_bundle" && <p className="reveal-question">{question}</p>}
        {current.phase !== "question" && clue && <p className="reveal-clue"><span>Clue</span>{clue}</p>}
        {current.phase === "answer" && <div className="reveal-answer"><span className="reveal-answer-label">The reveal</span>
          {moment.kind === "ranking" ? <RankingReveal tracks={moment.tracks} page={answerPage} onNext={next} onBack={back} />
            : moment.kind === "quiz_bundle" ? <QuizBundle moment={moment} result={result} page={answerPage} />
            : moment.kind === "theme_bundle" ? <ThemeBundle moment={moment} result={result} page={answerPage} />
            : moment.story.kind === "divisive" ? <div className="reveal-story-cards-answer">
              <p>{divisiveTracks.length} {divisiveTracks.length === 1 ? "track shares" : "tracks share"} the strongest split{divisiveTracks[0] ? ` · ${divisiveTracks[0].like + divisiveTracks[0].superLike} loved · ${divisiveTracks[0].pass} passed` : ""}</p>
              <TrackCards tracks={divisiveTracks.slice(answerPage * RANK_PAGE_SIZE, (answerPage + 1) * RANK_PAGE_SIZE)} label="Most divisive tracks" detail={track => `${track.like + track.superLike} loved · ${track.pass} passed`} />
              {divisiveTracks.length > RANK_PAGE_SIZE && <p className="reveal-bundle-page">Tracks {answerPage * RANK_PAGE_SIZE + 1}–{Math.min((answerPage + 1) * RANK_PAGE_SIZE, divisiveTracks.length)} of {divisiveTracks.length}</p>}
              {result.divisive.omittedBoundaryTies > 0 && <p>{result.divisive.omittedBoundaryTies} more tied at the ten-track boundary; see Full results.</p>}
            </div>
            : moment.story.kind === "close_margin" ? <div className="reveal-story-cards-answer">
              <h3>{moment.story.answer}</h3><TrackCards tracks={rankedStoryTracks} label="Neighboring ranked tracks" detail={track => `${track.strengthened} points · rank #${track.strengthenedRank}`} />
            </div>
            : moment.story.kind === "identity_three" ? <div className="reveal-story-cards-answer">
              <h3>{moment.payload.kind === "guess_dj" ? moment.payload.answers.map(member => member.nickname).join(", ") : moment.story.answer}</h3><p>Only this member Super Liked all three tracks.</p>
              <TrackCards tracks={rankedStoryTracks} label="Three Super Liked tracks" />
            </div>
            : ["unexpected_shared_love", "star_cluster", "ranking_boost"].includes(moment.story.kind) ? <div className="reveal-story-cards-answer">
              <TrackCards tracks={rankedStoryTracks} label="Revealed track" /><p>{moment.story.evidence}</p>
              {moment.story.kind === "ranking_boost" && <p className="reveal-method-note">The votes are the same. The scoring methods weight Super Likes differently.</p>}
            </div>
            : moment.payload.kind === "statistic" ? <div className="reveal-stat-answer">
              <strong>{moment.payload.liked}/{moment.payload.rated}</strong><span>{moment.payload.liked === 1 ? "listener liked" : "listeners liked"} this track · no Super Likes</span>
              <p>{moment.payload.rated} of {moment.payload.eligible} eligible {moment.payload.eligible === 1 ? "member" : "members"} rated it</p>
            </div>
            : moment.story.kind === "sl_counterfactual" ? <p>{moment.story.evidence}</p>
            : <><h3>{moment.story.answer}</h3><p>{moment.story.evidence}</p></>}
        </div>}
      </div>
      <div className="reveal-stage-bottom"><span>Hardstyle rankings</span><span>{current.phase === "answer" ? "Revealed" : "The moment is yours"}</span></div>
    </div>
    <p className="reveal-show-pacing">Manual show. Each step changes only when you click a control or press your clicker.</p>
    {controlsVisible && <div className="reveal-show-controls" aria-label="Host controls">
      <button disabled={current.index === 0 && beat.id === "question"} onClick={back}>← Back</button>
      <button onClick={() => dispatch({ type: "replay" })}>Replay moment</button>
      {current.phase === "question" && (clue || identityThree) && <button onClick={skipClue}>{identityThree ? "Skip track clues" : "Skip clue"}</button>}
      <button onClick={() => dispatch({ type: "skip" })}>Skip scene</button>
      <label>Chapter <select aria-label="Jump to chapter" value="" onChange={event => dispatch({ type: "jump", chapterId: event.target.value as ChapterId })}>
        <option value="" disabled>Choose chapter</option>
        {["opening", "numbers", "group", "artists", "countdown", "finale"].filter(id => moments.some(scene => scene.chapterId === id)).map(id => <option key={id} value={id}>{id}</option>)}
      </select></label>
      <button onClick={toggleFullscreen}>Fullscreen</button>
      <button onClick={() => { setControlsVisible(false); stageRef.current?.focus(); }}>Hide controls</button>
      <button className="primary" onClick={next} aria-keyshortcuts="Space Enter ArrowRight PageDown">{identityThree && current.phase !== "answer" ? identityCount === 1 ? "Show second track" : identityCount === 2 ? "Show third track" : beat.kind === "guess" ? "Reveal answer" : "Audience guess" : current.phase === "question" ? clue ? "Show clue" : "Reveal answer" : current.phase === "clue" ? "Reveal answer" : answerPage < bundlePages - 1 ? "More tracks →" : current.index === moments.length - 1 ? "Full results" : "Next moment →"}</button>
    </div>}
    {!controlsVisible && <button className="reveal-show-controls-toggle" onClick={() => setControlsVisible(true)}>Show controls</button>}
    <p className="fine">Space, Enter, → or Page Down advances. ← or Page Up goes back. R replays, S skips, F toggles fullscreen, C toggles controls.</p>
    <ShowKeys onNext={next} onBack={back} onAction={dispatch} onFullscreen={toggleFullscreen} onControls={() => setControlsVisible(value => !value)} />
  </section>;
}
function ShowKeys({ onNext, onBack, onAction, onFullscreen, onControls }: {
  onNext: () => void; onBack: () => void; onAction: (action: PlaybackAction) => void;
  onFullscreen: () => void; onControls: () => void;
}) {
  const last = useRef({ key: "", time: 0 });
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || target?.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName) ||
          target?.tagName === "BUTTON" && [" ", "Enter"].includes(event.key)) return;
      const now = performance.now();
      if (last.current.key === event.key && now - last.current.time < 300) return;
      const actions: Record<string, () => void> = {
        " ": onNext, Enter: onNext, ArrowRight: onNext, PageDown: onNext,
        ArrowLeft: onBack, PageUp: onBack,
        r: () => onAction({ type: "replay" }),
        s: () => onAction({ type: "skip" }), f: onFullscreen, c: onControls,
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      last.current = { key: event.key, time: now };
      action();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onNext, onBack, onAction, onFullscreen, onControls]);
  return null;
}
export function Reveal({ rehearsal = false }: { rehearsal?: boolean }) {
  const { seasonId = "" } = useParams();
  const { api, identity } = useAuth();
  const userId = identity?.id ?? "";
  const [params, setParams] = useSearchParams();
  const mode = (["show", "full", "personal"] as const).includes(params.get("view") as Mode) ? params.get("view") as Mode : "show";
  const [result, setResult] = useState<RevealResult | null>(null);
  const [viewerEligible, setViewerEligible] = useState(true);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState("loading"); setResult(null);
    const source = rehearsal
      ? api.adminSeason(seasonId, userId).then(() => rehearsalData(seasonId))
      : api.revealDataset ? api.revealDataset(seasonId, userId) : Promise.reject(new Error("Results unavailable"));
    source.then(data => { if (data.seasonId !== seasonId) throw new Error("Result season mismatch"); const calculated = calculateReveal(data); if (active) { setViewerEligible(rehearsal || !("viewerEligible" in data) || data.viewerEligible !== false); setResult(calculated); setState("ready"); } })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, [api, userId, seasonId, rehearsal, attempt]);
  const switchMode = (value: Mode) => setParams({ view: value });
  if (state === "loading") return <p role="status">Loading {rehearsal ? "synthetic rehearsal" : "revealed results"}…</p>;
  if (state === "error" || !result) return <section><h1>{rehearsal ? "Rehearsal unavailable" : "Results unavailable"}</h1><p role="alert">This season may not be in REVEAL, or the results could not be loaded. Your show progress is safe.</p><button onClick={() => setAttempt(attempt + 1)}>Try again</button><Link to={`/seasons/${seasonId}`}>Season home</Link></section>;
  return <div className="reveal-page">
    <nav className="reveal-nav" aria-label="Reveal navigation"><Link to={`/seasons/${seasonId}`}>← Season home</Link><span>{result.seasonName}</span></nav>
    <h1>{rehearsal ? "Rehearsal" : "Your season, revealed."}</h1>
    {rehearsal && <p role="status" className="notice">Synthetic names and votes only. This does not change the live season.</p>}
    <div className="reveal-controls" role="group" aria-label="Results views">
      {(["show", "full", "personal"] as const).map(view => <button key={view} aria-pressed={mode === view} onClick={() => switchMode(view)}>{view === "show" ? "Group show" : view === "full" ? "Full results" : "My results"}</button>)}
    </div>
    {mode === "show" && <GroupShow key={`${identity!.id}:${seasonId}:${rehearsal}`} result={result} accountId={identity!.id} rehearsal={rehearsal} onFull={() => switchMode("full")} />}
    {mode === "full" && <FullResults result={result} />}
    {mode === "personal" && (viewerEligible ? <PersonalResults result={result} accountId={rehearsal ? "synthetic-0" : identity!.id} />
      : <section className="reveal-results personal-results"><div className="result-heading"><p className="eyebrow">Your Hardstyle year</p><h2>My Results unavailable</h2><p>Your membership was not in this season’s frozen eligibility snapshot at LOCKED. You can still explore the Group Show and Full Results.</p></div></section>)}
  </div>;
}
