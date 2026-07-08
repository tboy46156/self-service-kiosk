"use client";

import { useEffect, useMemo, useState } from "react";
import {
  createDeviceClient,
  getStoredDeviceToken,
  tryDevAutoPair,
} from "@/lib/supabase/device-client";
import { DevicePairingScreen } from "@/app/device-pairing-screen";
import { KdsBoard } from "./kds-board";

// Gates /kds/[slug] behind device pairing (Task 11) AND supplies the
// device-scoped Supabase client the board runs on (advance_order_status +
// today's-orders reads now require a paired KDS device claim; the shared
// anon client no longer has any grant). Checked client-side (localStorage
// is browser-only) — renders nothing until the check resolves to avoid a
// flash of the wrong screen.
export function KdsDeviceGate({
  slug,
  restaurantId,
  restaurantName,
}: {
  slug: string;
  restaurantId: string;
  restaurantName: string;
}) {
  const [paired, setPaired] = useState<boolean | null>(null);
  const client = useMemo(() => createDeviceClient("kds", slug), [slug]);

  useEffect(() => {
    let cancelled = false;
    async function resolve() {
      if (getStoredDeviceToken("kds", slug)) {
        if (!cancelled) setPaired(true);
        return;
      }
      const autoPaired = await tryDevAutoPair("kds", slug);
      if (!cancelled) setPaired(autoPaired);
    }
    resolve();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (paired === null) return null;

  if (!paired) {
    return <DevicePairingScreen kind="kds" slug={slug} onPaired={() => setPaired(true)} />;
  }

  return <KdsBoard restaurantId={restaurantId} restaurantName={restaurantName} client={client} />;
}
