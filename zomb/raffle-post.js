// Post images and captions for sharing a raffle, drawn on a canvas in the site's colors and fonts.
// Feed posts are 1080x1350 (4:5) and stories 1080x1920 (9:16), with room for the app's buttons.
import * as R from "./raffle-core.js";

const C = {
  night: "#10302a",
  paper: "#fbf7f0",
  teal: "#14a085",
  tealDeep: "#0e7d68",
  sun: "#ffd38a",
  coral: "#d9472f",
  ink: "#13211f",
  inkSoft: "#3d4f4b",
  mint: "#9fe3d2",
  mist: "#cfe3dc",
};
export const SIZES = { feed: [1080, 1350], story: [1080, 1920] };

async function fontsReady() {
  const specs = ["800 100px Fraunces", "600 100px Fraunces", "italic 600 100px Fraunces", "400 40px Inter", "600 40px Inter", "700 40px Inter"];
  try {
    await Promise.all(specs.map((s) => document.fonts.load(s)));
  } catch {
    /* fall back to system fonts */
  }
}

const font = (weight, size, family, italic = false) =>
  `${italic ? "italic " : ""}${weight} ${size}px ${family === "Fraunces" ? '"Fraunces", Georgia, serif' : '"Inter", system-ui, sans-serif'}`;

