// Owner tool: run free $ZOMB raffles from a phone. Changes are kept in this browser until you paste the updated
// raffles.json into GitHub (step 3). Entrants' emails stay on this device and never go into raffles.json.
import { ethers } from "./vendor/ethers.min.js";
import * as R from "./raffle-core.js";
import { drawPost, caption, postFileName } from "./raffle-post.js";

const $ = (id) => document.getElementById(id);
const eth = window.ethereum;
const cfg = window.ZOMB_CONFIG || { launched: false };
const WORK_KEY = "zomb-raffles-v1:working";
const privateKey = (id) => `zomb-raffles-v1:private:${id}`;
const CHAINS = {
  8453: { id: 8453, hexId: "0x2105", name: "Base", rpcUrl: "https://mainnet.base.org", explorer: "https://basescan.org" },
  84532: { id: 84532, hexId: "0x14a34", name: "Base Sepolia (testnet)", rpcUrl: "https://sepolia.base.org", explorer: "https://sepolia.basescan.org" },
  31337: { id: 31337, hexId: "0x7a69", name: "Local test chain", rpcUrl: "http://127.0.0.1:8545", explorer: "" },
};
const TOKEN_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "error ERC20InsufficientBalance(address sender, uint256 balance, uint256 needed)",
];

let siteData = null; // raffles.json as it is on the site
let siteMissing = false;
let data = null; // the working copy
let selectedId = null;
let editingId = null;
let preview = null; // checked entries waiting to be locked
let busy = false;
let postBlob = null;
let postKey = "";
const armed = new Map(); // two-tap confirmations: key -> timestamp

// ------------------------------------------------------------------ helpers

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toast(message, { error = false } = {}) {
  const box = $("toast");
  box.hidden = false;
  box.classList.toggle("is-error", error);
  box.textContent = message;
}

function explain(e) {
  const code = e?.code ?? e?.info?.error?.code;
  if (code === "ACTION_REJECTED" || code === 4001) return "You cancelled in your wallet. Nothing was sent.";
  if (e?.revert?.name === "ERC20InsufficientBalance") return "This wallet doesn't have enough $ZOMB for that prize.";
  const message = e?.shortMessage || e?.reason || e?.message || String(e);
  if (/insufficient funds/i.test(message)) return "This wallet needs a little more ETH to pay the network fee.";
  return message;
}

function readLocal(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    toast("This browser won't save changes (private browsing?). Publish them before you leave this page.", { error: true });
  }
}

function removeLocal(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* nothing to remove */
  }
}

const tz = () => data.sponsor.timeZone || R.DEFAULT_SPONSOR.timeZone;
const when = (iso) => R.fmtWhen(iso, tz());
const selected = () => data.raffles.find((r) => r.id === selectedId) || null;
const loadPrivate = (id) => readLocal(privateKey(id));
const savePrivate = (id, value) => writeLocal(privateKey(id), value);
const prizeExplorer = () => cfg.chain?.explorer || "";

// Ask for a second tap within 6 seconds before doing something that's hard to undo.
function confirmTap(key, button, prompt) {
  const pending = armed.get(key);
  if (pending && Date.now() - pending.time < 6000) {
    clearTimeout(pending.timer);
    armed.delete(key);
    button.textContent = pending.original;
    return true;
  }
  const original = button.textContent;
  button.textContent = prompt;
  const timer = setTimeout(() => {
    armed.delete(key);
    button.textContent = original;
  }, 6000);
  armed.set(key, { time: Date.now(), timer, original });
  return false;
}

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = el("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${label} copied.`);
  } catch {
    const area = el("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const ok = typeof document.execCommand === "function" && document.execCommand("copy");
    area.remove();
    toast(ok ? `${label} copied.` : "Select the text and copy it manually.", { error: !ok });
  }
}

// ------------------------------------------------------------------ working copy

const newer = (a, b) => (Date.parse(a || 0) || 0) > (Date.parse(b || 0) || 0);

async function load() {
  siteMissing = false;
  try {
    siteData = await R.loadRaffles();
  } catch {
    siteData = null;
    siteMissing = true;
  }
  const local = readLocal(WORK_KEY);
  const localData = local?.data ? R.normalizeData(local.data) : null;
  if (localData && (!siteData || newer(localData.updated, siteData.updated))) {
    data = localData;
  } else {
    if (localData && siteData && newer(siteData.updated, localData.updated)) {
      toast("Your site has newer raffle changes than this browser, so those are shown.");
    }
    data = siteData ? R.normalizeData(JSON.parse(JSON.stringify(siteData))) : R.emptyData();
    removeLocal(WORK_KEY);
  }
  if (!selectedId || !selected()) selectedId = R.publicRaffles(data)[0]?.id || data.raffles[data.raffles.length - 1]?.id || null;
}

const published = () => Boolean(siteData) && siteData.updated === data.updated;

function commit(message, { error = false } = {}) {
  data.updated = new Date().toISOString();
  writeLocal(WORK_KEY, { data });
  renderAll();
  if (message) toast(message, { error });
}

// ------------------------------------------------------------------ rendering

function statusText(r) {
  return `${R.hasPlant(r) ? "Plant giveaway" : "$ZOMB raffle"} · ${statusDetail(r)}`;
}

