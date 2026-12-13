// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Capped} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Capped.sol";
import {ERC20Burnable} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/**
 * @title ZombToken ($ZOMB)
 * @notice Community token for The Travelling Cheapskate.
 *
 * - Standard ERC-20 with 18 decimals.
 * - Hard maximum supply (`cap`) fixed at deployment; it can never be raised.
 * - The owner can mint new tokens (e.g. for giveaways) until the cap is reached.
 * - Any holder can burn their own tokens.
 * - Ownership moves in two steps (transfer, then accept) to avoid sending it to a wrong address.
 *   Renouncing ownership permanently stops all future minting.
 *
 * There are no transfer fees, blacklists, pause switches or other ways for the owner
 * to touch tokens that belong to someone else.
 */
contract ZombToken is ERC20, ERC20Capped, ERC20Burnable, Ownable2Step {
    /**
     * @param initialOwner Account that owns the contract and receives the initial mint.
     * @param maxSupply    Hard cap on total supply, in base units (18 decimals).
     * @param initialMint  Amount minted to `initialOwner` at deployment, in base units.
     */
    constructor(address initialOwner, uint256 maxSupply, uint256 initialMint)
        ERC20("ZombToken", "ZOMB")
        ERC20Capped(maxSupply)
        Ownable(initialOwner)
    {
        if (initialMint > 0) {
            _mint(initialOwner, initialMint);
        }
    }

    /// @notice Mint new tokens to `to`. Reverts if the total supply would exceed the cap.
    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override(ERC20, ERC20Capped) {
        super._update(from, to, value);
    }
}
