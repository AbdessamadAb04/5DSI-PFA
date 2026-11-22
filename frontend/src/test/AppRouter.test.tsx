import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AppRouter } from "@/app/router/AppRouter";

describe("AppRouter", () => {
  it("renders the dashboard at the root route", () => {
    render(<AppRouter />);

    expect(screen.getByRole("heading", { name: "Turn customer data into your next best decision." })).toBeTruthy();
  });
});
