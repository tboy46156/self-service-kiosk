import { describe, expect, it } from "vitest";
import {
  DEVICE_KIND_LABEL_DA,
  DEVICE_STATUS_LABEL_DA,
  isDeviceKind,
  isDeviceStatus,
  parseDeviceInput,
} from "@/lib/admin-devices";

describe("parseDeviceInput", () => {
  it("accepts a valid name + kind", () => {
    const result = parseDeviceInput({ name: "  Kiosk 1 ", kind: "kiosk" });
    expect(result).toEqual({ ok: true, value: { name: "Kiosk 1", kind: "kiosk" } });
  });

  it("accepts kds kind", () => {
    const result = parseDeviceInput({ name: "Køkken", kind: "kds" });
    expect(result.ok).toBe(true);
  });

  it("rejects an empty name", () => {
    const result = parseDeviceInput({ name: "   ", kind: "kiosk" });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.error).toMatch(/navn/i);
  });

  it("rejects a name over 80 chars", () => {
    const result = parseDeviceInput({ name: "x".repeat(81), kind: "kiosk" });
    expect(result.ok).toBe(false);
  });

  it("rejects an invalid kind", () => {
    const result = parseDeviceInput({ name: "Kiosk", kind: "printer" });
    expect(result).toMatchObject({ ok: false });
    if (!result.ok) expect(result.error).toMatch(/enhedstype/i);
  });
});

describe("kind/status guards + labels", () => {
  it("isDeviceKind", () => {
    expect(isDeviceKind("kiosk")).toBe(true);
    expect(isDeviceKind("kds")).toBe(true);
    expect(isDeviceKind("printer")).toBe(false);
  });

  it("isDeviceStatus", () => {
    expect(isDeviceStatus("pending")).toBe(true);
    expect(isDeviceStatus("paired")).toBe(true);
    expect(isDeviceStatus("revoked")).toBe(true);
    expect(isDeviceStatus("banned")).toBe(false);
  });

  it("has Danish labels for every kind and status", () => {
    expect(DEVICE_KIND_LABEL_DA.kiosk).toBeTruthy();
    expect(DEVICE_KIND_LABEL_DA.kds).toBeTruthy();
    expect(DEVICE_STATUS_LABEL_DA.pending).toBeTruthy();
    expect(DEVICE_STATUS_LABEL_DA.paired).toBeTruthy();
    expect(DEVICE_STATUS_LABEL_DA.revoked).toBeTruthy();
  });
});
