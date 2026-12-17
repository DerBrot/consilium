import { describe, expect, it } from "vitest";
import { backupFileName } from "./backup.js";

describe("backupFileName", () => {
  it("includes the date", () => {
    expect(backupFileName(new Date("2026-12-17T10:00:00Z"))).toBe(
      "consilium-board-2026-12-17.json",
    );
  });
});
