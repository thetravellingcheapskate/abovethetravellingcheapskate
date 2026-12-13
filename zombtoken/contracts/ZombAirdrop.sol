// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/**
 * @title ZombAirdrop
 * @notice Giveaway rounds for $ZOMB using Merkle proofs.
 *
 * How a round works:
 *  1. Off-chain, build a list of (address, amount) winners and compute its Merkle root
 *     (see scripts/make-airdrop.js; leaves follow OpenZeppelin's StandardMerkleTree format).
 *  2. The owner calls `createRound(root, total, deadline)`, which moves `total` tokens
 *     from the owner into this contract.
 *  3. Each winner calls `claim(roundId, amount, proof)` once, before the deadline.
 *  4. After the deadline, the owner can `closeRound` to recover whatever was not claimed.
 *
 * Tokens for each round are kept separate: a round can never pay out more than it was funded with.
 */
contract ZombAirdrop is Ownable2Step {
    using SafeERC20 for IERC20;

    struct Round {
        bytes32 merkleRoot; // root of the (address, amount) tree
        uint64 deadline;    // last timestamp (inclusive) at which claims are accepted
        bool closed;        // true once leftovers were recovered
        uint256 total;      // tokens set aside for this round
        uint256 claimed;    // tokens claimed so far
    }

    IERC20 public immutable token;

    Round[] private _rounds;
    mapping(uint256 roundId => mapping(address account => bool)) public hasClaimed;

    event RoundCreated(uint256 indexed roundId, bytes32 merkleRoot, uint256 total, uint64 deadline);
    event Claimed(uint256 indexed roundId, address indexed account, uint256 amount);
    event RoundClosed(uint256 indexed roundId, address indexed to, uint256 amountReturned);

    error InvalidToken();
    error InvalidRoot();
    error InvalidTotal();
    error InvalidDeadline();
    error InvalidRecipient();
    error UnknownRound(uint256 roundId);
    error ClaimWindowClosed(uint256 roundId);
    error ClaimWindowStillOpen(uint256 roundId);
    error AlreadyClaimed(uint256 roundId, address account);
    error InvalidProof();
    error RoundExhausted(uint256 roundId);
    error RoundAlreadyClosed(uint256 roundId);

    constructor(IERC20 token_, address initialOwner) Ownable(initialOwner) {
        if (address(token_) == address(0)) revert InvalidToken();
        token = token_;
    }

    // ------------------------------------------------------------------ owner

    /**
     * @notice Start a giveaway round. Pulls `total` tokens from the owner, so approve this
     *         contract for at least `total` first.
     */
    function createRound(bytes32 merkleRoot, uint256 total, uint64 deadline)
        external
        onlyOwner
        returns (uint256 roundId)
    {
        if (merkleRoot == bytes32(0)) revert InvalidRoot();
        if (total == 0) revert InvalidTotal();
        if (deadline <= block.timestamp) revert InvalidDeadline();

        roundId = _rounds.length;
        _rounds.push(Round({merkleRoot: merkleRoot, deadline: deadline, closed: false, total: total, claimed: 0}));

        token.safeTransferFrom(msg.sender, address(this), total);
        emit RoundCreated(roundId, merkleRoot, total, deadline);
    }

    /// @notice After a round's deadline, send its unclaimed tokens to `to`.
    function closeRound(uint256 roundId, address to) external onlyOwner {
        Round storage r = _round(roundId);
        if (block.timestamp <= r.deadline) revert ClaimWindowStillOpen(roundId);
        if (r.closed) revert RoundAlreadyClosed(roundId);
        if (to == address(0)) revert InvalidRecipient();

        r.closed = true;
        uint256 remaining = r.total - r.claimed;
        if (remaining > 0) token.safeTransfer(to, remaining);
        emit RoundClosed(roundId, to, remaining);
    }

    // ------------------------------------------------------------------ claims

    /// @notice Claim your allocation from a round. `amount` must match the list exactly.
    function claim(uint256 roundId, uint256 amount, bytes32[] calldata proof) external {
        Round storage r = _round(roundId);
        if (block.timestamp > r.deadline) revert ClaimWindowClosed(roundId);
        if (hasClaimed[roundId][msg.sender]) revert AlreadyClaimed(roundId, msg.sender);
        if (!MerkleProof.verifyCalldata(proof, r.merkleRoot, _leaf(msg.sender, amount))) revert InvalidProof();
        if (r.claimed + amount > r.total) revert RoundExhausted(roundId);

        hasClaimed[roundId][msg.sender] = true;
        r.claimed += amount;

        token.safeTransfer(msg.sender, amount);
        emit Claimed(roundId, msg.sender, amount);
    }

    // ------------------------------------------------------------------ views

    function roundCount() external view returns (uint256) {
        return _rounds.length;
    }

    function getRound(uint256 roundId) external view returns (Round memory) {
        return _round(roundId);
    }

    /// @notice True if `account` could successfully claim `amount` from `roundId` right now.
    function canClaim(uint256 roundId, address account, uint256 amount, bytes32[] calldata proof)
        external
        view
        returns (bool)
    {
        if (roundId >= _rounds.length) return false;
        Round storage r = _rounds[roundId];
        return block.timestamp <= r.deadline
            && !hasClaimed[roundId][account]
            && r.claimed + amount <= r.total
            && MerkleProof.verifyCalldata(proof, r.merkleRoot, _leaf(account, amount));
    }

    // ------------------------------------------------------------------ internal

    function _round(uint256 roundId) private view returns (Round storage) {
        if (roundId >= _rounds.length) revert UnknownRound(roundId);
        return _rounds[roundId];
    }

    /// @dev Same leaf encoding as OpenZeppelin's StandardMerkleTree for ["address", "uint256"].
    function _leaf(address account, uint256 amount) private pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(account, amount))));
    }
}
