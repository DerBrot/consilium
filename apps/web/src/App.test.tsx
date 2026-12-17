import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "./App.js";

vi.mock("./whiteboard/Whiteboard.js", () => ({
  default: () => <p>Whiteboard canvas</p>,
}));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("App shell", () => {
  it("shows planning by default and switches to the whiteboard", async () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Planning" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Whiteboard" }));
    expect(await screen.findByText("Whiteboard canvas")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Whiteboard" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("collapses and expands the sidebar and remembers the choice", () => {
    render(<App />);
    expect(screen.getByText("Consilium")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.queryByText("Consilium")).toBeNull();
    expect(screen.getByRole("button", { name: "Planning" })).toBeTruthy();
    expect(localStorage.getItem("consilium:sidebar-collapsed")).toBe("1");

    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(screen.getByText("Consilium")).toBeTruthy();
  });
});
