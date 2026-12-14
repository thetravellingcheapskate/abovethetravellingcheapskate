// $ZOMB page: free raffles. Shows each raffle as a ticket with an entry form, the published entry list,
// the winners, and a "check this draw yourself" button that redoes the draw from public data.
import { ethers } from "./vendor/ethers.min.js";
import * as R from "./raffle-core.js";

const $ = (id) => document.getElementById(id);
const ENTERED_KEY = "zomb-raffle-entered";
let data = null;
let tick = null;

// ------------------------------------------------------------------ helpers

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(href, text, external = true) {
  const a = el("a", "", text);
  a.href = href;
  if (external) {
    a.target = "_blank";
    a.rel = "noopener";
  }
  return a;
}

const tz = () => data.sponsor.timeZone || R.DEFAULT_SPONSOR.timeZone;
const when = (iso) => R.fmtWhen(iso, tz());
const rulesHref = (r) => `raffle-rules.html?id=${encodeURIComponent(r.id)}`;

function enteredOn() {
  try {
    return JSON.parse(localStorage.getItem(ENTERED_KEY)) || {};
  } catch {
    return {};
  }
}

function markEntered(id) {
  try {
    localStorage.setItem(ENTERED_KEY, JSON.stringify({ ...enteredOn(), [id]: new Date().toISOString() }));
  } catch {
    /* private browsing: nothing to remember */
  }
}

function countdown(targetIso, prefix) {
  const span = el("span", "raffle-countdown");
  span.dataset.until = String(R.ms(targetIso));
  span.dataset.prefix = prefix;
  span.textContent = `${prefix} ${R.untilText(R.ms(targetIso))}`;
  return span;
}

// ------------------------------------------------------------------ the ticket

const CHIPS = {
  open: ["Open now", "is-open"],
  upcoming: ["Opens soon", "is-soon"],
  closed: ["Entries closed", "is-closed"],
  locked: ["Entry list posted", "is-closed"],
  drawn: ["Winners drawn", "is-drawn"],
};

const SPROUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 20h10l-1.2-6H8.2z"/><path d="M12 14V9"/><path d="M12 9c0-3 2-5 5-5 0 3-2 5-5 5z"/><path d="M12 11c0-2.5-1.8-4.2-4.5-4.2 0 2.5 1.8 4.2 4.5 4.2z"/></svg>';

function stub(r) {
  const box = el("div", "ticket-stub");
  const each = Number(r.winners) === 1 ? "for 1 winner" : `each, for ${r.winners} winners`;
  if (R.hasPlant(r)) {
    box.classList.add("is-plant");
    const icon = el("span", "ticket-plant-icon");
    icon.innerHTML = SPROUT;
    box.append(el("span", "ticket-stub-label", "Prize"), icon, el("strong", "ticket-plant", "A plant of your choice"));
    if (R.hasZomb(r)) box.append(el("span", "ticket-unit", `+ ${R.fmtTokens(r.prizeEach)} $ZOMB`));
    box.append(el("span", "ticket-winners", each));
    return box;
  }
  box.append(
    el("span", "ticket-stub-label", "Prize"),
    el("strong", "ticket-amount", R.fmtTokens(r.prizeEach)),
    el("span", "ticket-unit", "$ZOMB"),
    el("span", "ticket-winners", Number(r.winners) === 1 ? "for 1 winner" : `each, for ${r.winners} winners`),
  );
  return box;
}

function datesLine(r, status) {
  const p = el("p", "ticket-dates");
  if (status === "upcoming") {
    p.append(`Opens ${when(r.opens)} · closes ${when(r.closes)}`);
  } else if (status === "open") {
    p.append(`Enter by ${when(r.closes)} · `, countdown(r.closes, "closes in"));
  } else if (status === "drawn") {
    p.append(`Drawn ${when(r.drawAt)}`);
  } else {
    p.append(`Entries closed ${when(r.closes)} · draw ${when(r.drawAt)}`);
  }
  if (r.drawMovedFrom && (status === "locked" || status === "drawn")) p.append(` (moved from ${when(r.drawMovedFrom)})`);
  return p;
}

