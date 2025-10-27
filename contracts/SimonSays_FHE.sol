pragma solidity ^0.8.24;
import { FHE, euint32, ebool } from "@fhevm/solidity/lib/FHE.sol";
import { SepoliaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract SimonSaysFHE is SepoliaConfig {
    using FHE for *;

    address public owner;
    mapping(address => bool) public providers;
    bool public paused;
    uint256 public cooldownSeconds;
    mapping(address => uint256) public lastSubmissionTime;
    mapping(address => uint256) public lastDecryptionRequestTime;
    uint256 public currentBatchId;
    bool public batchOpen;

    struct DecryptionContext {
        uint256 batchId;
        bytes32 stateHash;
        bool processed;
    }
    mapping(uint256 => DecryptionContext) public decryptionContexts;

    mapping(uint256 => euint32) public encryptedSequence;
    uint256 public sequenceLength;
    mapping(uint256 => euint32) public playerSubmissions;
    mapping(uint256 => ebool) public comparisonResults;

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event ProviderAdded(address indexed provider);
    event ProviderRemoved(address indexed provider);
    event Paused();
    event Unpaused();
    event CooldownSecondsSet(uint256 oldCooldownSeconds, uint256 newCooldownSeconds);
    event BatchOpened(uint256 batchId);
    event BatchClosed(uint256 batchId);
    event SequenceSet(uint256 batchId, uint256 length);
    event PlayerSubmission(uint256 batchId, address indexed player, uint256 length);
    event DecryptionRequested(uint256 requestId, uint256 batchId);
    event DecryptionCompleted(uint256 requestId, uint256 batchId, uint256 matchCount);

    error NotOwner();
    error NotProvider();
    error PausedContract();
    error CooldownActive();
    error InvalidBatch();
    error InvalidLength();
    error ReplayDetected();
    error StateMismatch();
    error InvalidProof();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyProvider() {
        if (!providers[msg.sender]) revert NotProvider();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert PausedContract();
        _;
    }

    modifier checkCooldown(address _address, uint256 _cooldownField) {
        if (block.timestamp < _cooldownField + cooldownSeconds) revert CooldownActive();
        _;
    }

    constructor() {
        owner = msg.sender;
        providers[owner] = true;
        cooldownSeconds = 30;
        currentBatchId = 0;
        batchOpen = false;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        address previousOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(previousOwner, newOwner);
    }

    function addProvider(address provider) external onlyOwner {
        providers[provider] = true;
        emit ProviderAdded(provider);
    }

    function removeProvider(address provider) external onlyOwner {
        providers[provider] = false;
        emit ProviderRemoved(provider);
    }

    function setPaused(bool _paused) external onlyOwner {
        if (_paused) {
            paused = true;
            emit Paused();
        } else {
            paused = false;
            emit Unpaused();
        }
    }

    function setCooldownSeconds(uint256 _cooldownSeconds) external onlyOwner {
        uint256 oldCooldownSeconds = cooldownSeconds;
        cooldownSeconds = _cooldownSeconds;
        emit CooldownSecondsSet(oldCooldownSeconds, _cooldownSeconds);
    }

    function openBatch() external onlyProvider whenNotPaused {
        currentBatchId++;
        batchOpen = true;
        emit BatchOpened(currentBatchId);
    }

    function closeBatch() external onlyProvider whenNotPaused {
        if (!batchOpen) revert InvalidBatch();
        batchOpen = false;
        emit BatchClosed(currentBatchId);
    }

    function setEncryptedSequence(euint32[] calldata sequence) external onlyProvider whenNotPaused {
        if (!batchOpen) revert InvalidBatch();
        uint256 length = sequence.length;
        if (length == 0) revert InvalidLength();
        for (uint256 i = 0; i < length; i++) {
            encryptedSequence[i] = sequence[i];
        }
        sequenceLength = length;
        emit SequenceSet(currentBatchId, length);
    }

    function submitPlayerSequence(euint32[] calldata playerSequence) external whenNotPaused checkCooldown(msg.sender, lastSubmissionTime[msg.sender]) {
        if (!batchOpen) revert InvalidBatch();
        uint256 length = playerSequence.length;
        if (length != sequenceLength) revert InvalidLength();
        for (uint256 i = 0; i < length; i++) {
            playerSubmissions[i] = playerSequence[i];
        }
        lastSubmissionTime[msg.sender] = block.timestamp;
        emit PlayerSubmission(currentBatchId, msg.sender, length);
    }

    function compareSequences() external whenNotPaused checkCooldown(msg.sender, lastDecryptionRequestTime[msg.sender]) {
        if (!batchOpen) revert InvalidBatch();
        uint256 length = sequenceLength;
        for (uint256 i = 0; i < length; i++) {
            comparisonResults[i] = encryptedSequence[i].eq(playerSubmissions[i]);
        }
        lastDecryptionRequestTime[msg.sender] = block.timestamp;
    }

    function requestDecryption() external whenNotPaused checkCooldown(msg.sender, lastDecryptionRequestTime[msg.sender]) {
        if (!batchOpen) revert InvalidBatch();
        uint256 length = sequenceLength;
        bytes32[] memory cts = new bytes32[](length);
        for (uint256 i = 0; i < length; i++) {
            cts[i] = comparisonResults[i].toBytes32();
        }
        bytes32 stateHash = keccak256(abi.encode(cts, address(this)));
        uint256 requestId = FHE.requestDecryption(cts, this.myCallback.selector);
        decryptionContexts[requestId] = DecryptionContext({ batchId: currentBatchId, stateHash: stateHash, processed: false });
        lastDecryptionRequestTime[msg.sender] = block.timestamp;
        emit DecryptionRequested(requestId, currentBatchId);
    }

    function myCallback(uint256 requestId, bytes memory cleartexts, bytes memory proof) external {
        if (decryptionContexts[requestId].processed) revert ReplayDetected();
        uint256 length = sequenceLength;
        bytes32[] memory currentCts = new bytes32[](length);
        for (uint256 i = 0; i < length; i++) {
            currentCts[i] = comparisonResults[i].toBytes32();
        }
        bytes32 currentStateHash = keccak256(abi.encode(currentCts, address(this)));
        if (decryptionContexts[requestId].stateHash != currentStateHash) revert StateMismatch();
        if (!FHE.checkSignatures(requestId, cleartexts, proof)) revert InvalidProof();
        uint256 matchCount = 0;
        for (uint256 i = 0; i < length; i++) {
            uint256 offset = i * 32;
            bool result = abi.decode(cleartexts[offset:offset + 32], (bool));
            if (result) matchCount++;
        }
        decryptionContexts[requestId].processed = true;
        emit DecryptionCompleted(requestId, decryptionContexts[requestId].batchId, matchCount);
    }

    function _hashCiphertexts(bytes32[] memory cts) internal pure returns (bytes32) {
        return keccak256(abi.encode(cts, address(this)));
    }

    function _initIfNeeded() internal {
        FHE.isInitialized();
    }

    function _requireInitialized() internal view {
        FHE.isInitialized();
    }
}