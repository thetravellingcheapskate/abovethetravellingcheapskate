// Official Rules page (raffle-rules.html): fills the rules template with one raffle's details.
// raffle-rules.html?id=<raffle id> shows that raffle; without an id it shows the current raffle,
// or sample rules (with [placeholders]) when there are no raffles yet, for review.
import * as R from "./raffle-core.js";

const $ = (id) => document.getElementById(id);

function banner(text, warn) {
  const box = $("rules-banner");
  box.hidden = false;
  box.classList.toggle("zomb-banner-warn", Boolean(warn));
  box.textContent = text;
}

async function init() {
  $("btn-print")?.addEventListener("click", () => window.print());
  let data = R.emptyData();
  try {
    data = await R.loadRaffles();
  } catch {
    /* no raffles file yet: show the sample rules */
  }
  let template;
  try {
    const res = await fetch(R.TEMPLATE_URL, { cache: "no-cache" });
    if (!res.ok) throw new Error(String(res.status));
    template = await res.text();
  } catch {
    $("rules").textContent = `The rules couldn't be loaded. Please reload this page, or email ${data.sponsor.email} for a copy.`;
    return;
  }

  const id = new URLSearchParams(window.location.search).get("id");
  const raffle = id ? data.raffles.find((r) => r.id === id) : R.publicRaffles(data)[0];
  if (id && !raffle) {
    $("rules").textContent = "We couldn't find that raffle. It may have ended a while ago.";
    return;
  }

  const filled = raffle ? R.rulesValues(data, raffle) : R.sampleRulesValues(data);
  $("rules").innerHTML = R.fillTemplate(template, filled);
  R.applyConditions($("rules"), filled.flags);
  if (raffle) {
    const plant = R.hasPlant(raffle);
    $("rules-eyebrow").textContent = plant ? "Free plant giveaway" : "$ZOMB raffle";
    $("rules-back").textContent = plant ? "Back to the plant giveaway" : "Back to the $ZOMB raffles";
    $("rules-back").href = plant ? "plant-giveaway.html#raffles" : "zomb.html#raffles";
  }
  if (raffle) {
    $("rules-sub").textContent = `${raffle.title}: ${R.prizeLine(raffle)}`;
    document.title = `Official Rules: ${raffle.title} | The Travelling Cheapskate`;
    if (!raffle.rulesReviewed) {
      banner("Draft for review. These rules haven't been finalized yet, so this raffle isn't open for entries.", true);
    }
  } else {
    $("rules-sub").textContent = "Sample rules for $ZOMB raffles";
    banner("Sample rules: the details in [brackets] are filled in for each raffle.", true);
  }
}

init();
