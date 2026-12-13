const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

const ZOMB = (n) => ethers.parseUnits(String(n), 18);

describe("ZombToken", function () {
  async function deployFixture() {
    const [owner, alice, bob] = await ethers.getSigners();
    const cap = ZOMB(1_000_000);
    const initial = ZOMB(100_000);
    const token = await ethers.deployContract("ZombToken", [owner.address, cap, initial]);
    return { token, owner, alice, bob, cap, initial };
  }

  it("is called ZombToken (ZOMB) with 18 decimals", async function () {
    const { token } = await loadFixture(deployFixture);
    expect(await token.name()).to.equal("ZombToken");
    expect(await token.symbol()).to.equal("ZOMB");
    expect(await token.decimals()).to.equal(18n);
  });

  it("mints the initial supply to the owner and records the cap", async function () {
    const { token, owner, cap, initial } = await loadFixture(deployFixture);
    expect(await token.owner()).to.equal(owner.address);
    expect(await token.cap()).to.equal(cap);
    expect(await token.totalSupply()).to.equal(initial);
    expect(await token.balanceOf(owner.address)).to.equal(initial);
  });

  it("lets the owner mint up to the cap, and not one unit more", async function () {
    const { token, alice, cap, initial } = await loadFixture(deployFixture);
    await expect(token.mint(alice.address, cap - initial)).to.changeTokenBalance(token, alice, cap - initial);
    expect(await token.totalSupply()).to.equal(cap);
    await expect(token.mint(alice.address, 1n))
      .to.be.revertedWithCustomError(token, "ERC20ExceededCap")
      .withArgs(cap + 1n, cap);
  });

  it("does not let anyone except the owner mint", async function () {
    const { token, alice } = await loadFixture(deployFixture);
    await expect(token.connect(alice).mint(alice.address, ZOMB(1)))
      .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
      .withArgs(alice.address);
  });

  it("transfers like a normal ERC-20, with no fees", async function () {
    const { token, owner, alice } = await loadFixture(deployFixture);
    await expect(token.transfer(alice.address, ZOMB(250))).to.changeTokenBalances(
      token,
      [owner, alice],
      [-ZOMB(250), ZOMB(250)],
    );
  });

  it("lets holders burn their own tokens", async function () {
    const { token, owner, alice, initial } = await loadFixture(deployFixture);
    await token.transfer(alice.address, ZOMB(100));
    await token.connect(alice).burn(ZOMB(40));
    expect(await token.balanceOf(alice.address)).to.equal(ZOMB(60));
    expect(await token.totalSupply()).to.equal(initial - ZOMB(40));
    expect(await token.balanceOf(owner.address)).to.equal(initial - ZOMB(100));
  });

  it("does not let anyone burn someone else's tokens without an allowance", async function () {
    const { token, owner, alice } = await loadFixture(deployFixture);
    await expect(token.connect(alice).burnFrom(owner.address, ZOMB(1)))
      .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance")
      .withArgs(alice.address, 0n, ZOMB(1));
  });

  it("hands over ownership only after the new owner accepts", async function () {
    const { token, owner, alice } = await loadFixture(deployFixture);
    await token.transferOwnership(alice.address);
    expect(await token.owner()).to.equal(owner.address);
    expect(await token.pendingOwner()).to.equal(alice.address);

    await token.connect(alice).acceptOwnership();
    expect(await token.owner()).to.equal(alice.address);
    await expect(token.mint(owner.address, 1n)).to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount");
    await expect(token.connect(alice).mint(alice.address, 1n)).to.not.be.reverted;
  });

  it("stops all minting forever once ownership is renounced", async function () {
    const { token, owner } = await loadFixture(deployFixture);
    await token.renounceOwnership();
    expect(await token.owner()).to.equal(ethers.ZeroAddress);
    await expect(token.mint(owner.address, 1n)).to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount");
  });

  describe("deployment checks", function () {
    it("rejects a zero cap", async function () {
      const [owner] = await ethers.getSigners();
      const Factory = await ethers.getContractFactory("ZombToken");
      await expect(Factory.deploy(owner.address, 0n, 0n))
        .to.be.revertedWithCustomError(Factory, "ERC20InvalidCap")
        .withArgs(0n);
    });

    it("rejects an initial mint above the cap", async function () {
      const [owner] = await ethers.getSigners();
      const Factory = await ethers.getContractFactory("ZombToken");
      await expect(Factory.deploy(owner.address, ZOMB(10), ZOMB(11)))
        .to.be.revertedWithCustomError(Factory, "ERC20ExceededCap")
        .withArgs(ZOMB(11), ZOMB(10));
    });

    it("allows an initial mint of exactly the cap", async function () {
      const [owner] = await ethers.getSigners();
      const token = await ethers.deployContract("ZombToken", [owner.address, ZOMB(10), ZOMB(10)]);
      expect(await token.totalSupply()).to.equal(ZOMB(10));
    });

    it("rejects the zero address as owner", async function () {
      const Factory = await ethers.getContractFactory("ZombToken");
      await expect(Factory.deploy(ethers.ZeroAddress, ZOMB(10), 0n))
        .to.be.revertedWithCustomError(Factory, "OwnableInvalidOwner")
        .withArgs(ethers.ZeroAddress);
    });
  });
});
