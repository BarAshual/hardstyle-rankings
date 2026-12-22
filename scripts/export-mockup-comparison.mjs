// Render the approved sample compositions beside local fictional exports.
// The source HTML remains intact; these use its exact drawing coordinates and copy.
import fs from "node:fs/promises";
import path from "node:path";
import { createCanvas, loadImage } from "/Users/barashual/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas/index.js";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "previews", "wrapped-synthetic");
const kinds = ["lineup", "wildcard", "room"];
function mockup(index, format) {
  const h = format === "feed" ? 1350 : 1920, canvas = createCanvas(1080, h), c = canvas.getContext("2d"), k = h / 1350, a = ["#d5ff41", "#ff7355", "#77eaff"][index];
  c.fillStyle = "#111114"; c.fillRect(0, 0, 1080, h);
  function line(s, y, z, color = "#fff", x = 65) { c.fillStyle = color; c.font = `900 ${z}px Arial`; c.fillText(s, x, y * k, 1010 - x); }
  for (let j = 0; j < 48; j++) { c.fillStyle = a; c.save(); c.translate(810, 340 * k); c.rotate(j * Math.PI / 24); c.fillRect(100 + 45 * Math.sin(j * 1.7), 0, 280, 8); c.restore(); }
  line("HARDSTYLE    /    2026", 90, 42, a);
  c.fillStyle = "#111114"; c.fillRect(0, 198 * k, 706, 316 * k);
  line(["MY", "MY", "ME VS."][index], 340, 147); line(["LINEUP", "WILDCARD", "THE ROOM"][index], 475, index === 2 ? 107 : 143);
  if (index === 0) { line("MY SUPER LIKES    /    GROUP RANK", 690, 39, a); ["FEVER DREAM", "JURASSIC", "SET ME FREE"].forEach((s, j) => { line(["#1", "#7", "#23"][j], 820 + j * 126, 69, a); line(s, 820 + j * 126, 81, "white", 242); }); }
  else { line(index === 1 ? "SET ME FREE" : "24 / 42", 830, index === 1 ? 134 : 228, a); line(index === 1 ? "I gave it a Super Like." : "I liked or Super Liked 24 tracks", 965, 56); line(index === 1 ? "The group put it at #23." : "in our Top 30, including ties.", 1045, 56); }
  c.fillStyle = a; c.fillRect(65, 1170 * k, 950, 5); line("STRENGTHENED    •    SAMPLE", 1262, 37, a);
  return canvas;
}
for (const format of ["story", "feed"]) {
  const h = format === "story" ? 1920 : 1350;
  const thumbW = 360, thumbH = Math.round(h * thumbW / 1080), gap = 30, rowHeight = thumbH + 75;
  const sheet = createCanvas(2 * thumbW + 3 * gap, 3 * rowHeight + 80), c = sheet.getContext("2d");
  c.fillStyle = "#19191b"; c.fillRect(0, 0, sheet.width, sheet.height);
  c.fillStyle = "#d5ff41"; c.font = "bold 29px Arial"; c.fillText(`ORIGINAL MOCKUP  /  IMPLEMENTED ${format.toUpperCase()}`, gap, 42);
  for (let i = 0; i < kinds.length; i++) {
    const y = 80 + i * rowHeight;
    c.fillStyle = "#fff"; c.font = "bold 19px Arial";
    c.fillText(`${kinds[i].toUpperCase()} · approved`, gap, y + 22);
    c.fillText(`${kinds[i].toUpperCase()} · synthetic export`, gap * 2 + thumbW, y + 22);
    c.drawImage(mockup(i, format), gap, y + 30, thumbW, thumbH);
    const implemented = await loadImage(path.join(out, `${kinds[i]}-${format}.png`));
    c.drawImage(implemented, gap * 2 + thumbW, y + 30, thumbW, thumbH);
  }
  await fs.writeFile(path.join(out, `comparison-${format}.png`), await sheet.encode("png"));
}
console.log(`Side-by-side mockup comparisons in ${out}`);
