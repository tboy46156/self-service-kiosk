"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getStoredDeviceToken, tryDevAutoPair } from "@/lib/supabase/device-client";
import { DevicePairingScreen } from "@/app/device-pairing-screen";

// Gates the entire /kiosk/[slug] tree (Task 11): a physical kiosk must be
// paired once before it can be used at all — mounted from layout.tsx so
// every screen (start, menu, item detail, basket, checkout, confirmation)
// is covered from one place, same "single mount point" idea the idle-reset
// controller already uses. Checked client-side (localStorage isn't
// available during SSR) — renders nothing until the check resolves, to
// avoid a flash of the wrong screen. In dev, an unpaired kiosk first tries
// dev auto-pair (seeded demo device) before falling back to the pairing
// screen; in production tryDevAutoPair is a no-op.
export function KioskDeviceGate({ slug, children }: { slug: string; children: ReactNode }) {
  const [paired, setPaired] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function resolve() {
      if (getStoredDeviceToken("kiosk", slug)) {
        if (!cancelled) setPaired(true);
        return;
      }
      const autoPaired = await tryDevAutoPair("kiosk", slug);
      if (!cancelled) setPaired(autoPaired);
    }
    resolve();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (paired === null) return null;

  if (!paired) {
    return <DevicePairingScreen kind="kiosk" slug={slug} onPaired={() => setPaired(true)} />;
  }

  return <>{children}</>;
}
