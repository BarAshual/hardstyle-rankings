import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { GroupShow } from "../../src/Reveal";
import type { API, Home, Identity } from "../../src/api";
import type { RevealInput } from "../../src/domain/reveal";
import { calculateReveal } from "../../src/domain/reveal";
import { buildMoments } from "../../src/domain/reveal-moments";

const sid = "20000000-0000-0000-0000-000000000001";
const identity: Identity = { id: "member-one" };
const data: RevealInput = {
  seasonId: sid, seasonName: "Synthetic reveal",
  members: [{ id: identity.id, nickname: "One" }, { id: "member-two", nickname: "Two" }],
  tracks: [{ id: "track-a", title: "First synthetic song", artists: ["Long synthetic artist name"] },
    { id: "track-b", title: "Second synthetic song", artists: ["Another artist"] }],
  votes: [{ memberId: identity.id, trackId: "track-a", choice: "SUPER_LIKE" },
    { memberId: "member-two", trackId: "track-a", choice: "LIKE" },
    { memberId: identity.id, trackId: "track-b", choice: "PASS" }],
};
function fake(currentIdentity: Identity = identity) {
  const home: Home = { season: { id: sid, name: "Synthetic reveal", year: 2026, state: "REVEAL" },
    role: "member", nickname: "One", progress: { active_tracks: 2, rated: 2, unrated: 0,
      super_likes_used: 1, super_likes_available: 9, completion_percent: 100 } };
  return {
    restore: vi.fn().mockResolvedValue(currentIdentity), subscribe: vi.fn().mockReturnValue(() => {}),
    signIn: vi.fn(), signOut: vi.fn(), complete: vi.fn(), memberships: vi.fn(),
    inspect: vi.fn(), accept: vi.fn(), home: vi.fn().mockResolvedValue(home),
    adminSeason: vi.fn().mockResolvedValue({}),
    revealDataset: vi.fn().mockResolvedValue(data),
  } as unknown as API;
}
function mount(api: API, path = `/seasons/${sid}/results`) {
  return render(<MemoryRouter initialEntries={[path]}><App api={api} /></MemoryRouter>);
}
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("Reveal routes", () => {
  it("shows a no-star track as a bounded metric scene instead of a giant joined title", async () => {
    const api = fake();
    const members = Array.from({ length: 7 }, (_, index) => ({ id: `no-star-member-${index}`, nickname: `Guest ${index + 1}` }));
    const tracks = ["DARK REDEMPTION - LIVE EDIT", "Four Elements (Synthetic Festival Friday O.S.T.)"].map((title, index) =>
      ({ id: `no-star-track-${index}`, title, artists: [`Artist ${index + 1}`], artwork_url: `https://i.scdn.co/image/synthetic${index}` }));
    const votes = tracks.flatMap(track => members.map((member, index) =>
      ({ memberId: member.id, trackId: track.id, choice: index === 6 ? "PASS" as const : "LIKE" as const })));
    vi.mocked(api.revealDataset!).mockResolvedValue({ seasonId: sid, seasonName: "Synthetic no-star stories", members, tracks, votes });
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let step = 0; step < 20 && !screen.queryByText("How many liked it?"); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue/ }));
    expect(screen.getByLabelText("Track in this story")).toHaveTextContent(tracks[0].title);
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const answer = document.querySelector(".reveal-answer")!;
    expect(answer.querySelector(".reveal-stat-answer strong")).toHaveTextContent("6/7");
    expect(answer).toHaveTextContent("7 of 7 eligible members rated it");
    expect(answer.querySelector("h3")).not.toBeInTheDocument();
    expect(answer).not.toHaveTextContent("DARK REDEMPTION - LIVE EDIT / Four Elements");
  });
  it("labels the actual-rating denominator when two eligible members did not rate", async () => {
    const api = fake();
    const members = Array.from({ length: 7 }, (_, index) => ({ id: `sparse-member-${index}`, nickname: `Guest ${index + 1}` }));
    const track = { id: "sparse-track", title: "Synthetic sparse favorite", artists: ["Artist"] };
    const votes = members.slice(0, 5).map(member => ({ memberId: member.id, trackId: track.id, choice: "LIKE" as const }));
    vi.mocked(api.revealDataset!).mockResolvedValue({ seasonId: sid, seasonName: "Sparse synthetic scene", members, tracks: [track], votes });
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let step = 0; step < 20 && !screen.queryByText("How many liked it?"); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue/ }));
    expect(screen.getByRole("heading", { name: "No stars, still loved" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const answer = document.querySelector(".reveal-answer")!;
    expect(answer.querySelector(".reveal-stat-answer strong")).toHaveTextContent("5/5");
    expect(answer).toHaveTextContent("5 of 7 eligible members rated it");
    expect(answer).not.toHaveTextContent("5/7");
  });
  it("keeps a synthetic rank-27 tie at six points without joining track names", async () => {
    const api = fake();
    const members = Array.from({ length: 7 }, (_, index) => ({ id: `voter-${index}`, nickname: `Guest ${index + 1}` }));
    const tracks = Array.from({ length: 28 }, (_, index) => ({ id: `rank-track-${String(index).padStart(2, "0")}`,
      title: index < 26 ? `Higher track ${index + 1}` : index === 26 ? "First very long synthetic live edition title" : "Second very long synthetic festival soundtrack title",
      artists: index < 26 ? ["Higher Artist"] : [`Tied Artist ${index - 25}`], artwork_url: null }));
    const votes = tracks.flatMap((track, index) => members.slice(0, index < 26 ? 7 : 6).map(member =>
      ({ trackId: track.id, memberId: member.id, choice: "LIKE" as const })));
    const fixture: RevealInput = { seasonId: sid, seasonName: "Synthetic rank 27", members, tracks, votes };
    const ranked = calculateReveal(fixture);
    expect(ranked.tracks.filter(track => track.strengthenedRank === 27)).toHaveLength(2);
    vi.mocked(api.revealDataset!).mockResolvedValue(fixture);
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let step = 0; step < 20 && !screen.queryByText("Which tracks share #27?"); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue/ }));
    expect(screen.getByText("Which tracks share #27?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const answer = document.querySelector(".reveal-answer")!;
    expect(answer.querySelector("h3")).toHaveTextContent("#27");
    expect(answer).toHaveTextContent("2 tracks share this rank · 6 points");
    expect(answer.textContent?.match(/6 points/g)).toHaveLength(1);
    const cards = screen.getByLabelText("Revealed ranking tracks");
    expect(cards.children).toHaveLength(2);
    expect(cards.children[0]).toHaveTextContent(tracks[26].title);
    expect(cards.children[0]).toHaveTextContent("Tied Artist 1");
    expect(cards.children[1]).toHaveTextContent(tracks[27].title);
    expect(cards.children[1]).toHaveTextContent("Tied Artist 2");
    expect(answer.querySelector("h3")).not.toHaveTextContent(tracks[26].title);
  });
  it.each([2, 3, 11])("shows %i tied tracks as separate cards with one shared rank and score", async (count) => {
    const api = fake();
    const tracks = Array.from({ length: count }, (_, index) => ({
      id: `tie-${String(index).padStart(2, "0")}`,
      title: index === 0 ? "An Exceptionally Long Synthetic Track Name With A Festival Edition Suffix" : `Synthetic 曲 ${index + 1}`,
      artists: [`Artist ${index + 1}`, "Second Credit"],
      artwork_url: index === 1 ? null : `https://i.scdn.co/image/synthetic${index}`,
    }));
    vi.mocked(api.revealDataset!).mockResolvedValue({ seasonId: sid, seasonName: "Synthetic tied ranking",
      members: [{ id: identity.id, nickname: "One" }], tracks, votes: [] });
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    expect(screen.getByText("Which tracks share #1?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const answer = document.querySelector(".reveal-answer")!;
    expect(answer.querySelector("h3")).toHaveTextContent("#1");
    expect(answer).toHaveTextContent(`${count} tracks share this rank · 0 points`);
    expect(answer.textContent?.match(/0 points/g)).toHaveLength(1);
    const gallery = screen.getByLabelText("Revealed ranking tracks");
    expect(gallery.children).toHaveLength(Math.min(count, 4));
    expect(gallery.children[0]).toHaveTextContent(tracks[0].title);
    expect(gallery.children[0]).toHaveTextContent("Artist 1, Second Credit");
    expect(gallery.querySelector("img")).toHaveAttribute("src", tracks[0].artwork_url);
    expect(gallery.children[1].querySelector(".track-art.placeholder")).toBeInTheDocument();
    if (count <= 4) {
      expect(screen.queryByRole("navigation", { name: "Tied ranking pages" })).not.toBeInTheDocument();
    } else {
      expect(screen.getByText(`Page 1 of 3 · tracks 1–4 of ${count}`)).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Next tracks" }));
      expect(gallery.children[0]).toHaveTextContent(tracks[4].title);
      await userEvent.click(screen.getByRole("button", { name: "Next tracks" }));
      expect(gallery.children).toHaveLength(3);
      expect(gallery.children[2]).toHaveTextContent(tracks[10].title);
      expect(screen.getByRole("button", { name: "Next tracks" })).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: "Previous tracks" }));
      expect(gallery.children[0]).toHaveTextContent(tracks[4].title);
    }
  });
  it("presents ten equally divisive tracks as paged artwork cards with the boundary tie note", async () => {
    const api = fake();
    const members = Array.from({ length: 7 }, (_, index) => ({ id: `divisive-voter-${index}`, nickname: `Guest ${index + 1}` }));
    const tracks = Array.from({ length: 12 }, (_, index) => ({ id: `divisive-${String(index).padStart(2, "0")}`,
      title: `Synthetic split track ${index + 1}`, artists: [`Artist ${index + 1}`], artwork_url: `https://i.scdn.co/image/divisive${index}` }));
    const fixture: RevealInput = { seasonId: sid, seasonName: "Synthetic divisive tie", members, tracks,
      votes: tracks.flatMap(track => members.map((member, index) => ({ trackId: track.id, memberId: member.id, choice: index < 4 ? "LIKE" as const : "PASS" as const }))) };
    expect(calculateReveal(fixture).divisive.omittedBoundaryTies).toBe(2);
    vi.mocked(api.revealDataset!).mockResolvedValue(fixture);
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let step = 0; step < 35 && !screen.queryByRole("heading", { name: "This divided us" }); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue|More tracks/ }));
    expect(screen.getByRole("heading", { name: "This divided us" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Most divisive tracks")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const gallery = screen.getByLabelText("Most divisive tracks");
    expect(gallery.children).toHaveLength(4);
    expect(gallery.children[0].querySelector("img")).toHaveAttribute("src", tracks[0].artwork_url);
    expect(document.querySelector(".reveal-answer h3")).not.toBeInTheDocument();
    expect(document.querySelector(".reveal-answer")).toHaveTextContent("2 more tied at the ten-track boundary");
    await userEvent.click(screen.getByRole("button", { name: "More tracks →" }));
    expect(gallery.children[0]).toHaveTextContent("Synthetic split track 5");
    await userEvent.click(screen.getByRole("button", { name: "More tracks →" }));
    expect(gallery.children).toHaveLength(2);
  });
  it("shows both close-ranking tracks as cards and reveals their scores after the guess", async () => {
    const api = fake();
    const members = Array.from({ length: 7 }, (_, index) => ({ id: `margin-voter-${index}`, nickname: `Guest ${index + 1}` }));
    const tracks = ["Top synthetic track", "Next synthetic track"].map((title, index) => ({ id: `margin-${index}`, title,
      artists: [`Artist ${index}`], artwork_url: `https://i.scdn.co/image/margin${index}` }));
    const fixture: RevealInput = { seasonId: sid, seasonName: "Synthetic margin", members, tracks,
      votes: tracks.flatMap((track, index) => members.slice(0, 4 - index).map(member => ({ trackId: track.id, memberId: member.id, choice: "LIKE" as const }))) };
    vi.mocked(api.revealDataset!).mockResolvedValue(fixture);
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let step = 0; step < 20 && !screen.queryByRole("heading", { name: "So close" }); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue/ }));
    const before = screen.getByLabelText("Tracks in this question");
    expect(before.children).toHaveLength(2);
    expect(before).not.toHaveTextContent("4 points");
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const after = screen.getByLabelText("Neighboring ranked tracks");
    expect(after.children).toHaveLength(2);
    expect(after).toHaveTextContent("4 points");
    expect(after).toHaveTextContent("3 points");
  });
  it("reveals a unique three-star voter through three track cards, one host step at a time", async () => {
    const api = fake();
    const members = [{ id: "mystery", nickname: "Mystery DJ" }, ...Array.from({ length: 6 }, (_, index) => ({ id: `other-${index}`, nickname: `Guest ${index + 1}` }))];
    const tracks = Array.from({ length: 3 }, (_, index) => ({ id: `fingerprint-${index}`, title: `Fingerprint track ${index + 1}`,
      artists: [`Artist ${index + 1}`], artwork_url: `https://i.scdn.co/image/fingerprint${index}` }));
    const fixture: RevealInput = { seasonId: sid, seasonName: "Synthetic three-star identity", members, tracks,
      votes: tracks.flatMap(track => members.map((member, index) => ({ trackId: track.id, memberId: member.id, choice: index === 0 ? "SUPER_LIKE" as const : "LIKE" as const }))) };
    expect(calculateReveal(fixture).showInsights.some(story => story.kind === "identity_three")).toBe(true);
    vi.mocked(api.revealDataset!).mockResolvedValue(fixture);
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let step = 0; step < 25 && !screen.queryByRole("heading", { name: "Whose choices?" }); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue/ }));
    const clues = screen.getByLabelText("Super Liked track clues");
    expect(clues.children).toHaveLength(1);
    expect(document.querySelector(".reveal-stage")).not.toHaveTextContent("Mystery DJ");
    await userEvent.click(screen.getByRole("button", { name: "Show second track" }));
    expect(screen.getByLabelText("Super Liked track clues").children).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Show third track" }));
    expect(screen.getByLabelText("Super Liked track clues").children).toHaveLength(3);
    expect(document.querySelector(".reveal-stage")).not.toHaveTextContent("Mystery DJ");
    await userEvent.click(screen.getByRole("button", { name: "Audience guess" }));
    expect(document.querySelector(".reveal-stage")).not.toHaveTextContent("Mystery DJ");
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(screen.getByLabelText("Three Super Liked tracks").children).toHaveLength(3);
    expect(document.querySelector(".reveal-answer")).toHaveTextContent("Mystery DJ");
  });
  it("names the shared-love pair without showing the answer track before the reveal", async () => {
    const api = fake();
    const members = [{ id: "a", nickname: "Alex" }, { id: "b", nickname: "Blair" }];
    const tracks = Array.from({ length: 30 }, (_, index) => ({ id: `shared-${String(index).padStart(2, "0")}`,
      title: `Shared candidate ${index}`, artists: [`Artist ${index}`], artwork_url: `https://i.scdn.co/image/shared${index}` }));
    const fixture: RevealInput = { seasonId: sid, seasonName: "Synthetic shared love", members, tracks,
      votes: tracks.flatMap((track, index) => [
        { trackId: track.id, memberId: "a", choice: index <= 15 ? index < 3 ? "SUPER_LIKE" as const : "LIKE" as const : "PASS" as const },
        { trackId: track.id, memberId: "b", choice: index >= 15 ? "LIKE" as const : "PASS" as const },
      ]) };
    const shared = calculateReveal(fixture).showInsights.find(story => story.kind === "unexpected_shared_love");
    expect(shared?.question).toBe("Which track did Alex and Blair both love?");
    vi.mocked(api.revealDataset!).mockResolvedValue(fixture);
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let step = 0; step < 80 && !screen.queryByRole("heading", { name: "Unexpected shared love" }); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue|More tracks/ }));
    expect(screen.getByText("Which track did Alex and Blair both love?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Track in this story")).not.toBeInTheDocument();
    expect(document.querySelector(".reveal-stage")).not.toHaveTextContent("Shared candidate 15");
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(screen.getByLabelText("Revealed track")).toHaveTextContent("Shared candidate 15");
    expect(screen.getByLabelText("Revealed track").querySelector("img")).toHaveAttribute("src", tracks[15].artwork_url);
  });
  it("asks who starred each track in a grouped star story and shows each title once", async () => {
    const members = Array.from({ length: 4 }, (_, index) => ({ id: `star-voter-${index}`, nickname: `Voter ${index + 1}` }));
    const tracks = Array.from({ length: 3 }, (_, index) => ({ id: `grouped-star-${index}`, title: `Synthetic star track ${index + 1}`,
      artists: [`Artist ${index + 1}`], artwork_url: `https://i.scdn.co/image/groupedstar${index}` }));
    const fixture: RevealInput = { seasonId: sid, seasonName: "Synthetic grouped stars", members, tracks,
      votes: tracks.flatMap((track, trackIndex) => members.map((member, memberIndex) => ({ trackId: track.id, memberId: member.id,
        choice: trackIndex === memberIndex ? "SUPER_LIKE" as const : "LIKE" as const }))) };
    const calculated = calculateReveal(fixture);
    const isolated = { ...calculated, showInsights: calculated.showInsights.filter(story => story.kind === "star_performer") };
    expect(isolated.showInsights).toHaveLength(3);
    expect(buildMoments(isolated).some(moment => moment.kind === "theme_bundle" && moment.stories[0].kind === "star_performer")).toBe(true);
    render(<GroupShow result={isolated} accountId={identity.id} rehearsal onFull={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Start show" }));
    for (let step = 0; step < 20 && !screen.queryByText("Who gave each track a Super Like?"); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue/ }));
    expect(screen.getByText("Who gave each track a Super Like?")).toBeInTheDocument();
    expect(screen.getByLabelText("Tracks in this question").children).toHaveLength(3);
    expect(document.querySelector(".reveal-stage")).not.toHaveTextContent("Voter 1");
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const gallery = screen.getByLabelText("Results in this theme");
    expect(gallery.children).toHaveLength(3);
    expect(gallery).toHaveTextContent("Super Liked by Voter 1");
    expect(gallery.children[0].textContent?.match(/Synthetic star track 1/g)).toHaveLength(1);
    expect(document.querySelector(".reveal-answer")).not.toHaveTextContent("3 separate results share this insight theme");
  });
  it("explains a grouped ranking shift once and keeps answer tracks hidden until reveal", async () => {
    const members = Array.from({ length: 7 }, (_, index) => ({ id: `boost-voter-${index}`, nickname: `Voter ${index + 1}` }));
    const tracks = Array.from({ length: 16 }, (_, index) => ({ id: `boost-${String(index).padStart(2, "0")}`,
      title: index < 13 ? `Dry leader ${index + 1}` : `Climber ${index - 12}`, artists: [`Artist ${index + 1}`] }));
    const fixture: RevealInput = { seasonId: sid, seasonName: "Synthetic method comparison", members, tracks,
      votes: tracks.flatMap((track, trackIndex) => members.map((member, memberIndex) => ({ trackId: track.id, memberId: member.id,
        choice: trackIndex < 13 ? memberIndex < 2 ? "SUPER_LIKE" as const : "PASS" as const
          : memberIndex === 0 ? "SUPER_LIKE" as const : "LIKE" as const }))) };
    const calculated = calculateReveal(fixture);
    expect(calculated.tracks.filter(track => track.title.startsWith("Climber")).map(track => [track.dryRank, track.strengthenedRank])).toEqual([[14, 1], [14, 1], [14, 1]]);
    const isolated = { ...calculated, showInsights: calculated.showInsights.filter(story => story.kind === "ranking_boost") };
    expect(isolated.showInsights).toHaveLength(3);
    expect(buildMoments(isolated).some(moment => moment.kind === "theme_bundle" && moment.stories[0].kind === "ranking_boost")).toBe(true);
    render(<GroupShow result={isolated} accountId={identity.id} rehearsal onFull={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Start show" }));
    for (let step = 0; step < 40 && !screen.queryByText("Which tracks climbed in the strengthened ranking?"); step++)
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue|More tracks/ }));
    expect(screen.getByText("Which tracks climbed in the strengthened ranking?")).toBeInTheDocument();
    expect(screen.queryByLabelText("Tracks in this question")).not.toBeInTheDocument();
    expect(document.querySelector(".reveal-stage")).not.toHaveTextContent("Climber 1");
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    const answer = document.querySelector(".reveal-answer")!;
    expect(answer).toHaveTextContent("↑ 13 places");
    expect(answer).toHaveTextContent("3 tracks moved from dry #14 to strengthened #1");
    expect(answer).toHaveTextContent("The votes are the same");
    const gallery = screen.getByLabelText("Results in this theme");
    expect(gallery.children).toHaveLength(3);
    expect(gallery.children[0].textContent?.match(/Climber 1/g)).toHaveLength(1);
  });
  it("keeps the lone passer's track identity before and after the answer", async () => {
    const api = fake();
    const members = Array.from({ length: 7 }, (_, i) => ({ id: `synthetic-member-${i}`, nickname: `Guest ${i + 1}` }));
    const fixture: RevealInput = {
      seasonId: sid, seasonName: "Synthetic seven voter reveal", members,
      tracks: [{ id: "synthetic-lone-pass", title: "A Very Long Synthetic Track Title Across The Entire Party Screen", artists: ["First Artist", "Second Artist"], artwork_url: "https://i.scdn.co/image/synthetic" }],
      votes: members.map((member, i) => ({ memberId: member.id, trackId: "synthetic-lone-pass", choice: i === 6 ? "PASS" as const : "LIKE" as const })),
    };
    vi.mocked(api.revealDataset!).mockResolvedValue(fixture);
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let i = 0; i < 12 && !screen.queryByRole("heading", { name: "Missing from the picture" }); i++) {
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment/ }));
    }
    expect(screen.getByRole("heading", { name: "Missing from the picture" })).toBeInTheDocument();
    expect(screen.getByLabelText("Track in this story")).toHaveTextContent(fixture.tracks[0].title);
    expect(screen.getByLabelText("Track in this story")).toHaveTextContent("First Artist, Second Artist");
    expect(screen.getByLabelText("Track in this story").querySelector("img")).toHaveAttribute("src", "https://i.scdn.co/image/synthetic");
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(screen.getByLabelText("Track in this story")).toHaveTextContent(fixture.tracks[0].title);
    expect(document.querySelector(".reveal-answer")).toHaveTextContent("Guest 7");
    expect(document.querySelector(".reveal-answer")).toHaveTextContent("6 loved; one passed");
  });
  it("uses a readable identity fallback when optional track metadata is blank", async () => {
    const api = fake();
    const members = Array.from({ length: 7 }, (_, i) => ({ id: `blank-member-${i}`, nickname: `Guest ${i + 1}` }));
    vi.mocked(api.revealDataset!).mockResolvedValue({
      seasonId: sid, seasonName: "Synthetic missing metadata", members,
      tracks: [{ id: "blank-track", title: "", artists: [] }],
      votes: members.map((member, i) => ({ memberId: member.id, trackId: "blank-track", choice: i === 6 ? "PASS" as const : "LIKE" as const })),
    });
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let i = 0; i < 12 && !screen.queryByRole("heading", { name: "Missing from the picture" }); i++) {
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment/ }));
    }
    expect(screen.getByLabelText("Track in this story")).toHaveTextContent("Untitled track");
    expect(screen.getByLabelText("Track in this story")).toHaveTextContent("Artist unavailable");
    expect(screen.getByLabelText("Track in this story").querySelector(".track-art.placeholder")).toBeInTheDocument();
  });
  it("uses a factual optional star clue and lets the host skip or replay it", async () => {
    const api = fake();
    vi.mocked(api.revealDataset!).mockResolvedValue({
      seasonId: sid, seasonName: "Synthetic star clue", members: data.members,
      tracks: [{ id: "star-a", title: "First Star", artists: ["Lead", "Guest"] }, { id: "star-b", title: "Second Star", artists: ["Another DJ"] }],
      votes: [
        { memberId: identity.id, trackId: "star-a", choice: "SUPER_LIKE" },
        { memberId: identity.id, trackId: "star-b", choice: "SUPER_LIKE" },
        { memberId: "member-two", trackId: "star-a", choice: "LIKE" },
        { memberId: "member-two", trackId: "star-b", choice: "LIKE" },
      ],
    });
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let i = 0; i < 20 && !screen.queryByRole("heading", { name: "Behind the star" }); i++) {
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment|Show clue/ }));
    }
    expect(screen.getByRole("heading", { name: "Behind the star" })).toBeInTheDocument();
    expect(screen.getByLabelText("Track in this story")).toHaveTextContent(/First Star|Second Star/);
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show clue" }));
    expect(screen.getByText(/The same member also Super Liked/)).toBeInTheDocument();
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Replay moment" }));
    expect(screen.queryByText(/The same member also Super Liked/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Skip clue" }));
    expect(document.querySelector(".reveal-answer")).toHaveTextContent("One");
    await userEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(screen.getByText(/The same member also Super Liked/)).toBeInTheDocument();
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
  });
  it("shows every Super Like voter and omits an ambiguous star clue", async () => {
    const api = fake();
    vi.mocked(api.revealDataset!).mockResolvedValue({
      seasonId: sid, seasonName: "Synthetic shared star", members: data.members,
      tracks: [{ id: "shared-star", title: "Shared Star", artists: ["DJ One"] }],
      votes: data.members.map(member => ({ memberId: member.id, trackId: "shared-star", choice: "SUPER_LIKE" as const })),
    });
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    for (let i = 0; i < 12 && !screen.queryByRole("heading", { name: "Behind the star" }); i++) {
      await userEvent.click(screen.getByRole("button", { name: /Reveal answer|Next moment/ }));
    }
    expect(screen.getByText("Who gave this track Super Likes?")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show clue" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(document.querySelector(".reveal-answer")).toHaveTextContent("One, Two");
  });
  it("retries a failed read without advancing show progress", async () => {
    const api = fake();
    vi.mocked(api.revealDataset!).mockRejectedValueOnce(new Error("network"));
    mount(api);
    expect(await screen.findByRole("heading", { name: "Results unavailable" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Group reveal" })).toBeInTheDocument();
    expect(api.revealDataset).toHaveBeenCalledTimes(2);
  });
  it("resumes a manual question after refresh, confirms restart, and opens full results directly", async () => {
    const api = fake();
    const view = mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    expect(screen.getByText(/Who loved the highest share/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(document.querySelector(".reveal-answer")).toBeInTheDocument();
    const stored = Object.entries(localStorage).find(([key]) => key.startsWith("hardstyle.show."));
    expect(stored?.[1]).toContain('"beatId":"answer"');
    expect(stored?.[1]).not.toContain("synthetic song");
    view.unmount();
    mount(api);
    await userEvent.click(await screen.findByRole("button", { name: "Continue show" }));
    expect(document.querySelector(".reveal-answer")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Full results" }));
    expect(await screen.findByRole("heading", { name: "The final ranking." })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Group show" }));
    await userEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirm restart" }));
    expect(screen.getByText(/Who loved the highest share/)).toBeInTheDocument();
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
  });
  it("loads rehearsal through admin authorization and never requests real results", async () => {
    const api = fake();
    mount(api, `/seasons/${sid}/rehearsal`);
    expect(await screen.findByRole("heading", { name: "Synthetic rehearsal" })).toBeInTheDocument();
    expect(api.adminSeason).toHaveBeenCalledWith(sid, identity.id);
    expect(api.revealDataset).not.toHaveBeenCalled();
  });
  it("denies a direct rehearsal URL when admin authorization fails", async () => {
    const api = fake();
    vi.mocked(api.adminSeason).mockRejectedValueOnce(new Error("season_admin_required"));
    mount(api, `/seasons/${sid}/rehearsal`);
    expect(await screen.findByRole("heading", { name: "Rehearsal unavailable" })).toBeInTheDocument();
    expect(api.revealDataset).not.toHaveBeenCalled();
  });
  it("does not disclose failed result payloads or cache them", async () => {
    const api = fake();
    vi.mocked(api.revealDataset!).mockRejectedValueOnce(new Error("PRIVATE BALLOT SHOULD NOT RENDER"));
    mount(api);
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.queryByText(/PRIVATE BALLOT/)).not.toBeInTheDocument();
    expect(Object.values(localStorage).join(" ")).not.toContain("PRIVATE BALLOT");
  });
  it("keeps personal counts, artwork cards, and choice filtering tied to existing votes", async () => {
    mount(fake(), `/seasons/${sid}/results?view=personal`);
    expect(await screen.findByRole("heading", { name: "Your year. Your sound." })).toBeInTheDocument();
    const stats = document.querySelector(".personal-stat-grid")!;
    expect(stats).toHaveTextContent("2 / 2");
    expect(stats).toHaveTextContent("1Super Likes");
    expect(stats).toHaveTextContent("1Passed");
    expect(document.querySelectorAll(".personal-gallery-card")).toHaveLength(1);
    expect(document.querySelectorAll(".personal-track-list")[1].children).toHaveLength(2);
    await userEvent.selectOptions(screen.getByLabelText("Choice"), "PASS");
    expect(document.querySelectorAll(".personal-track-list")[1].children).toHaveLength(1);
    expect(document.querySelectorAll(".personal-track-list")[1]).toHaveTextContent("Second synthetic song");
  });
  it("pages personal lists without changing vote totals and explains stories", async () => {
    const api = fake();
    const tracks = Array.from({ length: 23 }, (_, index) => ({ id: `personal-${String(index).padStart(2, "0")}`,
      title: `Personal track ${index + 1}`, artists: [`Artist ${index + 1}`] }));
    const votes: RevealInput["votes"] = tracks.map((track, index) => ({ memberId: identity.id, trackId: track.id,
      choice: index < 12 ? "SUPER_LIKE" : index < 18 ? "LIKE" : "PASS" }));
    vi.mocked(api.revealDataset!).mockResolvedValue({ seasonId: sid, seasonName: "Synthetic personal paging",
      members: [{ id: identity.id, nickname: "One" }], tracks, votes });
    mount(api, `/seasons/${sid}/results?view=personal`);
    expect(await screen.findByRole("heading", { name: "Your Super Likes" })).toBeInTheDocument();
    expect(document.querySelectorAll(".personal-gallery-card")).toHaveLength(10);
    expect(screen.getByRole("img", { name: /Vote mix: 52\.2% Super Likes, 26\.1% Likes, 21\.7% Passed/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next Super Likes page" }));
    expect(document.querySelectorAll(".personal-gallery-card")).toHaveLength(2);
    expect(screen.getByText("11–12 of 12")).toBeInTheDocument();
    expect(document.querySelectorAll(".personal-track-list")[0].children).toHaveLength(10);
    await userEvent.click(screen.getByRole("button", { name: "Next loved tracks page" }));
    expect(document.querySelectorAll(".personal-track-list")[0].children).toHaveLength(8);
    await userEvent.click(screen.getByRole("button", { name: "Next all choices page" }));
    expect(document.querySelectorAll(".personal-track-list")[1].children).toHaveLength(10);
    await userEvent.selectOptions(screen.getByLabelText("Choice"), "PASS");
    expect(screen.queryByText("1–5 of 5")).not.toBeInTheDocument();
    expect(document.querySelectorAll(".personal-track-list")[1].children).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "Next all choices page" })).not.toBeInTheDocument();
    let starStory = [...document.querySelectorAll(".result-story-card")].find(card => card.textContent?.includes("Who gave this track a Super Like?"));
    for (let page = 0; !starStory && page < 5; page++) {
      await userEvent.click(screen.getByRole("button", { name: "Next your stories page" }));
      starStory = [...document.querySelectorAll(".result-story-card")].find(card => card.textContent?.includes("Who gave this track a Super Like?"));
    }
    expect(starStory).toHaveTextContent("The track");
  });
  it("isolates saved show progress by account and rejects a mismatched season payload", async () => {
    const first = fake();
    const view = mount(first);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    view.unmount();
    const second = fake({ id: "another-member" });
    const secondView = mount(second);
    expect(await screen.findByRole("button", { name: "Start show" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue show" })).not.toBeInTheDocument();
    secondView.unmount();
    const wrong = fake();
    vi.mocked(wrong.revealDataset!).mockResolvedValueOnce({ ...data, seasonId: "other-season" });
    mount(wrong);
    expect(await screen.findByRole("heading", { name: "Results unavailable" })).toBeInTheDocument();
  });
  it("does not resume stale progress when the calculated result changes", async () => {
    const first = fake();
    const view = mount(first);
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    view.unmount();
    const changed = fake();
    vi.mocked(changed.revealDataset!).mockResolvedValueOnce({ ...data, votes: data.votes.map(v => v.trackId === "track-b" && v.memberId === identity.id ? { ...v, choice: "LIKE" } : v) });
    mount(changed);
    expect(await screen.findByRole("button", { name: "Start show" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue show" })).not.toBeInTheDocument();
  });
  it("handles clicker arrows, hidden controls, and repeated input", async () => {
    mount(fake());
    await userEvent.click(await screen.findByRole("button", { name: "Start show" }));
    await userEvent.click(screen.getByRole("button", { name: "Hide controls" }));
    expect(screen.queryByRole("button", { name: "Reveal answer" })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight", repeat: true });
    expect(document.querySelector(".reveal-answer")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await userEvent.click(screen.getByRole("button", { name: "Show controls" }));
    expect(screen.getByText(/Manual show. Each step changes only/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Pause|Resume/ })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
  });
  it("places every top-30 story after its referenced ranking reveal and dry stories after podium", () => {
    const result = calculateReveal(data);
    const moments = buildMoments(result);
    const rankIndex = new Map(moments.filter(m => m.kind === "ranking").flatMap(m => m.tracks.map(t => [t.id, moments.indexOf(m)] as const)));
    const lastRanking = Math.max(...[...rankIndex.values()]);
    for (const [index, moment] of moments.entries()) if (moment.kind === "insight") {
      for (const trackId of moment.story.trackIds) if (rankIndex.has(trackId)) expect(index).toBeGreaterThan(rankIndex.get(trackId)!);
      if (moment.story.afterPodium) expect(index).toBeGreaterThan(lastRanking);
    }
  });
});
