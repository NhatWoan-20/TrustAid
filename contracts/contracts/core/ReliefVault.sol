// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { AccessControlEnumerable } from "@openzeppelin/contracts/access/extensions/AccessControlEnumerable.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";
import { EIP712 } from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import { SignatureChecker } from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";
import { Math } from "@openzeppelin/contracts/utils/math/Math.sol";
import { BeneficiaryRegistry } from "./BeneficiaryRegistry.sol";
import { Groth16Verifier } from "../zk/EligibilityVerifier.sol";

/**
 * @title ReliefVault
 * @dev Core contract cho Relief Fund Transparency
 * Layer A: Roles, Signer Enumerable, Org Limit, signerSetVersion
 */
contract ReliefVault is AccessControlEnumerable, Pausable, ReentrancyGuard, EIP712 {
    using SafeERC20 for IERC20;
    using Math for uint256;

    // ==================== Roles ====================
    bytes32 public constant SIGNER_ROLE = keccak256("SIGNER_ROLE");
    bytes32 public constant PROPOSER_ROLE = keccak256("PROPOSER_ROLE");
    bytes32 public constant GUARDIAN_ROLE = keccak256("GUARDIAN_ROLE");
    bytes32 public constant AUDITOR_ROLE = keccak256("AUDITOR_ROLE");

    // ==================== Constants ====================
    uint8 public constant MAX_SIGNERS = 15;
    uint64 public constant MIN_DELAY = 60; // 60 seconds minimum delay
    uint256 public constant MIN_CONFIG_THRESHOLD_BPS = 6600; // 66% = 4/5 for N=5
    uint64 public constant GRACE_PERIOD = 7 days;
    uint64 public constant PENDING_TTL = 7 days;
    uint64 public constant FLAG_EXTENSION = 24 hours;
    uint64 public constant EMERGENCY_REMOVE_COOLDOWN = 24 hours;
    uint8 public constant THRESHOLD_MAX = 5; // SR-09: activeSigners không bao giờ dưới 5

    // ==================== Custom Errors ====================
    error OverBudget();
    error OverCategoryCap();
    error OverDailyLimit();
    error EmergencyRemoveNotGuardian();
    error EmergencyRemoveRateLimited();
    error EmergencyRemoveBelowThreshold();

    // ==================== Enums & Structs ====================
    enum ProposalType { DISBURSE, SET_REGISTRY_ROOT, ADD_SIGNER, REMOVE_SIGNER, SET_THRESHOLD_TABLE, SET_LIMITS, SET_GUARDIAN, UNPAUSE, SWEEP }

    struct Campaign {
        uint32 id;
        address token;
        uint256 budget;
        bool active;
        string metadataURI;
    }

    struct DisbursePayload {
        uint32 campaignId;
        address token;
        uint256 amount;
        address payout;
        uint8 categoryId;
        uint32 roundId;
        uint32 registryVersion;
        bytes32 nullifierHash;
        uint256[2] pA;
        uint256[2][2] pB;
        uint256[2] pC;
    }

    struct Proposal {
        uint64 id;
        ProposalType pType;
        address proposer;
        uint64 createdAt;
        uint64 eta;
        uint64 expiresAt;
        uint8 tier;
        uint8 status; // 0: Pending, 1: Queued, 2: Executed, 3: Cancelled, 4: Expired, 5: Vetoed
        bool flagged;
        bytes32 payloadHash;
        bytes32 evidenceRoot;
        string metadataURI;
        uint64 signerSetVersion;
    }

    // ==================== Proposal State Variables ====================
    uint64 public proposalCount;
    mapping(uint64 => Proposal) public proposals;
    mapping(uint64 => bytes) public proposalPayloads;
    mapping(uint64 => mapping(address => bool)) public approvals;
    mapping(uint64 => mapping(address => bool)) public hasBeenApprover;
    mapping(uint64 => address[]) public approversList;
    mapping(bytes32 => bool) public nullifierUsed;

    bytes32 public constant APPROVE_TYPEHASH = keccak256(
        "Approve(uint64 id,bytes32 payloadHash,bytes32 evidenceRoot,uint32 signerSetVersion,uint64 deadline)"
    );

    // ==================== Proposal Events ====================
    event ProposalCreated(uint64 indexed id, ProposalType indexed pType, address indexed proposer, bytes32 payloadHash, bytes32 evidenceRoot, string metadataURI, uint8 tier);
    event Approved(uint64 indexed id, address indexed signer, uint8 via, uint64 signerSetVersion);
    event ApprovalRevoked(uint64 indexed id, address indexed signer);
    event Queued(uint64 indexed id, uint64 eta, uint8 tier, uint256 threshold);
    event Executed(uint64 indexed id, bytes32 receiptHash, uint256 amount, address payout, uint64 executedAt);
    event Cancelled(uint64 indexed id, address indexed by);
    event Vetoed(uint64 indexed id, address indexed guardian);
    event Flagged(uint64 indexed id, address indexed auditor, bytes32 reasonHash, uint64 newEta);
    event Expired(uint64 indexed id);

    // ==================== State Variables ====================
    // Token
    IERC20 public immutable token;

    // Beneficiary Registry
    BeneficiaryRegistry public registry;
    Groth16Verifier public immutable verifier;

    // Campaigns & Donations
    mapping(uint32 => Campaign) public campaigns;
    mapping(uint32 => uint256) public campaignBalance;
    uint256 public totalDonated;
    uint256 public donationNonce;

    // Signer management
    mapping(address => uint32) public signerOrgId;
    uint32 public maxSignersPerOrg = 1;
    uint64 public signerSetVersion = 1;

    // Guardian emergency remove tracking
    mapping(address => uint64) public lastEmergencyRemove;

    // ==================== Limits (SR-06) ====================
    // categoryCap[campaignId][categoryId]: tổng chi tối đa trong một category của campaign
    mapping(uint32 => mapping(uint8 => uint256)) public categoryCap;
    // categorySpent[campaignId][categoryId]: tổng đã chi trong category này của campaign
    mapping(uint32 => mapping(uint8 => uint256)) public categorySpent;
    // dailySpent[day]: tổng chi đã thực hiện trong ngày UTC (day = block.timestamp / 1 day)
    mapping(uint64 => uint256) public dailySpent;
    uint256 public dailyLimit;
    // campaignSpent[campaignId]: tổng đã chi từ campaign này
    mapping(uint32 => uint256) public campaignSpent;

    // Profile: 0 = demo, 1 = prod. Ảnh hưởng delay trong _getThresholdAndDelay.
    uint8 public profile;

    // ==================== Events ====================
    event SignerAdded(address indexed signer, uint32 indexed orgId, uint64 signerSetVersion);
    event SignerRemoved(address indexed signer, uint64 signerSetVersion);
    event OrgLimitUpdated(uint32 indexed oldLimit, uint32 indexed newLimit);
    event SignerSetVersionIncremented(uint64 indexed oldVersion, uint64 indexed newVersion);
    event EmergencySignerRemoved(address indexed signer, address indexed guardian);
    event CampaignCreated(uint32 indexed campaignId, address token, uint256 budget, string metadataURI);
    event Donated(uint32 indexed campaignId, address indexed donor, uint256 amount, bytes32 donorCommitment, uint256 receiptNonce);
    event LimitsSet(uint32 indexed campaignId, uint8 indexed categoryId, uint256 categoryCap, uint256 dailyLimit);

    // ==================== Constructor ====================
    /**
     * @param _initialSigners Danh sách địa chỉ signer ban đầu
     * @param _initialOrgIds Org ID cho từng signer (cùng độ dài với _initialSigners)
     * @param _initialGuardians Danh sách guardian ban đầu
     * @param _initialAuditors Danh sách auditor ban đầu
     * @param _token MockVND token address
     * @param _registry BeneficiaryRegistry address
     * @param _verifier Groth16Verifier address
     * @param _profile 0 = demo, 1 = prod (ảnh hưởng delay trong _getThresholdAndDelay)
     */
    constructor(
        address[] memory _initialSigners,
        uint32[] memory _initialOrgIds,
        address[] memory _initialGuardians,
        address[] memory _initialAuditors,
        address _token,
        address _registry,
        address _verifier,
        uint8 _profile
    ) EIP712("ReliefVault", "1") {
        require(_initialSigners.length == _initialOrgIds.length, "LengthMismatch");
        require(_initialSigners.length <= MAX_SIGNERS, "TooManySigners");
        require(_initialSigners.length >= 2, "MinSigners");
        require(_profile <= 1, "InvalidProfile");

        token = IERC20(_token);
        registry = BeneficiaryRegistry(_registry);
        verifier = Groth16Verifier(_verifier);
        profile = _profile;

        // Default limits are unbounded until a SET_LIMITS proposal sets them
        dailyLimit = type(uint256).max;
        require(_initialSigners.length == _initialOrgIds.length, "LengthMismatch");
        require(_initialSigners.length <= MAX_SIGNERS, "TooManySigners");
        require(_initialSigners.length >= 2, "MinSigners");

        token = IERC20(_token);
        registry = BeneficiaryRegistry(_registry);
        verifier = Groth16Verifier(_verifier);

        // Setup roles
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(DEFAULT_ADMIN_ROLE, address(this)); // Vault tự quản trị
        for (uint256 i = 0; i < _initialSigners.length; i++) {
            _grantRole(SIGNER_ROLE, _initialSigners[i]);
            signerOrgId[_initialSigners[i]] = _initialOrgIds[i];
        }
        for (uint256 i = 0; i < _initialGuardians.length; i++) {
            _grantRole(GUARDIAN_ROLE, _initialGuardians[i]);
        }
        for (uint256 i = 0; i < _initialAuditors.length; i++) {
            _grantRole(AUDITOR_ROLE, _initialAuditors[i]);
        }
    }

    // ==================== Campaign & Donation Functions ====================

    function createCampaign(
        uint32 campaignId,
        address _token,
        uint256 budget,
        string memory metadataURI
    ) external {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAdmin");
        require(!campaigns[campaignId].active, "CampaignExists");
        require(_token != address(0), "ZeroAddress");
        require(budget > 0, "ZeroBudget");

        campaigns[campaignId] = Campaign({
            id: campaignId,
            token: _token,
            budget: budget,
            active: true,
            metadataURI: metadataURI
        });

        emit CampaignCreated(campaignId, _token, budget, metadataURI);
    }

    function donate(
        uint32 campaignId,
        uint256 amount,
        bytes32 donorCommitment
    ) external nonReentrant whenNotPaused {
        Campaign memory camp = campaigns[campaignId];
        require(camp.active, "CampaignNotActive");
        require(amount > 0, "ZeroAmount");

        IERC20(camp.token).safeTransferFrom(msg.sender, address(this), amount);

        campaignBalance[campaignId] += amount;
        totalDonated += amount;
        donationNonce++;

        emit Donated(campaignId, msg.sender, amount, donorCommitment, donationNonce);
    }

    // ==================== View Functions ====================

    function _getOrgSignerCount(uint32 _orgId) internal view returns (uint256) {
        uint256 count = 0;
        uint256 totalSigners = getRoleMemberCount(SIGNER_ROLE);
        for (uint256 i = 0; i < totalSigners; i++) {
            address signer = getRoleMember(SIGNER_ROLE, i);
            if (signerOrgId[signer] == _orgId) {
                count++;
            }
        }
        return count;
    }

    function getOrgSignerCount(uint32 _orgId) external view returns (uint256) {
        return _getOrgSignerCount(_orgId);
    }

    function getActiveSignersCount() external view returns (uint256) {
        return getRoleMemberCount(SIGNER_ROLE);
    }

    function getActiveSigners() external view returns (address[] memory) {
        uint256 count = getRoleMemberCount(SIGNER_ROLE);
        address[] memory signers = new address[](count);
        for (uint256 i = 0; i < count; i++) {
            signers[i] = getRoleMember(SIGNER_ROLE, i);
        }
        return signers;
    }

    function isSigner(address _account) external view returns (bool) {
        return hasRole(SIGNER_ROLE, _account);
    }

    function isGuardian(address _account) external view returns (bool) {
        return hasRole(GUARDIAN_ROLE, _account);
    }

    function isAuditor(address _account) external view returns (bool) {
        return hasRole(AUDITOR_ROLE, _account);
    }

    function isProposer(address _account) external view returns (bool) {
        return hasRole(PROPOSER_ROLE, _account);
    }

    // ==================== External Functions ====================

    function _addSigner(address _signer, uint32 _orgId) internal {
        require(getRoleMemberCount(SIGNER_ROLE) < MAX_SIGNERS, "MaxSignersExceeded");
        require(_signer != address(0), "ZeroAddress");
        require(!hasRole(SIGNER_ROLE, _signer), "AlreadySigner");
        require(_getOrgSignerCount(_orgId) < maxSignersPerOrg, "OrgLimitExceeded");

        _grantRole(SIGNER_ROLE, _signer);
        signerOrgId[_signer] = _orgId;
        _incrementSignerSetVersion();
        emit SignerAdded(_signer, _orgId, signerSetVersion);
    }

    function _removeSigner(address _signer) internal {
        require(hasRole(SIGNER_ROLE, _signer), "NotSigner");
        require(getRoleMemberCount(SIGNER_ROLE) > 2, "MinSignersRequired");

        _revokeRole(SIGNER_ROLE, _signer);
        signerOrgId[_signer] = 0;
        _incrementSignerSetVersion();
        emit SignerRemoved(_signer, signerSetVersion);
    }

    /**
     * @dev Chỉ deployer (trước khi renounce) hoặc Vault (qua proposal) có thể gọi
     */
    function addSigner(address _signer, uint32 _orgId) external {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAdmin");
        _addSigner(_signer, _orgId);
    }

    function removeSigner(address _signer) external {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAdmin");
        _removeSigner(_signer);
    }

    function setMaxSignersPerOrg(uint32 _newLimit) external {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAdmin");
        require(_newLimit > 0, "LimitMustBePositive");
        uint32 oldLimit = maxSignersPerOrg;
        maxSignersPerOrg = _newLimit;
        emit OrgLimitUpdated(oldLimit, _newLimit);
    }

    // ==================== Limits setters (SR-06) ====================

    /**
     * @dev Set category cap for a (campaign, category). Chỉ DEFAULT_ADMIN_ROLE gọi được.
     * Mặc định là type(uint256).max (vô hạn) cho đến khi SET_LIMITS proposal set giá trị thực.
     */
    function setCategoryCap(uint32 _campaignId, uint8 _categoryId, uint256 _cap) external {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAdmin");
        require(_campaignId > 0, "InvalidCampaign");
        require(_categoryId > 0, "InvalidCategory");

        categoryCap[_campaignId][_categoryId] = _cap;
        emit LimitsSet(_campaignId, _categoryId, _cap, dailyLimit);
    }

    /**
     * @dev Set daily rolling limit (toàn vault, theo ngày UTC). Chỉ DEFAULT_ADMIN_ROLE gọi được.
     */
    function setDailyLimit(uint256 _limit) external {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAdmin");
        dailyLimit = _limit;
        emit LimitsSet(0, 0, type(uint256).max, _limit);
    }

    /**
     * @dev Guardian gỡ khẩn cấp một signer. Không được thêm signer.
     * Rate-limit: 1 lần/24h mỗi guardian. Không được làm activeSigners < THRESHOLD_MAX.
     */
    function emergencyRemoveSigner(address _signer) external {
        if (!hasRole(GUARDIAN_ROLE, msg.sender)) revert EmergencyRemoveNotGuardian();
        require(_signer != address(0), "ZeroAddress");
        require(hasRole(SIGNER_ROLE, _signer), "NotSigner");

        uint64 now = uint64(block.timestamp);
        if (now < lastEmergencyRemove[msg.sender] + uint64(EMERGENCY_REMOVE_COOLDOWN)) revert EmergencyRemoveRateLimited();

        // Không được gỡ nếu làm activeSigners giảm dưới THRESHOLD_MAX
        if (getRoleMemberCount(SIGNER_ROLE) <= THRESHOLD_MAX) revert EmergencyRemoveBelowThreshold();

        lastEmergencyRemove[msg.sender] = now;
        _removeSigner(_signer);
        emit EmergencySignerRemoved(_signer, msg.sender);
    }

    // ==================== Proposal Lifecycle Functions ====================

    function createProposal(
        ProposalType pType,
        bytes calldata payload,
        bytes32 evidenceRoot,
        string calldata metadataURI
    ) external returns (uint64) {
        require(hasRole(PROPOSER_ROLE, msg.sender), "NotProposer");
        require(bytes(metadataURI).length > 0, "EmptyMetadataURI");

        proposalCount++;
        uint64 id = proposalCount;

        bytes32 payloadHash = keccak256(abi.encode(pType, payload));
        uint8 tier = _getTier(pType, payload);

        proposals[id] = Proposal({
            id: id,
            pType: pType,
            proposer: msg.sender,
            createdAt: uint64(block.timestamp),
            eta: 0,
            expiresAt: uint64(block.timestamp + PENDING_TTL),
            tier: tier,
            status: 0, // Pending
            flagged: false,
            payloadHash: payloadHash,
            evidenceRoot: evidenceRoot,
            metadataURI: metadataURI,
            signerSetVersion: signerSetVersion
        });

        proposalPayloads[id] = payload;

        emit ProposalCreated(id, pType, msg.sender, payloadHash, evidenceRoot, metadataURI, tier);
        return id;
    }

    function approve(uint64 id) external {
        Proposal storage prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 0, "NotPending");
        require(hasRole(SIGNER_ROLE, msg.sender), "NotSigner");
        require(!approvals[id][msg.sender], "AlreadyApproved");
        require(msg.sender != prop.proposer, "ProposerCannotApprove");

        approvals[id][msg.sender] = true;
        if (!hasBeenApprover[id][msg.sender]) {
            hasBeenApprover[id][msg.sender] = true;
            approversList[id].push(msg.sender);
        }

        emit Approved(id, msg.sender, 0, signerSetVersion);
    }

    function approveBySig(
        uint64 id,
        address signer,
        uint64 deadline,
        bytes calldata sig
    ) external {
        require(block.timestamp <= deadline, "SigExpired");
        Proposal memory prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 0, "NotPending");
        require(hasRole(SIGNER_ROLE, signer), "NotSigner");
        require(!approvals[id][signer], "AlreadyApproved");
        require(signer != prop.proposer, "ProposerCannotApprove");

        bytes32 structHash = keccak256(
            abi.encode(
                APPROVE_TYPEHASH,
                id,
                prop.payloadHash,
                prop.evidenceRoot,
                prop.signerSetVersion,
                deadline
            )
        );
        bytes32 hash = _hashTypedDataV4(structHash);
        require(SignatureChecker.isValidSignatureNow(signer, hash, sig), "BadSignature");

        approvals[id][signer] = true;
        if (!hasBeenApprover[id][signer]) {
            hasBeenApprover[id][signer] = true;
            approversList[id].push(signer);
        }

        emit Approved(id, signer, 1, signerSetVersion);
    }

    function revokeApproval(uint64 id) external {
        Proposal storage prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 0, "NotPending");
        require(hasRole(SIGNER_ROLE, msg.sender), "NotSigner");
        require(approvals[id][msg.sender], "NotApproved");

        approvals[id][msg.sender] = false;
        emit ApprovalRevoked(id, msg.sender);
    }

    function validApprovals(uint64 id) public view returns (uint256) {
        address[] memory list = approversList[id];
        uint256 count = 0;
        for (uint256 i = 0; i < list.length; i++) {
            address signer = list[i];
            if (hasRole(SIGNER_ROLE, signer) && approvals[id][signer]) {
                count++;
            }
        }
        return count;
    }

    function queue(uint64 id) external {
        Proposal storage prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 0, "NotPending");
        require(block.timestamp <= prop.expiresAt, "ProposalExpired");

        (uint256 threshold, uint64 delay) = _getThresholdAndDelay(prop.tier, prop.pType);
        require(validApprovals(id) >= threshold, "QuorumNotMet");

        prop.status = 1; // Queued
        prop.eta = uint64(block.timestamp + delay);
        prop.expiresAt = prop.eta + GRACE_PERIOD;

        emit Queued(id, prop.eta, prop.tier, threshold);
    }

    function execute(uint64 id) external nonReentrant whenNotPaused {
        Proposal storage prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 1, "NotQueued");
        require(block.timestamp >= prop.eta, "TooEarly");
        require(block.timestamp <= prop.expiresAt, "Expired");

        (uint256 threshold, ) = _getThresholdAndDelay(prop.tier, prop.pType);
        require(validApprovals(id) >= threshold, "QuorumNotMet");

        if (prop.flagged) {
            // Check if eta (already extended) has passed
            require(block.timestamp >= prop.eta, "FlaggedExtensionActive");
        }

        prop.status = 2; // Executed

        // Handle execution based on proposal type
        if (prop.pType == ProposalType.DISBURSE) {
            DisbursePayload memory dp = abi.decode(proposalPayloads[id], (DisbursePayload));
            bytes32 storedRoot = registry.registryRoots(dp.registryVersion);
            require(registry.isRootValid(dp.registryVersion, storedRoot), "RegistryRootNotValid");
            require(!nullifierUsed[dp.nullifierHash], "NullifierAlreadyUsed");
            nullifierUsed[dp.nullifierHash] = true;

            uint256[7] memory pubSignals = [
                uint256(storedRoot),
                uint256(dp.nullifierHash),
                uint256(dp.campaignId),
                uint256(dp.roundId),
                dp.amount,
                uint256(uint160(dp.payout)),
                uint256(prop.evidenceRoot) % 21888242871839275222246405745257275088548364400416034343698204186575808495617
            ];
            require(verifier.verifyProof(dp.pA, dp.pB, dp.pC, pubSignals), "InvalidProof");

            require(campaignBalance[dp.campaignId] >= dp.amount, "InsufficientCampaignBalance");

            // --- Limits enforcement (SR-06) ---
            uint64 day = uint64(block.timestamp / 1 days);
            if (campaignSpent[dp.campaignId] + dp.amount > campaigns[dp.campaignId].budget) revert OverBudget();
            if (categorySpent[dp.campaignId][dp.categoryId] + dp.amount > categoryCap[dp.campaignId][dp.categoryId]) revert OverCategoryCap();
            if (dailySpent[day] + dp.amount > dailyLimit) revert OverDailyLimit();

            campaignBalance[dp.campaignId] -= dp.amount;
            campaignSpent[dp.campaignId] += dp.amount;
            categorySpent[dp.campaignId][dp.categoryId] += dp.amount;
            dailySpent[day] += dp.amount;

            IERC20(dp.token).safeTransfer(dp.payout, dp.amount);

            bytes32 receiptHash = keccak256(
                abi.encode(
                    block.chainid,
                    address(this),
                    id,
                    dp.campaignId,
                    dp.token,
                    dp.amount,
                    dp.payout,
                    prop.evidenceRoot,
                    dp.nullifierHash,
                    uint64(block.timestamp)
                )
            );

            emit Executed(id, receiptHash, dp.amount, dp.payout, uint64(block.timestamp));
        } else if (prop.pType == ProposalType.SET_REGISTRY_ROOT) {
            (uint32 version, bytes32 root) = abi.decode(proposalPayloads[id], (uint32, bytes32));
            registry.setRegistryRoot(version, root);
            bytes32 receiptHash = keccak256(abi.encode(block.chainid, address(this), id, prop.payloadHash));
            emit Executed(id, receiptHash, 0, address(0), uint64(block.timestamp));
        } else if (prop.pType == ProposalType.ADD_SIGNER) {
            (address signer, uint32 orgId) = abi.decode(proposalPayloads[id], (address, uint32));
            _addSigner(signer, orgId);
            bytes32 receiptHash = keccak256(abi.encode(block.chainid, address(this), id, prop.payloadHash));
            emit Executed(id, receiptHash, 0, address(0), uint64(block.timestamp));
        } else if (prop.pType == ProposalType.REMOVE_SIGNER) {
            (address signer) = abi.decode(proposalPayloads[id], (address));
            _removeSigner(signer);
            bytes32 receiptHash = keccak256(abi.encode(block.chainid, address(this), id, prop.payloadHash));
            emit Executed(id, receiptHash, 0, address(0), uint64(block.timestamp));
        } else if (prop.pType == ProposalType.UNPAUSE) {
            _unpause();
            bytes32 receiptHash = keccak256(abi.encode(block.chainid, address(this), id, prop.payloadHash));
            emit Executed(id, receiptHash, 0, address(0), uint64(block.timestamp));
        } else {
            bytes32 receiptHash = keccak256(abi.encode(block.chainid, address(this), id, prop.payloadHash));
            emit Executed(id, receiptHash, 0, address(0), uint64(block.timestamp));
        }
    }

    function cancel(uint64 id) external {
        Proposal storage prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 0 || prop.status == 1, "InvalidStatus");
        require(msg.sender == prop.proposer || hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAuthorized");

        prop.status = 3; // Cancelled
        emit Cancelled(id, msg.sender);
    }

    function veto(uint64 id) external {
        require(hasRole(GUARDIAN_ROLE, msg.sender), "NotGuardian");
        Proposal storage prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 1, "NotQueued");

        prop.status = 5; // Vetoed
        emit Vetoed(id, msg.sender);
    }

    function flag(uint64 id, bytes32 reasonHash) external {
        require(hasRole(AUDITOR_ROLE, msg.sender), "NotAuditor");
        Proposal storage prop = proposals[id];
        require(prop.createdAt > 0, "ProposalNotFound");
        require(prop.status == 1, "NotQueued");
        require(!prop.flagged, "AlreadyFlagged");

        prop.flagged = true;
        prop.eta += FLAG_EXTENSION;
        prop.expiresAt += FLAG_EXTENSION;

        emit Flagged(id, msg.sender, reasonHash, prop.eta);
    }

    // ==================== Internal Helper Functions ====================

    function _getTier(ProposalType pType, bytes calldata payload) internal pure returns (uint8) {
        if (pType == ProposalType.DISBURSE) {
            DisbursePayload memory dp = abi.decode(payload, (DisbursePayload));
            if (dp.amount <= 200_000_000) {
                return 1;
            } else if (dp.amount <= 1_000_000_000) {
                return 2;
            } else {
                return 3;
            }
        }
        return 1;
    }

    function _getThresholdAndDelay(uint8 tier, ProposalType pType) internal view returns (uint256 threshold, uint64 delay) {
        if (pType == ProposalType.DISBURSE) {
            if (tier == 1) {
                return (3, 60); // 3/5, 60s delay for demo
            } else if (tier == 2) {
                return (4, 120); // 4/5, 120s delay
            } else {
                return (5, 180); // 5/5, 180s delay
            }
        } else {
            return (4, 120); // 4/5, 120s delay for non-disburse governance proposals
        }
    }

    function _incrementSignerSetVersion() internal {
        uint64 oldVersion = signerSetVersion;
        signerSetVersion++;
        emit SignerSetVersionIncremented(oldVersion, signerSetVersion);
    }

    // ==================== Deployment Helper ====================

    /**
     * @dev Deployer renounce tất cả role sau khi deploy
     * Gọi sau khi deploy xong để Vault tự quản trị
     */
    function renounceDeployerRoles() external {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "NotAdmin");
        // Renounce admin role (Vault tự quản trị qua proposal)
        _revokeRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }
}