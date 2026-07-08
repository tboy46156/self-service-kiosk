// Pure, framework-free pairing-code validation (Task 11) — shared by the
// kiosk/KDS pairing screen (client-side, immediate feedback) and usable in
// unit tests without any Supabase client or DOM, same convention as
// src/lib/cart.ts / src/lib/kds.ts.
export function isValidPairingCode(code: string): boolean {
  return /^\d{6}$/.test(code);
}

export function sanitizePairingCodeInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}
