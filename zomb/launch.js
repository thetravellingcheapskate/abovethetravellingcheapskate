// Owner tool: launch $ZOMB from a phone wallet (e.g. MetaMask's built-in browser).
// Deploys ZombToken, ZombAirdrop and ZombDonations with the connected wallet, then produces the website
// config (zomb/config.js) and a deployment record for the zombtoken scripts. Progress is saved in this
// browser so a reload never loses finished steps.
import { ethers } from "./vendor/ethers.min.js";

const $ = (id) => document.getElementById(id);
const eth = window.ethereum;
const params = new URLSearchParams(window.location.search);
const STORE_KEY = "zomb-launch-v1";

// Same network details the deploy script writes (zombtoken/scripts/lib/site.js).
const CHAINS = {
  8453: { id: 8453, hexId: "0x2105", name: "Base", rpcUrl: "https://mainnet.base.org", explorer: "https://basescan.org", network: "base" },
  84532: { id: 84532, hexId: "0x14a34", name: "Base Sepolia (testnet)", rpcUrl: "https://sepolia.base.org", explorer: "https://sepolia.basescan.org", network: "baseSepolia" },
  31337: { id: 31337, hexId: "0x7a69", name: "Local test chain", rpcUrl: "http://127.0.0.1:8545", explorer: "", network: "localhost" },
};
const NATIVE = { name: "Ether", symbol: "ETH", decimals: 18 };
const STEPS = ["token", "airdrop", "donations"];
const NAMES = { token: "ZombToken", airdrop: "ZombAirdrop", donations: "ZombDonations" };
const SETTING_FIELDS = ["cap", "initial", "treasury", "goal", "goal-label"];

let artifacts = null;
let account = null;
let walletChainId = null;
let busy = false;
let resetArmed = false;

// ------------------------------------------------------------------ helpers

const selectedChainId = () => Number(document.querySelector('input[name="net"]:checked').value);
const chainName = (id) => CHAINS[id]?.name || `network ${id}`;
const shortAddress = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const explorerUrl = (chainId, kind, value) => (CHAINS[chainId]?.explorer ? `${CHAINS[chainId].explorer}/${kind}/${value}` : null);
const sameAddress = (a, b) => Boolean(a && b && a.toLowerCase() === b.toLowerCase());

function toast(message, { error = false } = {}) {
  const box = $("toast");
  box.hidden = false;
  box.classList.toggle("is-error", error);
  box.textContent = message;
}

function explain(e) {
  const code = e?.code ?? e?.info?.error?.code;
  if (code === "ACTION_REJECTED" || code === 4001) {
    return "You cancelled in your wallet. Tap the launch button to try again; finished parts are kept.";
  }
  const message = e?.shortMessage || e?.reason || e?.message || String(e);
  if (/insufficient funds/i.test(message)) {
    return `This wallet needs a little more ETH on ${chainName(selectedChainId())} to pay the network fee.`;
  }
  return message;
}

function loadSaved(chainId) {
  try {
    return JSON.parse(localStorage.getItem(`${STORE_KEY}:${chainId}`));
  } catch {
    return null;
  }
}

function save(rec) {
  try {
    localStorage.setItem(`${STORE_KEY}:${rec.chainId}`, JSON.stringify(rec));
  } catch {
    /* private browsing: progress just isn't remembered */
  }
}

function forget(chainId) {
  try {
    localStorage.removeItem(`${STORE_KEY}:${chainId}`);
  } catch {
    /* nothing to forget */
  }
}

const tokens = (wei) => ethers.formatUnits(wei, 18).replace(/\.0$/, "");

// ------------------------------------------------------------------ settings

