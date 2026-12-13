// After a giveaway's deadline, return its unclaimed tokens.
//
//   ROUND=0 npx hardhat run scripts/close-round.js --network base
//
// TO  where leftovers go (default: the owner)
const path = require("path");
const { ethers, network } = require("hardhat");
const { readJson } = require("./lib/site");

async function main() {
  if (process.env.ROUND === undefined) throw new Error("Set ROUND to the round number to close.");
  const roundId = Number(process.env.ROUND);
  const deployment = readJson(path.join(__dirname, "..", "deployments", `${network.name}.json`));
  const [owner] = await ethers.getSigners();
  const to = ethers.getAddress(process.env.TO || owner.address);
  const airdrop = await ethers.getContractAt("ZombAirdrop", deployment.airdrop, owner);

  const round = await airdrop.getRound(roundId);
  const leftover = round.total - round.claimed;
  console.log(`Round ${roundId}: ${ethers.formatUnits(round.claimed, 18)} of ${ethers.formatUnits(round.total, 18)} ZOMB claimed.`);
  await (await airdrop.closeRound(roundId, to)).wait();
  console.log(`Returned ${ethers.formatUnits(leftover, 18)} ZOMB to ${to}.`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
