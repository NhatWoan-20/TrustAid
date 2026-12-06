import crypto from "crypto";
import { SiweMessage } from "siwe";
import { prisma } from "../../lib/prisma";

// In-memory nonce store with expiry for MVP
const nonces = new Map<string, { nonce: string; expiresAt: number }>();

export function generateNonce(): string {
  const nonce = crypto.randomBytes(16).toString("hex");
  nonces.set(nonce, {
    nonce,
    expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes expiry
  });
  return nonce;
}

export function verifyAndConsumeNonce(nonce: string): boolean {
  const record = nonces.get(nonce);
  if (!record) return false;
  nonces.delete(nonce); // One-time use (replay prevention)
  if (Date.now() > record.expiresAt) return false;
  return true;
}

export async function verifySiweSignature(
  messageStr: string,
  signature: string,
  expectedDomain: string,
  expectedChainId: number,
): Promise<{ address: string; role: string }> {
  const siweMessage = new SiweMessage(messageStr);
  const result = await siweMessage.verify({ signature });

  if (!verifyAndConsumeNonce(siweMessage.nonce)) {
    throw new Error("Invalid or replayed nonce");
  }

  if (siweMessage.domain !== expectedDomain) {
    throw new Error("Domain mismatch");
  }

  if (siweMessage.chainId !== expectedChainId) {
    throw new Error("ChainId mismatch");
  }

  const address = result.data.address.toLowerCase();

  // Check roles in DB (Signer table or staff roles)
  const signerRecord = await prisma.signer.findFirst({
    where: { address: { equals: address, mode: "insensitive" }, active: true },
  });

  const role = signerRecord ? "SIGNER" : "OPERATOR";

  return { address, role };
}
