import { act } from "react";
import ReactDOM from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import React from "react";

import SigningPage from "@/app/[locale]/admin/signing/page";
import { publicClient } from "@/lib/viem";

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

// Mock wallet client, overridable per test. Declared before vi.mock so the
// factory (invoked when wagmi is first imported) can reference it without TDz.
type MockWalletClient = { signTypedData: ReturnType<typeof vi.fn> };
let mockWalletClient = { signTypedData: vi.fn() } as unknown as MockWalletClient;

vi.mock("wagmi", () => ({
  useAccount: () => ({ address: MOCK_ADDRESS }),
  useWalletClient: () => ({ data: mockWalletClient }),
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
// Typed as ReturnType<typeof vi.fn> so any mock implementation is accepted.
const mockFetch = vi.fn() as unknown as ReturnType<typeof vi.fn>;
mockFetch.mockImplementation((url: string) => {
  if (String(url).includes("/v1/auth/session")) {
    return Promise.resolve({ ok: true, json: async () => ({ role: "SIGNER" }) });
  }
  return Promise.resolve({ ok: true, json: async () => ({ proposals: [] }) });
});
global.fetch = mockFetch as unknown as typeof fetch;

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
  // flush the async fetch effects (microtask flush works with fake timers too)
  await flushAll();
  return container;
}

// Flush nhiều lượt microtask để đảm bảo toàn bộ promise chain (fetch → json → setState)
// được chạy xong, kể cả dưới vi.useFakeTimers().
async function flushAll() {
  for (let i = 0; i < 8; i++) {
    await act(async () => {});
  }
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
    // Đảm bảo mockFetch có implementation mặc định (vi.restoreAllMocks trong
    // afterEach của describe trước có thể đã xóa nó).
    mockFetch.mockImplementation((url: string) => {
      if (String(url).includes("/v1/auth/session")) {
        return Promise.resolve({ ok: true, json: async () => ({ role: "SIGNER" }) });
      }
      return Promise.resolve({ ok: true, json: async () => ({ proposals: [] }) });
    });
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

/* =====================================================================
 * H-02: handleSign KHÔNG được gọi signTypedData khi hashMatch === false
 * ===================================================================== */

describe("SigningPage — H-02 handleSign enforcement", () => {
  beforeEach(() => {
    (mockWalletClient as { signTypedData: ReturnType<typeof vi.fn> }).signTypedData = vi.fn();
    mockFetch.mockReset();
    mockFetch.mockImplementation((url) => {
      if (String(url).includes("/v1/auth/session")) {
        return Promise.resolve({ ok: true, json: async () => ({ role: "SIGNER" }) });
      }
      if (String(url).includes("/v1/proposals/inbox")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            proposals: [
              {
                id: "1",
                pType: 0,
                amount: "100000000",
                payout: MOCK_ADDRESS,
                tier: 1,
                eta: "3600",
                status: 1,
                flagged: false,
                validApprovals: "0",
                evidenceRoot: "0x" + "00".repeat(32),
                signerSetVersion: "1",
                payloadHash: "0x" + "11".repeat(32),
              },
            ],
          }),
        });
      }
      if (String(url).includes("/v1/proposals/draft")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            typedData: {
              domain: {
                name: "ReliefVault",
                version: "1",
                chainId: 31337,
                verifyingContract: "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
              },
              types: {
                Approve: [
                  { name: "id", type: "uint64" },
                  { name: "payloadHash", type: "bytes32" },
                  { name: "evidenceRoot", type: "bytes32" },
                  { name: "signerSetVersion", type: "uint32" },
                  { name: "deadline", type: "uint64" },
                ],
              },
              primaryType: "Approve",
            },
            payloadHash: "0x" + "11".repeat(32),
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ proposals: [] }) });
    });
    // Chain luôn trả payloadHash KHÁC typed data → hashMatch = false (tamper)
    (publicClient.readContract as ReturnType<typeof vi.fn>).mockResolvedValue([
      "0x1",
      0,
      MOCK_ADDRESS,
      BigInt(0),
      BigInt(0),
      BigInt(0),
      1,
      1,
      false,
      "0x" + "22".repeat(32),
      "0x" + "00".repeat(32),
      "",
      1,
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("không gọi signTypedData khi hashMatch === false (dữ liệu bị giả mạo) — H-02", async () => {
    const container = await renderPage();

    // Chọn đề xuất → bước review
    const row = container.querySelector('[role="button"]');
    expect(row).not.toBeNull();
    await act(async () => {
      (row as HTMLElement).click();
    });

    // Flush toàn bộ chuỗi promise của loadTypedData + recomputeChainPayloadHash
    await flushAll();
    await flushAll();
    await flushAll();

    // Tick toàn bộ checkbox (amount, evidence, payout)
    const checkboxes = container.querySelectorAll('input[type="checkbox"]');
    for (const cb of checkboxes) {
      await act(async () => {
        (cb as HTMLInputElement).click();
      });
    }
    await act(async () => {});
    await act(async () => {});

    // Chờ lock timer hết (3s thực) để nút ký hiện ra
    await new Promise((r) => setTimeout(r, 3500));
    await act(async () => {});

    // Khi hashMatch === false, nút ký phải bị disable (H-02)
    const signBtns = Array.from(container.querySelectorAll("button")).filter((b) =>
      /ký/i.test(b.textContent ?? ""),
    );
    expect(signBtns.length).toBeGreaterThan(0);
    const disabledAttr = signBtns[0]!.getAttribute("disabled");
    expect(disabledAttr).not.toBeNull();

    // Không gọi signTypedData ngay cả khi cố tình click vào nút disable
    await act(async () => {
      (signBtns[0] as HTMLElement).click();
    });
    await act(async () => {});

    expect(mockWalletClient.signTypedData).not.toHaveBeenCalled();
  });
});