function statusDetail(r) {
  const s = R.raffleStatus(r);
  if (!r.rulesReviewed && (s === "upcoming" || s === "open")) return `Draft (coming soon) · closes ${when(r.closes)}`;
  if (s === "upcoming") return `Opens ${when(r.opens)}`;
  if (s === "open") return `Open · closes ${when(r.closes)}`;
  if (s === "closed") return "Entries closed · lock the list";
  if (s === "locked") return `${r.entries.count} entries locked · draw ${when(r.drawAt)}`;
  const done = R.currentWinners(r).winners.filter((n) => prizeDone(r, n)).length;
  return `Drawn · ${done} of ${r.winners} prizes delivered`;
}

// A prize is done when its $ZOMB was sent (if it has any) and its plant was delivered (if it has one).
const prizeDone = (r, n) => (!R.hasZomb(r) || Boolean(r.prizes?.[n])) && (!R.hasPlant(r) || Boolean(r.plantsDelivered?.[n]));

function renderList() {
  const box = $("raffle-options");
  box.replaceChildren();
  $("no-raffles").hidden = data.raffles.length > 0;
  for (const r of [...data.raffles].reverse()) {
    const label = el("label", "option");
    const input = el("input");
    input.type = "radio";
    input.name = "raffle";
    input.value = r.id;
    input.checked = r.id === selectedId;
    input.addEventListener("change", () => {
      selectedId = r.id;
      preview = null;
      renderAll();
      $("step-manage").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const text = el("span");
    text.append(el("strong", "", r.title), el("small", "", statusText(r)));
    label.append(input, text);
    box.append(label);
  }
  if (siteMissing && !readLocal(WORK_KEY)) {
    $("data-status").textContent = "raffles.json isn't on your site yet. That's fine: create a raffle here, then publish it in step 3.";
  } else if (published() || (!siteData && !data.updated)) {
    $("data-status").textContent = "Showing what's on your site.";
  } else {
    $("data-status").textContent = "Showing changes saved in this browser that aren't on your site yet (see step 3).";
  }
}

function renderManage() {
  const r = selected();
  $("step-manage").hidden = !r;
  if (!r) return;
  $("manage-title").textContent = r.title;
  const plants = R.hasPlant(r) ? ` Plants: ${r.plant.choices.join(", ")} (${R.fmtUsd(r.plant.value)} each). ${R.plantDelivery(r)}` : "";
  $("manage-summary").textContent = `${R.prizeLine(r)}. Entries ${when(r.opens)} to ${when(r.closes)}. Draw ${when(r.drawAt)}. ${R.ELIGIBILITY[r.eligibility]?.short || ""}${plants}`;
  $("btn-edit").hidden = Boolean(r.entries);
  renderRules(r);
  renderShare(r);
  renderEntries(r);
  renderDraw(r);
}

function renderRules(r) {
  $("link-rules").href = `../raffle-rules.html?id=${encodeURIComponent(r.id)}`;
  $("rules-state").textContent = r.rulesReviewed
    ? "Reviewed ✓ The raffle takes entries while it's open."
    : 'Draft. The raffle shows as "coming soon" and takes no entries until you mark the rules as reviewed and publish.';
  $("rules-state").classList.toggle("is-warn", !r.rulesReviewed);
  const toggle = $("btn-rules-toggle");
  toggle.textContent = r.rulesReviewed ? "Mark as draft again" : "Mark rules as reviewed";
  toggle.className = r.rulesReviewed ? "btn btn-default" : "btn btn-theme";
  toggle.disabled = Boolean(r.entries);
}

async function renderShare(r) {
  try {
    await drawShare(r);
  } catch {
    $("post-img").removeAttribute("src");
  }
}

async function drawShare(r) {
  const size = document.querySelector('input[name="post-size"]:checked').value;
  $("caption-out").value = caption(r, data);
  const key = JSON.stringify([r.id, r.title, r.winners, r.prizeEach, r.plant || null, r.closes, r.drawAt, r.eligibility, size, tz()]);
  if (key === postKey) return;
  postKey = key;
  const canvas = el("canvas");
  await drawPost(canvas, r, data, size);
  if (key !== postKey) return;
  postBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const url = URL.createObjectURL(postBlob);
  const old = $("post-img").src;
  $("post-img").src = url;
  $("link-download-post").href = url;
  $("link-download-post").download = postFileName(r, size);
  if (old.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(old), 30000);
}

function renderEntries(r) {
  const status = R.raffleStatus(r);
  const now = Date.now();
  const state = $("entries-state");
  const showInput = Boolean(r.rulesReviewed) && status === "closed";
  $("entries-input").hidden = !showInput || Boolean(preview && preview.id === r.id);
  $("entries-preview").hidden = !(showInput && preview && preview.id === r.id);
  $("entries-locked").hidden = !r.entries;
  state.classList.remove("is-warn");

  if (!r.rulesReviewed && !r.entries) {
    state.textContent = "Mark the rules as reviewed first. Until then the raffle takes no entries.";
  } else if (status === "upcoming" || status === "open") {
    state.textContent = `Entries close ${when(r.closes)}. Come back after that to lock the list.`;
  } else if (status === "closed") {
    const late = now >= R.ms(r.drawAt) - 15 * 60 * 1000;
    $("redraw-time").hidden = !late;
    if (late && !$("f-redraw-date").value) {
      const next = new Date(Math.ceil((now + 2 * 3600 * 1000) / 1800000) * 1800000).toISOString();
      const z = R.isoToZoned(next, tz());
      $("f-redraw-date").value = z.date;
      $("f-redraw-time").value = z.time;
    }
    state.textContent = late
      ? "Entries are closed and the draw time is too close (or past), so pick a new draw time below."
      : `Entries are closed. Paste them below, check them, then lock the list and publish it before the draw (${when(r.drawAt)}).`;
    state.classList.toggle("is-warn", late);
    if (preview && preview.id === r.id) renderPreview(preview);
  } else {
    const fp = r.entries.hash;
    state.textContent = `Locked: ${r.entries.count} entries, fingerprint ${fp.slice(0, 10)}…${fp.slice(-6)}.` +
      (status === "locked" ? ` Make sure it's published before the draw (${when(r.drawAt)}).` : "");
  }

  if (r.entries) {
    const beforeDraw = now < R.ms(r.drawAt) && !r.draw;
    $("btn-unlock").hidden = !beforeDraw;
    const fpState = $("fingerprint-state");
    const fpButton = $("btn-fingerprint");
    if (r.entries.fingerprintTx) {
      fpState.replaceChildren("Posted on Base ✓ ");
      const a = el("a", "", "View transaction");
      a.href = R.txLink(r.entries.fingerprintTx);
      a.target = "_blank";
      a.rel = "noopener";
      fpState.append(a);
      fpButton.hidden = true;
    } else if (beforeDraw) {
      fpState.textContent = "Post the list's fingerprint on Base before the draw (it costs a fraction of a cent). It proves on the blockchain that the list was fixed before the draw block existed. Needs your wallet on Base.";
      fpButton.hidden = false;
    } else {
      fpState.textContent = "Not posted. That's fine: the GitHub history of raffles.json shows when the list went up.";
      fpButton.hidden = true;
    }
  }
}

function renderPreview(p) {
  $("preview-summary").textContent = `Found ${p.rows} ${p.rows === 1 ? "row" : "rows"}: ${p.kept.length} ${p.kept.length === 1 ? "entry" : "entries"} to lock` +
    (p.removed.length ? `, ${p.removed.length} removed:` : ".");
  $("preview-removed").replaceChildren(...p.removed.map((x) => el("li", "", `${x.name || "(no name)"}${x.email ? ` (${x.email})` : ""}: ${x.reason}`)));
  $("preview-notes").replaceChildren(...p.notes.map((n) => el("li", "", n)));
  const rows = p.kept.map((e) => {
    const tr = el("tr");
    const shown = el("td", "", e.name);
    if (e.note) shown.append(el("br"), el("small", "muted", e.note));
    tr.append(el("td", "", `#${e.n}`), shown, el("td", "", e.plant ? `${e.email} · ${e.plant}` : e.email), el("td", "", e.shortWallet || "–"));
    return tr;
  });
  $("preview-rows").replaceChildren(...rows);
  $("btn-lock").textContent = `Lock ${p.kept.length} ${p.kept.length === 1 ? "entry" : "entries"}`;
  $("btn-lock").disabled = p.kept.length === 0;
}

function mailtoWinner(r, n, entry) {
  const first = (entry.fullName || "").split(" ")[0] || "there";
  const subject = `You won the ${r.title} raffle!`;
  const body = [
    `Hi ${first},`,
    "",
    `Congratulations! Your entry (#${n}) was drawn as a winner in the ${r.title} raffle. You've won ${R.prizeShort(r).replace(/^A plant/, "a plant")}.`,
    "",
    `To claim it, reply to this email within ${R.CLAIM_DAYS} days with:`,
    ...(R.hasPlant(r)
      ? [
          `- the plant you'd like (${entry.plant ? `you picked ${entry.plant}; you can still change it` : "choose one"}): ${r.plant.choices.join(", ")}`,
          r.plant.delivery === "pickup"
            ? `- a good time to pick it up in ${r.plant.pickup}`
            : r.plant.delivery === "ship"
              ? "- your mailing address in the contiguous US, so we can ship it free"
              : `- whether you'll pick it up in ${r.plant.pickup} or want it shipped free (if shipped, your mailing address in the contiguous US)`,
        ]
      : []),
    ...(R.hasZomb(r) ? ["- your Base wallet address (it starts with 0x)"] : []),
    `- a quick confirmation that you're 18 or older and eligible under the Official Rules: ${R.rulesUrl(r)}`,
    "",
    `You can see and check the draw here: ${R.raffleUrl(r)}`,
    "",
    "Thanks for entering!",
    "Daniel",
    "The Travelling Cheapskate",
  ].join("\n");
  const to = encodeURIComponent(entry.email).replace(/%40/g, "@");
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function renderDraw(r) {
  const state = $("draw-state");
  const button = $("btn-draw");
  const box = $("winners-box");
  box.replaceChildren();
  $("private-missing").hidden = true;
  button.hidden = true;
  if (!r.entries) {
    state.textContent = "Lock the entry list first.";
    return;
  }
  if (!r.draw) {
    const left = R.ms(r.drawAt) - Date.now();
    if (left > 0) {
      state.textContent = `The draw is ${when(r.drawAt)}, in ${R.untilText(R.ms(r.drawAt))}. Publish the locked list before then.`;
    } else {
      state.textContent = "It's draw time. The winners come from the first Base block made at or after the draw time.";
      button.hidden = false;
    }
    return;
  }

  const priv = loadPrivate(r.id);
  const known = priv && priv.hash === r.entries.hash ? new Map(priv.kept.map((e) => [e.n, e])) : null;
  $("private-missing").hidden = Boolean(known);
  const { winners, alternates } = R.currentWinners(r);
  const done = winners.filter((n) => prizeDone(r, n)).length;
  state.textContent = `Drawn with Base block ${r.draw.block}. ${done} of ${r.winners} prizes delivered. Email each winner; when they reply, ${R.hasZomb(r) ? "send the $ZOMB" : "arrange the plant"}${R.hasZomb(r) && R.hasPlant(r) ? " and the plant" : ""}.`;

  for (const n of winners) {
    const pub = r.entries.list[n - 1];
    const entry = known?.get(n);
    const card = el("div", "winner-card");
    card.append(el("h4", "", `#${n} · ${pub.name}`));
    const details = entry ? `${entry.fullName} · ${entry.email}${entry.wallet ? ` · ${entry.wallet}` : ""}` : "Contact details aren't on this device.";
    card.append(el("p", "muted", R.hasPlant(r) && entry?.plant ? `${details} · picked: ${entry.plant}` : details));
    const prizeTx = r.prizes?.[n];
    const txLine = () => {
      const p = el("p", "", R.hasPlant(r) ? "$ZOMB sent ✓ " : "Prize sent ✓ ");
      if (prizeExplorer()) {
        const a = el("a", "", "View transaction");
        a.href = `${prizeExplorer()}/tx/${prizeTx}`;
        a.target = "_blank";
        a.rel = "noopener";
        p.append(a);
      }
      return p;
    };
    if (prizeDone(r, n)) {
      card.classList.add("is-sent");
      if (prizeTx) card.append(txLine());
      if (R.hasPlant(r)) card.append(el("p", "", "Plant delivered ✓"));
      box.append(card);
      continue;
    }
    const row = el("div", "btn-row");
    if (entry?.email) {
      const mail = el("a", "btn btn-default", "Email winner");
      mail.href = mailtoWinner(r, n, entry);
      row.append(mail);
    }
    if (R.hasZomb(r) && prizeTx) card.append(txLine());
    if (R.hasZomb(r) && !prizeTx) {
      const wallet = el("input", "form-control");
      wallet.placeholder = "Winner's Base wallet (0x…)";
      wallet.autocomplete = "off";
      wallet.spellcheck = false;
      wallet.setAttribute("aria-label", `Wallet for entry #${n}`);
      wallet.value = priv?.claims?.[n] || entry?.wallet || "";
      wallet.addEventListener("change", () => {
        const p = loadPrivate(r.id) || { hash: r.entries.hash, kept: [] };
        p.claims = { ...(p.claims || {}), [n]: wallet.value.trim() };
        savePrivate(r.id, p);
      });
      card.append(wallet);
      const send = el("button", "btn btn-coral", `Send ${R.fmtTokens(r.prizeEach)} $ZOMB`);
      send.type = "button";
      send.addEventListener("click", () => sendPrize(r, n, wallet, send));
      row.append(send);
    }
    if (R.hasPlant(r)) {
      if (r.plantsDelivered?.[n]) card.append(el("p", "", "Plant delivered ✓"));
      else {
        const plant = el("button", "btn btn-theme", "Plant delivered");
        plant.type = "button";
        plant.addEventListener("click", () => markPlantDelivered(r, n, plant));
        row.append(plant);
      }
    }
    card.append(row);
    if (!prizeTx && !r.plantsDelivered?.[n]) {
      const forfeit = el("button", "btn btn-link btn-xs", `Didn't reply within ${R.CLAIM_DAYS} days`);
      forfeit.type = "button";
      forfeit.addEventListener("click", () => forfeitWinner(r, n, forfeit));
      card.append(forfeit);
    }
    box.append(card);
  }
  if (winners.length < Number(r.winners)) {
    box.append(el("p", "status-line is-warn", "There aren't enough entries left for every prize."));
  }
  if (alternates.length) {
    box.append(el("p", "muted small", `Alternates, in order: ${alternates.map((n) => `#${n} ${r.entries.list[n - 1].name}`).join(", ")}`));
  }
}

function renderPublish() {
  $("json-out").value = `${JSON.stringify(data, null, 2)}\n`;
  $("link-github-json").href = R.githubEditUrl(R.DATA_PATH);
  const state = $("publish-state");
  state.replaceChildren();
  if (published()) {
    state.append(el("span", "badge-published", "Published"), " Everything here is on your site.");
  } else if (!data.updated) {
    state.append("Nothing to publish yet.");
  } else {
    state.append(el("span", "badge-unpublished", "Not published"), " You have changes that aren't on your site yet.");
  }
}

function renderSettings() {
  $("s-endpoint").value = R.formReady(data.formEndpoint) ? data.formEndpoint : "";
  $("s-name").value = data.sponsor.name;
  $("s-email").value = data.sponsor.email;
  $("s-address").value = data.sponsor.address || "";
  $("s-law").value = data.sponsor.governingLaw || "";
  $("s-tz").value = tz();
}

function renderAll() {
  renderList();
  renderManage();
  renderPublish();
}

// ------------------------------------------------------------------ new raffle / edit

function slugify(text) {
  const slug = String(text)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug || "raffle";
}

function setZoned(prefix, iso) {
  const z = R.isoToZoned(iso, tz());
  $(`${prefix}-date`).value = z.date;
  $(`${prefix}-time`).value = z.time;
}

function openForm(r) {
  editingId = r ? r.id : null;
  $("form-title").textContent = r ? "Edit details" : "New raffle";
  $("btn-save-raffle").textContent = r ? "Save changes" : "Add raffle";
  $("tz-note").textContent = `Times are in ${tz()} time (${R.fmtWhen(new Date().toISOString(), tz()).split(" ").pop()} right now).`;
  if (r) {
    $("f-title").value = r.title;
    $("f-winners").value = String(r.winners);
    $("f-prize").value = String(r.prizeEach);
    setZoned("f-open", r.opens);
    setZoned("f-close", r.closes);
    setZoned("f-draw", r.drawAt);
    document.querySelector(`input[name="f-elig"][value="${r.eligibility === "anywhere" ? "anywhere" : "us"}"]`).checked = true;
    document.querySelector(`input[name="f-entry"][value="${r.entryUrl ? "google" : "site"}"]`).checked = true;
    $("f-entry-url").value = r.entryUrl || "";
    $("f-reviewed").checked = Boolean(r.rulesReviewed);
    document.querySelector(`input[name="f-kind"][value="${R.hasPlant(r) ? "plant" : "zomb"}"]`).checked = true;
    if (R.hasPlant(r)) $("f-prize").value = "5000";
    $("f-plant-list").value = (R.hasPlant(r) ? r.plant.choices : R.DEFAULT_PLANTS).join("\n");
    $("f-plant-value").value = R.hasPlant(r) ? String(r.plant.value) : "20";
    $("f-plant-pickup").value = r.plant?.pickup || "Rolla, Missouri";
    document.querySelector(`input[name="f-plant-delivery"][value="${r.plant?.delivery || "both"}"]`).checked = true;
  } else {
    $("raffle-form").reset();
    const opens = new Date(Math.ceil(Date.now() / 3600000) * 3600000).toISOString();
    const o = R.isoToZoned(opens, tz());
    setZoned("f-open", opens);
    const closeDay = new Date(Date.parse(`${o.date}T12:00:00Z`) + 14 * 86400000).toISOString().slice(0, 10);
    $("f-close-date").value = closeDay;
    $("f-close-time").value = "23:59";
    $("f-draw-date").value = new Date(Date.parse(`${closeDay}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
    $("f-draw-time").value = "20:00";
    $("f-plant-list").value = R.DEFAULT_PLANTS.join("\n");
  }
  syncEntryUrl();
  syncPlant();
  $("step-form").hidden = false;
  $("step-form").scrollIntoView({ behavior: "smooth", block: "start" });
}

// Plant giveaways (no $ZOMB) ship within the US only, so they're open to US residents.
const formKind = () => document.querySelector('input[name="f-kind"]:checked').value;

function syncPlant() {
  const on = formKind() === "plant";
  $("plant-fields").hidden = !on;
  $("zomb-prize-group").hidden = on;
  const anywhere = document.querySelector('input[name="f-elig"][value="anywhere"]');
  anywhere.disabled = on;
  if (on) document.querySelector('input[name="f-elig"][value="us"]').checked = true;
}

function syncEntryUrl() {
  $("f-entry-url").hidden = document.querySelector('input[name="f-entry"]:checked').value !== "google";
}

function readForm() {
  const title = $("f-title").value.trim().replace(/\s+/g, " ");
  if (title.length < 3) throw new Error("Give the raffle a name (at least 3 characters).");
  const winners = Number($("f-winners").value.trim());
  if (!Number.isInteger(winners) || winners < 1 || winners > 100) throw new Error("Winners must be a whole number from 1 to 100.");
  const withPlant = formKind() === "plant";
  let prizeEach = "0";
  if (!withPlant) {
    try {
      const wei = ethers.parseUnits($("f-prize").value.trim().replace(/[,\s_]/g, ""), 18);
      if (wei <= 0n) throw new Error();
      prizeEach = ethers.formatUnits(wei, 18).replace(/\.0$/, "");
    } catch {
      throw new Error("Enter the $ZOMB per winner as a number, like 5000.");
    }
  }
  let plant = null;
  if (withPlant) {
    const choices = [...new Set($("f-plant-list").value.split("\n").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean))];
    if (!choices.length) throw new Error("List at least one plant winners can pick.");
    if (choices.length > 20 || choices.some((c) => c.length > 40)) throw new Error("Keep the plant list to 20 plants, each under 40 characters.");
    const value = Number($("f-plant-value").value.trim().replace(/^\$/, ""));
    if (!Number.isFinite(value) || value <= 0 || value > 1000) throw new Error("Enter the value per plant in dollars, like 20.");
    const delivery = document.querySelector('input[name="f-plant-delivery"]:checked').value;
    const pickup = $("f-plant-pickup").value.trim().replace(/\s+/g, " ");
    if (delivery !== "ship" && pickup.length < 2) throw new Error("Enter where winners pick up their plant.");
    plant = { choices, value: String(value), delivery, pickup: pickup || "Rolla, Missouri" };
  }
  const at = (prefix, label) => {
    if (!$(`${prefix}-date`).value || !$(`${prefix}-time`).value) throw new Error(`Pick a date and time for "${label}".`);
    return R.zonedToIso($(`${prefix}-date`).value, $(`${prefix}-time`).value, tz());
  };
  const opens = at("f-open", "Entries open");
  const closes = at("f-close", "Entries close");
  const drawAt = at("f-draw", "Draw");
  if (R.ms(closes) <= R.ms(opens)) throw new Error("Entries must close after they open.");
  if (R.ms(drawAt) < R.ms(closes) + R.MIN_GAP_MS) throw new Error("Set the draw at least 1 hour after entries close.");
  if (!editingId && R.ms(closes) <= Date.now()) throw new Error("That closing time has already passed.");
  const eligibility = withPlant ? "us" : document.querySelector('input[name="f-elig"]:checked').value;
  let entryUrl = "";
  if (document.querySelector('input[name="f-entry"]:checked').value === "google") {
    entryUrl = $("f-entry-url").value.trim();
    let ok = false;
    try {
      ok = new URL(entryUrl).protocol === "https:";
    } catch {
      ok = false;
    }
    if (!ok) throw new Error("Paste your Google Form's link (it starts with https://).");
  }
  return { title, winners, prizeEach, plant, opens, closes, drawAt, eligibility, entryUrl, rulesReviewed: $("f-reviewed").checked };
}

function saveForm(event) {
  event.preventDefault();
  let fields;
  try {
    fields = readForm();
  } catch (e) {
    toast(e.message, { error: true });
    return;
  }
  if (editingId) {
    const r = data.raffles.find((x) => x.id === editingId);
    if (!r || r.entries) return;
    Object.assign(r, fields);
    if (!fields.plant) delete r.plant;
    selectedId = r.id;
    $("step-form").hidden = true;
    commit("Saved. Publish (step 3) to update your site.");
  } else {
    const base = `${slugify(fields.title)}-${R.isoToZoned(fields.opens, tz()).date.slice(0, 7)}`;
    let id = base;
    for (let i = 2; data.raffles.some((r) => r.id === id); i++) id = `${base}-${i}`;
    if (!fields.plant) delete fields.plant;
    data.raffles.push({ id, ...fields, created: new Date().toISOString() });
    selectedId = id;
    $("step-form").hidden = true;
    commit(fields.rulesReviewed
      ? "Raffle added. Publish it (step 3) to put it on your site."
      : 'Raffle added as a draft ("coming soon"). Publish it (step 3), and mark the rules as reviewed when they\'re ready.');
  }
  $("step-manage").scrollIntoView({ behavior: "smooth", block: "start" });
}

// ------------------------------------------------------------------ actions

function toggleRules() {
  const r = selected();
  if (!r || r.entries) return;
  if (r.rulesReviewed && R.raffleStatus(r) === "open" && !confirmTap("unreview", $("btn-rules-toggle"), "Tap again: this stops new entries")) return;
  r.rulesReviewed = !r.rulesReviewed;
  commit(r.rulesReviewed ? "Rules marked as reviewed. Publish (step 3) to open entries on schedule." : "Back to draft. Publish (step 3) to update your site.");
}

async function checkEntries() {
  const r = selected();
  const file = $("entries-file").files[0];
  const text = file ? await file.text() : $("entries-paste").value;
  if (!text.trim()) {
    toast("Paste the entries first, or pick a file.", { error: true });
    return;
  }
  preview = { id: r.id, ...R.prepareEntries(text, r) };
  if (!preview.kept.length) toast("No valid entries found. Every entry needs an email address.", { error: true });
  renderEntries(r);
}

function lockEntries() {
  const r = selected();
  if (!preview || preview.id !== r.id || !preview.kept.length) return;
  if (Date.now() >= R.ms(r.drawAt) - 15 * 60 * 1000) {
    let iso;
    try {
      iso = R.zonedToIso($("f-redraw-date").value, $("f-redraw-time").value, tz());
    } catch {
      iso = null;
    }
    if (!iso || R.ms(iso) < Date.now() + R.MIN_GAP_MS - 60000) {
      toast("Pick a new draw time at least 1 hour from now.", { error: true });
      return;
    }
    r.drawMovedFrom = r.drawMovedFrom || r.drawAt;
    r.drawAt = iso;
  }
  r.entries = { lockedAt: new Date().toISOString(), count: preview.list.length, hash: preview.hash, list: preview.list };
  savePrivate(r.id, { hash: preview.hash, kept: preview.kept.map(({ n, fullName, email, wallet, plant, time }) => ({ n, fullName, email, wallet, plant, time })) });
  preview = null;
  $("entries-paste").value = "";
  $("entries-file").value = "";
  commit(`Locked ${r.entries.count} entries. Publish now (step 3), before the draw on ${when(r.drawAt)}.`);
}

function unlockEntries() {
  const r = selected();
  if (!r?.entries || r.draw || Date.now() >= R.ms(r.drawAt)) return;
  if (!confirmTap("unlock", $("btn-unlock"), "Tap again to undo the lock")) return;
  delete r.entries;
  removeLocal(privateKey(r.id));
  commit("Unlocked. Check and lock the entries again.");
}

function downloadPrivate() {
  const r = selected();
  const priv = loadPrivate(r.id);
  if (!priv?.kept?.length) {
    toast("The private list isn't saved in this browser.", { error: true });
    return;
  }
  download(`zomb-raffle-${r.id}-entries-PRIVATE.csv`, new Blob([R.privateCsv(priv.kept)], { type: "text/csv" }));
  toast("Downloaded. It has people's emails, so keep it private.");
}

async function switchChain(chainId) {
  const c = CHAINS[chainId];
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: c.hexId }] });
  } catch (e) {
    const code = e?.code ?? e?.data?.originalError?.code;
    if (code !== 4902) throw e;
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId: c.hexId, chainName: c.name, rpcUrls: [c.rpcUrl], nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, ...(c.explorer ? { blockExplorerUrls: [c.explorer] } : {}) }],
    });
  }
}

async function walletSigner(chainId) {
  if (!eth) throw new Error("No wallet found. Open this page in MetaMask's built-in browser (MetaMask app → Browser).");
  const accounts = await eth.request({ method: "eth_requestAccounts" });
  if (!accounts?.length) throw new Error("Connect your wallet first.");
  if (parseInt(await eth.request({ method: "eth_chainId" }), 16) !== chainId) {
    await switchChain(chainId);
    if (parseInt(await eth.request({ method: "eth_chainId" }), 16) !== chainId) {
      throw new Error(`Switch your wallet to ${CHAINS[chainId]?.name || `network ${chainId}`} first.`);
    }
  }
  return new ethers.BrowserProvider(eth).getSigner(ethers.getAddress(accounts[0]));
}

async function postFingerprint() {
  const r = selected();
  if (busy || !r?.entries || r.entries.fingerprintTx) return;
  if (Date.now() >= R.ms(r.drawAt)) {
    toast("The draw time has passed, so posting the fingerprint now wouldn't prove anything.", { error: true });
    return;
  }
  busy = true;
  $("btn-fingerprint").disabled = true;
  try {
    const signer = await walletSigner(R.BASE.id);
    toast("Confirm in your wallet: it's a 0 ETH transaction to yourself that carries the fingerprint.");
    const tx = await signer.sendTransaction({ to: await signer.getAddress(), value: 0n, data: r.entries.hash });
    r.entries.fingerprintTx = tx.hash;
    commit("Waiting for Base to confirm…");
    const receipt = await tx.wait();
    r.entries.fingerprintBlock = receipt.blockNumber;
    commit("Fingerprint posted on Base ✓ Publish again (step 3) so the raffle page links to it.");
  } catch (e) {
    toast(explain(e), { error: true });
  } finally {
    busy = false;
    $("btn-fingerprint").disabled = false;
  }
}

async function drawWinners() {
  const r = selected();
  if (busy || !r?.entries || r.draw) return;
  if (Date.now() < R.ms(r.drawAt)) {
    toast(`Not yet: the draw is ${when(r.drawAt)}.`, { error: true });
    return;
  }
  busy = true;
  $("btn-draw").disabled = true;
  $("draw-state").textContent = "Finding the draw block on Base…";
  try {
    const provider = await R.baseProvider(eth);
    const block = await R.findDrawBlock(provider, R.ms(r.drawAt));
    provider.destroy?.();
    if (!block) {
      toast("Base hasn't made the draw block yet. Try again in a few seconds.", { error: true });
      renderDraw(r);
      return;
    }
    r.draw = R.makeDraw(r, block);
    r.forfeited = [];
    r.prizes = {};
    commit(`Winners drawn with Base block ${block.number}. Publish now (step 3) so everyone can see and check the draw.`);
  } catch (e) {
    toast(explain(e), { error: true });
    renderDraw(r);
  } finally {
    busy = false;
    $("btn-draw").disabled = false;
  }
}

async function sendPrize(r, n, walletInput, button) {
  if (busy || r.prizes?.[n]) return;
  if (!cfg.launched || !cfg.token?.address) {
    toast("Launch $ZOMB first (zomb/launch.html) and put it on your site, then send prizes from here.", { error: true });
    return;
  }
  const to = walletInput.value.trim();
  if (!ethers.isAddress(to)) {
    toast("Enter the winner's Base wallet address. It starts with 0x.", { error: true });
    walletInput.focus();
    return;
  }
  const address = ethers.getAddress(to);
  if (!confirmTap(`send-${r.id}-${n}`, button, `Tap again to send to ${R.shortWallet(address)}`)) return;
  busy = true;
  button.disabled = true;
  let sent = null;
  try {
    const signer = await walletSigner(Number(cfg.chain.id));
    const token = new ethers.Contract(cfg.token.address, TOKEN_ABI, signer);
    const tx = await token.transfer(address, ethers.parseUnits(String(r.prizeEach), 18));
    sent = tx.hash;
    r.prizes = { ...(r.prizes || {}), [n]: tx.hash };
    commit("Sent. Waiting for the network to confirm…");
    await tx.wait();
    commit(`Prize sent to #${n} ✓ Publish (step 3) so the raffle page shows it.`);
  } catch (e) {
    if (sent && (e?.code === "CALL_EXCEPTION" || e?.receipt?.status === 0)) {
      delete r.prizes[n];
      commit("The transfer failed on the network, so no $ZOMB moved. Check the wallet and try again.", { error: true });
    } else {
      toast(explain(e), { error: true });
    }
  } finally {
    busy = false;
    button.disabled = false;
  }
}

function markPlantDelivered(r, n, button) {
  if (!confirmTap(`plant-${r.id}-${n}`, button, "Tap again: picked up or shipped")) return;
  r.plantsDelivered = { ...(r.plantsDelivered || {}), [n]: new Date().toISOString() };
  commit(`Plant for #${n} marked as delivered ✓ Publish (step 3) so the raffle page shows it.`);
}

function forfeitWinner(r, n, button) {
  if (!confirmTap(`forfeit-${r.id}-${n}`, button, "Tap again: the prize goes to the next alternate")) return;
  const before = new Set(R.currentWinners(r).winners);
  r.forfeited = [...new Set([...(r.forfeited || []), n])];
  if (R.currentWinners(r).winners.length < Number(r.winners) && r.draw.picks.length < r.entries.count) {
    r.draw.picks = R.computePicks(r.draw.seed, r.entries.count, r.draw.picks.length + R.ALTERNATES);
  }
  const next = R.currentWinners(r).winners.find((x) => !before.has(x));
  commit(next ? `#${n} forfeited. #${next} moves up: email them.` : `#${n} forfeited. There are no entries left to move up.`);
}

function deleteRaffle() {
  const r = selected();
  if (!r || !confirmTap("delete", $("btn-delete"), "Tap again to delete it")) return;
  data.raffles = data.raffles.filter((x) => x.id !== r.id);
  removeLocal(privateKey(r.id));
  selectedId = data.raffles[data.raffles.length - 1]?.id || null;
  commit("Deleted. Publish (step 3) to remove it from your site.");
}

function saveSettings() {
  const endpoint = $("s-endpoint").value.trim();
  if (endpoint) {
    let ok = false;
    try {
      ok = new URL(endpoint).protocol === "https:";
    } catch {
      ok = false;
    }
    if (!ok) {
      toast("The form link should start with https://formspree.io/f/", { error: true });
      return;
    }
  }
  const email = $("s-email").value.trim();
  if (!R.isEmail(email)) {
    toast("Enter a valid sponsor email.", { error: true });
    return;
  }
  const zone = $("s-tz").value.trim() || R.DEFAULT_SPONSOR.timeZone;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
  } catch {
    toast('That time zone isn\'t recognized. Use a name like "America/Chicago".', { error: true });
    return;
  }
  data.formEndpoint = endpoint || "https://formspree.io/f/YOUR_FORM_ID";
  data.sponsor = {
    ...data.sponsor,
    name: $("s-name").value.trim() || R.DEFAULT_SPONSOR.name,
    email,
    address: $("s-address").value.trim(),
    governingLaw: $("s-law").value.trim() || R.DEFAULT_SPONSOR.governingLaw,
    timeZone: zone,
  };
  postKey = "";
  commit("Settings saved. Publish (step 3) to use them on your site.");
}

async function sharePost() {
  const r = selected();
  if (!postBlob || !r) return;
  const size = document.querySelector('input[name="post-size"]:checked').value;
  const file = new File([postBlob], postFileName(r, size), { type: "image/png" });
  try {
    await navigator.clipboard.writeText($("caption-out").value);
  } catch {
    /* the caption can still be copied with its own button */
  }
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      toast("Shared. The caption is on your clipboard too: paste it into your post.");
    } catch (e) {
      if (e?.name !== "AbortError") toast("Sharing didn't work here. Use Download image instead.", { error: true });
    }
  } else {
    toast("Sharing isn't available in this browser. Use Download image, or press and hold the picture to save it.");
  }
}

async function loadPrivateAgain() {
  const r = selected();
  const result = R.prepareEntries($("private-paste").value, r);
  if (result.hash !== r.entries.hash) {
    toast("That isn't the same list that was locked, so the contact details can't be matched.", { error: true });
    return;
  }
  const old = loadPrivate(r.id) || {};
  savePrivate(r.id, { ...old, hash: result.hash, kept: result.kept.map(({ n, fullName, email, wallet, plant, time }) => ({ n, fullName, email, wallet, plant, time })) });
  $("private-paste").value = "";
  renderDraw(r);
  toast("Contact details matched ✓");
}

// ------------------------------------------------------------------ start

async function init() {
  $("toast").addEventListener("click", () => ($("toast").hidden = true));
  await load();
  renderSettings();
  renderAll();

  $("btn-new").addEventListener("click", () => openForm(null));
  $("btn-edit").addEventListener("click", () => openForm(selected()));
  $("btn-cancel-form").addEventListener("click", () => ($("step-form").hidden = true));
  $("raffle-form").addEventListener("submit", saveForm);
  document.querySelectorAll('input[name="f-entry"]').forEach((input) => input.addEventListener("change", syncEntryUrl));
  document.querySelectorAll('input[name="f-kind"]').forEach((input) => input.addEventListener("change", syncPlant));
  $("btn-rules-toggle").addEventListener("click", toggleRules);
  document.querySelectorAll('input[name="post-size"]').forEach((input) => input.addEventListener("change", () => renderShare(selected())));
  $("btn-share-post").addEventListener("click", sharePost);
  $("btn-copy-caption").addEventListener("click", () => copyText($("caption-out").value, "Caption"));
  $("btn-check-entries").addEventListener("click", checkEntries);
  $("btn-lock").addEventListener("click", lockEntries);
  $("btn-edit-entries").addEventListener("click", () => {
    preview = null;
    renderEntries(selected());
  });
  $("btn-unlock").addEventListener("click", unlockEntries);
  $("btn-download-private").addEventListener("click", downloadPrivate);
  $("btn-fingerprint").addEventListener("click", postFingerprint);
  $("btn-draw").addEventListener("click", drawWinners);
  $("btn-private-load").addEventListener("click", loadPrivateAgain);
  $("btn-delete").addEventListener("click", deleteRaffle);
  $("btn-copy-json").addEventListener("click", () => copyText($("json-out").value, "raffles.json"));
  $("btn-save-settings").addEventListener("click", saveSettings);

  // Statuses change with time (entries open, close, draw time): refresh every 30 seconds.
  setInterval(() => {
    if (!busy && !document.activeElement?.matches("input, textarea")) {
      renderList();
      renderManage();
    }
  }, 30000);
}

init();
