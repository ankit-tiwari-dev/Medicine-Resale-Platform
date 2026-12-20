import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const getHealthStatus = vi.hoisted(() => vi.fn());
const browseMedicines = vi.hoisted(() => vi.fn());
vi.mock("../../api/systemApi", () => ({ getHealthStatus }));
vi.mock("../../api/medicineApi", () => ({ browseMedicines }));

import LandingPage from "./LandingPage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>
  );

describe("LandingPage featured medicines", () => {
  it("still loads featured medicines when the health check fails", async () => {
    // e.g. /health returns 503 because the database ping failed
    getHealthStatus.mockRejectedValue({ response: { status: 503 } });
    browseMedicines.mockResolvedValue({ data: { data: [] } });

    renderPage();

    expect(await screen.findByText("No verified listings yet")).toBeTruthy();
    expect(screen.queryByText("Listings couldn't load")).toBeNull();
  });

  it("shows the featured-medicines error when the medicines request fails", async () => {
    getHealthStatus.mockResolvedValue({ data: { status: "ok" } });
    browseMedicines.mockRejectedValue({ response: { status: 500 } });

    renderPage();

    expect(await screen.findByText("Listings couldn't load")).toBeTruthy();
    expect(screen.getByText("Unable to fetch featured medicines at the moment.")).toBeTruthy();
  });
});