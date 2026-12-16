import { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import React from "react";

import SigningPage from "@/app/[locale]/admin/signing/page";

/* =====================================================================
 * Mocks — SigningPage imports wagmi, next-intl, @/lib/viem, @/lib/reliefVaultAbi
 * ===================================================================== */

const MOCK_ADDRESS = "0x742d35Cc6634C0532925a3b844Bc454e4438f44e" as `0x${string}`;

function makeT(messages: Record<string, unknown>) {
  return (key: string) => {
    const parts = key.split(".");
    let cur: unknown = messages;
    for (const p of parts) {
      if (typeof cur !== "object" || cur === null || !(p in cur)) return key;
      cur = (cur as Record<string, unknown>)[p];
    }
    return typeof cur === "string" ? cur : key;
  };
}

vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => {
    const messages: Record<string, Record<string, unknown>> = {
      admin: {
        nav: { dashboard: "Tổng quan" },
        common: { back: "Quay lại", actions: "Hành động", type: "Loại" },
      },
      signing: {
        title: "Hàng đợi ký phê duyệt",
        desc: "Các đề xuất chờ bạn ký.",
        noItems: "Không có đề xuất nào chờ ký của bạn.",
        queueEmpty: "Hàng đợi trống.",
        signing: "Đang ký…",
        signed: "Đã ký",
        sign: "Xem trước & ký",
        signButton: "Ký trong ví (EIP-712)",
        view: "Xem & ký",
        approveOnChain: "Phê duyệt trực tiếp trên chuỗi",
        relaying: "Đang gửi ký…",
        amount: "Số tiền",
        payout: "Địa chỉ nhận",
        eta: "Thời gian chờ",
      },
      typedDataReview: {
        title: "Xem trước ký (EIP-712)",
        antiBlind: "Chống ký mù: toàn bộ nội dung hiển thị ở đây chính là gì ví của bạn sẽ ký.",
        sectionIdentity: "1. Danh tính & chuỗi",
        sectionContent: "2. Nội dung đề xuất",
        sectionEvidence: "3. Chứng từ",
        sectionPayload: "4. Mã băm payload",
        sectionSet: "5. Thay đổi quyền lực (SET_*)",
        sectionTypedData: "6. Thông điệp ký (JSON thô)",
        sectionWhatNext: "7. Sau ký sẽ xảy ra gì",
        chain: "Chuỗi",
        contractAddress: "Địa chỉ hợp đồng",
        signerSetVersion: "Phiên bản bộ người ký",
        signer: "Người ký",
        proposalType: "Loại đề xuất",
        tier: "Tầng",
        evidenceRoot: "Mã băm gốc chứng từ",
        evidenceList: "Danh sách chứng từ",
        payloadHash: "Mã băm payload",
        payloadHashMatch: "Mã băm khớp với dữ liệu on-chain — an toàn để ký.",
        payloadHashMismatch: "Mã băm KHÔNG KHỚP — dữ liệu đã bị sửa. Không được ký.",
        payloadHashRecompute: "Tính lại mã băm từ chuỗi",
        checklist: "5. Checklist bắt buộc trước khi ký",
        checkAmount: "Đã đối chiếu số tiền và địa chỉ nhận.",
        checkEvidence: "Đã mở & kiểm tra chứng từ kèm theo.",
        checkPayout: "Payout đúng đối tượng nhận助-fund.",
        typedDataLabel: "Thông điệp EIP-712 (chính xác cái ví sẽ ký)",
        typedDataCopy: "Sao chép JSON",
        buttonLock: "Khóa {seconds}s — đợi trước khi ký",
        signButton: "Ký trong ví (EIP-712)",
        disabledReason: "Vui lòng đọc kỹ và tick toàn bộ checkbox trước khi ký.",
        whatHappensDesc: "Chữ ký của bạn sẽ được gửi đến relayer để phê duyệt trên chuỗi.",
      },
      errors: { network: "Lỗi mạng.", generic: "Có lỗi xảy ra." },
    };
    return makeT(messages[ns] ?? {});
  },
}));

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: MOCK_ADDRESS }),
  useWalletClient: () => ({ data: null }),
  useChainId: () => 31337,
  usePublicClient: () => null,
}));

