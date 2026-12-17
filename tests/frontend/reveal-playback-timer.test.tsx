import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GroupShow } from "../../src/Reveal";
import { calculateReveal } from "../../src/domain/reveal";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); });
describe("manual show playback", () => {
  it("never changes a question or answer as time passes", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.useFakeTimers();
    const result = calculateReveal({ seasonId: "s", seasonName: "Synthetic", members: [{ id: "m", nickname: "Member" }],
      tracks: [{ id: "t", title: "Track", artists: ["Artist"] }], votes: [{ memberId: "m", trackId: "t", choice: "LIKE" }] });
    const view = render(<GroupShow result={result} accountId="host" rehearsal onFull={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Start show" }));
    expect(screen.getByRole("button", { name: "Reveal answer" })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole("button", { name: "Reveal answer" })).toBeInTheDocument();
    expect(document.querySelector(".reveal-answer")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reveal answer" }));
    expect(document.querySelector(".reveal-answer")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(60_000));
    expect(document.querySelector(".reveal-answer")).toBeInTheDocument();
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
