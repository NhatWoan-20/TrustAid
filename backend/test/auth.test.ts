import { describe, it, expect } from "vitest";
import { generateNonce, verifyAndConsumeNonce } from "../src/modules/auth/auth.service";

describe("Phase 3 Step 5: Auth SIWE & Nonce Replay Protection", () => {
  it("generates and consumes nonce successfully without replay", () => {
    const nonce = generateNonce();
    expect(nonce).toBeDefined();

    const firstVerify = verifyAndConsumeNonce(nonce);
    expect(firstVerify).toBe(true);

    // Replay attempt must fail
    const replayVerify = verifyAndConsumeNonce(nonce);
    expect(replayVerify).toBe(false);
  });
});