function readSettings() {
  const clean = (v) => String(v || "").trim().replace(/[,\s_]/g, "");
  let cap;
  let initial;
  try {
    cap = ethers.parseUnits(clean($("cap").value), 18);
  } catch {
    throw new Error("Enter the maximum supply as a number, like 1000000000.");
  }
  try {
    initial = ethers.parseUnits(clean($("initial").value) || "0", 18);
  } catch {
    throw new Error("Enter the starting supply as a number, like 100000000.");
  }
  if (cap <= 0n) throw new Error("The maximum supply must be more than zero.");
  if (initial > cap) throw new Error("The starting supply can't be more than the maximum supply.");

  let treasury = $("treasury").value.trim();
  if (treasury) {
    try {
      treasury = ethers.getAddress(treasury);
    } catch {
      throw new Error("The payments wallet isn't a valid address. Leave it empty to use this wallet.");
    }
  }
  const goalEth = $("goal").value.trim();
  if (goalEth) {
    let goal;
    try {
      goal = ethers.parseEther(goalEth);
    } catch {
      goal = 0n;
    }
    if (goal <= 0n) throw new Error("Enter the donation goal in ETH, like 0.5, or leave it empty.");
  }
  return {
    cap: cap.toString(),
    initial: initial.toString(),
    treasury,
    goalEth,
    goalLabel: $("goal-label").value.trim() || "our next trip",
  };
}

function showSettings(settings, locked) {
  if (settings) {
    $("cap").value = tokens(settings.cap);
    $("initial").value = tokens(settings.initial);
    $("treasury").value = settings.treasury || "";
    $("goal").value = settings.goalEth || "";
    $("goal-label").value = settings.goalLabel || "our next trip";
  }
  SETTING_FIELDS.forEach((id) => ($(id).disabled = locked));
}

// ------------------------------------------------------------------ output for the website

function siteConfig(rec) {
  const c = CHAINS[rec.chainId];
  const config = {
    launched: true,
    chain: { id: c.id, hexId: c.hexId, name: c.name, rpcUrl: c.rpcUrl, explorer: c.explorer, nativeCurrency: NATIVE },
    token: { address: rec.token, symbol: "ZOMB", name: "ZombToken", decimals: 18 },
    airdrop: { address: rec.airdrop },
    donations: { address: rec.donations, goalEth: rec.settings.goalEth || "", goalLabel: rec.settings.goalLabel || "our next trip" },
    treasury: rec.settings.treasury || rec.owner,
  };
  return (
    "// Generated by zomb/launch.html. Addresses come from your launch: launch again to change them.\n" +
    "// You can edit donations.goalEth / goalLabel by hand to change the donation goal.\n" +
    `window.ZOMB_CONFIG = ${JSON.stringify(config, null, 2)};\n`
  );
}

function deploymentRecord(rec) {
  const c = CHAINS[rec.chainId];
  const record = {
    network: c.network,
    chainId: c.id,
    token: rec.token,
    airdrop: rec.airdrop,
    donations: rec.donations,
    owner: rec.owner,
    treasury: rec.settings.treasury || rec.owner,
    cap: rec.settings.cap,
    initialMint: rec.settings.initial,
    deployedAt: rec.finishedAt || new Date().toISOString(),
    blockNumber: rec.blockNumber ?? null,
  };
  return JSON.stringify(record, null, 2) + "\n";
}

function verifyCommands(rec) {
  const n = CHAINS[rec.chainId].network;
  return [
    `npx hardhat verify --network ${n} ${rec.token} ${rec.owner} ${rec.settings.cap} ${rec.settings.initial}`,
    `npx hardhat verify --network ${n} ${rec.airdrop} ${rec.token} ${rec.owner}`,
    `npx hardhat verify --network ${n} ${rec.donations} ${rec.owner}`,
  ].join("\n");
}

function showPublish(rec) {
  $("step-publish").hidden = false;
  $("config-out").value = siteConfig(rec);
  $("deploy-out").value = deploymentRecord(rec);
  $("deploy-name").textContent = CHAINS[rec.chainId].network;
  $("verify-out").textContent = verifyCommands(rec);
  const testNote = $("test-note");
  if (testNote) testNote.hidden = rec.chainId === 8453;
}

// ------------------------------------------------------------------ rendering

function renderProgress(rec, active) {
  for (const key of STEPS) {
    const li = document.querySelector(`#progress li[data-key="${key}"]`);
    const state = li.querySelector(".state");
    li.classList.remove("is-active", "is-done");
    state.replaceChildren();
    const address = rec?.[key];
    if (address) {
      li.classList.add("is-done");
      const url = explorerUrl(rec.chainId, "address", address);
      if (url) {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = shortAddress(address);
        state.append(link);
      } else {
        state.textContent = shortAddress(address);
      }
    } else if (active && active.key === key) {
      li.classList.add("is-active");
      state.textContent = active.text;
    } else {
      state.textContent = "Waiting";
    }
  }
}