function renderTicket(r) {
  const status = R.raffleStatus(r);
  const draft = !r.rulesReviewed;
  const ticket = el("article", "ticket");
  ticket.id = `raffle-${r.id}`;
  const body = el("div", "ticket-body");
  const [chipText, chipClass] = draft ? ["Coming soon", "is-soon"] : CHIPS[status];
  body.append(el("span", `raffle-chip ${chipClass}`, chipText), el("h3", "ticket-title", r.title), datesLine(r, status));
  if (R.hasPlant(r)) {
    ticket.classList.add("has-plant");
    if (status !== "drawn") body.append(plantInfo(r));
  }

  if (draft) {
    body.append(el("p", "", "We're finalizing the rules for this one. Entries open soon, so check back!"));
  } else if (status === "upcoming") {
    const p = el("p", "", `Entries open ${when(r.opens)}. `);
    p.append(countdown(r.opens, "That's in"));
    body.append(p);
  } else if (status === "open") {
    body.append(enteredOn()[r.id] ? enteredBox(r) : entryArea(r));
  } else if (status === "closed") {
    body.append(el("p", "", `Entries are closed. The numbered entry list goes up here before the draw on ${when(r.drawAt)}.`));
  } else if (status === "locked") {
    const p = el("p", "", `${r.entries.count} ${r.entries.count === 1 ? "entry" : "entries"}. Winners are picked with the first Base block made at or after ${when(r.drawAt)}, a number nobody can know in advance. `);
    if (Date.now() < R.ms(r.drawAt)) p.append(countdown(r.drawAt, "Draw in"));
    body.append(p, entriesList(r));
  } else if (status === "drawn") {
    body.append(winnersBlock(r), entriesList(r), checkBlock(r));
  }

  const foot = el("div", "ticket-foot");
  foot.append(link(rulesHref(r), draft ? "Draft rules" : "Official rules", false));
  if (!draft && ["locked", "drawn", "closed"].includes(status)) foot.append(howItWorks());
  body.append(foot);
  ticket.append(stub(r), body);
  return ticket;
}

function plantInfo(r) {
  const box = el("div", "raffle-plants");
  box.append(el("p", "raffle-plants-label", "Winners pick their plant:"));
  const list = el("ul", "plant-chips");
  for (const name of r.plant.choices) list.append(el("li", "", name));
  box.append(list, el("p", "raffle-fine", R.plantDelivery(r)));
  return box;
}

// ------------------------------------------------------------------ entering

function entryArea(r) {
  if (r.entryUrl) {
    const box = el("div", "raffle-enter");
    const button = link(r.entryUrl, "Enter for free");
    button.className = "btn btn-coral";
    box.append(button, el("p", "raffle-fine", "The entry form opens in Google Forms. One entry per person. No purchase necessary."));
    return box;
  }
  return entryForm(r);
}

function enteredBox(r) {
  const box = el("div", "raffle-entered");
  box.append(el("p", "", "You're entered ✓ We'll email you if you win. The entry list goes up here after entries close."));
  const again = el("button", "btn btn-link btn-xs", "Not you? Show the entry form");
  again.type = "button";
  again.addEventListener("click", () => box.replaceWith(entryArea(r)));
  box.append(again);
  return box;
}