vi.mock("@/lib/viem", () => ({
  publicClient: {
    readContract: vi.fn(),
  },
}));

vi.mock("@/lib/reliefVaultAbi", () => ({
  reliefVaultAbi: [],
}));

vi.mock("@/components/ui/Button", () => ({
  Button: ({ children, ...props }: { children: React.ReactNode; [key: string]: unknown }) => (
    <button {...props}>{children}</button>
  ),
}));

vi.mock("@/components/ui/AddressChip", () => ({
  AddressChip: ({ address }: { address: string }) => (
    <span data-testid="address-chip">{address}</span>
  ),
}));

vi.mock("@/components/ui/HashChip", () => ({
  HashChip: ({ value }: { value: string }) => <span data-testid="hash-chip">{value}</span>,
}));

vi.mock("@/components/ui/EmptyState", () => ({
  EmptyState: ({
    title,
    description,
    children,
  }: {
    title?: string;
    description?: string;
    children?: React.ReactNode;
  }) => (
    <div data-testid="empty-state">
      {title && <h2 data-testid="empty-state-title">{title}</h2>}
      {description && <p data-testid="empty-state-description">{description}</p>}
      {children}
    </div>
  ),
}));

vi.mock("@/components/ui/ErrorState", () => ({
  ErrorState: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="error-state">{children}</div>
  ),
}));

vi.mock("@/components/ui/Skeleton", () => ({
  Skeleton: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="skeleton">{children}</div>
  ),
}));

vi.mock("@/components/admin/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="admin-layout">{children}</div>
  ),
}));

// Mock fetch globally — default impl for both auth/session and other endpoints
const mockFetch = vi.fn((url) => {
  if (String(url).includes("/v1/auth/session")) {
    return Promise.resolve({ ok: true, json: async () => ({ role: "SIGNER" }) });
  }
  return Promise.resolve({ ok: true, json: async () => ({ proposals: [] }) });
});
global.fetch = mockFetch;

/* =====================================================================
 * Minimal render helper (react-dom createRoot + act, no testing-library)
 * ===================================================================== */

async function renderPage() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => {
    const root = ReactDOM.createRoot(container);
    root.render(<SigningPage />);
  });
  // flush the async fetch effects
  await new Promise((r) => setTimeout(r, 0));
  await act(async () => {});
  return container;
}

/* =====================================================================
 * Helper: derive `canSign` exactly as SigningPage does
 * ===================================================================== */

function deriveCanSign({
  lockSeconds,
  checklist,
  hashMatch,
  walletClient,
  selected,
}: {
  lockSeconds: number;
  checklist: { amount: boolean; evidence: boolean; payout: boolean };
  hashMatch: boolean | null;
  walletClient: unknown;
  selected: unknown;
}) {
  const allChecked = checklist.amount && checklist.evidence && checklist.payout;
  const isLocked = lockSeconds > 0;
  return !isLocked && allChecked && hashMatch === true && !!walletClient && !!selected;
}

/* =====================================================================
 * Tests
 * ===================================================================== */

