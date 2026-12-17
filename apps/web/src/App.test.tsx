import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "./App.js";

vi.mock("./whiteboard/Whiteboard.js", () => ({
  default: () => <p>Whiteboard canvas</p>,
}));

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
});
