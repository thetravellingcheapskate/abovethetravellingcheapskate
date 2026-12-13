// $ZOMB page: token details, wallet connection, giveaway claims, payments and donations.
// Settings come from zomb/config.js, which zombtoken/scripts/deploy.js writes after deployment.
import { ethers } from "./vendor/ethers.min.js";

const cfg = window.ZOMB_CONFIG || { launched: false };
const eth = window.ethereum; // injected by MetaMask, Coinbase Wallet, etc.
const $ = (id) => document.getElementById(id);
const MAX_NOTE_BYTES = 140;

const TOKEN_ABI = [
  "function totalSupply() view returns (uint256)",
  "function cap() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "error ERC20InsufficientBalance(address sender, uint256 balance, uint256 needed)",
];
const AIRDROP_ABI = [
  "function hasClaimed(uint256 roundId, address account) view returns (bool)",
  "function claim(uint256 roundId, uint256 amount, bytes32[] proof)",
  "error AlreadyClaimed(uint256 roundId, address account)",
  "error ClaimWindowClosed(uint256 roundId)",
  "error InvalidProof()",
  "error RoundExhausted(uint256 roundId)",
  "error UnknownRound(uint256 roundId)",
];
const DONATIONS_ABI = [
  "function totalDonated() view returns (uint256)",
  "function donationCount() view returns (uint256)",
  "function recentDonations() view returns (tuple(uint64 id, uint64 timestamp, address donor, uint256 amount, string note)[])",
  "function donate(string note) payable",
  "error ZeroDonation()",
  "error NoteTooLong(uint256 length, uint256 max)",
];

const state = { account: null, walletChainId: null, rounds: [], busy: false, pendingPayment: null, pendingDonation: null };
let readProvider = null;
let renderTicket = 0;

// ------------------------------------------------------------------ helpers

function fmt(value) {
  const [whole, frac = ""] = ethers.formatUnits(value, cfg.token.decimals).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimals = frac.slice(0, 4).replace(/0+$/, "");
  return decimals ? `${grouped}.${decimals}` : grouped;
}

function fmtEth(wei) {
  const [whole, frac = ""] = ethers.formatEther(wei).split(".");
  const decimals = frac.slice(0, 5).replace(/0+$/, "");
  const text = decimals ? `${whole}.${decimals}` : whole;
  return text === "0" && BigInt(wei) > 0n ? "<0.00001" : text;
}

const shortAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function explorerUrl(kind, value) {
  return cfg.chain.explorer ? `${cfg.chain.explorer}/${kind}/${value}` : null;
}

function showStatus(message, { error = false, txHash = null } = {}) {
  const box = $("zomb-status");
  box.hidden = false;
  box.classList.toggle("is-error", error);
  box.textContent = message;
  const url = txHash && explorerUrl("tx", txHash);
  if (url) {
    const link = el("a", "", "View transaction");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    box.append(" ", link);
  }
}

const FRIENDLY_ERRORS = {
  AlreadyClaimed: "You've already claimed this giveaway.",
  ClaimWindowClosed: "This giveaway has ended.",
  InvalidProof: "This wallet isn't on the list for that giveaway.",
  RoundExhausted: "This giveaway has run out of tokens.",
  UnknownRound: "That giveaway doesn't exist on this network.",
  ERC20InsufficientBalance: "You don't have enough $ZOMB for that.",
  ZeroDonation: "Enter an amount greater than zero.",
  NoteTooLong: "Your note is too long. Keep it to 140 characters.",
};

function explain(e) {
  const code = e?.code ?? e?.info?.error?.code;
  if (code === "ACTION_REJECTED" || code === 4001) return "You cancelled the request in your wallet.";
  if (e?.revert?.name && FRIENDLY_ERRORS[e.revert.name]) return FRIENDLY_ERRORS[e.revert.name];
  const message = e?.shortMessage || e?.reason || e?.message || String(e);
  if (/insufficient funds/i.test(message)) {
    return `Your wallet needs a little more ETH on ${cfg.chain.name} to cover this and the network fee.`;
  }
  return message;
}

const hasDonations = () => Boolean(cfg.donations?.address);

function contracts(runner) {
  return {
    provider: runner.provider || runner,
    token: new ethers.Contract(cfg.token.address, TOKEN_ABI, runner),
    airdrop: new ethers.Contract(cfg.airdrop.address, AIRDROP_ABI, runner),
    donations: hasDonations() ? new ethers.Contract(cfg.donations.address, DONATIONS_ABI, runner) : null,
  };
}

