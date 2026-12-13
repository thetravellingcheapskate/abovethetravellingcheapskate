// Move donated ETH out of the donations contract.
//
//   AMOUNT=all npx hardhat run scripts/withdraw-donations.js --network base
//   AMOUNT=0.05 TO=0xYourWallet npx hardhat run scripts/withdraw-donations.js --network base
//
// AMOUNT  ETH to withdraw, or "all" (default)
// TO      where it goes (default: the owner)
const path = require("path");
const { ethers, network } = require("hardhat");
const { readJson } = require("./lib/site");

async function main() {
  const deployment = readJson(path.join(__dirname, "..", "deployments", `${network.name}.json`));
  const [owner] = await ethers.getSigners();
  const donations = await ethers.getContractAt("ZombDonations", deployment.donations, owner);
  const to = ethers.getAddress(process.env.TO || owner.address);

  const balance = await ethers.provider.getBalance(deployment.donations);
  const requested = (process.env.AMOUNT || "all").trim();
  const amount = requested === "all" ? balance : ethers.parseEther(requested);
  if (amount === 0n) throw new Error("There's nothing to withdraw.");
  if (amount > balance) throw new Error(`Only ${ethers.formatEther(balance)} ETH is available.`);

  await (await donations.withdraw(to, amount)).wait();
  console.log(`Withdrew ${ethers.formatEther(amount)} ETH to ${to}.`);
}

main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
