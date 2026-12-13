const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { parseCsv, buildAirdrop } = require("../scripts/lib/airdrop");

const ZOMB = (n) => ethers.parseUnits(String(n), 18);
const WEEK = 7 * 24 * 60 * 60;

describe("ZombAirdrop", function () {
  async function deployFixture() {
    const [owner, alice, bob, carol, dave] = await ethers.getSigners();
    const token = await ethers.deployContract("ZombToken", [owner.address, ZOMB(1_000_000), ZOMB(1_000_000)]);
    const airdrop = await ethers.deployContract("ZombAirdrop", [await token.getAddress(), owner.address]);

    // Winners list in the same CSV format the real script reads.
    const drop = buildAirdrop(
      parseCsv(`address,amount\n${alice.address},100\n${bob.address},250\n${carol.address},50\n`),
      { name: "Test giveaway" },
    );

    async function createRound(data = drop, { total = BigInt(data.total), duration = WEEK } = {}) {
      const deadline = (await time.latest()) + duration;
      await token.approve(await airdrop.getAddress(), total);
      await airdrop.createRound(data.root, total, deadline);
      return { deadline, roundId: Number(await airdrop.roundCount()) - 1 };
    }

    const claimOf = (signer, data = drop) => data.claims[signer.address.toLowerCase()];

    return { token, airdrop, owner, alice, bob, carol, dave, drop, createRound, claimOf };
  }

  it("funds a round from the owner and records it", async function () {
    const { token, airdrop, owner, drop } = await loadFixture(deployFixture);
    expect(drop.recipients).to.equal(3);
    expect(BigInt(drop.total)).to.equal(ZOMB(400));

    const deadline = (await time.latest()) + WEEK;
    await token.approve(await airdrop.getAddress(), ZOMB(400));
    const tx = airdrop.createRound(drop.root, ZOMB(400), deadline);
    await expect(tx).to.emit(airdrop, "RoundCreated").withArgs(0n, drop.root, ZOMB(400), deadline);
    await expect(tx).to.changeTokenBalances(token, [owner, airdrop], [-ZOMB(400), ZOMB(400)]);

    const round = await airdrop.getRound(0);
    expect(round.merkleRoot).to.equal(drop.root);
    expect(round.total).to.equal(ZOMB(400));
    expect(round.claimed).to.equal(0n);
    expect(round.deadline).to.equal(BigInt(deadline));
    expect(await airdrop.roundCount()).to.equal(1n);
  });

  it("pays each winner their exact amount", async function () {
    const { token, airdrop, alice, bob, createRound, claimOf } = await loadFixture(deployFixture);
    await createRound();

    const a = claimOf(alice);
    const tx = airdrop.connect(alice).claim(0, a.amount, a.proof);
    await expect(tx).to.emit(airdrop, "Claimed").withArgs(0n, alice.address, ZOMB(100));
    await expect(tx).to.changeTokenBalance(token, alice, ZOMB(100));

    const b = claimOf(bob);
    await expect(airdrop.connect(bob).claim(0, b.amount, b.proof)).to.changeTokenBalance(token, bob, ZOMB(250));

    expect((await airdrop.getRound(0)).claimed).to.equal(ZOMB(350));
    expect(await airdrop.hasClaimed(0, alice.address)).to.equal(true);
  });

  it("rejects a second claim from the same winner", async function () {
    const { airdrop, alice, createRound, claimOf } = await loadFixture(deployFixture);
    await createRound();
    const a = claimOf(alice);
    await airdrop.connect(alice).claim(0, a.amount, a.proof);
    await expect(airdrop.connect(alice).claim(0, a.amount, a.proof))
      .to.be.revertedWithCustomError(airdrop, "AlreadyClaimed")
      .withArgs(0n, alice.address);
  });

  it("rejects a claim for the wrong amount", async function () {
    const { airdrop, alice, createRound, claimOf } = await loadFixture(deployFixture);
    await createRound();
    const a = claimOf(alice);
    await expect(airdrop.connect(alice).claim(0, ZOMB(101), a.proof)).to.be.revertedWithCustomError(
      airdrop,
      "InvalidProof",
    );
  });

  it("rejects someone who is not on the list, even with a winner's proof", async function () {
    const { airdrop, alice, dave, createRound, claimOf } = await loadFixture(deployFixture);
    await createRound();
    const a = claimOf(alice);
    await expect(airdrop.connect(dave).claim(0, a.amount, a.proof)).to.be.revertedWithCustomError(
      airdrop,
      "InvalidProof",
    );
  });

  it("accepts claims up to and including the deadline, and none after", async function () {
    const { airdrop, alice, bob, createRound, claimOf } = await loadFixture(deployFixture);
    const { deadline } = await createRound();

    await time.setNextBlockTimestamp(deadline);
    const a = claimOf(alice);
    await expect(airdrop.connect(alice).claim(0, a.amount, a.proof)).to.not.be.reverted;

    const b = claimOf(bob);
    await expect(airdrop.connect(bob).claim(0, b.amount, b.proof))
      .to.be.revertedWithCustomError(airdrop, "ClaimWindowClosed")
      .withArgs(0n);
  });

  it("lets the owner recover unclaimed tokens once, and only after the deadline", async function () {
    const { token, airdrop, owner, alice, createRound, claimOf } = await loadFixture(deployFixture);
    const { deadline } = await createRound();
    const a = claimOf(alice);
    await airdrop.connect(alice).claim(0, a.amount, a.proof);

    await expect(airdrop.closeRound(0, owner.address))
      .to.be.revertedWithCustomError(airdrop, "ClaimWindowStillOpen")
      .withArgs(0n);

    await time.increaseTo(deadline + 1);
    const tx = airdrop.closeRound(0, owner.address);
    await expect(tx).to.emit(airdrop, "RoundClosed").withArgs(0n, owner.address, ZOMB(300));
    await expect(tx).to.changeTokenBalances(token, [airdrop, owner], [-ZOMB(300), ZOMB(300)]);

    await expect(airdrop.closeRound(0, owner.address))
      .to.be.revertedWithCustomError(airdrop, "RoundAlreadyClosed")
      .withArgs(0n);
  });

  it("keeps rounds separate", async function () {
    const { token, airdrop, alice, createRound, claimOf } = await loadFixture(deployFixture);
    await createRound();
    await createRound();
    const a = claimOf(alice);

    await airdrop.connect(alice).claim(0, a.amount, a.proof);
    expect(await airdrop.hasClaimed(1, alice.address)).to.equal(false);
    await airdrop.connect(alice).claim(1, a.amount, a.proof);

    expect(await token.balanceOf(alice.address)).to.equal(ZOMB(200));
    expect((await airdrop.getRound(0)).claimed).to.equal(ZOMB(100));
    expect((await airdrop.getRound(1)).claimed).to.equal(ZOMB(100));
    expect(await token.balanceOf(await airdrop.getAddress())).to.equal(ZOMB(600));
  });

  it("never pays out more than a round was funded with", async function () {
    const { airdrop, alice, bob, createRound, claimOf } = await loadFixture(deployFixture);
    // Owner funds only 120 ZOMB although the list adds up to 400.
    await createRound(undefined, { total: ZOMB(120) });
    const a = claimOf(alice);
    await airdrop.connect(alice).claim(0, a.amount, a.proof);

    const b = claimOf(bob);
    await expect(airdrop.connect(bob).claim(0, b.amount, b.proof))
      .to.be.revertedWithCustomError(airdrop, "RoundExhausted")
      .withArgs(0n);
  });

  it("only lets the owner create or close rounds", async function () {
    const { airdrop, alice, drop } = await loadFixture(deployFixture);
    const deadline = (await time.latest()) + WEEK;
    await expect(airdrop.connect(alice).createRound(drop.root, ZOMB(1), deadline))
      .to.be.revertedWithCustomError(airdrop, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);
    await expect(airdrop.connect(alice).closeRound(0, alice.address))
      .to.be.revertedWithCustomError(airdrop, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);
  });

  it("needs the owner's approval before it can pull tokens", async function () {
    const { token, airdrop, drop } = await loadFixture(deployFixture);
    const deadline = (await time.latest()) + WEEK;
    await expect(airdrop.createRound(drop.root, ZOMB(400), deadline)).to.be.revertedWithCustomError(
      token,
      "ERC20InsufficientAllowance",
    );
  });

  it("rejects bad settings", async function () {
    const { airdrop, owner, alice, drop, createRound, claimOf } = await loadFixture(deployFixture);
    const later = (await time.latest()) + WEEK;
    await expect(airdrop.createRound(ethers.ZeroHash, ZOMB(1), later)).to.be.revertedWithCustomError(
      airdrop,
      "InvalidRoot",
    );
    await expect(airdrop.createRound(drop.root, 0n, later)).to.be.revertedWithCustomError(airdrop, "InvalidTotal");
    await expect(airdrop.createRound(drop.root, ZOMB(1), (await time.latest()) - 1)).to.be.revertedWithCustomError(
      airdrop,
      "InvalidDeadline",
    );

    const a = claimOf(alice);
    await expect(airdrop.connect(alice).claim(5, a.amount, a.proof))
      .to.be.revertedWithCustomError(airdrop, "UnknownRound")
      .withArgs(5n);

    const { deadline } = await createRound();
    await time.increaseTo(deadline + 1);
    await expect(airdrop.closeRound(0, ethers.ZeroAddress)).to.be.revertedWithCustomError(airdrop, "InvalidRecipient");
    await expect(airdrop.closeRound(0, owner.address)).to.not.be.reverted;

    const Factory = await ethers.getContractFactory("ZombAirdrop");
    await expect(Factory.deploy(ethers.ZeroAddress, owner.address)).to.be.revertedWithCustomError(
      Factory,
      "InvalidToken",
    );
  });

  it("canClaim agrees with claim", async function () {
    const { airdrop, alice, dave, createRound, claimOf } = await loadFixture(deployFixture);
    const { deadline } = await createRound();
    const a = claimOf(alice);

    expect(await airdrop.canClaim(0, alice.address, a.amount, a.proof)).to.equal(true);
    expect(await airdrop.canClaim(0, alice.address, ZOMB(1), a.proof)).to.equal(false);
    expect(await airdrop.canClaim(0, dave.address, a.amount, a.proof)).to.equal(false);
    expect(await airdrop.canClaim(9, alice.address, a.amount, a.proof)).to.equal(false);

    await airdrop.connect(alice).claim(0, a.amount, a.proof);
    expect(await airdrop.canClaim(0, alice.address, a.amount, a.proof)).to.equal(false);

    await time.increaseTo(deadline + 1);
    const c = Object.values((await loadFixture(deployFixture)).drop.claims)[0];
    expect(await airdrop.canClaim(0, c.address, c.amount, c.proof)).to.equal(false);
  });
});

