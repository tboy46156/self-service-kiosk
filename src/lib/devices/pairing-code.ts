import "server-only";
import { createHash, randomInt } from "node:crypto";

// Pairing codes (Task 11): 6-digit, single-use, 10-minute expiry. Only the
// HASH is ever stored (devices.pairing_code_hash) — the plaintext code is
// shown to the admin exactly once (the create-device action's response) and
// never persisted anywhere.
export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;

export function generatePairingCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashPairingCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}
