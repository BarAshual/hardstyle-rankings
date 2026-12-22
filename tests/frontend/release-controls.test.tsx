import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { calculateReveal, type RevealInput } from "../../src/domain/reveal";
import { PersonalSoundtrack } from "../../src/PersonalSoundtrack";
import { FriendSound } from "../../src/FriendSound";

vi.mock("../../src/auth", () => ({ useAuth: () => ({ api: {} }) }));
const data: RevealInput = { seasonId: "synthetic", seasonName: "Synthetic 2026", members: [{ id: "a", nickname: "Guest A" }, { id: "b", nickname: "Guest B" }], tracks: [{ id: "song", title: "Fictional Song", artists: ["Demo Artist"] }], votes: [{ memberId: "a", trackId: "song", choice: "SUPER_LIKE" }, { memberId: "b", trackId: "song", choice: "LIKE" }] };
const result = calculateReveal(data);
afterEach(() => vi.restoreAllMocks());

it("uses Strengthened and Dry, hides account integration, and copies the song list", async () => {
  const writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  render(<PersonalSoundtrack result={result} accountId="a" />);
  fireEvent.click(screen.getByText("Fine-tune your playlist"));
  const options = screen.getAllByRole("option").map(option => option.textContent);
  expect(options).toContain("Strengthened"); expect(options).toContain("Dry");
  expect(options).not.toContain("Main group ranking"); expect(options).not.toContain("Alternate group ranking");
  expect(screen.queryByRole("button", { name: /connect|create|make.*spotify|disconnect/i })).toBeNull();
  expect(screen.queryByText(/coming soon/i)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Copy text" }));
  await screen.findByRole("button", { name: "Text copied" });
  expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Fictional Song"));
  expect(screen.getByRole("button", { name: "Save my song list" })).toBeEnabled();
});

it("keeps friendship consent and text export while hiding account integration", () => {
  render(<FriendSound result={result} accountId="a" />);
  fireEvent.click(screen.getByText("Change our mix"));
  const section = screen.getByText("Our Sound", { selector: "h3" }).closest("section")!;
  const options = within(section).getAllByRole("option").map(option => option.textContent);
  expect(options).toContain("Strengthened"); expect(options).toContain("Dry");
  expect(options).not.toContain("Main group ranking"); expect(options).not.toContain("Alternate group ranking");
  expect(within(section).getByRole("checkbox", { name: /consenting friends/i })).toBeInTheDocument();
  expect(within(section).getByRole("button", { name: "Save our song list" })).toBeInTheDocument();
  expect(within(section).queryByRole("button", { name: /spotify|connect|create/i })).toBeNull();
});
