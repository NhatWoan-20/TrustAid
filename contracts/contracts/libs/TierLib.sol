// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title TierLib
 * @dev Thư viện hỗ trợ chọn tầng quorum/delay theo amount và loại proposal,
 * tương ứng bảng tầng DISBURSE trong docs/02 §3.
 *
 * ReliefVault tự xử lý `_getTier` / `_getThresholdAndDelay` nội bộ; TierLib
 * cung cấp cùng logic dưới dạng pure/view để contract khác hoặc tooling
 * off-chain có thể tính toán mà không triển khai lại.
 *
 * Lưu ý: `profile` (0 = demo, 1 = prod) là storage của ReliefVault, nên
 * TierLib nhận nó làm tham số thay vì đọc trực tiếp.
 */
library TierLib {
    // ==================== Hằng số theo docs/02 §3 ====================

    uint8 internal constant TIER_1 = 1;
    uint8 internal constant TIER_2 = 2;
    uint8 internal constant TIER_3 = 3;

    uint256 internal constant TIER_1_MAX = 200_000_000;       // ≤ 200 triệu VND
    uint256 internal constant TIER_2_MAX = 1_000_000_000;     // ≤ 1 tỷ VND

    uint256 internal constant THRESHOLD_T1 = 3;
    uint256 internal constant THRESHOLD_T2 = 4;
    uint256 internal constant THRESHOLD_T3 = 5;

    uint64 internal constant DELAY_T1_DEMO = 60;
    uint64 internal constant DELAY_T2_DEMO = 120;
    uint64 internal constant DELAY_T3_DEMO = 180;

    uint64 internal constant DELAY_T1_PROD = 3600;   // 1h
    uint64 internal constant DELAY_T2_PROD = 43200;  // 12h
    uint64 internal constant DELAY_T3_PROD = 172800; // 48h

    uint64 internal constant GOV_DELAY_DEMO = 120;
    uint64 internal constant GOV_DELAY_PROD = 43200; // 48h
    uint256 internal constant GOV_THRESHOLD = 4;

    // ==================== Tier ====================

    /**
     * @dev Xác định tier của proposal DISBURSE theo amount.
     * Loại khác (governance) trả về TIER_1 (mặc định).
     */
    function getTier(uint256 amount) internal pure returns (uint8) {
        if (amount <= TIER_1_MAX) {
            return TIER_1;
        } else if (amount <= TIER_2_MAX) {
            return TIER_2;
        } else {
            return TIER_3;
        }
    }

    // ==================== Threshold & Delay ====================

    /**
     * @dev profile: 0 = demo, 1 = prod.
     * Trả về (threshold, delay) tương ứng tier và loại proposal.
     */
    function getThresholdAndDelay(
        uint8 tier,
        uint8 pType, // ReliefVault.ProposalType as uint8
        uint8 profile // 0 = demo, 1 = prod
    )
        internal
        pure
        returns (uint256 threshold, uint64 delay)
    {
        bool isDisburse = pType == 0; // ProposalType.DISBURSE = 0

        if (isDisburse) {
            if (profile == 1) {
                // Prod: T1 1h, T2 12h, T3 48h
                if (tier == TIER_1) return (THRESHOLD_T1, DELAY_T1_PROD);
                if (tier == TIER_2) return (THRESHOLD_T2, DELAY_T2_PROD);
                return (THRESHOLD_T3, DELAY_T3_PROD);
            }
            // Demo: T1 60s, T2 120s, T3 180s
            if (tier == TIER_1) return (THRESHOLD_T1, DELAY_T1_DEMO);
            if (tier == TIER_2) return (THRESHOLD_T2, DELAY_T2_DEMO);
            return (THRESHOLD_T3, DELAY_T3_DEMO);
        } else {
            // Governance (phi DISBURSE): tier-2 delay, tuân theo profile
            uint64 govDelay = profile == 1 ? GOV_DELAY_PROD : GOV_DELAY_DEMO;
            return (GOV_THRESHOLD, govDelay);
        }
    }
}
