# Task 2 Brief: ReliefVault Campaigns & Donations

**Goal:** Implement campaign creation and donation tracking in `ReliefVault.sol`, linked to `BeneficiaryRegistry` and `MockVND`.

**Files:**
- Modify: `contracts/contracts/core/ReliefVault.sol`
- Create: `contracts/test/ReliefVault/LayerB_donations.test.ts`

**Requirements:**
- Update constructor of `ReliefVault` to accept `address _registry` and store it in `registry`.
- Add `Campaign` struct: `uint32 id; address token; uint256 budget; bool active; string metadataURI;`
- Add state variables:
  - `BeneficiaryRegistry public registry;`
  - `mapping(uint32 => Campaign) public campaigns;`
  - `mapping(uint32 => uint256) public campaignBalance;` // internal accounting for campaign funds
  - `uint256 public totalDonated;`
- Add functions:
  - `createCampaign(uint32 campaignId, address _token, uint256 budget, string memory metadataURI)`: admin/governance (for now, admin or vault; let's allow DEFAULT_ADMIN_ROLE or Vault).
  - `donate(uint32 campaignId, uint256 amount, bytes32 donorCommitment)`:
    - Requires campaign active, `amount > 0`, token matches campaign token.
    - Transfers tokens from `msg.sender` to Vault using `SafeERC20`.
    - Updates `campaignBalance[campaignId] += amount` and `totalDonated += amount`.
    - Emits `Donated(campaignId, msg.sender, amount, donorCommitment, receiptNonce)`.
- Unit tests in `LayerB_donations.test.ts` covering campaign creation, token donations, balance tracking, and failure cases (inactive campaign, zero amount, insufficient allowance).