// Read from the public RPC; fall back to the wallet's own connection if that fails.
async function read(fn) {
  try {
    return await fn(contracts(readProvider));
  } catch (e) {
    if (eth && state.walletChainId === cfg.chain.id) return fn(contracts(new ethers.BrowserProvider(eth)));
    throw e;
  }
}

async function writer() {
  if (!state.account) throw new Error("Connect your wallet first.");
  if (state.walletChainId !== cfg.chain.id) throw new Error(`Switch your wallet to ${cfg.chain.name} first.`);
  const signer = await new ethers.BrowserProvider(eth).getSigner(state.account);
  return contracts(signer);
}

// ------------------------------------------------------------------ rendering

function render() {
  const connected = Boolean(state.account);
  const wrongNetwork = connected && state.walletChainId !== cfg.chain.id;
  $("wallet-disconnected").hidden = connected;
  $("wallet-connected").hidden = !connected;
  $("wallet-address").textContent = state.account || "";
  $("wallet-wrong-network").hidden = !wrongNetwork;
  $("btn-pay").disabled = !connected || wrongNetwork;
  $("btn-donate").disabled = !connected || wrongNetwork || !hasDonations();
  $("giveaways-connect").hidden = connected;
  if (!connected || wrongNetwork) {
    hidePaymentReview();
    hideDonationReview();
  }
}

async function loadFacts() {
  $("fact-network").textContent = cfg.chain.name;
  $("fact-address").textContent = cfg.token.address;
  $("fact-address-actions").hidden = false;
  const tokenUrl = explorerUrl("token", cfg.token.address);
  if (tokenUrl) $("fact-explorer").href = tokenUrl;
  else $("fact-explorer").hidden = true;
  $("pay-treasury").textContent = cfg.treasury;
  try {
    const [supply, cap] = await read(({ token }) => Promise.all([token.totalSupply(), token.cap()]));
    $("fact-supply").textContent = `${fmt(supply)} $ZOMB`;
    $("fact-cap").textContent = `${fmt(cap)} $ZOMB`;
  } catch (e) {
    console.warn("Could not load supply", e);
    $("fact-supply").textContent = $("fact-cap").textContent = "Couldn't load right now";
  }
}

