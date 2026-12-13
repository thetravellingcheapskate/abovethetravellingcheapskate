// Fund a giveaway on chain and publish it to the website.
//
//   AIRDROP=../zomb/airdrops/launch-giveaway.json DAYS=30 npx hardhat run scripts/create-round.js --network base
//
// AIRDROP  file made by scripts/make-airdrop.js
// DAYS     how long winners have to claim (default 30)
// MINT_SHORTFALL=1  mint any missing tokens to the owner first (still limited by the cap)
const path = require("path");
const { ethers, network } = require("hardhat");
const { readJson, writeJson, registerRound } = require("./lib/site");

async function main() {
  if (!process.env.AIRDROP) throw new Error("Set AIRDROP to the giveaway file made by make-airdrop.js.");
  const file = path.resolve(process.env.AIRDROP);
  const days = Number(process.env.DAYS || 30);
  if (!(days > 0)) throw new Error("DAYS must be a positive number.");

  const data = readJson(file);
  if (data.roundId !== null) throw new Error(`This giveaway is already live as round ${data.roundId}.`);

  const deployment = readJson(path.join(__dirname, "..", "deployments", `${network.name}.json`));
  const [owner] = await ethers.getSigners();
  const token = await ethers.getContractAt("ZombToken", deployment.token, owner);
  const airdrop = await ethers.getContractAt("ZombAirdrop", deployment.airdrop, owner);

  const total = BigInt(data.total);
  const balance = await token.balanceOf(owner.address);
  if (balance < total) {
    const missing = total - balance;
    if (process.env.MINT_SHORTFALL !== "1") {
      throw new Error(
        `Owner holds ${ethers.formatUnits(balance, 18)} ZOMB but the giveaway needs ${data.totalFormatted}. ` +
          "Re-run with MINT_SHORTFALL=1 to mint the difference.",
      );
    }
    console.log(`Minting ${ethers.formatUnits(missing, 18)} ZOMB to the owner...`);
    await (await token.mint(owner.address, missing)).wait();
  }

  const now = (await ethers.provider.getBlock("latest")).timestamp;
  const deadline = now + Math.round(days * 86400);

  console.log(`Approving ${data.totalFormatted} ZOMB for the airdrop contract...`);
  await (await token.approve(deployment.airdrop, total)).wait();

  console.log(`Creating round "${data.name}" (${data.recipients} winners, claim within ${days} days)...`);
  const receipt = await (await airdrop.createRound(data.root, total, deadline)).wait();
  const event = receipt.logs.map((l) => airdrop.interface.parseLog(l)).find((e) => e && e.name === "RoundCreated");
  const roundId = Number(event.args.roundId);

  data.roundId = roundId;
  data.deadline = deadline;
  data.chainId = deployment.chainId;
  data.airdrop = deployment.airdrop;
  writeJson(file, data);
  const indexFile = registerRound(file, data);

  console.log(`\nRound ${roundId} is live until ${new Date(deadline * 1000).toUTCString()}.`);
  console.log(`Updated ${path.relative(process.cwd(), file)} and ${path.relative(process.cwd(), indexFile)}.`);
  console.log("Commit and push those files so the website can show winners their claim.");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
