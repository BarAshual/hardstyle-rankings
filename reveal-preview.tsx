import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./src/auth";
import { Reveal } from "./src/Reveal";
import type { API, Home } from "./src/api";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/600.css";
import "@fontsource/dm-sans/700.css";
import "./src/styles.css";

const seasonId = "20000000-0000-0000-0000-000000000001";
const memberId = "synthetic-preview-member";
const home: Home = {
  season: { id: seasonId, name: "Synthetic rehearsal", year: 2026, state: "VOTING" },
  role: "member",
  nickname: "Preview member",
  progress: { active_tracks: 0, rated: 0, unrated: 0, super_likes_used: 0, super_likes_available: 0, completion_percent: null },
};
const api = {
  restore: async () => ({ id: memberId }),
  subscribe: () => () => {},
  home: async () => home,
} as unknown as API;

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <MemoryRouter initialEntries={[`/seasons/${seasonId}/rehearsal`]}>
      <AuthProvider api={api}>
        <div className="app-shell">
          <header><a className="wordmark" href="./reveal-preview.html" aria-label="Synthetic Reveal preview home">HARDSTYLE RANKINGS</a></header>
          <main><Routes><Route path="/seasons/:seasonId/rehearsal" element={<Reveal rehearsal />} /></Routes></main>
          <footer>HARDSTYLE RANKINGS <span>FOR THE CREW.</span></footer>
        </div>
      </AuthProvider>
    </MemoryRouter>
  </React.StrictMode>,
);
