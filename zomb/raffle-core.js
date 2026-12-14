// Shared raffle logic for the $ZOMB page, the Official Rules page and the owner raffle tools.
// A draw only uses public data (the published entry list and the hash of a Base block), so anyone can redo it.
import { ethers } from "./vendor/ethers.min.js";

export const ALTERNATES = 3; // extra names drawn in order, in case a winner doesn't claim
export const CLAIM_DAYS = 14; // winners have this many days to reply
export const NOTIFY_DAYS = 3; // winners are emailed within this many days of the draw
export const DELIVER_DAYS = 7; // prizes go out within this many days of a valid claim
export const MIN_GAP_MS = 60 * 60 * 1000; // the draw is at least 1 hour after entries close
const KEEP_DRAWN_DAYS = 120; // finished raffles stay on the $ZOMB page this long

// The draw always uses Base mainnet blocks, whatever network the token itself is on.
export const BASE = { id: 8453, hexId: "0x2105", name: "Base", explorer: "https://basescan.org" };
export const BASE_RPCS = ["https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://base.drpc.org"];

export const REPO = "thetravellingcheapskate/abovethetravellingcheapskate";
export const DATA_PATH = "zomb/raffles.json";
export const DATA_URL = new URL("raffles.json", import.meta.url).href;
export const TEMPLATE_URL = new URL("raffle-rules-template.html", import.meta.url).href;
export const SITE_ROOT = new URL("../", import.meta.url).href;
export const githubEditUrl = (path) => `https://github.com/${REPO}/edit/main/${path}`;
export const githubHistoryUrl = (path) => `https://github.com/${REPO}/commits/main/${path}`;
export const blockLink = (n) => `${BASE.explorer}/block/${n}`;
export const txLink = (hash) => `${BASE.explorer}/tx/${hash}`;
// Plant giveaways live on the plant giveaway page; $ZOMB raffles on the $ZOMB page.
export const rafflePage = (r) => (hasPlant(r) ? "plant-giveaway.html" : "zomb.html");
export const raffleUrl = (r) => `${SITE_ROOT}${rafflePage(r)}#raffle-${r.id}`;
export const rulesUrl = (r) => `${SITE_ROOT}raffle-rules.html?id=${encodeURIComponent(r.id)}`;

export const DEFAULT_SPONSOR = {
  name: "Daniel Cortazar (The Travelling Cheapskate)",
  email: "thetravellingcheapskate@gmail.com",
  address: "",
  governingLaw: "Missouri",
  timeZone: "America/Chicago",
};

export const ELIGIBILITY = {
  us: {
    label: "US residents, 18+",
    short: "Open to US residents 18+.",
    text: "Open to legal residents of the 50 United States and the District of Columbia who are at least 18 years old (or the age of majority where they live, if that is higher) when they enter.",
  },
  anywhere: {
    label: "Anyone 18+, where it's allowed",
    short: "18+.",
    text: "Open to people who are at least 18 years old (or the age of majority where they live, if that is higher) when they enter, wherever this kind of free promotion is allowed by local law.",
  },
};

// Two separate kinds of raffle: plant giveaways (each winner picks a houseplant from the list; US only, picked up or
// shipped free) and $ZOMB raffles (each winner gets $ZOMB). A raffle never mixes the two.
export const DEFAULT_PLANTS = ["Pothos", "Snake plant", "Spider plant", "ZZ plant", "Peace lily", "Parlor palm"];
export const DELIVERY = {
  pickup: { label: "Pickup only", text: (place) => `Winners pick up their plant in ${place}.` },
  ship: { label: "Free shipping", text: () => "We ship each plant free to an address in the contiguous United States." },
  both: {
    label: "Pickup or free shipping",
    text: (place) => `Winners can pick up their plant in ${place}, or we ship it free to an address in the contiguous United States.`,
  },
};
export const hasPlant = (r) => Boolean(r?.plant && Array.isArray(r.plant.choices) && r.plant.choices.length);
export function hasZomb(r) {
  if (hasPlant(r)) return false;
  try {
    return ethers.parseUnits(String(r?.prizeEach ?? "0"), 18) > 0n;
  } catch {
    return false;
  }
}
export const plantDelivery = (r) => (DELIVERY[r.plant?.delivery] || DELIVERY.both).text(r.plant?.pickup || "Rolla, Missouri");
export function fmtUsd(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return `$${value}`;
  return `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

// ------------------------------------------------------------------ data file

export function emptyData() {
  return {
    version: 1,
    updated: null,
    formEndpoint: "https://formspree.io/f/YOUR_FORM_ID",
    sponsor: { ...DEFAULT_SPONSOR },
    raffles: [],
  };
}

export function normalizeData(input) {
  const base = emptyData();
  const d = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  return {
    ...base,
    ...d,
    sponsor: { ...base.sponsor, ...(d.sponsor || {}) },
    raffles: Array.isArray(d.raffles) ? d.raffles.filter((r) => r && typeof r.id === "string") : [],
  };
}

export async function loadRaffles() {
  const res = await fetch(DATA_URL, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Couldn't load the raffles (HTTP ${res.status}).`);
  return normalizeData(await res.json());
}

