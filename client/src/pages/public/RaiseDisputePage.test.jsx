import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("react-hot-toast", () => ({ default: toastMock, toast: toastMock }));

const raiseDispute = vi.hoisted(() => vi.fn());
vi.mock("../../api/disputeApi", () => ({ raiseDispute }));

import RaiseDisputePage from "./RaiseDisputePage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("RaiseDisputePage", () => {
  it("shows a success message and the done screen after a dispute is submitted", async () => {
    raiseDispute.mockResolvedValue({ data: { success: true } });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/disputes/raise?orderId=ORDER123"]}>
        <RaiseDisputePage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/Classification of Concern/i), "Damaged packaging");
    await user.type(screen.getByLabelText(/Detailed Deposition/i), "Box arrived torn.");
    await user.click(screen.getByRole("button", { name: /Proceed to Evidence Collection/i }));
    await user.click(screen.getByRole("button", { name: /Finalize Incident Report/i }));

    await waitFor(() => expect(raiseDispute).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(toastMock.success).toHaveBeenCalledWith("Incident report initialized successfully.")
    );
    expect(await screen.findByText("Report Initialized")).toBeTruthy();
  });
});
