// Deterministic local export review. Fictional ballots only; never touches a backend.
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { createCanvas, GlobalFonts } from "/Users/barashual/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas/index.js";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "previews", "wrapped-synthetic");
const compiled = "/private/tmp/hardstyle-wrapped-synthetic-compiler";
await fs.mkdir(out, { recursive: true });
await fs.mkdir(compiled, { recursive: true });
for (const [file, name] of [["src/domain/reveal.ts", "reveal"], ["src/domain/wrapped.ts", "wrapped"], ["src/wrapped-render.ts", "renderer"]]) {
  const source = await fs.readFile(path.join(root, file), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  await fs.writeFile(path.join(compiled, `${name}.mjs`), js);
}
GlobalFonts.registerFromPath(path.join(root, "node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2"), "Barlow Condensed");
GlobalFonts.registerFromPath(path.join(root, "node_modules/@fontsource/dm-sans/files/dm-sans-latin-600-normal.woff2"), "DM Sans");
const { calculateReveal } = await import(pathToFileURL(path.join(compiled, "reveal.mjs")));
const { buildWrapped } = await import(pathToFileURL(path.join(compiled, "wrapped.mjs")));
const { renderWrapped } = await import(pathToFileURL(path.join(compiled, "renderer.mjs")));
const members = Array.from({ length: 8 }, (_, i) => ({ id: `fictional-${i}`, nickname: `Guest ${i + 1}` }));
const names = ["FEVER DREAM", "JURASSIC", "SET ME FREE", "INTO THE NIGHT", "ELECTRIC HEART", "THE LAST DANCE"];
const tracks = Array.from({ length: 120 }, (_, i) => ({ id: `track-${String(i).padStart(3, "0")}`, title: names[i] ?? `Fictional Track ${i + 1}`, artists: [`Demo Artist ${i % 7 + 1}`] }));
const votes = [];
for (let i = 0; i < tracks.length; i++) for (let j = 0; j < members.length; j++) {
  if ((i + j * 7) % 19 === 0) continue;
  const n = (i * 13 + j * 11) % 17;
  votes.push({ trackId: tracks[i].id, memberId: members[j].id, choice: n < 2 ? "SUPER_LIKE" : n < 10 ? "LIKE" : "PASS" });
}
const result = calculateReveal({ seasonId: "synthetic", seasonName: "Synthetic 2026", members, tracks, votes });
const cards = buildWrapped(result, members[0].id, "strengthened");
const allStars = result.tracks.filter(t => t.voters.SUPER_LIKE.some(m => m.id === members[0].id)).sort((a, b) => a.strengthenedRank - b.strengthenedRank || a.title.localeCompare(b.title));
await fs.writeFile(path.join(out, "full-super-likes-example.txt"), [`MY SUPER LIKES · Synthetic 2026`, `${allStars.length} tracks · Strengthened ranking`, "", ...allStars.map(t => `#${t.strengthenedRank}  ${t.title} — ${t.artists.join(", ")}`)].join("\n"));
for (const card of cards.filter(c => c.available)) for (const format of ["story", "feed"]) {
  const canvas = createCanvas(1080, format === "story" ? 1920 : 1350);
  renderWrapped(canvas, card, format, "", 0, "Strengthened");
  await fs.writeFile(path.join(out, `${card.kind}-${format}.png`), await canvas.encode("png"));
}
const stress = { kind: "wildcard", title: "MY WILDCARD", kicker: "A SUPER LIKE OF MINE", headline: "הלילה שלנו 🌙 Electric Dreams Forever", lines: ["דיג׳יי דמו / Demo Artist featuring a very long credit", "THE GROUP PUT IT AT #103"], accent: "ember", available: true };
const stressCanvas = createCanvas(1080, 1920);
renderWrapped(stressCanvas, stress, "story", "", 0, "Strengthened");
await fs.writeFile(path.join(out, "rtl-long-story.png"), await stressCanvas.encode("png"));
const room = cards.find(c => c.kind === "room");
if (room) { const original = createCanvas(1080, 1920); renderWrapped(original, room, "story", "", 0, "Strengthened"); const phone = createCanvas(320, 569); phone.getContext("2d").drawImage(original, 0, 0, 320, 569); await fs.writeFile(path.join(out, "room-320px-review.png"), await phone.encode("png")); }
console.log(`${cards.filter(c => c.available).length * 2} synthetic PNG exports in ${out}`);