async function refresh() {
  const chainId = selectedChainId();
  if (eth && account) {
    try {
      walletChainId = parseInt(await eth.request({ method: "eth_chainId" }), 16);
    } catch {
      walletChainId = null;
    }
  }
  const onRightNetwork = Boolean(account) && walletChainId === chainId;
  $("network-status").textContent = !account
    ? "Connect your wallet first."
    : onRightNetwork
      ? `Your wallet is on ${chainName(chainId)}. ✓`
      : `Your wallet is on ${chainName(walletChainId)}. Switch it to ${chainName(chainId)} to continue.`;
  $("btn-switch").hidden = onRightNetwork;
  $("btn-switch").disabled = !account;

  const rec = loadSaved(chainId);
  const mine = Boolean(rec && account && sameAddress(rec.owner, account));
  const complete = mine && STEPS.every((k) => rec[k]);
  const partial = mine && !complete && STEPS.some((k) => rec[k] || rec.txs?.[k]);

  if (!busy) renderProgress(mine ? rec : null);
  showSettings(mine ? rec.settings : null, busy || mine);
  $("resume-note").hidden = !partial;
  if (partial) $("resume-note").textContent = "Part of this launch is already done. Tap Continue launch to pick up where you left off.";
  $("btn-reset").hidden = !mine;
  $("btn-reset").textContent = "Start over on this network";
  resetArmed = false;
  $("btn-launch").disabled = busy || !onRightNetwork || complete;
  $("btn-launch").textContent = complete ? "Launched ✓" : partial ? "Continue launch" : "Launch $ZOMB";
  $("step-launch").classList.toggle("is-done", complete);
  if (complete) showPublish(rec);
  else $("step-publish").hidden = true;
}

// ------------------------------------------------------------------ wallet

async function connect() {
  if (!eth) {
    toast("No wallet found. Open this page in MetaMask's built-in browser (MetaMask app → Browser).", { error: true });
    return;
  }
  try {
    const accounts = await eth.request({ method: "eth_requestAccounts" });
    setAccount(accounts);
    await refresh();
  } catch (e) {
    toast(explain(e), { error: true });
  }
}

function setAccount(accounts) {
  account = accounts && accounts.length ? ethers.getAddress(accounts[0]) : null;
  $("wallet-status").textContent = account ? `Connected: ${account}` : "Wallet found. Tap Connect wallet.";
  $("btn-connect").hidden = Boolean(account);
  $("step-wallet").classList.toggle("is-done", Boolean(account));
}

async function switchNetwork() {
  const c = CHAINS[selectedChainId()];
  try {
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: c.hexId }] });
  } catch (e) {
    const code = e?.code ?? e?.data?.originalError?.code;
    if (code !== 4902) {
      toast(explain(e), { error: true });
      return;
    }
    try {
      // The wallet doesn't know this network yet: add it (this also switches to it).
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: c.hexId,
          chainName: c.name,
          rpcUrls: [c.rpcUrl],
          nativeCurrency: NATIVE,
          ...(c.explorer ? { blockExplorerUrls: [c.explorer] } : {}),
        }],
      });
    } catch (e2) {
      toast(explain(e2), { error: true });
      return;
    }
  }
  await refresh();
}

// ------------------------------------------------------------------ launch

function constructorArgs(rec, key) {
  if (key === "token") return [rec.owner, rec.settings.cap, rec.settings.initial];
  if (key === "airdrop") return [rec.token, rec.owner];
  return [rec.owner];
}

async function recoverEarlierAttempt(rec, key, provider) {
  const hash = rec.txs?.[key];
  if (!hash) return null;
  renderProgress(rec, { key, text: "Checking your earlier attempt…" });
  try {
    const tx = await provider.getTransaction(hash);
    if (tx) {
      const receipt = await provider.waitForTransaction(hash, 1, 180000);
      if (receipt && receipt.status === 1 && receipt.contractAddress) return ethers.getAddress(receipt.contractAddress);
    }
  } catch {
    /* timed out or dropped: deploy again below */
  }
  delete rec.txs[key];
  save(rec);
  return null;
}

