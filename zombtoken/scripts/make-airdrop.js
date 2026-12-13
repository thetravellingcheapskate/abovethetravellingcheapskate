#!/usr/bin/env node
// Turn a winners list (CSV) into a giveaway file the contract and the website can use.
//
//   node scripts/make-airdrop.js winners.csv --name "Launch giveaway"
//
// CSV format: one "address,amount" per line, amount in whole ZOMB. Example:
//   address,amount
//   0x1111111111111111111111111111111111111111,500
//   0x2222222222222222222222222222222222222222,1250.5
//
// Output (default): ../zomb/airdrops/<name>.json. Then run scripts/create-round.js to fund it on chain.
const fs = require("fs");
const path = require("path");
const { parseCsv, buildAirdrop } = require("./lib/airdrop");
const { AIRDROPS_DIR, readJson, writeJson } = require("./lib/site");

function arg(flag) {
  const i = process.argv.indexOf(flag);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "giveaway";
}

function main() {
  const csvFile = process.argv[2];
  if (!csvFile || csvFile.startsWith("--")) {
    console.error('Usage: node scripts/make-airdrop.js <winners.csv> [--name "Giveaway name"] [--out file.json]');
    process.exit(1);
  }
  const name = arg("--name") || path.basename(csvFile, path.extname(csvFile));
  const out = path.resolve(arg("--out") || path.join(AIRDROPS_DIR, `${slug(name)}.json`));

  const existing = readJson(out, null);
  if (existing && existing.roundId !== null) {
    throw new Error(`${out} is already live on chain (round ${existing.roundId}). Choose a new name or --out file.`);
  }

  const data = buildAirdrop(parseCsv(fs.readFileSync(csvFile, "utf8")), { name });
  writeJson(out, data);

  console.log(`Giveaway "${data.name}"`);
  console.log(`  recipients:  ${data.recipients}${data.mergedDuplicates ? ` (${data.mergedDuplicates} duplicate lines merged)` : ""}`);
  console.log(`  total:       ${data.totalFormatted} ZOMB`);
  console.log(`  merkle root: ${data.root}`);
  console.log(`  saved to:    ${out}`);
  console.log(`\nNext: AIRDROP=${path.relative(process.cwd(), out)} DAYS=30 npx hardhat run scripts/create-round.js --network base`);
}

try {
  main();
} catch (e) {
  console.error(`Error: ${e.message}`);
  process.exit(1);
}
