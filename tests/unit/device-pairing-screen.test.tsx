import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DevicePairingScreen } from "@/app/device-pairing-screen";

const storeDeviceToken = vi.fn();
vi.mock("@/lib/supabase/device-client", () => ({
  storeDeviceToken: (...args: unknown[]) => storeDeviceToken(...args),
}));

describe("DevicePairingScreen", () => {
  beforeEach(() => {
    storeDeviceToken.mockReset();
    vi.restoreAllMocks();
  });

  it("shows a client-side validation error for a too-short code without calling the API", async () => {
    const fetchSpy = vi.spyOn(global, "fetch");
    const onPaired = vi.fn();
    const user = userEvent.setup();

    render(<DevicePairingScreen kind="kiosk" slug="demo-burger" onPaired={onPaired} />);
    await user.type(screen.getByTestId("pairing-code-input"), "123");
    await user.click(screen.getByRole("button", { name: /par enhed/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/6-cifrede/i);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(onPaired).not.toHaveBeenCalled();
  });

  it("only keeps digits in the input (sanitizes as you type)", async () => {
    const user = userEvent.setup();
    render(<DevicePairingScreen kind="kiosk" slug="demo-burger" onPaired={vi.fn()} />);
    const input = screen.getByTestId("pairing-code-input") as HTMLInputElement;
    await user.type(input, "1a2b3c4d5e6f7");
    expect(input.value).toBe("123456");
  });

  it("on a successful pair: stores the token and calls onPaired", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({ token: "tok", deviceId: "d1", restaurantId: "r1", name: "Kiosk 1" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    const onPaired = vi.fn();
    const user = userEvent.setup();

    render(<DevicePairingScreen kind="kiosk" slug="demo-burger" onPaired={onPaired} />);
    await user.type(screen.getByTestId("pairing-code-input"), "123456");
    await user.click(screen.getByRole("button", { name: /par enhed/i }));

    await waitFor(() => expect(onPaired).toHaveBeenCalledTimes(1));
    expect(storeDeviceToken).toHaveBeenCalledWith("kiosk", "demo-burger", {
      token: "tok",
      deviceId: "d1",
      restaurantId: "r1",
      kind: "kiosk",
      name: "Kiosk 1",
    });
  });

  it("on an API rejection: shows the server's Danish error and does not pair", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "Koden er forkert eller udløbet." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    );
    const onPaired = vi.fn();
    const user = userEvent.setup();

    render(<DevicePairingScreen kind="kds" slug="demo-burger" onPaired={onPaired} />);
    await user.type(screen.getByTestId("pairing-code-input"), "000000");
    await user.click(screen.getByRole("button", { name: /par enhed/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/forkert eller udløbet/i);
    expect(onPaired).not.toHaveBeenCalled();
    expect(storeDeviceToken).not.toHaveBeenCalled();
  });
});
