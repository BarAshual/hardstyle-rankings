import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { calculateReveal, type RevealInput } from "../../src/domain/reveal";
import { GroupSpotify } from "../../src/GroupSpotify";

function result(seasonId: string) {
  const data: RevealInput = { seasonId, seasonName: "Hardstyle 2026", members: [{ id: "a", nickname: "Fixture" }], tracks: Array.from({ length: 35 }, (_, i) => ({ id: `t${i}`, title: `Fictional ${i}`, artists: ["Demo"] })), votes: [] };
  data.votes.push({ memberId: "a", trackId: "t0", choice: "SUPER_LIKE" });
  return calculateReveal(data);
}
describe("season-specific group listening", () => {
  it("never assigns the official playlists to a different 2026 season", () => {
    render(<GroupSpotify result={result("other-season-in-2026")} />);
    expect(screen.queryByText("Open in Spotify")).toBeNull();
  });
  it("shows tied counts and approved links only for the exact official season", () => {
    render(<GroupSpotify result={result("5811d7cb-931a-4be8-957f-f5b1129fdc97")} />);
    expect(screen.getByRole("link", { name: /Top 30 · 35 tracks/ }).getAttribute("href")).toContain("7xxOwMAbDD82KskUXimafj");
    expect(screen.getByText(/Turn shuffle off/)).toBeInTheDocument();
  });
});