async function loadRounds() {
  try {
    const res = await fetch("zomb/airdrops/index.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const index = await res.json();
    const metas = (index.rounds || []).filter((r) => Number(r.chainId) === cfg.chain.id && r.roundId !== null);
    state.rounds = await Promise.all(
      metas.map(async (meta) => {
        const file = await fetch(`zomb/airdrops/${encodeURIComponent(meta.file)}`, { cache: "no-cache" });
        if (!file.ok) throw new Error(`HTTP ${file.status} for ${meta.file}`);
        return { meta, data: await file.json() };
      }),
    );
  } catch (e) {
    console.warn("Could not load giveaways", e);
    state.rounds = [];
  }
}

async function renderRounds() {
  const ticket = ++renderTicket;
  const now = Math.floor(Date.now() / 1000);
  const open = state.rounds.filter(({ meta }) => Number(meta.deadline) >= now);
  const items = [];

  for (const { meta, data } of open) {
    const li = el("li");
    const info = el("div");
    const ends = new Date(meta.deadline * 1000).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    info.append(
      el("span", "zomb-round-name", data.name || meta.name),
      el("span", "zomb-round-meta", `${meta.recipients} winners · claim by ${ends}`),
    );
    const action = el("div");

    if (!state.account) {
      action.append(el("span", "zomb-tag", "Connect to check"));
    } else {
      const entry = data.claims[state.account.toLowerCase()];
      if (!entry) {
        action.append(el("span", "zomb-tag", "Not on this list"));
      } else {
        action.append(el("span", "zomb-round-amount", `${fmt(entry.amount)} $ZOMB `));
        let claimed = false;
        try {
          claimed = await read(({ airdrop }) => airdrop.hasClaimed(meta.roundId, state.account));
        } catch (e) {
          console.warn("Could not check claim", e);
        }
        if (claimed) {
          action.append(el("span", "zomb-tag zomb-tag-ok", "Claimed ✓"));
        } else {
          const button = el("button", "btn btn-theme btn-sm", "Claim");
          button.type = "button";
          button.addEventListener("click", () => claim(meta, entry, button));
          action.append(button);
        }
      }
    }
    li.append(info, action);
    items.push(li);
  }

  if (ticket !== renderTicket) return; // a newer render started while this one was waiting
  $("giveaways-list").replaceChildren(...items);
  $("giveaways-empty").hidden = items.length > 0;
}

async function ethBalance(account) {
  return read(({ provider }) => provider.getBalance(account));
}

async function refreshAccount() {
  if (state.account) {
    try {
      const [zomb, wei] = await Promise.all([
        read(({ token }) => token.balanceOf(state.account)),
        ethBalance(state.account),
      ]);
      $("wallet-balance").textContent = fmt(zomb);
      $("wallet-eth").textContent = `${fmtEth(wei)} ETH`;
    } catch (e) {
      console.warn("Could not load balances", e);
      $("wallet-balance").textContent = "—";
    }
  }
  await renderRounds();
}

// ------------------------------------------------------------------ donations

async function loadDonations() {
  if (!hasDonations()) return;
  try {
    const [total, count, recent] = await read(({ donations }) =>
      Promise.all([donations.totalDonated(), donations.donationCount(), donations.recentDonations()]),
    );

    if (cfg.donations.goalEth) {
      const goal = ethers.parseEther(cfg.donations.goalEth);
      const percent = goal > 0n ? Math.min(100, Number((total * 10000n) / goal) / 100) : 0;
      $("goal").hidden = false;
      $("goal-raised").textContent = fmtEth(total);
      $("goal-target").textContent = fmtEth(goal);
      $("goal-name").textContent = cfg.donations.goalLabel || "our next trip";
      $("goal-fill").style.width = `${percent}%`;
      $("goal-meter").setAttribute("aria-valuenow", String(Math.round(percent)));
    }

    $("donate-total").textContent =
      count === 0n
        ? "No donations yet."
        : `All-time: ${fmtEth(total)} ETH from ${count} donation${count === 1n ? "" : "s"}. Thank you!`;

    const items = recent.map((d) => {
      const li = el("li");
      li.append(el("span", d.note ? "zomb-wall-note" : "zomb-wall-note is-empty", d.note || "(no note)"));
      const meta = el("span", "zomb-wall-meta");
      const addressUrl = explorerUrl("address", d.donor);
      const who = addressUrl ? el("a", "", shortAddress(d.donor)) : el("span", "", shortAddress(d.donor));
      if (addressUrl) {
        who.href = addressUrl;
        who.target = "_blank";
        who.rel = "noopener";
      }
      const when = new Date(Number(d.timestamp) * 1000).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      meta.append(who, ` · ${fmtEth(d.amount)} ETH · ${when}`);
      li.append(meta);
      return li;
    });
    $("wall").replaceChildren(...items);
    $("wall-empty").hidden = items.length > 0;
  } catch (e) {
    console.warn("Could not load donations", e);
    $("donate-total").textContent = "Couldn't load donations right now.";
  }
}

function hideDonationReview() {
  state.pendingDonation = null;
  $("donate-review").hidden = true;
}

async function reviewDonation(event) {
  event.preventDefault();
  hideDonationReview();
  let value;
  try {
    value = ethers.parseEther($("donate-amount").value.trim().replace(/,/g, ""));
  } catch {
    showStatus("Enter an amount in ETH, like 0.005.", { error: true });
    return;
  }
  if (value <= 0n) {
    showStatus("Enter an amount greater than zero.", { error: true });
    return;
  }
  const note = $("donate-note").value.trim();
  if (new TextEncoder().encode(note).length > MAX_NOTE_BYTES) {
    showStatus("Your note is too long. Keep it to 140 characters.", { error: true });
    return;
  }
  try {
    const balance = await ethBalance(state.account);
    if (balance < value) {
      showStatus(`You have ${fmtEth(balance)} ETH on ${cfg.chain.name}, which isn't enough for this donation.`, {
        error: true,
      });
      return;
    }
  } catch (e) {
    showStatus(explain(e), { error: true });
    return;
  }
  state.pendingDonation = { value, note };
  $("donate-review-text").textContent =
    `Donate ${fmtEth(value)} ETH${note ? ` with the note "${note}"` : ""}? ` +
    "Your address, amount and note will appear on the public supporter wall. Your wallet will ask you to confirm.";
  $("donate-review").hidden = false;
  $("zomb-status").hidden = true;
}

async function confirmDonation() {
  if (state.busy || !state.pendingDonation) return;
  const { value, note } = state.pendingDonation;
  state.busy = true;
  $("btn-donate-confirm").disabled = true;
  try {
    const { donations } = await writer();
    showStatus("Confirm the donation in your wallet…");
    const tx = await donations.donate(note, { value });
    hideDonationReview();
    showStatus("Donation sent. Waiting for the network to confirm it…", { txHash: tx.hash });
    await tx.wait();
    showStatus(`Thank you! Your ${fmtEth(value)} ETH donation is on the supporter wall.`, { txHash: tx.hash });
    $("donate-amount").value = "";
    $("donate-note").value = "";
    await Promise.all([loadDonations(), refreshAccount()]);
  } catch (e) {
    showStatus(explain(e), { error: true });
  } finally {
    state.busy = false;
    $("btn-donate-confirm").disabled = false;
  }
}

// ------------------------------------------------------------------ wallet

async function onAccounts(accounts) {
  state.account = accounts && accounts.length ? ethers.getAddress(accounts[0]) : null;
  state.walletChainId = state.account ? parseInt(await eth.request({ method: "eth_chainId" }), 16) : null;
  render();
  await refreshAccount();
}

async function connect() {
  if (!eth) {
    showStatus(
      "No wallet found. Install MetaMask or Coinbase Wallet and reload this page. On a phone, open this page in your wallet app's built-in browser.",
      { error: true },
    );
    return;
  }
  try {
    await onAccounts(await eth.request({ method: "eth_requestAccounts" }));
    $("zomb-status").hidden = true;
  } catch (e) {
    showStatus(explain(e), { error: true });
  }
}

async function switchNetwork() {
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: cfg.chain.hexId }] });
  } catch (e) {
    const code = e?.code ?? e?.data?.originalError?.code;
    if (code !== 4902) {
      showStatus(explain(e), { error: true });
      return;
    }
    try {
      // The wallet doesn't know this network yet: add it, which also switches to it.
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: cfg.chain.hexId,
            chainName: cfg.chain.name,
            rpcUrls: [cfg.chain.rpcUrl],
            nativeCurrency: cfg.chain.nativeCurrency,
            ...(cfg.chain.explorer ? { blockExplorerUrls: [cfg.chain.explorer] } : {}),
          },
        ],
      });
    } catch (addError) {
      showStatus(explain(addError), { error: true });
      return;
    }
  }
  state.walletChainId = parseInt(await eth.request({ method: "eth_chainId" }), 16);
  render();
  await refreshAccount();
}

