import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider, useTheme } from "./theme.js";

function Probe() {
  const { theme, setPreference } = useTheme();
  return (
    <>
      <span data-testid="theme">{theme}</span>
      <button onClick={() => setPreference("dark")}>dark</button>
      <button onClick={() => setPreference("light")}>light</button>
    </>
  );
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("theme", () => {
  it("defaults to light, switches to dark and remembers it", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("theme").textContent).toBe("light");
    fireEvent.click(screen.getByText("dark"));
    expect(screen.getByTestId("theme").textContent).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("consilium:theme")).toBe("dark");
  });
});
