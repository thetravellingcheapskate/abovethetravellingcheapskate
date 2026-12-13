// Shared helpers for building $ZOMB giveaway lists (used by the CLI scripts and the tests).
const { getAddress, parseUnits, formatUnits } = require("ethers");
const { StandardMerkleTree } = require("@openzeppelin/merkle-tree");

const LEAF_ENCODING = ["address", "uint256"]; // must match ZombAirdrop._leaf

/**
 * Parse a winners CSV: one "address,amount" per line, amount in whole ZOMB (decimals allowed).
 * A header line containing "address" and lines starting with "#" are ignored.
 */
function parseCsv(text) {
  const rows = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const [address, amount, ...rest] = line.split(",").map((s) => s.trim());
    // Header line, e.g. "address,amount": first line whose amount column isn't a number.
    if (i === 0 && !/^0x/i.test(address) && Number.isNaN(Number(amount))) return;
    if (!address || !amount || rest.some(Boolean)) {
      throw new Error(`Line ${i + 1}: expected "address,amount", got "${line}"`);
    }
    rows.push({ address, amount, line: i + 1 });
  });
  return rows;
}

/**
 * Validate rows, merge duplicate addresses, and build the Merkle tree.
 * Returns everything the contract and the website need for one round.
 */
function buildAirdrop(rows, { name = "ZOMB giveaway", decimals = 18 } = {}) {
  if (!rows.length) throw new Error("The winners list is empty.");

  const totals = new Map(); // checksum address -> bigint amount
  let merged = 0;
  for (const row of rows) {
    let address;
    try {
      address = getAddress(row.address);
    } catch {
      throw new Error(`Line ${row.line ?? "?"}: "${row.address}" is not a valid address.`);
    }
    if (address === "0x0000000000000000000000000000000000000000") {
      throw new Error(`Line ${row.line ?? "?"}: the zero address can't receive a giveaway.`);
    }
    let amount;
    try {
      amount = parseUnits(String(row.amount), decimals);
    } catch {
      throw new Error(`Line ${row.line ?? "?"}: "${row.amount}" is not a valid amount.`);
    }
    if (amount <= 0n) throw new Error(`Line ${row.line ?? "?"}: amount must be more than zero.`);
    if (totals.has(address)) merged++;
    totals.set(address, (totals.get(address) ?? 0n) + amount);
  }

  const values = [...totals.entries()].map(([address, amount]) => [address, amount.toString()]);
  const tree = StandardMerkleTree.of(values, LEAF_ENCODING);

  const claims = {};
  let total = 0n;
  for (const [i, [address, amount]] of tree.entries()) {
    claims[address.toLowerCase()] = { address, amount, proof: tree.getProof(i) };
    total += BigInt(amount);
  }

  return {
    name,
    root: tree.root,
    decimals,
    total: total.toString(),
    totalFormatted: formatUnits(total, decimals),
    recipients: values.length,
    mergedDuplicates: merged,
    roundId: null,   // filled in by scripts/create-round.js
    deadline: null,  // unix seconds, filled in by scripts/create-round.js
    chainId: null,
    claims,
  };
}

module.exports = { parseCsv, buildAirdrop, LEAF_ENCODING };
