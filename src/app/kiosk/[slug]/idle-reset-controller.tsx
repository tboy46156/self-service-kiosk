"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCartStore } from "@/lib/cart-store";
import {
  IDLE_RESET_CONFIRMATION_MS,
  IDLE_RESET_DEFAULT_MS,
  useIdleReset,
} from "@/lib/use-idle-reset";

type IdleResetControllerProps = {
  slug: string;
};

/**
 * Mounted once in the kiosk layout so it covers every screen under
 * /kiosk/[slug]. Renders nothing — it only wires the idle timer to "clear
 * the cart and go back to the start screen", with a shorter timeout on the
 * confirmation screen (plan: "auto-reset to start screen after idle
 * timeout... also resets from any screen when idle").
 */
export function IdleResetController({ slug }: IdleResetControllerProps) {
  const pathname = usePathname();
  const router = useRouter();
  const clear = useCartStore((state) => state.clear);

  const isConfirmation = pathname === `/kiosk/${slug}/bekraeftelse`;
  const timeoutMs = isConfirmation
    ? IDLE_RESET_CONFIRMATION_MS
    : IDLE_RESET_DEFAULT_MS;

  useIdleReset(() => {
    clear();
    router.push(`/kiosk/${slug}`);
  }, timeoutMs);

  return null;
}
