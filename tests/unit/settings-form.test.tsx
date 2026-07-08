import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsForm } from "@/app/admin/(protected)/settings/settings-form";

const updateRestaurantSettingsAction = vi.fn();

vi.mock("@/app/admin/(protected)/settings/actions", () => ({
  updateRestaurantSettingsAction: (...args: unknown[]) => updateRestaurantSettingsAction(...args),
}));

describe("SettingsForm", () => {
  it("prefills the name and welcome text fields", () => {
    render(<SettingsForm name="Demo Burger" welcomeText="Velkommen!" />);

    expect(screen.getByLabelText(/Restaurantnavn/)).toHaveValue("Demo Burger");
    expect(screen.getByLabelText(/Velkomsttekst/)).toHaveValue("Velkommen!");
  });

  it("shows the Danish error returned by the action", async () => {
    updateRestaurantSettingsAction.mockResolvedValue({ error: "Indtast et navn." });
    const user = userEvent.setup();

    render(<SettingsForm name="Demo Burger" welcomeText="" />);
    await user.click(screen.getByRole("button", { name: "Gem indstillinger" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Indtast et navn."));
  });

  it("shows no error on success", async () => {
    updateRestaurantSettingsAction.mockResolvedValue({ error: null });
    const user = userEvent.setup();

    render(<SettingsForm name="Demo Burger" welcomeText="" />);
    await user.click(screen.getByRole("button", { name: "Gem indstillinger" }));

    await waitFor(() => expect(updateRestaurantSettingsAction).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