async function watchAsset() {
  if (!eth) return connect();
  try {
    const added = await eth.request({
      method: "wallet_watchAsset",
      params: {
        type: "ERC20",
        options: {
          address: cfg.token.address,
          symbol: cfg.token.symbol,
          decimals: cfg.token.decimals,
          image: new URL("img/logo.png", window.location.href).href,
        },
      },
    });
    showStatus(added ? "$ZOMB was added to your wallet." : "Your wallet didn't add $ZOMB.");
  } catch (e) {
    showStatus(explain(e), { error: true });
  }
}

async function copyAddress() {
  try {
    await navigator.clipboard.writeText(cfg.token.address);
    showStatus("Contract address copied.");
  } catch {
    showStatus("Couldn't copy automatically. Select the address and copy it.", { error: true });
  }
}

// ------------------------------------------------------------------ claims

async function claim(meta, entry, button) {
  if (state.busy) return;
  state.busy = true;
  button.disabled = true;
  try {
    const { airdrop } = await writer();
    showStatus("Confirm the claim in your wallet…");
    const tx = await airdrop.claim(meta.roundId, entry.amount, entry.proof);
    showStatus("Claim sent. Waiting for the network to confirm it…", { txHash: tx.hash });
    await tx.wait();
    showStatus(`Done! ${fmt(entry.amount)} $ZOMB is now in your wallet.`, { txHash: tx.hash });
    await refreshAccount();
  } catch (e) {
    showStatus(explain(e), { error: true });
    button.disabled = false;
  } finally {
    state.busy = false;
  }
}

// ------------------------------------------------------------------ payments

function hidePaymentReview() {
  state.pendingPayment = null;
  $("pay-review").hidden = true;
}

async function reviewPayment(event) {
  event.preventDefault();
  hidePaymentReview();
  const raw = $("pay-amount").value.trim().replace(/,/g, "");
  let amount;
  try {
    amount = ethers.parseUnits(raw, cfg.token.decimals);
  } catch {
    showStatus("Enter an amount, like 500 or 12.5.", { error: true });
    return;
  }
  if (amount <= 0n) {
    showStatus("Enter an amount greater than zero.", { error: true });
    return;
  }
  try {
    const balance = await read(({ token }) => token.balanceOf(state.account));
    if (balance < amount) {
      showStatus(`You have ${fmt(balance)} $ZOMB, which isn't enough for this payment.`, { error: true });
      return;
    }
  } catch (e) {
    showStatus(explain(e), { error: true });
    return;
  }
  const purpose = $("pay-for").value.trim();
  state.pendingPayment = { amount, purpose };
  $("pay-review-text").textContent =
    `Send ${fmt(amount)} $ZOMB to The Travelling Cheapskate${purpose ? ` for "${purpose}"` : ""}? ` +
    "Your wallet will ask you to confirm. This can't be undone.";
  $("pay-review").hidden = false;
  $("zomb-status").hidden = true;
}

