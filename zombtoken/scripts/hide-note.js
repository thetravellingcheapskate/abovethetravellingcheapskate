// Hide a donation's note from the supporter wall (for spam or abuse).
//
//   ID=12 npx hardhat run scripts/hide-note.js --network base
//
// ID is the donation number. The page lists the newest 20; donation ids count up from 0.
const path = require("path");
const { ethers, network } = require("hardhat");
const { readJson } = require("./lib/site");

async function main() {
  if (process.env.ID === undefined) throw new Error("Set ID to the donation number whose note should be hidden.");
  const deployment = readJson(path.join(__dirname, "..", "deployments", `${network.name}.json`));
  const [owner] = await ethers.getSigners();
  const donations = await ethers.getContractAt("ZombDonations", deployment.donations, owner);

  const id = BigInt(process.env.ID);
  const entry = (await donations.recentDonations()).find((d) => d.id === id);
  if (!entry) throw new Error(`Donation ${id} isn't on the wall any more (only the latest 20 are shown).`);
  console.log(`Hiding note of donation ${id}: "${entry.note}"`);
  await (await donations.hideNote(id)).wait();
  console.log("Done.");
}

main().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