function entryForm(r) {
  const form = el("form", "raffle-form");
  const id = (name) => `${name}-${r.id}`;
  const e = R.escapeHtml;
  form.innerHTML = `
    <div class="raffle-form-grid">
      <div class="form-group"><label for="${e(id("rn"))}">Name</label><input class="form-control" id="${e(id("rn"))}" name="name" autocomplete="name" maxlength="80" required></div>
      <div class="form-group"><label for="${e(id("re"))}">Email</label><input class="form-control" id="${e(id("re"))}" name="email" type="email" autocomplete="email" maxlength="120" required></div>
    </div>
    ${R.hasPlant(r) ? `<div class="form-group">
      <label for="${e(id("rp"))}">Which plant would you like?</label>
      <select class="form-control" id="${e(id("rp"))}" name="plant" required><option value="">Choose a plant</option>${r.plant.choices.map((c) => `<option>${e(c)}</option>`).join("")}</select>
    </div>` : ""}
    ${R.hasZomb(r) ? `<div class="form-group">
      <label for="${e(id("rw"))}">Base wallet address <small>(optional, starts with 0x)</small></label>
      <input class="form-control" id="${e(id("rw"))}" name="wallet" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="42" placeholder="0x…">
      <small class="muted">No wallet yet? Leave it empty. If you win, we'll help you set one up.</small>
    </div>` : ""}
    <label class="raffle-check"><input type="checkbox" name="agree" value="yes" required><span>I'm 18 or older, I'm eligible, and I agree to the <a href="${e(rulesHref(r))}" target="_blank" rel="noopener">Official Rules</a>.</span></label>
    <div class="hp-field" aria-hidden="true"><label>Leave this empty<input name="_gotcha" tabindex="-1" autocomplete="off"></label></div>
    <button class="btn btn-coral" type="submit">Enter for free</button>
    <p class="raffle-fine">One entry per person. No purchase necessary. The entry list shows your first name and last initial${R.hasZomb(r) ? " (and a shortened wallet address)" : ""}. Your email stays private.</p>
    <div class="form-status" role="status" aria-live="polite" hidden></div>`;
  form.addEventListener("submit", (event) => submitEntry(event, r, form));
  return form;
}

async function submitEntry(event, r, form) {
  event.preventDefault();
  const status = form.querySelector(".form-status");
  const show = (text, error = false) => {
    status.hidden = false;
    status.textContent = text;
    status.classList.toggle("is-error", error);
  };
  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }
  const name = form.elements.name.value.trim();
  const email = form.elements.email.value.trim();
  const walletInput = (form.elements.wallet?.value || "").trim();
  const plant = form.elements.plant?.value || "";
  if (walletInput && !ethers.isAddress(walletInput)) {
    show("That wallet address doesn't look right. Check it, or leave it empty for now.", true);
    form.elements.wallet.focus();
    return;
  }
  const wallet = walletInput ? ethers.getAddress(walletInput) : "";
  if (form.elements._gotcha.value) {
    show("Thanks! You're entered.");
    return;
  }

  if (!R.formReady(data.formEndpoint)) {
    const body = [
      `Name: ${name}`,
      `Email: ${email}`,
      ...(R.hasZomb(r) ? [`Base wallet: ${wallet || "(none yet)"}`] : []),
      ...(plant ? [`Plant: ${plant}`] : []),
      "",
      "I'm 18 or older, I'm eligible, and I agree to the Official Rules.",
    ].join("\n");
    window.location.href = `mailto:${data.sponsor.email}?subject=${encodeURIComponent(`Raffle entry: ${r.title}`)}&body=${encodeURIComponent(body)}`;
    show("Your email app should open with your entry ready to send. Send it to finish entering.");
    return;
  }

  const fields = new FormData();
  fields.append("name", name);
  fields.append("email", email);
  if (R.hasZomb(r)) fields.append("wallet", wallet);
  fields.append("raffle", r.id);
  fields.append("raffle_title", r.title);
  fields.append("agree", "yes");
  if (plant) fields.append("plant", plant);
  fields.append("entry_line", [name, email, wallet, plant ? `plant: ${plant}` : ""].filter(Boolean).join(", "));
  fields.append("_subject", `Raffle entry: ${r.title}`);
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  show("Sending your entry…");
  try {
    const res = await fetch(data.formEndpoint, { method: "POST", body: fields, headers: { Accept: "application/json" } });
    if (!res.ok) {
      let detail = "";
      try {
        const json = await res.json();
        detail = (json.errors || []).map((x) => x.message).join(", ");
      } catch {
        /* no details */
      }
      throw new Error(detail || "Your entry couldn't be sent.");
    }
    markEntered(r.id);
    const done = el("div", "raffle-entered");
    done.append(el("p", "", `You're in, ${name.split(" ")[0]}! We'll email you if you win. The entry list goes up here after entries close.`));
    form.replaceWith(done);
  } catch (e) {
    show(`${e.message || "Your entry couldn't be sent."} Please try again, or email ${data.sponsor.email}.`, true);
    button.disabled = false;
  }
}