function spacing(ctx, px) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px`;
}

// Set the largest font size (down to `min`) at which `text` fits in `maxWidth`.
function fit(ctx, text, maxWidth, weight, family, start, min, italic = false) {
  let size = start;
  for (; size > min; size -= 2) {
    ctx.font = font(weight, size, family, italic);
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  ctx.font = font(weight, min, family, italic);
  return min;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function coin(ctx, x, y, r) {
  ctx.save();
  ctx.shadowColor = "rgba(20, 160, 133, 0.45)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, "#4fd1b5");
  g.addColorStop(0.55, C.teal);
  g.addColorStop(1, "#0c6e5b");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = r * 0.07;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = r * 0.04;
  ctx.strokeStyle = "#0c6e5b";
  ctx.beginPath();
  ctx.arc(x, y, r * 0.83, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = font(800, Math.round(r * 1.05), "Fraunces");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#0c6e5b";
  ctx.fillText("Z", x, y + r * 0.1);
  ctx.fillStyle = "#fff";
  ctx.fillText("Z", x, y + r * 0.05);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

// A potted houseplant badge for plant giveaways (in place of the $ZOMB coin).
function plantBadge(ctx, x, y, r) {
  ctx.save();
  ctx.shadowColor = "rgba(20, 160, 133, 0.45)";
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, "#fffaf0");
  g.addColorStop(1, "#efe2c6");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const base = y + r * 0.16;
  const leaf = (length, width, angle, color) => {
    ctx.save();
    ctx.translate(x, base);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, -length / 2, width, length / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = r * 0.025;
    ctx.beginPath();
    ctx.moveTo(0, -length * 0.08);
    ctx.lineTo(0, -length * 0.88);
    ctx.stroke();
    ctx.restore();
  };
  leaf(r * 0.78, r * 0.17, -0.95, "#0b5e4f");
  leaf(r * 0.78, r * 0.17, 0.95, "#0b5e4f");
  leaf(r * 0.92, r * 0.2, -0.45, C.tealDeep);
  leaf(r * 0.92, r * 0.2, 0.45, C.tealDeep);
  leaf(r * 0.98, r * 0.21, 0, C.teal);
  const top = y + r * 0.16;
  const bottom = y + r * 0.66;
  const wTop = r * 0.66;
  const wBottom = r * 0.46;
  ctx.fillStyle = "#c8643b";
  ctx.beginPath();
  ctx.moveTo(x - wTop / 2, top);
  ctx.lineTo(x + wTop / 2, top);
  ctx.lineTo(x + wBottom / 2, bottom);
  ctx.lineTo(x - wBottom / 2, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = C.coral;
  roundRect(ctx, x - wTop * 0.6, top - r * 0.12, wTop * 1.2, r * 0.18, r * 0.05);
  ctx.fill();
}

// Draw the post for raffle `r` on `canvas`. `size` is "feed" or "story".
export async function drawPost(canvas, r, data, size = "feed") {
  await fontsReady();
  const [W, H] = SIZES[size];
  const story = size === "story";
  const tz = data.sponsor.timeZone || R.DEFAULT_SPONSOR.timeZone;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const M = 80;

  // Background, glow and confetti
  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, H * 0.06, 10, W * 0.85, H * 0.06, W);
  glow.addColorStop(0, "rgba(20, 160, 133, 0.55)");
  glow.addColorStop(1, "rgba(20, 160, 133, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  // Confetti stays in the margins, clear of the text and the ticket.
  for (const [x, y, rad, color] of [[0.06, 0.035, 10, C.sun], [0.5, 0.03, 8, C.mint], [0.965, 0.33, 7, C.sun], [0.025, 0.47, 8, C.mint], [0.965, 0.6, 7, C.coral], [0.93, 0.95, 9, C.coral], [0.04, 0.97, 7, C.sun]]) {
    ctx.beginPath();
    ctx.arc(x * W, y * H, rad, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  // Brand line, coin and headline
  let y = story ? 290 : 120;
  ctx.fillStyle = C.sun;
  ctx.font = font(700, 30, "Inter");
  spacing(ctx, 6);
  ctx.fillText("THE TRAVELLING CHEAPSKATE", M, y);
  spacing(ctx, 0);

  const plant = R.hasPlant(r);
  const coinR = story ? 125 : 108;
  const coinX = W - M - coinR;
  (plant ? plantBadge : coin)(ctx, coinX, story ? y + 190 : y + 150, coinR);

  const headW = coinX - coinR - M - 24;
  y += story ? 175 : 150;
  ctx.fillStyle = C.paper;
  const [head1, head2] = plant ? ["Free plant", "giveaway"] : ["Free $ZOMB", "raffle"];
  fit(ctx, head1, headW, 800, "Fraunces", 150, 70);
  ctx.fillText(head1, M, y);
  y += story ? 150 : 135;
  ctx.fillStyle = C.sun;
  fit(ctx, head2, headW, 600, "Fraunces", 150, 70, true);
  ctx.fillText(head2, M, y);
  y += story ? 100 : 80;
  ctx.fillStyle = C.mist;
  fit(ctx, r.title, W - 2 * M, 600, "Inter", 46, 26);
  ctx.fillText(r.title, M, y);

  // The ticket
  const tX = M - 20;
  const tW = W - 2 * tX;
  const tY = y + (story ? 70 : 50);
  const tH = story ? 650 : 560;
  const cut = tY + Math.round(tH * 0.56);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = C.paper;
  roundRect(ctx, tX, tY, tW, tH, 34);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = C.night;
  for (const x of [tX, tX + tW]) {
    ctx.beginPath();
    ctx.arc(x, cut, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.setLineDash([16, 14]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#d9cdb8";
  ctx.beginPath();
  ctx.moveTo(tX + 44, cut);
  ctx.lineTo(tX + tW - 44, cut);
  ctx.stroke();
  ctx.setLineDash([]);

  const pad = 56;
  const inner = tW - 2 * pad;
  const top = cut - tY;
  ctx.fillStyle = C.tealDeep;
  ctx.font = font(700, 28, "Inter");
  spacing(ctx, 5);
  ctx.fillText("PRIZE", tX + pad, tY + top * 0.24);
  spacing(ctx, 0);
  ctx.fillStyle = C.ink;
  const amount = plant ? "A plant you pick" : `${R.fmtTokens(r.prizeEach)} $ZOMB`;
  fit(ctx, amount, inner, 800, "Fraunces", 128, 56);
  ctx.fillText(amount, tX + pad, tY + top * 0.62);
  ctx.fillStyle = C.inkSoft;
  const forWho = Number(r.winners) === 1 ? "for 1 winner" : `each, for ${r.winners} winners`;
  const each = plant && R.hasZomb(r) ? `+ ${R.fmtTokens(r.prizeEach)} $ZOMB ${forWho}` : forWho;
  fit(ctx, each, inner, 600, "Inter", 42, 28);
  ctx.fillText(each, tX + pad, tY + top * 0.85);

  const colW = (inner - 40) / 2;
  const labelY = cut + (tY + tH - cut) * 0.34;
  const dateY = cut + (tY + tH - cut) * 0.72;
  for (const [i, label, iso] of [[0, "ENTER FREE BY", r.closes], [1, "WINNERS DRAWN", r.drawAt]]) {
    const x = tX + pad + i * (colW + 40);
    ctx.fillStyle = C.tealDeep;
    ctx.font = font(700, 24, "Inter");
    spacing(ctx, 4);
    ctx.fillText(label, x, labelY);
    spacing(ctx, 0);
    ctx.fillStyle = C.ink;
    const day = R.fmtDay(iso, tz);
    fit(ctx, day, colW, 800, "Fraunces", 62, 34);
    ctx.fillText(day, x, dateY);
  }

  // Fine print and where to enter
  y = tY + tH + (story ? 110 : 85);
  ctx.fillStyle = C.paper;
  const who = r.eligibility === "anywhere" ? "18+" : "US residents 18+";
  for (const line of ["Free to enter · no purchase necessary", `${who} · one entry per person`]) {
    fit(ctx, line, W - 2 * M, 600, "Inter", 34, 22);
    ctx.fillText(line, M, y);
    y += story ? 54 : 48;
  }
  y += story ? 26 : 16;
  ctx.fillStyle = C.mint;
  ctx.font = font(700, 36, "Inter");
  ctx.fillText("Rules & entry: link in bio", M, y);
  y += story ? 52 : 46;
  ctx.fillStyle = "rgba(159, 227, 210, 0.8)";
  const domain = new URL(R.SITE_ROOT).host;
  fit(ctx, domain, W - 2 * M, 400, "Inter", 28, 18);
  ctx.fillText(domain, M, y);
  return canvas;
}

export function caption(r, data) {
  const tz = data.sponsor.timeZone || R.DEFAULT_SPONSOR.timeZone;
  const eligibility = r.eligibility === "anywhere" ? "18+." : "Open to US residents 18+.";
  const plant = R.hasPlant(r);
  return [
    plant ? `FREE PLANT GIVEAWAY: ${r.title}` : `FREE $ZOMB RAFFLE: ${r.title}`,
    `${R.prizeLine(r)}. Free to enter, one entry per person.`,
    ...(plant ? [`Pick from: ${r.plant.choices.join(", ")}.`, R.plantDelivery(r)] : []),
    "",
    `Enter by ${R.fmtWhen(r.closes, tz)}: ${R.raffleUrl(r)}`,
    `Winners are drawn ${R.fmtWhen(r.drawAt, tz)} with a public Base block, so anyone can check the draw.`,
    "",
    `No purchase necessary. ${eligibility} Void where prohibited. Official rules: ${R.rulesUrl(r)}`,
    ...(plant ? [] : ["$ZOMB is our just-for-fun community token. It isn't for sale and has no promised value."]),
    "This raffle is not sponsored, endorsed or administered by, or associated with, Instagram. By entering, you release Instagram from all responsibility.",
    "",
    plant ? "#plantgiveaway #houseplants #giveaway #plantlover" : "#giveaway #raffle #budgettravel #studenttravel",
  ].join("\n");
}

export const postFileName = (r, size) => `zomb-raffle-${r.id}-${size}.png`;