async function confirmPayment() {
  if (state.busy || !state.pendingPayment) return;
  const { amount, purpose } = state.pendingPayment;
  state.busy = true;
  $("btn-pay-confirm").disabled = true;
  try {
    const { token } = await writer();
    showStatus("Confirm the payment in your wallet…");
    const tx = await token.transfer(cfg.treasury, amount);
    hidePaymentReview();
    showStatus("Payment sent. Waiting for the network to confirm it…", { txHash: tx.hash });
    await tx.wait();
    showStatus(
      `Paid ${fmt(amount)} $ZOMB${purpose ? ` for "${purpose}"` : ""}. Keep the transaction link as your receipt.`,
      { txHash: tx.hash },
    );
    $("pay-amount").value = "";
    await refreshAccount();
  } catch (e) {
    showStatus(explain(e), { error: true });
  } finally {
    state.busy = false;
    $("btn-pay-confirm").disabled = false;
  }
}

// Other pages can link here with a payment filled in: zomb.html?pay=500&for=Travel%20guide
function prefillPayment() {
  const params = new URLSearchParams(window.location.search);
  if (params.has("pay")) $("pay-amount").value = params.get("pay");
  if (params.has("for")) $("pay-for").value = params.get("for").slice(0, 80);
  if (params.has("pay")) $("pay").scrollIntoView();
}

// ------------------------------------------------------------------ start

async function init() {
  document.querySelectorAll(".chain-name").forEach((node) => (node.textContent = cfg.chain?.name || "Base"));
  // The status message floats at the bottom of the screen; click it (outside a link) to dismiss.
  $("zomb-status").addEventListener("click", (event) => {
    if (!event.target.closest("a")) $("zomb-status").hidden = true;
  });

  if (!cfg.launched || !cfg.token?.address) {
    $("zomb-not-launched").hidden = false;
    $("giveaways-empty").textContent = "Giveaways start once ZombToken launches.";
    $("donate-total").textContent = "Donations open once ZombToken launches.";
    return; // buttons stay disabled until launch
  }

  readProvider = new ethers.JsonRpcProvider(cfg.chain.rpcUrl, cfg.chain.id, { staticNetwork: true });

  $("btn-connect").disabled = false;
  $("btn-watch").disabled = false;
  $("btn-connect").addEventListener("click", connect);
  $("btn-switch").addEventListener("click", switchNetwork);
  $("btn-watch").addEventListener("click", watchAsset);
  $("btn-copy").addEventListener("click", copyAddress);
  $("pay-form").addEventListener("submit", reviewPayment);
  $("btn-pay-confirm").addEventListener("click", confirmPayment);
  $("btn-pay-cancel").addEventListener("click", hidePaymentReview);

  if (hasDonations()) {
    $("donate-form").addEventListener("submit", reviewDonation);
    $("btn-donate-confirm").addEventListener("click", confirmDonation);
    $("btn-donate-cancel").addEventListener("click", hideDonationReview);
    document.querySelectorAll(".zomb-quick [data-eth]").forEach((button) => {
      button.disabled = false;
      button.addEventListener("click", () => {
        $("donate-amount").value = button.dataset.eth;
        $("donate-amount").focus();
      });
    });
  } else {
    $("donate").hidden = true;
  }

  prefillPayment();
  render();

  await Promise.all([loadFacts(), loadRounds(), loadDonations()]);

  if (!eth) {
    await renderRounds();
    return;
  }
  eth.on?.("accountsChanged", (accounts) => onAccounts(accounts));
  eth.on?.("chainChanged", async (hexId) => {
    state.walletChainId = parseInt(hexId, 16);
    render();
    await refreshAccount();
  });
  try {
    // Reconnect quietly if this site was already allowed in the wallet.
    const accounts = await eth.request({ method: "eth_accounts" });
    if (accounts.length) await onAccounts(accounts);
    else await renderRounds();
  } catch {
    await renderRounds();
  }
}

init();