// ------------------------------------------------------------------ entry list, winners, checking

function entriesList(r) {
  const details = el("details", "raffle-entries");
  details.append(el("summary", "", `See all ${r.entries.count} ${r.entries.count === 1 ? "entry" : "entries"}`));
  const search = el("input", "form-control raffle-search");
  search.type = "search";
  search.placeholder = "Find your name";
  search.setAttribute("aria-label", "Find your entry");
  const list = el("ol", "raffle-entry-list");
  for (const entry of r.entries.list) {
    const li = el("li");
    li.dataset.search = `#${entry.n} ${entry.name} ${entry.wallet}`.toLowerCase();
    li.append(el("span", "n", `#${entry.n}`), el("span", "who", entry.name), el("span", "w", entry.wallet || ""));
    list.append(li);
  }
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    for (const li of list.children) li.hidden = Boolean(q) && !li.dataset.search.includes(q);
  });
  const meta = el("p", "raffle-meta");
  meta.append(`List fingerprint: ${r.entries.hash.slice(0, 10)}…${r.entries.hash.slice(-6)} · `);
  if (r.entries.fingerprintTx) meta.append(link(R.txLink(r.entries.fingerprintTx), "posted on Base"), " · ");
  meta.append(link(R.githubHistoryUrl(R.DATA_PATH), "update history"));
  details.append(search, list, meta);
  return details;
}

function winnersBlock(r) {
  const box = el("div", "raffle-results");
  const { winners } = R.currentWinners(r);
  box.append(el("h4", "", Number(r.winners) === 1 ? "Winner" : "Winners"));
  const list = el("ol", "raffle-winners");
  for (const n of winners) {
    const entry = r.entries.list[n - 1];
    const li = el("li");
    const who = el("span", "who");
    who.append(el("strong", "", entry.name), el("span", "n", ` #${n}`));
    if (entry.wallet) who.append(el("span", "w", ` · ${entry.wallet}`));
    li.append(who, prizeState(r, n));
    list.append(li);
  }
  box.append(list);
  const forfeited = (r.forfeited || []).map((n) => `#${n} ${r.entries.list[n - 1]?.name || ""}`.trim());
  if (forfeited.length) box.append(el("p", "raffle-meta", `Didn't claim in time, so their prize moved to the next alternate: ${forfeited.join(", ")}`));
  const meta = el("p", "raffle-meta");
  meta.append("Drawn with ", link(R.blockLink(r.draw.block), `Base block ${r.draw.block}`), ` (hash ${r.draw.blockHash.slice(0, 10)}…${r.draw.blockHash.slice(-6)}).`);
  box.append(meta);
  return box;
}

