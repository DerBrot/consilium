export interface Point {
  x: number;
  y: number;
}

/** Parses the cubic bezier path React Flow draws: "M sx,sy C c1x,c1y c2x,c2y tx,ty". */
export function parseCubic(path: string): [Point, Point, Point, Point] | null {
  const n = path.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi)?.map(Number);
  if (!n || n.length < 8) return null;
  return [
    { x: n[0]!, y: n[1]! },
    { x: n[2]!, y: n[3]! },
    { x: n[4]!, y: n[5]! },
    { x: n[6]!, y: n[7]! },
  ];
}

/** Point and direction (in degrees) of a cubic bezier at parameter t. */
export function pointOnCubic(
  [p0, p1, p2, p3]: [Point, Point, Point, Point],
  t: number,
): { point: Point; angle: number } {
  const u = 1 - t;
  const point = {
    x: u ** 3 * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t ** 3 * p3.x,
    y: u ** 3 * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t ** 3 * p3.y,
  };
  const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
  const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
  const angle = dx === 0 && dy === 0 ? 0 : (Math.atan2(dy, dx) * 180) / Math.PI;
  return { point, angle };
}