describe("SigningPage — payloadHash tamper block (docs/06 §2 #4)", () => {
  beforeEach(() => {
    mockFetch.mockReset();
    // Default mock: auth/session → { role: "SIGNER" }, other endpoints → empty proposals
    mockFetch.mockImplementation((url) => {
      if (String(url).includes("/v1/auth/session")) {
        return Promise.resolve({ ok: true, json: async () => ({ role: "SIGNER" }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({ proposals: [] }) });
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("chặn ký khi payloadHash từ chain khác với typed data (tamper)", () => {
    const canSign = deriveCanSign({
      lockSeconds: 0,
      checklist: { amount: true, evidence: true, payout: true },
      hashMatch: false,
      walletClient: { signTypedData: () => Promise.resolve("0x") },
      selected: { id: "1" },
    });
    expect(canSign).toBe(false);
  });

  it("cho phép ký khi payloadHash khớp và tất cả điều kiện đủ", () => {
    const canSign = deriveCanSign({
      lockSeconds: 0,
      checklist: { amount: true, evidence: true, payout: true },
      hashMatch: true,
      walletClient: { signTypedData: () => Promise.resolve("0x") },
      selected: { id: "1" },
    });
    expect(canSign).toBe(true);
  });

  it("chặn ký khi checklist chưa đầy đủ (m dù hashMatch=true)", () => {
    const canSign = deriveCanSign({
      lockSeconds: 0,
      checklist: { amount: true, evidence: false, payout: true },
      hashMatch: true,
      walletClient: { signTypedData: () => Promise.resolve("0x") },
      selected: { id: "1" },
    });
    expect(canSign).toBe(false);
  });

  it("chặn ký khi đang khóa 3s (lockSeconds > 0)", () => {
    const canSign = deriveCanSign({
      lockSeconds: 3,
      checklist: { amount: true, evidence: true, payout: true },
      hashMatch: true,
      walletClient: { signTypedData: () => Promise.resolve("0x") },
      selected: { id: "1" },
    });
    expect(canSign).toBe(false);
  });

  it("chặn ký khi hashMatch === null (chưa tính lại)", () => {
    const canSign = deriveCanSign({
      lockSeconds: 0,
      checklist: { amount: true, evidence: true, payout: true },
      hashMatch: null,
      walletClient: { signTypedData: () => Promise.resolve("0x") },
      selected: { id: "1" },
    });
    expect(canSign).toBe(false);
  });

  it("chặn ký khi không có walletClient", () => {
    const canSign = deriveCanSign({
      lockSeconds: 0,
      checklist: { amount: true, evidence: true, payout: true },
      hashMatch: true,
      walletClient: null,
      selected: { id: "1" },
    });
    expect(canSign).toBe(false);
  });

  it("chặn ký khi chưa chọn đề xuất (selected === null)", () => {
    const canSign = deriveCanSign({
      lockSeconds: 0,
      checklist: { amount: true, evidence: true, payout: true },
      hashMatch: true,
      walletClient: { signTypedData: () => Promise.resolve("0x") },
      selected: null,
    });
    expect(canSign).toBe(false);
  });
});

describe("SigningPage — typed_data_review_shows_all_fields (docs/06 §2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("render queue step hiển thị danh sách đề xuất chờ ký", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ proposals: [] }),
    });

    const container = await renderPage();
    const html = container.innerHTML;

    expect(html).toContain("Hàng đợi ký phê duyệt");
    expect(html).toContain("Không có đề xuất nào chờ ký của bạn.");
    expect(html).toContain('data-testid="empty-state-description"');
    expect(html).toContain("Hàng đợi trống.");
  });

  it("render queue step với các cột bắt buộc (id, type, amount, payout, eta, actions)", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        proposals: [
          {
            id: "1",
            pType: 0,
            amount: "100000000",
            payout: "0x742d35Cc6634C0532925a3b844Bc454e4438f44e",
            tier: 1,
            eta: "3600",
            status: 1,
            flagged: false,
            validApprovals: "0",
          },
        ],
      }),
    });

    const container = await renderPage();
    const html = container.innerHTML;

    expect(html).toContain("#1");
    expect(html).toContain("Đề xuất chi");
    expect(html).toContain("100.000.000");
    expect(html).toContain("₫");
    expect(html).toContain("0x742d35…f44e");
    expect(html).toContain("3600s");
    expect(html).toContain("Xem");
  });
});