function prizeState(r, n) {
  const explorer = window.ZOMB_CONFIG?.chain?.explorer;
  const tx = r.prizes?.[n];
  const zombBit = () => (tx ? (explorer ? link(`${explorer}/tx/${tx}`, "$ZOMB sent ✓") : el("span", "", "$ZOMB sent ✓")) : el("span", "", "$ZOMB pending"));
  let state;
  if (!R.hasPlant(r)) {
    state = tx ? (explorer ? link(`${explorer}/tx/${tx}`, "Prize sent ✓") : el("span", "", "Prize sent ✓")) : el("span", "pending", "Prize pending");
  } else {
    state = el("span");
    state.append(el("span", "", r.plantsDelivered?.[n] ? "Plant delivered ✓" : "Plant pending"));
    if (R.hasZomb(r)) state.append(" · ", zombBit());
    if (!r.plantsDelivered?.[n] || (R.hasZomb(r) && !tx)) state.classList.add("pending");
  }
  state.classList.add("prize-state");
  return state;
}

function checkBlock(r) {
  const box = el("div", "raffle-check-draw");
  const button = el("button", "btn btn-default btn-sm", "Check this draw yourself");
  button.type = "button";
  const out = el("ul", "raffle-checks");
  out.hidden = true;
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = "Checking…";
    let provider = null;
    try {
      provider = await R.baseProvider(window.ethereum);
    } catch {
      provider = null;
    }
    const checks = await R.checkDraw(r, provider);
    out.replaceChildren();
    for (const c of checks) {
      const li = el("li", c.ok === true ? "ok" : c.ok === false ? "bad" : "unknown");
      li.append(el("span", "icon", c.ok === true ? "✓" : c.ok === false ? "✗" : "?"), el("span", "", `${c.text} `));
      if (c.link) li.append(link(c.link, "View"));
      out.append(li);
    }
    const allGood = checks.every((c) => c.ok !== false);
    const summary = el("li", allGood ? "summary ok" : "summary bad", allGood ? "This draw checks out." : "Something doesn't match. Please let us know.");
    out.prepend(summary);
    out.hidden = false;
    button.textContent = "Check again";
    button.disabled = false;
    provider?.destroy?.();
  });
  box.append(button, out);
  return box;
}

function howItWorks() {
  const details = el("details", "raffle-how");
  details.append(el("summary", "", "How the draw works"));
  details.append(
    el("p", "", "When entries close, the numbered entry list goes up here before the draw, with its fingerprint (a Keccak-256 hash). Winners are then picked with the hash of the first Base block made at or after the draw time. Nobody, including us, can know that number in advance or change it afterwards."),
    el("p", "", "The math: seed = keccak256(block hash, raffle ID, list fingerprint). Pick number k is keccak256(seed, k) modulo the number of entries left in the pool. The first picks are the winners; the next ones are alternates, in order."),
  );
  return details;
}

// ------------------------------------------------------------------ start

function render() {
  // The plant giveaway page shows plant giveaways (data-kind="plant"); the $ZOMB page shows $ZOMB raffles (data-kind="zomb").
  const kind = $("raffles").dataset.kind;
  const raffles = R.publicRaffles(data).filter((r) => (kind === "plant" ? R.hasPlant(r) : kind === "zomb" ? !R.hasPlant(r) : true));
  $("raffles").hidden = raffles.length === 0;
  if ($("raffles-empty")) $("raffles-empty").hidden = raffles.length > 0;
  $("raffle-list").replaceChildren(...raffles.map(renderTicket));
}

function updateCountdowns() {
  let changed = false;
  for (const span of document.querySelectorAll("#raffle-list [data-until]")) {
    const until = Number(span.dataset.until);
    if (Date.now() >= until) changed = true;
    else span.textContent = `${span.dataset.prefix} ${R.untilText(until)}`;
  }
  if (changed) render();
}

async function init() {
  try {
    data = await R.loadRaffles();
  } catch {
    if ($("raffles-empty")) $("raffles-empty").hidden = false;
    return; // no raffles file: the section stays hidden
  }
  render();
  if (!$("raffles").hidden) {
    clearInterval(tick);
    tick = setInterval(updateCountdowns, 30000);
    const target = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (target && (target.id === "raffles" || target.id.startsWith("raffle-"))) target.scrollIntoView();
  }
}

init();