export const formReady = (endpoint) => Boolean(endpoint) && !String(endpoint).includes("YOUR_FORM_ID");

// ------------------------------------------------------------------ time

export const ms = (iso) => Date.parse(iso);

const fmtCache = new Map();
function fmt(tz, options) {
  const key = tz + JSON.stringify(options);
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.DateTimeFormat("en-US", { timeZone: tz, ...options }));
  return fmtCache.get(key);
}

// "Sat, Jan 24, 11:59 PM CST"
export const fmtWhen = (iso, tz) =>
  fmt(tz, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(iso));
// "Saturday, January 24, 2027 at 11:59 PM CST"
export const fmtWhenLong = (iso, tz) =>
  fmt(tz, { weekday: "long", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(iso));
// "Sat, Jan 24"
export const fmtDay = (iso, tz) => fmt(tz, { weekday: "short", month: "short", day: "numeric" }).format(new Date(iso));
// "January 24, 2027"
export const fmtDate = (iso, tz) => fmt(tz, { year: "numeric", month: "long", day: "numeric" }).format(new Date(iso));

function zoneOffsetMs(utcMs, tz) {
  const parts = fmt(tz, { hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(utcMs));
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

// Wall-clock date ("2027-01-24") and time ("23:59") in a time zone -> ISO string in UTC.
export function zonedToIso(date, time, tz) {
  const [y, mo, d] = String(date).split("-").map(Number);
  const [h, mi] = String(time || "00:00").split(":").map(Number);
  if (![y, mo, d, h, mi].every(Number.isFinite)) throw new Error("Pick a date and a time.");
  const target = Date.UTC(y, mo - 1, d, h, mi);
  let guess = target;
  for (let i = 0; i < 3; i++) guess = target - zoneOffsetMs(guess, tz);
  return new Date(guess).toISOString();
}

// ISO string -> { date: "2027-01-24", time: "23:59" } in a time zone (for form fields).
export function isoToZoned(iso, tz) {
  const parts = fmt(tz, { hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(new Date(iso));
  const get = (type) => parts.find((p) => p.type === type).value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

export function untilText(targetMs, now = Date.now()) {
  let s = Math.max(0, Math.floor((targetMs - now) / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s - h * 3600) / 60);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (d > 0) return `${plural(d, "day")}, ${plural(h, "hour")}`;
  if (h > 0) return `${plural(h, "hour")}, ${plural(m, "minute")}`;
  return m > 0 ? plural(m, "minute") : "less than a minute";
}

// ------------------------------------------------------------------ raffles

export function fmtTokens(value) {
  const [whole, frac = ""] = String(value).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const f = frac.replace(/0+$/, "");
  return f ? `${grouped}.${f}` : grouped;
}

export function prizeLine(r) {
  const amount = `${fmtTokens(r.prizeEach)} $ZOMB`;
  const one = Number(r.winners) === 1;
  if (hasPlant(r)) return one ? "1 winner gets a plant of their choice" : `${r.winners} winners each get a plant of their choice`;
  return one ? `1 winner gets ${amount}` : `${r.winners} winners get ${amount} each`;
}

// Short prize text ("A plant of your choice" or "5,000 $ZOMB").
export const prizeShort = (r) => (hasPlant(r) ? "A plant of your choice" : `${fmtTokens(r.prizeEach)} $ZOMB`);

export function prizeTotal(r) {
  const total = ethers.parseUnits(String(r.prizeEach), 18) * BigInt(r.winners);
  return ethers.formatUnits(total, 18).replace(/\.0$/, "");
}

export function raffleStatus(r, now = Date.now()) {
  if (r.draw) return "drawn";
  if (r.entries) return "locked";
  if (now < ms(r.opens)) return "upcoming";
  if (now < ms(r.closes)) return "open";
  return "closed";
}

const ORDER = { open: 0, upcoming: 1, closed: 2, locked: 3, drawn: 4 };

// Raffles to show on the $ZOMB page, most relevant first.
export function publicRaffles(data, now = Date.now()) {
  return data.raffles
    .filter((r) => {
      const status = raffleStatus(r, now);
      if (!r.rulesReviewed && !["upcoming", "open"].includes(status)) return false; // a draft that never opened
      return !(status === "drawn" && now - ms(r.drawAt) > KEEP_DRAWN_DAYS * 86400000);
    })
    .sort((a, b) => {
      const sa = raffleStatus(a, now);
      const sb = raffleStatus(b, now);
      if (sa !== sb) return ORDER[sa] - ORDER[sb];
      return sa === "drawn" ? ms(b.drawAt) - ms(a.drawAt) : ms(a.closes) - ms(b.closes);
    });
}

// ------------------------------------------------------------------ entries

export const isEmail = (v) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(String(v || "").trim());
export const shortWallet = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function normalizeEmail(email) {
  const e = String(email || "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at).split("+")[0];
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

// Public form of a name: first name and last initial ("maria gonzalez" -> "Maria G.").
export function maskName(full) {
  const clean = String(full || "").replace(/[\u0000-\u001f\u007f|]/g, " ").replace(/\s+/g, " ").trim();
  if (!clean) return "Anonymous";
  const words = clean.split(" ");
  const first = Array.from(words[0]);
  const shown = first[0].toUpperCase() + first.slice(1, 20).join("");
  if (words.length === 1) return shown;
  return `${shown} ${Array.from(words[words.length - 1])[0].toUpperCase()}.`;
}

export const entryLine = (e) => `${e.n}|${e.name}|${e.wallet || ""}`;
// The list's fingerprint: keccak256 of one line per entry ("17|Maria G.|0x1234…abcd"), joined with newlines.
export const entriesHash = (list) => ethers.keccak256(ethers.toUtf8Bytes(list.map(entryLine).join("\n")));

function parseDelimited(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c));
}

// Rows from a pasted spreadsheet selection (tab separated), a CSV file, plain "name, email, wallet"
// lines, or a JSON export. Returns { header, rows }.
export function parseTable(text) {
  const t = String(text || "").replace(/^﻿/, "").trim();
  if (!t) return { header: null, rows: [] };
  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      const json = JSON.parse(t);
      const items = Array.isArray(json) ? json : Array.isArray(json.submissions) ? json.submissions : null;
      if (items) {
        const objects = items.filter((o) => o && typeof o === "object");
        const keys = [...new Set(objects.flatMap((o) => Object.keys(o)))];
        return { header: keys, rows: objects.map((o) => keys.map((k) => (o[k] == null ? "" : String(o[k]).trim()))) };
      }
    } catch {
      /* not JSON after all: read it as text */
    }
  }
  // Lines copied from Formspree emails may still start with the field name ("entry_line: ...").
  const text2 = t.replace(/^[ \t]*entry[_ ]?line[ \t]*:[ \t]*/gim, "");
  const delimiter = text2.split("\n").some((line) => line.includes("\t")) ? "\t" : ",";
  const rows = parseDelimited(text2, delimiter);
  const first = rows[0] || [];
  const looksLikeHeader =
    !first.some((c) => c.includes("@") || /^0x[0-9a-fA-F]{40}$/.test(c)) &&
    first.some((c) => /name|e-?mail|wallet|timestamp|date|submitted|raffle|agree/i.test(c));
  return looksLikeHeader ? { header: first, rows: rows.slice(1) } : { header: null, rows };
}

function mapColumns(header) {
  const cols = { name: [], email: [], wallet: [], time: [], raffle: [], agree: [], plant: [] };
  header.forEach((h, i) => {
    const k = String(h).toLowerCase();
    if (/raffle/.test(k) && !/title|name/.test(k)) cols.raffle.push(i);
    else if (/e-?mail/.test(k)) cols.email.push(i);
    else if (/wallet|^address$|base address/.test(k)) cols.wallet.push(i);
    else if (/timestamp|submitted|created|^date|^time/.test(k)) cols.time.push(i);
    else if (/plant/.test(k)) cols.plant.push(i);
    else if (/agree|18|rules|confirm/.test(k)) cols.agree.push(i);
    else if (/name/.test(k) && !/user/.test(k)) cols.name.push(i);
  });
  return cols;
}

function rowToEntry(row, cols) {
  if (cols) {
    const pick = (idxs, test) => {
      for (const i of idxs) {
        const v = (row[i] || "").trim();
        if (v && (!test || test(v))) return v;
      }
      return "";
    };
    return {
      name: pick(cols.name),
      email: pick(cols.email, (v) => v.includes("@")),
      wallet: pick(cols.wallet),
      time: pick(cols.time),
      raffle: cols.raffle.length ? pick(cols.raffle) : null,
      agree: cols.agree.length ? pick(cols.agree) : null,
      plant: pick(cols.plant),
    };
  }
  const email = row.find((c) => c.includes("@")) || "";
  const wallet = row.find((c) => /^0x[0-9a-fA-F]{40}$/.test(c)) || "";
  const plantCell = row.find((c) => /^plant\s*:/i.test(c)) || "";
  const name = row.filter((c) => c && c !== email && c !== wallet && c !== plantCell).join(" ");
  return { name, email, wallet, time: "", raffle: null, agree: null, plant: plantCell.replace(/^plant\s*:\s*/i, "") };
}

// Turn pasted entries into the numbered list for a raffle: one entry per person, inside the entry window.
export function prepareEntries(text, r) {
  const { header, rows } = parseTable(text);
  const cols = header ? mapColumns(header) : null;
  const notes = [];
  if (header && !cols.email.length) notes.push("No email column was found, so every row was checked for an email address.");
  const raw = rows.map((row) => ({ ...rowToEntry(row, cols && cols.email.length ? cols : null), row }));

  const times = raw.map((e) => (e.time ? Date.parse(e.time) : NaN));
  const withTime = raw.filter((e) => e.time).length;
  const parsed = times.filter((t) => Number.isFinite(t)).length;
  const checkWindow = withTime > 0 && parsed >= withTime * 0.8;
  if (withTime > 0 && !checkWindow) notes.push("The submission times couldn't be read, so entries weren't checked against the entry window.");
  const grace = 2 * 60 * 1000;

  const kept = [];
  const removed = [];
  const seenEmail = new Map();
  const seenWallet = new Map();
  raw.forEach((e, i) => {
    const drop = (reason) => removed.push({ name: e.name, email: e.email, reason });
    if (e.raffle !== null && e.raffle !== r.id && e.raffle !== r.title) {
      drop(e.raffle ? "for a different raffle" : "not a raffle entry");
      return;
    }
    if (e.agree !== null && (!e.agree || /^(no|false|0|off)$/i.test(e.agree))) {
      drop("didn't confirm they're 18+ and agree to the rules");
      return;
    }
    if (!isEmail(e.email)) {
      drop("no valid email address");
      return;
    }
    if (checkWindow && Number.isFinite(times[i])) {
      if (times[i] < ms(r.opens) - grace) {
        drop("entered before the raffle opened");
        return;
      }
      if (times[i] > ms(r.closes) + grace) {
        drop("entered after entries closed");
        return;
      }
    }
    const key = normalizeEmail(e.email);
    if (seenEmail.has(key)) {
      drop(`same email as entry #${seenEmail.get(key)}`);
      return;
    }
    let wallet = "";
    let note = "";
    if (e.wallet) {
      if (ethers.isAddress(e.wallet)) wallet = ethers.getAddress(e.wallet);
      else note = "wallet address looked wrong, so it was left out";
    }
    if (wallet && seenWallet.has(wallet.toLowerCase())) {
      drop(`same wallet as entry #${seenWallet.get(wallet.toLowerCase())}`);
      return;
    }
    const n = kept.length + 1;
    seenEmail.set(key, n);
    if (wallet) seenWallet.set(wallet.toLowerCase(), n);
    kept.push({
      n,
      fullName: e.name.trim(),
      email: e.email.trim(),
      wallet,
      plant: String(e.plant || "").trim().slice(0, 60),
      time: e.time,
      note,
      name: maskName(e.name),
      shortWallet: wallet ? shortWallet(wallet) : "",
    });
  });
  const list = kept.map((e) => ({ n: e.n, name: e.name, wallet: e.shortWallet }));
  return { kept, removed, notes, list, hash: entriesHash(list), rows: raw.length };
}

export function privateCsv(kept) {
  const esc = (value) => {
    let v = String(value);
    if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`; // spreadsheet apps would run these as formulas
    return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const lines = [["entry", "name", "email", "wallet", "plant", "submitted"].join(",")];
  for (const e of kept) lines.push([e.n, e.fullName, e.email, e.wallet, e.plant || "", e.time || ""].map(esc).join(","));
  return lines.join("\n") + "\n";
}

// ------------------------------------------------------------------ the draw

export const drawSeed = (blockHash, raffleId, listHash) =>
  ethers.solidityPackedKeccak256(["bytes32", "string", "bytes32"], [blockHash, raffleId, listHash]);

// Pick `howMany` different entry numbers (1..count) in order. Pick k uses keccak256(seed, k).
export function computePicks(seed, count, howMany) {
  const pool = Array.from({ length: count }, (_, i) => i + 1);
  const picks = [];
  for (let k = 0; k < Math.min(howMany, count); k++) {
    const r = BigInt(ethers.solidityPackedKeccak256(["bytes32", "uint256"], [seed, k]));
    picks.push(pool.splice(Number(r % BigInt(pool.length)), 1)[0]);
  }
  return picks;
}

// Winners are the first picks that haven't forfeited; the rest are alternates, in order.
export function currentWinners(r) {
  const forfeited = new Set(r.forfeited || []);
  const winners = [];
  const alternates = [];
  for (const n of r.draw?.picks || []) {
    if (forfeited.has(n)) continue;
    if (winners.length < Number(r.winners)) winners.push(n);
    else alternates.push(n);
  }
  return { winners, alternates, forfeited: [...forfeited] };
}

const withTimeout = (promise, timeoutMs, message) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(message)), timeoutMs))]);

// A read-only connection to Base mainnet: public RPCs first, then the visitor's wallet if it's on Base.
export async function baseProvider(wallet) {
  const network = ethers.Network.from(BASE.id);
  for (const url of BASE_RPCS) {
    const provider = new ethers.JsonRpcProvider(url, network, { staticNetwork: network, batchMaxCount: 1 });
    try {
      await withTimeout(provider.getBlockNumber(), 8000, "timeout");
      return provider;
    } catch {
      provider.destroy();
    }
  }
  if (wallet) {
    try {
      const provider = new ethers.BrowserProvider(wallet);
      if (Number((await provider.getNetwork()).chainId) === BASE.id) return provider;
    } catch {
      /* fall through */
    }
  }
  throw new Error("Couldn't reach the Base network. Check your connection and try again.");
}

// The first block whose timestamp is at or after `atMs`, or null if it hasn't been made yet.
export async function findDrawBlock(provider, atMs) {
  const target = Math.ceil(atMs / 1000);
  const latest = await provider.getBlock("latest");
  if (!latest || latest.timestamp < target) return null;
  const seen = new Map([[latest.number, latest.timestamp]]);
  const ts = async (n) => {
    if (!seen.has(n)) seen.set(n, (await provider.getBlock(n)).timestamp);
    return seen.get(n);
  };
  let hi = latest.number; // ts(hi) >= target
  let lo = -1; // ts(lo) < target (-1: before the first block)
  const guess = Math.max(0, latest.number - Math.floor((latest.timestamp - target) / 2)); // Base makes a block every 2 s
  if ((await ts(guess)) >= target) {
    hi = guess;
    for (let step = 1; ; step *= 2) {
      const probe = Math.max(hi - step, 0);
      if (probe === hi) break;
      if ((await ts(probe)) < target) {
        lo = probe;
        break;
      }
      hi = probe;
    }
  } else {
    lo = guess;
    for (let step = 1; ; step *= 2) {
      const probe = Math.min(lo + step, hi);
      if (probe === hi) break;
      if ((await ts(probe)) >= target) {
        hi = probe;
        break;
      }
      lo = probe;
    }
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if ((await ts(mid)) >= target) hi = mid;
    else lo = mid;
  }
  return provider.getBlock(hi);
}

export function makeDraw(r, block) {
  const seed = drawSeed(block.hash, r.id, r.entries.hash);
  return {
    block: block.number,
    blockHash: block.hash,
    blockTime: block.timestamp,
    seed,
    picks: computePicks(seed, r.entries.count, Number(r.winners) + ALTERNATES),
    drawnAt: new Date().toISOString(),
  };
}

// Re-check a published draw. Each check is { ok: true | false | null (couldn't check), text, link }.
export async function checkDraw(r, provider) {
  const checks = [];
  const list = r.entries?.list || [];
  const listOk = Boolean(r.entries) && list.length === r.entries.count && entriesHash(list) === r.entries.hash;
  checks.push({
    ok: listOk,
    text: listOk ? `The entry list matches its fingerprint (${list.length} entries).` : "The entry list doesn't match its published fingerprint.",
  });
  const target = Math.ceil(ms(r.drawAt) / 1000);
  let online = Boolean(provider);
  if (provider) {
    try {
      const block = await withTimeout(provider.getBlock(r.draw.block), 10000, "timeout");
      const prev = r.draw.block > 0 ? await withTimeout(provider.getBlock(r.draw.block - 1), 10000, "timeout") : null;
      const hashOk = Boolean(block) && block.hash.toLowerCase() === String(r.draw.blockHash).toLowerCase();
      const timeOk = Boolean(block) && block.timestamp >= target && (!prev || prev.timestamp < target);
      checks.push({
        ok: hashOk,
        text: hashOk ? `Base block ${r.draw.block} has the published block hash.` : `Base block ${r.draw.block} doesn't have the published block hash.`,
        link: blockLink(r.draw.block),
      });
      checks.push({
        ok: timeOk,
        text: timeOk ? "It's the first Base block made at or after the draw time." : "That isn't the first Base block made at or after the draw time.",
      });
    } catch {
      online = false;
    }
  }
  if (!online) {
    checks.push({ ok: null, text: `Couldn't reach Base to double-check block ${r.draw.block}. You can look it up on Basescan.`, link: blockLink(r.draw.block) });
  }
  const picks = computePicks(drawSeed(r.draw.blockHash, r.id, r.entries.hash), list.length, r.draw.picks.length);
  const picksOk = picks.length === r.draw.picks.length && picks.every((p, i) => p === r.draw.picks[i]);
  checks.push({
    ok: picksOk,
    text: picksOk ? "Redoing the math picks the same winners, in the same order." : "Redoing the math picks different winners than the ones published.",
  });
  if (r.entries.fingerprintTx) {
    let ok = null;
    let text = "Couldn't reach Base to check the fingerprint transaction.";
    if (online) {
      try {
        const tx = await withTimeout(provider.getTransaction(r.entries.fingerprintTx), 10000, "timeout");
        ok = Boolean(tx) && String(tx.data).toLowerCase() === r.entries.hash.toLowerCase() && tx.blockNumber != null && tx.blockNumber < r.draw.block;
        text = ok
          ? `The list's fingerprint was posted on Base in block ${tx.blockNumber}, before the draw block.`
          : "The fingerprint transaction doesn't match this list, or it came after the draw.";
      } catch {
        /* keep "couldn't check" */
      }
    }
    checks.push({ ok, text, link: txLink(r.entries.fingerprintTx) });
  }
  return checks;
}

// ------------------------------------------------------------------ Official Rules

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const link = (href, text) => `<a href="${escapeHtml(href)}">${escapeHtml(text ?? href)}</a>`;

export function rulesValues(data, r) {
  const s = data.sponsor;
  const tz = s.timeZone || DEFAULT_SPONSOR.timeZone;
  const values = {
    title: r.title,
    raffleId: r.id,
    sponsorName: s.name,
    sponsorEmail: s.email,
    sponsorAddressPart: s.address ? `, ${s.address}` : "",
    governingLaw: s.governingLaw || DEFAULT_SPONSOR.governingLaw,
    timeZoneName: tz,
    opens: fmtWhenLong(r.opens, tz),
    closes: fmtWhenLong(r.closes, tz),
    drawAt: fmtWhenLong(r.drawAt, tz),
    eligibility: (ELIGIBILITY[r.eligibility] || ELIGIBILITY.us).text,
    winners: String(r.winners),
    winnersPlural: Number(r.winners) === 1 ? "winner" : "winners",
    prizeEach: `${fmtTokens(r.prizeEach)} $ZOMB`,
    prizeTotal: `${fmtTokens(prizeTotal(r))} $ZOMB`,
    prizeLine: prizeLine(r),
    alternates: String(ALTERNATES),
    claimDays: String(CLAIM_DAYS),
    notifyDays: String(NOTIFY_DAYS),
    deliverDays: String(DELIVER_DAYS),
    effective: fmtDate(r.created || r.opens, tz),
    plantChoices: hasPlant(r) ? r.plant.choices.join(", ") : "",
    plantValue: hasPlant(r) ? fmtUsd(r.plant.value) : "",
    plantDelivery: hasPlant(r) ? plantDelivery(r) : "",
    arvEach: hasPlant(r) ? fmtUsd(r.plant.value) : "$0 (zero US dollars)",
    arvTotal: hasPlant(r) ? fmtUsd(Number(r.plant.value) * Number(r.winners)) : "$0",
  };
  const raw = {
    sponsorEmailLink: link(`mailto:${s.email}`, s.email),
    raffleLink: link(raffleUrl(r)),
    rulesLink: link(rulesUrl(r)),
    entryHow: r.entryUrl
      ? `fill out the entry form linked from the raffle page at ${link(raffleUrl(r))} (the form is hosted by Google Forms)`
      : `fill out the entry form on the raffle page at ${link(raffleUrl(r))}`,
  };
  return { values, raw, flags: { plant: hasPlant(r), zomb: hasZomb(r) } };
}

export function sampleRulesValues(data) {
  const s = data.sponsor;
  const sample = {
    id: "[raffle ID]",
    title: "[raffle name]",
    winners: 3,
    prizeEach: "5000",
    opens: new Date().toISOString(),
    closes: new Date().toISOString(),
    drawAt: new Date().toISOString(),
  };
  const { values, raw } = rulesValues(data, sample);
  Object.assign(values, {
    raffleId: "[raffle ID]",
    opens: "[start date and time]",
    closes: "[end date and time]",
    drawAt: "[draw date and time]",
    winners: "[number of winners]",
    winnersPlural: "winner(s)",
    prizeEach: "[amount] $ZOMB",
    prizeTotal: "[total] $ZOMB",
    eligibility: `${ELIGIBILITY.us.text} [Or, for $ZOMB-only raffles open outside the US: ${ELIGIBILITY.anywhere.text}]`,
    effective: "[date]",
    prizeLine: "[number] winner(s) each get [a plant of their choice, or an amount of $ZOMB]",
    plantChoices: "[list of plants]",
    plantValue: "[value per plant]",
    plantDelivery: "[pickup place and/or free shipping in the contiguous United States]",
    arvEach: "[value of one plant, or $0 for $ZOMB-only raffles]",
    arvTotal: "[total value of all prizes]",
  });
  raw.raffleLink = "[raffle page link]";
  raw.rulesLink = "[link to these rules]";
  raw.entryHow = "fill out the entry form on the raffle page at [raffle page link]";
  raw.sponsorEmailLink = link(`mailto:${s.email}`, s.email);
  return { values, raw, flags: { plant: true, zomb: true, sample: true } };
}

// Template blocks marked data-if="plant" or data-if="zomb" only stay when the raffle has that kind of prize.
export function applyConditions(root, flags) {
  for (const node of [...root.querySelectorAll("[data-if]")]) {
    const want = node.dataset.if;
    const on = want.startsWith("!") ? !flags[want.slice(1)] : Boolean(flags[want]);
    if (on) node.removeAttribute("data-if");
    else node.remove();
  }
}

// {{name}} is replaced with an escaped value; {{{name}}} with HTML this file built itself.
export function fillTemplate(template, { values, raw }) {
  return template.replace(/\{\{\{\s*(\w+)\s*\}\}\}|\{\{\s*(\w+)\s*\}\}/g, (match, rawKey, key) =>
    rawKey ? (raw[rawKey] ?? `[${rawKey}]`) : escapeHtml(values[key] ?? `[${key}]`),
  );
}
