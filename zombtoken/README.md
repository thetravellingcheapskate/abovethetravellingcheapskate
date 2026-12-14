# ZombToken ($ZOMB)

Smart contracts, tests and scripts for $ZOMB, the community token used on
[The Travelling Cheapskate](../zomb.html). It runs on **Base**, an Ethereum network with low fees.

| Piece | File | What it does |
|---|---|---|
| Token | `contracts/ZombToken.sol` | ERC-20 "ZombToken" (ZOMB), 18 decimals, hard maximum supply |
| Giveaways | `contracts/ZombAirdrop.sol` | Giveaway rounds: winners claim once before a deadline; leftovers can be recovered |
| Donations | `contracts/ZombDonations.sol` | ETH donations with a public note, all-time total, and a wall of the latest 20 |
| Tests | `test/` | 36 automated tests for the three contracts and the giveaway-list tool |
| Scripts | `scripts/` | Deploy; build, open and close giveaways; withdraw donations; hide a note |
| Web page | `../zomb.html`, `../zomb/` | Token details, wallet, claims, payments, donations and the supporter wall |

$ZOMB is a just-for-fun community token: it's given away for free and isn't sold.
Donations are kept separate on purpose. They're gifts and don't buy $ZOMB.

## How the token works

- **Capped supply.** The maximum supply is set at deployment (default 1,000,000,000 ZOMB) and can never be raised.
- **Owner can mint** new ZOMB, up to the cap, for example to fund a giveaway. Burned tokens free up room under the cap.
- **Anyone can burn** their own ZOMB.
- **Ownership moves in two steps** (`transferOwnership`, then the new owner calls `acceptOwnership`).
  Calling `renounceOwnership` ends all future minting for good.
- **No hidden controls:** there are no transfer fees, blacklists or pause switches, and the owner can't move anyone else's tokens.

## Setup

Requires Node.js 18 or newer.

```bash
cd zombtoken
npm install
npm test          # compiles and runs the 36 tests
```

The Solidity compiler comes bundled (the `solc` npm package), so nothing else needs downloading.

Copy `.env.example` to `.env` and fill it in. Use a **new wallet only for deploying $ZOMB**.
Its private key controls minting, so keep `.env` private (it's git-ignored) and never paste the key anywhere else.

## Launch from your phone (no computer needed)

1. Upload the site to GitHub as usual, including `zomb/launch.html`, `zomb/launch.js`, `zomb/launch.css`
   and `zomb/launch-contracts.json`.
2. On your phone, open the MetaMask app, tap **Browser**, and go to
   `https://thetravellingcheapskate.github.io/abovethetravellingcheapskate/zomb/launch.html`.
3. Do a **Test run** on Base Sepolia first (free test ETH from a faucet), then the **Real launch** on Base with
   about $10 of ETH on Base in that wallet. Each launch asks you to confirm 3 transactions.
4. Tap **Copy config**, open `zomb/config.js` on GitHub, tap the pencil, replace everything with the copied text,
   and commit. The $ZOMB page goes live in a minute or two.

The launch page is not linked from the site and asks search engines not to list it. It only talks to your wallet:
it never sees your private key or recovery phrase. The contracts it launches are the same compiled code
that `npm test` checks (Solidity 0.8.28, optimizer on, 200 runs), so you can publish the source on Basescan later
with the commands it shows under "For later, on a computer".

## Launch from a computer

1. **Test network first.** Get free Base Sepolia test ETH from a faucet (Coinbase Developer Platform and Alchemy both run one), then:
   ```bash
   npm run deploy:testnet
   ```
   This deploys all three contracts, saves the addresses in `deployments/baseSepolia.json`, and points the
   website at them by rewriting `../zomb/config.js`. Open `zomb.html` and try everything.
2. **Base mainnet.** Put a little ETH on Base in the deployer wallet for fees, then:
   ```bash
   npm run deploy:base
   ```
3. **Publish the source on Basescan** so anyone can read the contract. The deploy script prints the exact
   `npx hardhat verify ...` commands to run (needs `ETHERSCAN_API_KEY`).
4. Commit `deployments/base.json` and `../zomb/config.js`, then push so the site goes live with the new addresses.

## Run a giveaway

1. Make a CSV of winners, one `address,amount` per line (amount in whole ZOMB):
   ```csv
   address,amount
   0x1111111111111111111111111111111111111111,500
   0x2222222222222222222222222222222222222222,1250.5
   ```
2. Build the giveaway file (checks every address and amount, merges duplicates):
   ```bash
   npm run airdrop:make -- winners.csv --name "Launch giveaway"
   ```
   This writes `../zomb/airdrops/launch-giveaway.json`.
3. Fund and open the round (here, 30 days to claim):
   ```bash
   AIRDROP=../zomb/airdrops/launch-giveaway.json DAYS=30 npx hardhat run scripts/create-round.js --network base
   ```
   Add `MINT_SHORTFALL=1` to mint any tokens the owner is missing for the round.
4. Commit and push `../zomb/airdrops/`. Winners then see a **Claim** button on the $ZOMB page.
5. After the deadline, recover what wasn't claimed:
   ```bash
   ROUND=0 npx hardhat run scripts/close-round.js --network base
   ```

## Donations

Friends can donate ETH on Base from the **Support the trip** box on `zomb.html`, with an optional public note
(140 characters max). The page shows the all-time total and a supporter wall of the latest 20 donations.

- **Goal bar:** set `ZOMB_DONATION_GOAL_ETH` (and `ZOMB_DONATION_GOAL_LABEL`) before deploying, or edit
  `donations.goalEth` / `goalLabel` in `../zomb/config.js` at any time.
- **Withdraw** donated ETH to your wallet:
  ```bash
  AMOUNT=all npx hardhat run scripts/withdraw-donations.js --network base
  ```
- **Hide a note** (spam or abuse) from the wall. The id is the donation number:
  ```bash
  ID=12 npx hardhat run scripts/hide-note.js --network base
  ```
  This hides it on the site. The original note stays in that transaction's history on the blockchain.

## Payments on the site

The **Pay with $ZOMB** box on `zomb.html` sends ZOMB to the treasury wallet (`ZOMB_TREASURY`).
Other pages can link to it with the payment filled in:

```html
<a href="zomb.html?pay=500&for=Travel%20guide">Pay 500 $ZOMB</a>
```

The page has no backend, so check incoming payments in the treasury wallet or on Basescan.

## Try it locally

```bash
npx hardhat node                                          # terminal 1: local test chain
npx hardhat run scripts/deploy.js --network localhost     # terminal 2
```

Note: this rewrites `../zomb/config.js` for the local chain, so re-run the Base Sepolia or Base deploy (or restore the file with git) afterwards.
