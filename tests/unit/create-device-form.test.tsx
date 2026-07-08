import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateDeviceForm } from "@/app/admin/(protected)/enheder/create-device-form";

// The create form calls the createDeviceAction Server Action via
// useActionState; mock the action so the component's rendering of the
// returned one-time code (and error) is what's under test.
const createDeviceAction = vi.fn();
vi.mock("@/app/admin/(protected)/enheder/actions", () => ({
  createDeviceAction: (...args: unknown[]) => createDeviceAction(...args),
}));

describe("CreateDeviceForm", () => {
  beforeEach(() => {
    createDeviceAction.mockReset();
  });

  it("renders name + kind fields and a submit button", () => {
    render(<CreateDeviceForm />);
    expect(screen.getByLabelText(/navn/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/type/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /opret enhed/i })).toBeInTheDocument();
  });

  it("shows the one-time pairing code returned by the action", async () => {
    createDeviceAction.mockResolvedValue({ error: null, code: "428913", deviceName: "Kiosk 1" });
    const user = userEvent.setup();

    render(<CreateDeviceForm />);
    await user.type(screen.getByLabelText(/navn/i), "Kiosk 1");
    await user.click(screen.getByRole("button", { name: /opret enhed/i }));

    await waitFor(() => expect(screen.getByTestId("pairing-code-display")).toBeInTheDocument());
    expect(screen.getByTestId("pairing-code-display")).toHaveTextContent("428913");
    expect(screen.getByTestId("pairing-code-display")).toHaveTextContent("Kiosk 1");
  });

  it("shows a Danish validation error and no code when the action fails", async () => {
    createDeviceAction.mockResolvedValue({ error: "Angiv et navn til enheden.", code: null, deviceName: null });
    const user = userEvent.setup();

    render(<CreateDeviceForm />);
    // Fill the required name field so the form actually submits (the error
    // here stands in for a server-side rejection).
    await user.type(screen.getByLabelText(/navn/i), "Kiosk 1");
    await user.click(screen.getByRole("button", { name: /opret enhed/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/angiv et navn/i);
    expect(screen.queryByTestId("pairing-code-display")).not.toBeInTheDocument();
  });
});
