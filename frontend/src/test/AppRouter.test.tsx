import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AppRouter } from "@/app/router/AppRouter";

describe("AppRouter", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("renders the dashboard at the root route", () => {
    render(<AppRouter />);

    expect(screen.getByRole("heading", { name: /Turn customer data into/i })).toBeTruthy();
  });

  it("resolves a product dropdown item to its page", () => {
    render(<AppRouter />);

    fireEvent.click(screen.getByRole("menuitem", { name: "Overview" }));

    expect(
      screen.getByRole("heading", { name: "Customer intelligence dashboard" })
    ).toBeTruthy();
  });

  it("redirects the Data Import entry to the imports page", () => {
    render(<AppRouter />);

    fireEvent.click(screen.getByRole("menuitem", { name: "Data import" }));

    expect(screen.getByRole("heading", { name: "Imports" })).toBeTruthy();
  });

  it.each([
    ["Developers", "Developers"],
    ["Customers", "Customers"],
    ["Pricing", "Pricing"]
  ])("routes the %s link to its page", (link, heading) => {
    render(<AppRouter />);

    fireEvent.click(screen.getByRole("link", { name: link }));

    expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
  });
});
