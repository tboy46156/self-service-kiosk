import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocaleStore } from "@/lib/locale-store";
import MenuError from "@/app/kiosk/[slug]/menu/error";

describe("MenuError (menu-load error boundary)", () => {
  afterEach(() => {
    useLocaleStore.getState().resetLocale();
    vi.restoreAllMocks();
  });

  it("shows a friendly Danish message and a retry button by default", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<MenuError error={new Error("menu_network_error: boom")} reset={() => {}} />);

    expect(screen.getByText(/Menuen kunne ikke indlæses/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prøv igen" })).toBeInTheDocument();
  });

  it("shows the English message when the locale is en", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    useLocaleStore.getState().setLocale("en");
    render(<MenuError error={new Error("boom")} reset={() => {}} />);

    expect(screen.getByText(/couldn't load/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("calls reset() when the retry button is tapped", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reset = vi.fn();
    const user = userEvent.setup();
    render(<MenuError error={new Error("boom")} reset={reset} />);

    await user.click(screen.getByRole("button", { name: "Prøv igen" }));

    expect(reset).toHaveBeenCalledTimes(1);
  });
});
