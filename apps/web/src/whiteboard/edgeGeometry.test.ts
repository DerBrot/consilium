import { describe, expect, it } from "vitest";
import { getBezierPath, Position } from "@xyflow/react";
import { parseCubic, pointOnCubic } from "./edgeGeometry.js";

describe("edge geometry", () => {
  it("finds the middle of a React Flow bezier and its direction", () => {
    const [path, labelX, labelY] = getBezierPath({
      sourceX: 0,
      sourceY: 0,
      sourcePosition: Position.Right,
      targetX: 200,
      targetY: 100,
      targetPosition: Position.Left,
    });
    const cubic = parseCubic(path);
    expect(cubic).not.toBeNull();
    const { point, angle } = pointOnCubic(cubic!, 0.5);
    expect(point.x).toBeCloseTo(labelX, 5);
    expect(point.y).toBeCloseTo(labelY, 5);
    expect(angle).toBeGreaterThan(0);
    expect(angle).toBeLessThan(90);
  });

  it("points straight right on a horizontal edge", () => {
    const { angle } = pointOnCubic(
      [
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 150, y: 0 },
        { x: 200, y: 0 },
      ],
      0.5,
    );
    expect(angle).toBe(0);
  });
});
