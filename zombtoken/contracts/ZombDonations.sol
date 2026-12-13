// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Address} from "@openzeppelin/contracts/utils/Address.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/**
 * @title ZombDonations
 * @notice ETH donations to The Travelling Cheapskate, with an optional short note.
 *
 * - Donations are gifts: they don't buy $ZOMB or anything else.
 * - The all-time total and the latest 20 donations are kept on chain, so the website
 *   can show a progress bar and a supporter wall without any server.
 * - The owner can withdraw donated ETH and can hide a note from the wall (for spam or
 *   abuse). The original note still exists in the transaction's event log.
 */
contract ZombDonations is Ownable2Step {
    struct Donation {
        uint64 id;
        uint64 timestamp;
        address donor;
        uint256 amount;
        string note;
    }

    uint256 public constant MAX_NOTE_BYTES = 140;
    uint256 public constant RECENT_LIMIT = 20;

    /// @notice All ETH ever donated, in wei (withdrawals don't reduce it).
    uint256 public totalDonated;
    /// @notice Number of donations ever made. Donation ids run from 0 to donationCount - 1.
    uint256 public donationCount;

    // Ring buffer: donation `id` is stored at index `id % RECENT_LIMIT`.
    Donation[] private _recent;

    event Donated(uint256 indexed id, address indexed donor, uint256 amount, string note);
    event NoteHidden(uint256 indexed id);
    event Withdrawn(address indexed to, uint256 amount);

    error ZeroDonation();
    error NoteTooLong(uint256 length, uint256 max);
    error NotRecent(uint256 id);
    error InvalidRecipient();

    constructor(address initialOwner) Ownable(initialOwner) {}

    /// @notice Donate with a short public note (up to 140 bytes; may be empty).
    function donate(string calldata note) external payable {
        _donate(note);
    }

    /// @notice Plain ETH transfers count as donations without a note.
    receive() external payable {
        _donate("");
    }

    /// @notice The latest donations (up to 20), newest first.
    function recentDonations() external view returns (Donation[] memory list) {
        uint256 n = _recent.length;
        list = new Donation[](n);
        for (uint256 i = 0; i < n; i++) {
            list[i] = _recent[(donationCount - 1 - i) % RECENT_LIMIT];
        }
    }

    /// @notice Hide the note of a donation that's still on the wall.
    function hideNote(uint256 id) external onlyOwner {
        if (id >= donationCount || id + RECENT_LIMIT < donationCount) revert NotRecent(id);
        _recent[id % RECENT_LIMIT].note = "";
        emit NoteHidden(id);
    }

    /// @notice Send donated ETH to `to`.
    function withdraw(address payable to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert InvalidRecipient();
        Address.sendValue(to, amount);
        emit Withdrawn(to, amount);
    }

    function _donate(string memory note) private {
        if (msg.value == 0) revert ZeroDonation();
        uint256 length = bytes(note).length;
        if (length > MAX_NOTE_BYTES) revert NoteTooLong(length, MAX_NOTE_BYTES);

        uint256 id = donationCount++;
        totalDonated += msg.value;

        Donation memory d = Donation({
            id: uint64(id),
            timestamp: uint64(block.timestamp),
            donor: msg.sender,
            amount: msg.value,
            note: note
        });
        if (_recent.length < RECENT_LIMIT) _recent.push(d);
        else _recent[id % RECENT_LIMIT] = d;

        emit Donated(id, msg.sender, msg.value, note);
    }
}
