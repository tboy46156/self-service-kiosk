"use client";

import { useState, type FormEvent } from "react";
import { isValidPairingCode, sanitizePairingCodeInput } from "@/lib/device-pairing";
import { storeDeviceToken, type DeviceKind } from "@/lib/supabase/device-client";

// Shared pairing screen for both /kiosk/[slug] and /kds/[slug] (Task 11) —
// colocated at the app root since it's used by two unrelated top-level
// route trees, same idea as src/app/admin/no-access-screen.tsx being
// colocated at the nearest common ancestor of its callers.
const KIND_LABEL_DA: Record<DeviceKind, string> = {
  kiosk: "kiosk",
  kds: "køkkenskærm",
};

const GENERIC_ERROR_DA = "Der opstod en fejl — prøv igen.";

type DevicePairingScreenProps = {
  kind: DeviceKind;
  slug: string;
  onPaired: () => void;
};

export function DevicePairingScreen({ kind, slug, onPaired }: DevicePairingScreenProps) {
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidPairingCode(code)) {
      setError("Indtast den 6-cifrede kode fra admin-panelet.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/devices/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantSlug: slug, kind, code }),
      });
      const data = (await response.json()) as {
        error?: string;
        token?: string;
        deviceId?: string;
        restaurantId?: string;
        name?: string;
      };

      if (!response.ok || !data.token) {
        setError(data.error ?? GENERIC_ERROR_DA);
        setSubmitting(false);
        return;
      }

      storeDeviceToken(kind, slug, {
        token: data.token,
        deviceId: data.deviceId!,
        restaurantId: data.restaurantId!,
        kind,
        name: data.name ?? "",
      });
      onPaired();
    } catch {
      setError(GENERIC_ERROR_DA);
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-zinc-950 p-8 text-white">
      <h1 className="text-center text-2xl font-bold">
        Par denne {KIND_LABEL_DA[kind]}
      </h1>
      <p className="max-w-sm text-center text-zinc-400">
        Indtast koden fra admin-panelets Enheder-side for at aktivere denne enhed.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col items-center gap-4">
        <input
          data-testid="pairing-code-input"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(sanitizePairingCodeInput(event.target.value))}
          className="w-48 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-4 text-center text-3xl tracking-[0.5em] tabular-nums"
        />

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-2xl bg-amber-500 px-10 py-4 text-xl font-semibold text-zinc-950 disabled:opacity-50"
        >
          {submitting ? "Parrer …" : "Par enhed"}
        </button>
      </form>
    </div>
  );
}
