const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const ETH = (n) => ethers.parseEther(String(n));

describe("ZombDonations", function () {
  async function deployFixture() {
    const [owner, alice, bob, treasury] = await ethers.getSigners();
    const donations = await ethers.deployContract("ZombDonations", [owner.address]);
    return { donations, owner, alice, bob, treasury };
  }

  it("records a donation with its note", async function () {
    const { donations, alice } = await loadFixture(deployFixture);
    const tx = donations.connect(alice).donate("Safe travels!", { value: ETH(0.05) });
    await expect(tx).to.emit(donations, "Donated").withArgs(0n, alice.address, ETH(0.05), "Safe travels!");
    await expect(tx).to.changeEtherBalances([alice, donations], [-ETH(0.05), ETH(0.05)]);

    expect(await donations.totalDonated()).to.equal(ETH(0.05));
    expect(await donations.donationCount()).to.equal(1n);
    const [d] = await donations.recentDonations();
    expect(d.id).to.equal(0n);
    expect(d.donor).to.equal(alice.address);
    expect(d.amount).to.equal(ETH(0.05));
    expect(d.note).to.equal("Safe travels!");
  });

  it("counts a plain ETH transfer as a donation without a note", async function () {
    const { donations, bob } = await loadFixture(deployFixture);
    await expect(bob.sendTransaction({ to: await donations.getAddress(), value: ETH(0.01) }))
      .to.emit(donations, "Donated")
      .withArgs(0n, bob.address, ETH(0.01), "");
    expect(await donations.totalDonated()).to.equal(ETH(0.01));
  });

  it("rejects empty donations", async function () {
    const { donations, alice } = await loadFixture(deployFixture);
    await expect(donations.connect(alice).donate("hi", { value: 0 })).to.be.revertedWithCustomError(
      donations,
      "ZeroDonation",
    );
    await expect(
      alice.sendTransaction({ to: await donations.getAddress(), value: 0 }),
    ).to.be.revertedWithCustomError(donations, "ZeroDonation");
  });

  it("limits notes to 140 bytes", async function () {
    const { donations, alice } = await loadFixture(deployFixture);
    await expect(donations.connect(alice).donate("x".repeat(140), { value: 1n })).to.not.be.reverted;
    await expect(donations.connect(alice).donate("x".repeat(141), { value: 1n }))
      .to.be.revertedWithCustomError(donations, "NoteTooLong")
      .withArgs(141n, 140n);
  });

  it("keeps the latest 20 donations, newest first, and the all-time total", async function () {
    const { donations, alice } = await loadFixture(deployFixture);
    for (let i = 0; i < 25; i++) {
      await donations.connect(alice).donate(`note ${i}`, { value: BigInt(i + 1) });
    }
    const recent = await donations.recentDonations();
    expect(recent.length).to.equal(20);
    expect(recent.map((d) => Number(d.id))).to.deep.equal([...Array(20)].map((_, i) => 24 - i));
    expect(recent[0].note).to.equal("note 24");
    expect(recent[19].note).to.equal("note 5");
    expect(await donations.donationCount()).to.equal(25n);
    expect(await donations.totalDonated()).to.equal(BigInt((25 * 26) / 2));
  });

  it("lets the owner hide a note that's still on the wall", async function () {
    const { donations, alice } = await loadFixture(deployFixture);
    for (let i = 0; i < 22; i++) {
      await donations.connect(alice).donate(`note ${i}`, { value: 1n });
    }
    await expect(donations.hideNote(5)).to.emit(donations, "NoteHidden").withArgs(5n);
    const recent = await donations.recentDonations();
    const hidden = recent.find((d) => d.id === 5n);
    expect(hidden.note).to.equal("");
    expect(hidden.amount).to.equal(1n);

    // Donations 0 and 1 have already rolled off the wall; 22 doesn't exist yet.
    await expect(donations.hideNote(1)).to.be.revertedWithCustomError(donations, "NotRecent").withArgs(1n);
    await expect(donations.hideNote(22)).to.be.revertedWithCustomError(donations, "NotRecent").withArgs(22n);
    await expect(donations.connect(alice).hideNote(6))
      .to.be.revertedWithCustomError(donations, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);
  });

  it("lets only the owner withdraw, and never more than the balance", async function () {
    const { donations, alice, treasury } = await loadFixture(deployFixture);
    await donations.connect(alice).donate("", { value: ETH(1) });

    const tx = donations.withdraw(treasury.address, ETH(0.4));
    await expect(tx).to.emit(donations, "Withdrawn").withArgs(treasury.address, ETH(0.4));
    await expect(tx).to.changeEtherBalances([donations, treasury], [-ETH(0.4), ETH(0.4)]);
    expect(await donations.totalDonated()).to.equal(ETH(1)); // all-time total is unchanged

    await expect(donations.connect(alice).withdraw(alice.address, 1n))
      .to.be.revertedWithCustomError(donations, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);
    await expect(donations.withdraw(ethers.ZeroAddress, 1n)).to.be.revertedWithCustomError(
      donations,
      "InvalidRecipient",
    );
    await expect(donations.withdraw(treasury.address, ETH(0.7))).to.be.reverted;
  });

  it("returns an empty wall before the first donation", async function () {
    const { donations } = await loadFixture(deployFixture);
    expect(await donations.recentDonations()).to.deep.equal([]);
  });
});
