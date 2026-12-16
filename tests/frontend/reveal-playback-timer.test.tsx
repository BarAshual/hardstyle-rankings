import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GroupShow } from "../../src/Reveal";
import { calculateReveal } from "../../src/domain/reveal";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });
describe("host motion timer", () => {
  it("pauses the entrance, never reveals an answer automatically, and clears timers on unmount", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.useFakeTimers();
    const result = calculateReveal({ seasonId: "s", seasonName: "Synthetic", members: [{ id: "m", nickname: "Member" }],
      tracks: [{ id: "t", title: "Track", artists: ["Artist"] }], votes: [{ memberId: "m", trackId: "t", choice: "LIKE" }] });
    const view = render(<GroupShow result={result} accountId="host" rehearsal onFull={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Start show" }));
    expect(screen.getByRole("button", { name: "Finish entrance" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByRole("button", { name: "Finish entrance" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    act(() => vi.advanceTimersByTime(450));
    expect(screen.getByRole("button", { name: "Reveal answer" })).toBeInTheDocument();
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
