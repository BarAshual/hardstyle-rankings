import type { WrappedCard } from "./domain/wrapped";

export type Format = "story" | "feed";
const colors = { lime: "#d5ff41", ember: "#ff7355", blue: "#77eaff", violet: "#c6a0ff" };
export function dimensions(format: Format) { return { width: 1080, height: format === "story" ? 1920 : 1350 }; }
function fit(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, size: number, color: string, weight = 800) {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px "Barlow Condensed", Arial, sans-serif`;
  const rtl = /[\u0590-\u05ff]/.test(value);
  ctx.direction = rtl ? "rtl" : "ltr"; ctx.textAlign = rtl ? "right" : "left";
  ctx.fillText(value, rtl ? x + maxWidth : x, y, maxWidth);
  ctx.direction = "ltr"; ctx.textAlign = "left";
}
function fitHeroTitle(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, initialSize: number) {
  let size = initialSize;
  ctx.font = `800 ${size}px "Barlow Condensed", Arial, sans-serif`;
  while (ctx.measureText(value).width > maxWidth && size > 82) {
    size -= 2;
    ctx.font = `800 ${size}px "Barlow Condensed", Arial, sans-serif`;
  }
  fit(ctx, value, x, y, maxWidth, size, "#fff");
}
function wrap(ctx: CanvasRenderingContext2D, value: string, maxWidth: number): string[] {
  const words = value.split(/\s+/); const lines: string[] = []; let line = "";
  for (const word of words) { const next = line ? `${line} ${word}` : word; if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = word; } else line = next; }
  if (line) lines.push(line); return lines;
}
export function renderWrapped(canvas: HTMLCanvasElement, card: WrappedCard, format: Format, nickname = "", page = 0, method = "Strengthened") {
  const { width, height } = dimensions(format); canvas.width = width; canvas.height = height;
  const c = canvas.getContext("2d"); if (!c) return;
  const a = colors[card.accent], scale = height / 1350;
  c.fillStyle = "#111114"; c.fillRect(0, 0, width, height);
  const glow = c.createRadialGradient(810, 340 * scale, 8, 810, 340 * scale, 600);
  glow.addColorStop(0, `${a}24`); glow.addColorStop(1, "#11111400"); c.fillStyle = glow; c.fillRect(0, 0, width, height);
  c.save(); c.translate(810, 340 * scale); c.strokeStyle = a; c.globalAlpha = .6; c.lineWidth = 7;
  for (let i = 0; i < 48; i++) { c.save(); c.rotate(i * Math.PI / 24); c.beginPath(); c.moveTo(105 + 42 * Math.sin(i * 1.7), 0); c.lineTo(410, 0); c.stroke(); c.restore(); } c.restore();
  const y = (n: number) => n * scale;
  fit(c, "HARDSTYLE    /    2026", 65, y(90), 950, 42, a);
  c.fillStyle = "#111114"; c.fillRect(0, y(195), 790, y(330));
  const heroWords = card.headline.trim().toUpperCase().split(/\s+/);
  const title = card.title === "INTRO" ? ["HARDSTYLE", "2026"] : card.kind === "room" ? ["ME VS.", "THE ROOM"] : card.kind === "hero" ? [heroWords[0] || "MY", heroWords.slice(1).join(" ") || "HARDSTYLE"] : card.kind === "year" ? ["MY YEAR IN", "HARDSTYLE"] : card.kind === "soulmate" ? ["MY HARDSTYLE", "SOULMATE"] : card.kind === "personality" ? ["MY", "PERSONALITY"] : ["MY", card.kind.toUpperCase()];
  if (card.kind === "hero" && card.title !== "INTRO") {
    fitHeroTitle(c, title[0], 65, y(340), 690, 150);
    fitHeroTitle(c, title[1], 65, y(475), 690, 140);
  } else {
    fit(c, title[0], 65, y(340), 900, title[0].length > 12 ? 112 : 150, "#fff");
    fit(c, title[1], 65, y(475), 940, title[1].length > 12 ? 112 : 150, "#fff");
  }
  fit(c, card.kicker, 65, y(650), 950, 39, a);
  if (card.title === "INTRO") fit(c, card.headline, 65, y(850), 950, 110, a);
  else if (card.kind === "room") fit(c, card.headline, 65, y(850), 950, 225, a);
  else if (card.kind === "year" || card.kind === "soulmate" || card.kind === "personality") fit(c, card.headline, 65, y(840), 950, 92, a);
  else if (card.kind === "wildcard" || card.kind === "unpopular") {
    c.font = '800 106px "Barlow Condensed", Arial, sans-serif';
    const words = wrap(c, card.headline, 940).slice(0, 2);
    words.forEach((part, i) => fit(c, part, 65, y(790 + i * 92), 940, 106, a));
  }
  const list = card.kind === "year" ? [card.lines[0], ...card.lines.slice(1 + page * 2, 3 + page * 2)] : card.lines;
  let pos = card.kind === "room" ? 960 : card.kind === "lineup" ? 770 : card.kind === "wildcard" || card.kind === "unpopular" ? 985 : card.kind === "hero" ? 760 : 920;
  if (card.title === "INTRO") { /* The opening card gives the season and nickname room to breathe. */ }
  else if (card.kind === "hero") { fit(c, list[0] ?? "", 65, y(750), 935, 38, a); list.slice(1, -1).slice(0, 3).forEach((line, i) => fit(c, line, 65, y(835 + i * 90), 935, 50, "#fff", 700)); fit(c, list.at(-1) ?? "", 65, y(1120), 935, 39, a); }
  else if (card.kind === "lineup") { list.forEach((line, i) => { const cut = line.indexOf("  "); fit(c, cut >= 0 ? line.slice(0, cut) : "★", 65, y(pos + i * 68), 140, 48, a); fit(c, cut >= 0 ? line.slice(cut + 2) : line, 185, y(pos + i * 68), 820, 43, "#fff", 700); }); }
  else if (card.kind === "year") { fit(c, list[0] ?? "", 65, y(925), 935, 52, "#fff", 700); list.slice(1).forEach((line, i) => fit(c, line, 65, y(1015 + i * 76), 935, 43, "#fff", 600)); if (card.lines.length > 3) fit(c, `ARTISTS ${page + 1} / ${Math.ceil((card.lines.length - 1) / 2)}`, 65, y(1140), 935, 27, a); }
  else if (card.kind === "soulmate") list.slice(0, 4).forEach((line, i) => fit(c, line, 65, y(910 + i * 66), 935, 46, "#fff", 600));
  else if (card.kind === "wildcard" || card.kind === "unpopular") {
    c.font = '600 46px "DM Sans", Arial, sans-serif';
    wrap(c, list[0] ?? "", 930).slice(0, 2).forEach((part, i) => fit(c, part, 65, y(955 + i * 55), 935, 46, "#fff", 600));
    fit(c, list[1] ?? "", 65, y(1110), 935, 47, "#fff", 700);
  } else {
    for (const line of list) {
      c.font = '600 53px "DM Sans", Arial, sans-serif';
      const parts = wrap(c, line, 930);
      for (const part of parts.slice(0, 2)) { if (pos > 1125) break; fit(c, part, 65, y(pos), 935, 53, "#fff", 600); pos += 70; }
      pos += 17;
    }
  }
  c.fillStyle = a; c.fillRect(65, y(1170), 950, 5);
  fit(c, `${nickname ? `${nickname.toLocaleUpperCase()}   /   ` : ""}${card.kind === "room" ? "STRENGTHENED" : method.toLocaleUpperCase()}  •  MY RESULTS`, 65, y(1260), 950, 35, a);
  fit(c, "HARDSTYLE RANKINGS   ·   2026", 65, y(1305), 950, 25, "#dadada", 600);
}