async function deployStep(rec, key, signer, provider) {
  if (rec[key]) return;
  const recovered = await recoverEarlierAttempt(rec, key, provider);
  if (recovered) {
    rec[key] = recovered;
    save(rec);
    renderProgress(rec);
    return;
  }
  const { abi, bytecode } = artifacts.contracts[NAMES[key]];
  const factory = new ethers.ContractFactory(abi, bytecode, signer);
  renderProgress(rec, { key, text: "Confirm in your wallet…" });
  const contract = await factory.deploy(...constructorArgs(rec, key));
  const tx = contract.deploymentTransaction();
  rec.txs = { ...(rec.txs || {}), [key]: tx.hash };
  save(rec);
  renderProgress(rec, { key, text: "Waiting for the network…" });
  await contract.waitForDeployment();
  rec[key] = await contract.getAddress();
  save(rec);
  renderProgress(rec);
}

async function launch() {
  if (busy || !account) return;
  const chainId = selectedChainId();
  let rec = loadSaved(chainId);
  if (!rec || !sameAddress(rec.owner, account)) {
    let settings;
    try {
      settings = readSettings();
    } catch (e) {
      toast(e.message, { error: true });
      return;
    }
    rec = { chainId, owner: account, settings, txs: {}, startedAt: new Date().toISOString() };
    save(rec);
  }

  busy = true;
  $("btn-launch").disabled = true;
  showSettings(rec.settings, true);
  $("toast").hidden = true;
  try {
    const provider = new ethers.BrowserProvider(eth);
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== chainId) throw new Error(`Switch your wallet to ${chainName(chainId)} first.`);
    const signer = await provider.getSigner(account);
    for (const key of STEPS) await deployStep(rec, key, signer, provider);
    rec.finishedAt = rec.finishedAt || new Date().toISOString();
    rec.blockNumber = rec.blockNumber ?? (await provider.getBlockNumber());
    save(rec);
    toast("$ZOMB is launched! Now put it on your website (step 5).");
  } catch (e) {
    toast(explain(e), { error: true });
  } finally {
    busy = false;
    await refresh();
  }
}

function reset() {
  if (!resetArmed) {
    resetArmed = true;
    $("btn-reset").textContent = "Tap again to forget this launch on this page";
    return;
  }
  forget(selectedChainId());
  toast("Forgotten on this page. Contracts that were already created stay on the blockchain.");
  refresh();
}

async function copy(fieldId, label) {
  const field = $(fieldId);
  try {
    await navigator.clipboard.writeText(field.value);
    toast(`${label} copied.`);
  } catch {
    field.focus();
    field.select();
    const ok = typeof document.execCommand === "function" && document.execCommand("copy");
    toast(ok ? `${label} copied.` : "Select the text and copy it manually.", { error: !ok });
  }
}

// ------------------------------------------------------------------ start

async function init() {
  if (params.has("dev")) $("opt-local").hidden = false;
  $("toast").addEventListener("click", () => ($("toast").hidden = true));

  try {
    const res = await fetch("launch-contracts.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    artifacts = await res.json();
  } catch {
    toast("Couldn't load the contract files. Check your connection and reload this page.", { error: true });
    $("btn-connect").disabled = true;
    return;
  }

  document.querySelectorAll('input[name="net"]').forEach((input) => input.addEventListener("change", refresh));
  $("btn-connect").addEventListener("click", connect);
  $("btn-switch").addEventListener("click", switchNetwork);
  $("btn-launch").addEventListener("click", launch);
  $("btn-reset").addEventListener("click", reset);
  $("btn-copy-config").addEventListener("click", () => copy("config-out", "Config"));
  $("btn-copy-deploy").addEventListener("click", () => copy("deploy-out", "Deployment record"));

  if (!eth) {
    $("wallet-status").textContent =
      "No wallet found in this browser. Open this page in MetaMask's built-in browser (MetaMask app → Browser) or in Coinbase Wallet.";
  } else {
    $("wallet-status").textContent = "Wallet found. Tap Connect wallet.";
    eth.on?.("accountsChanged", async (accounts) => {
      setAccount(accounts);
      await refresh();
    });
    eth.on?.("chainChanged", () => refresh());
    try {
      const existing = await eth.request({ method: "eth_accounts" });
      if (existing.length) setAccount(existing);
    } catch {
      /* not connected yet */
    }
  }
  await refresh();
}

init();
