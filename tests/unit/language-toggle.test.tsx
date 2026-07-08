import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocaleStore } from "@/lib/locale-store";
import { LanguageToggle } from "@/app/kiosk/[slug]/language-toggle";

describe("LanguageToggle", () => {
  afterEach(() => {
    useLocaleStore.getState().resetLocale();
  });

  it("defaults to Danish pressed, English not pressed", () => {
    render(<LanguageToggle />);

    expect(screen.getByRole("button", { name: /Dansk/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /English/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("switches the shared locale store to en when English is tapped", async () => {
    const user = userEvent.setup();
    render(<LanguageToggle />);

    await user.click(screen.getByRole("button", { name: /English/ }));

    expect(useLocaleStore.getState().locale).toBe("en");
    expect(screen.getByRole("button", { name: /English/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Dansk/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("switches back to da when Dansk is tapped again", async () => {
    useLocaleStore.getState().setLocale("en");
    const user = userEvent.setup();
    render(<LanguageToggle />);

    await user.click(screen.getByRole("button", { name: /Dansk/ }));

    expect(useLocaleStore.getState().locale).toBe("da");
  });
});
