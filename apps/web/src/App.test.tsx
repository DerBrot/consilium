import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { App } from "./App.js";

afterEach(cleanup);

describe("App shell", () => {
  it("shows planning by default and switches to the whiteboard", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Planning" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Whiteboard" }));
    expect(screen.getByRole("heading", { name: "Whiteboard" })).toBeTruthy();
  });
});