describe("Giveaway list builder", function () {
  it("merges duplicate addresses and accepts decimal amounts", function () {
    const a = "0x1111111111111111111111111111111111111111";
    const drop = buildAirdrop(parseCsv(`${a},10\n${a.toUpperCase().replace("0X", "0x")},2.5\n# comment\n`));
    expect(drop.recipients).to.equal(1);
    expect(drop.mergedDuplicates).to.equal(1);
    expect(drop.claims[a].amount).to.equal(ethers.parseUnits("12.5", 18).toString());
  });

  it("refuses bad rows with a clear message", function () {
    expect(() => buildAirdrop(parseCsv("not-an-address,5"))).to.throw(/not a valid address/);
    expect(() => buildAirdrop(parseCsv("0x1111111111111111111111111111111111111111,0"))).to.throw(/more than zero/);
    expect(() => buildAirdrop(parseCsv("0x1111111111111111111111111111111111111111,abc"))).to.throw(/not a valid amount/);
    expect(() => buildAirdrop(parseCsv("0x0000000000000000000000000000000000000000,1"))).to.throw(/zero address/);
    expect(() => parseCsv("0x1111111111111111111111111111111111111111")).to.throw(/expected "address,amount"/);
    expect(() => buildAirdrop([])).to.throw(/empty/);
  });
});
