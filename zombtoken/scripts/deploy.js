// Deploy ZombToken, ZombAirdrop and ZombDonations, record the addresses, and point the website at them.
//
//   npx hardhat run scripts/deploy.js --network baseSepolia   (testnet first)
//   npx hardhat run scripts/deploy.js --network base          (real launch)
//
// Settings (zombtoken/.env): ZOMB_CAP and ZOMB_INITIAL_MINT in whole tokens,
// ZOMB_TREASURY = address that receives on-site payments (defaults to the deployer).
// ZOMB_DONATION_GOAL_ETH / ZOMB_DONATION_GOAL_LABEL = optional goal shown on the donation progress bar.
const fs = require("fs");
const path = require("path");
const { ethers, network } = require("hardhat");
const { writeSiteConfig } = require("./lib/site");

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error("No deployer account. Copy .env.example to .env and set PRIVATE_KEY (see README).");
  }

  const cap = ethers.parseUnits(process.env.ZOMB_CAP || "1000000000", 18);
  const initialMint = ethers.parseUnits(process.env.ZOMB_INITIAL_MINT || "100000000", 18);
  const treasury = ethers.getAddress(process.env.ZOMB_TREASURY || deployer.address);
  if (initialMint > cap) throw new Error("ZOMB_INITIAL_MINT is larger than ZOMB_CAP.");

  // Optional donation goal for the website's progress bar.
  const donationGoal = {
    eth: (process.env.ZOMB_DONATION_GOAL_ETH || "").trim(),
    label: (process.env.ZOMB_DONATION_GOAL_LABEL || "our next trip").trim(),
  };
  if (donationGoal.eth) ethers.parseEther(donationGoal.eth); // throws if it isn't a valid amount

  const { chainId } = await ethers.provider.getNetwork();
  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network:   ${network.name} (chain ${chainId})`);
  console.log(`Deployer:  ${deployer.address} (${ethers.formatEther(balance)} ETH for fees)`);
  console.log(`Cap:       ${ethers.formatUnits(cap, 18)} ZOMB`);
  console.log(`Initial:   ${ethers.formatUnits(initialMint, 18)} ZOMB to the deployer`);
  console.log(`Treasury:  ${treasury}\n`);

  const token = await ethers.deployContract("ZombToken", [deployer.address, cap, initialMint]);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log(`ZombToken   deployed at ${tokenAddress}`);

  const airdrop = await ethers.deployContract("ZombAirdrop", [tokenAddress, deployer.address]);
  await airdrop.waitForDeployment();
  const airdropAddress = await airdrop.getAddress();
  console.log(`ZombAirdrop deployed at ${airdropAddress}`);

  const donations = await ethers.deployContract("ZombDonations", [deployer.address]);
  await donations.waitForDeployment();
  const donationsAddress = await donations.getAddress();
  console.log(`ZombDonations deployed at ${donationsAddress}`);

  const record = {
    network: network.name,
    chainId: Number(chainId),
    token: tokenAddress,
    airdrop: airdropAddress,
    donations: donationsAddress,
    owner: deployer.address,
    treasury,
    cap: cap.toString(),
    initialMint: initialMint.toString(),
    deployedAt: new Date().toISOString(),
    blockNumber: await ethers.provider.getBlockNumber(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${network.name}.json`), JSON.stringify(record, null, 2) + "\n");

  if (network.name === "hardhat") {
    console.log("\n(In-memory test network: website config left unchanged.)");
    return;
  }
  const configFile = writeSiteConfig({
    chainId,
    token: tokenAddress,
    airdrop: airdropAddress,
    donations: donationsAddress,
    treasury,
    donationGoal,
  });
  console.log(`\nWebsite config updated: ${path.relative(process.cwd(), configFile)}`);

  if (network.name === "base" || network.name === "baseSepolia") {
    console.log("\nPublish the source code on Basescan (needs ETHERSCAN_API_KEY in .env):");
    console.log(`  npx hardhat verify --network ${network.name} ${tokenAddress} ${deployer.address} ${cap} ${initialMint}`);
    console.log(`  npx hardhat verify --network ${network.name} ${airdropAddress} ${tokenAddress} ${deployer.address}`);
    console.log(`  npx hardhat verify --network ${network.name} ${donationsAddress} ${deployer.address}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
