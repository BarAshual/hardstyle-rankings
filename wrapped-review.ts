import { calculateReveal, type RevealInput } from "./src/domain/reveal";
import { buildWrapped } from "./src/domain/wrapped";
import { renderWrapped, type Format } from "./src/wrapped-render";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/dm-sans/600.css";

const members = Array.from({ length: 8 }, (_, i) => ({ id: `fixture-${i}`, nickname: `Guest ${i + 1}` }));
const names = ["Fever Dream", "Jurassic", "Set Me Free", "Into the Night", "Electric Heart", "The Last Dance"];
const tracks = Array.from({ length: 120 }, (_, i) => ({ id: `fictional-${String(i).padStart(3, "0")}`, title: names[i] ?? `Fictional Track ${i + 1}`, artists: [`Demo Artist ${i % 7 + 1}`] }));
const votes: RevealInput["votes"] = [];
for (let i = 0; i < tracks.length; i++) for (let j = 0; j < members.length; j++) {
  if ((i + j * 7) % 19 === 0) continue;
  const n = (i * 13 + j * 11) % 17;
  votes.push({ trackId: tracks[i].id, memberId: members[j].id, choice: n < 2 ? "SUPER_LIKE" : n < 10 ? "LIKE" : "PASS" });
}
const result = calculateReveal({ seasonId: "synthetic", seasonName: "Synthetic 2026", members, tracks, votes });
const cards = buildWrapped(result, members[0].id, "strengthened");
async function draw() {
  await document.fonts.ready;
  const root = document.getElementById("root")!;
  for (const format of ["story", "feed"] as Format[]) {
    const title = document.createElement("h2"); title.textContent = format === "story" ? "Story · 1080 × 1920" : "Feed · 1080 × 1350"; root.append(title);
    const row = document.createElement("section"); root.append(row);
    for (const card of cards) {
      const block = document.createElement("article"); const name = document.createElement("h3"); name.textContent = card.title; block.append(name);
      if (card.available) { const canvas = document.createElement("canvas"); renderWrapped(canvas, card, format, "", 0, "Strengthened"); canvas.dataset.kind = card.kind; canvas.dataset.format = format; block.append(canvas); }
      else { const p = document.createElement("p"); p.textContent = card.reason ?? "Unavailable"; block.append(p); }
      row.append(block);
    }
  }
}
draw();
