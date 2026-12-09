import { Command, Item, PathCommand, Vector2 } from "@owlbear-rodeo/sdk";

export interface Segment2D {
  a: Vector2;
  b: Vector2;
}

export interface WallMetadata {
  type: "wall" | "door";
  open?: boolean;
}

export function pointToSegmentDistance(p: Vector2, a: Vector2, b: Vector2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}

/**
 * Transform a local point of an OBR Curve item into world coordinates
 */
function transformPoint(local: Vector2, item: Item): Vector2 {
  const sx = item.scale?.x ?? 1;
  const sy = item.scale?.y ?? 1;
  const rad = ((item.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const x = local.x * sx;
  const y = local.y * sy;
  return {
    x: item.position.x + x * cos - y * sin,
    y: item.position.y + x * sin + y * cos,
  };
}

/**
 * Extract all active light-blocking segments from Walls and Closed Doors on the scene.
 */
export function extractBlockingSegments(
  items: Item[],
  wallMetaKey: string
): Segment2D[] {
  const segments: Segment2D[] = [];
  for (const item of items) {
    const meta = item.metadata?.[wallMetaKey] as WallMetadata | undefined;
    if (!meta) continue;
    if (meta.type === "door" && meta.open) continue;

    const curve = item as Item & { points?: Vector2[] };
    if (!Array.isArray(curve.points) || curve.points.length < 2) continue;

    for (let i = 0; i < curve.points.length - 1; i++) {
      const a = transformPoint(curve.points[i], item);
      const b = transformPoint(curve.points[i + 1], item);
      if (Math.hypot(b.x - a.x, b.y - a.y) > 1) {
        segments.push({ a, b });
      }
    }
  }
  return segments;
}

/**
 * Extract world endpoints of a specific wall/door Curve item
 */
export function getCurveWorldSegments(item: Item): Segment2D[] {
  const curve = item as Item & { points?: Vector2[] };
  if (!Array.isArray(curve.points) || curve.points.length < 2) return [];
  const res: Segment2D[] = [];
  for (let i = 0; i < curve.points.length - 1; i++) {
    res.push({
      a: transformPoint(curve.points[i], item),
      b: transformPoint(curve.points[i + 1], item),
    });
  }
  return res;
}

/**
 * Ray-segment intersection:
 * Ray: origin + t * (dx, dy), t >= 0
 * Segment: a + u * (b - a), 0 <= u <= 1
 */
function intersectRaySegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  seg: Segment2D
): number | null {
  const sx = seg.b.x - seg.a.x;
  const sy = seg.b.y - seg.a.y;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-8) return null;

  const qpx = seg.a.x - ox;
  const qpy = seg.a.y - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;

  if (t >= 0 && u >= -1e-4 && u <= 1 + 1e-4) {
    return t;
  }
  return null;
}

/**
 * Compute a 2D Visibility Polygon around `origin` with max distance `radiusPx`,
 * blocked by `segments` (walls + closed doors).
 * Returns OBR PathCommands in LOCAL coordinates relative to `origin`.
 */
export function computeVisibilityPathCommands(
  origin: Vector2,
  radiusPx: number,
  allSegments: Segment2D[]
): PathCommand[] {
  const r = Math.max(10, radiusPx);

  // Filter segments whose bounding box overlaps the light circle
  const nearby: Segment2D[] = [];
  for (const s of allSegments) {
    const minX = Math.min(s.a.x, s.b.x);
    const maxX = Math.max(s.a.x, s.b.x);
    const minY = Math.min(s.a.y, s.b.y);
    const maxY = Math.max(s.a.y, s.b.y);
    if (
      maxX < origin.x - r ||
      minX > origin.x + r ||
      maxY < origin.y - r ||
      minY > origin.y + r
    ) {
      continue;
    }
    nearby.push(s);
  }

  // Collect ray angles: 48 base angles around circle + endpoint angles ± epsilon
  const angles: number[] = [];
  const baseSteps = 48;
  for (let i = 0; i < baseSteps; i++) {
    angles.push(-Math.PI + (i * 2 * Math.PI) / baseSteps);
  }

  const eps = 0.0006;
  for (const s of nearby) {
    for (const pt of [s.a, s.b]) {
      const a = Math.atan2(pt.y - origin.y, pt.x - origin.x);
      angles.push(a - eps, a, a + eps);
    }
  }

  angles.sort((a, b) => a - b);

  const vertices: Vector2[] = [];
  for (let i = 0; i < angles.length; i++) {
    // Deduplicate near-identical angles
    if (i > 0 && Math.abs(angles[i] - angles[i - 1]) < 1e-5) continue;
    const ang = angles[i];
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);

    let closest = r;
    for (const seg of nearby) {
      const t = intersectRaySegment(origin.x, origin.y, dx, dy, seg);
      if (t !== null && t < closest) {
        closest = t;
      }
    }

    vertices.push({
      x: Math.round(dx * closest * 10) / 10,
      y: Math.round(dy * closest * 10) / 10,
    });
  }

  if (vertices.length < 3) return [];

  const commands: PathCommand[] = [[Command.MOVE, vertices[0].x, vertices[0].y]];
  for (let i = 1; i < vertices.length; i++) {
    commands.push([Command.LINE, vertices[i].x, vertices[i].y]);
  }
  commands.push([Command.CLOSE]);
  return commands;
}

/**
 * 2D Segment-Segment intersection between movement (p1 -> p2) and wall (a -> b).
 * Returns t in [0, 1] along movement segment if they intersect, else null.
 */
function intersectMovementWithSegment(
  p1: Vector2,
  p2: Vector2,
  seg: Segment2D
): number | null {
  const rx = p2.x - p1.x;
  const ry = p2.y - p1.y;
  const sx = seg.b.x - seg.a.x;
  const sy = seg.b.y - seg.a.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-8) return null;

  const qpx = seg.a.x - p1.x;
  const qpy = seg.a.y - p1.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;

  if (t >= 0 && t <= 1 && u >= -1e-4 && u <= 1 + 1e-4) {
    return t;
  }
  return null;
}

/**
 * Clamp token movement against walls and closed doors so the token stops cleanly
 * right before the wall edge (with `marginPx` buffer) instead of passing through.
 */
export function clampMovementAgainstWalls(
  prevPos: Vector2,
  nextPos: Vector2,
  segments: Segment2D[],
  marginPx = 8
): { blocked: boolean; position: Vector2 } {
  const dx = nextPos.x - prevPos.x;
  const dy = nextPos.y - prevPos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.5 || segments.length === 0) {
    return { blocked: false, position: nextPos };
  }

  let minT: number | null = null;
  for (const seg of segments) {
    const t = intersectMovementWithSegment(prevPos, nextPos, seg);
    if (t !== null && (minT === null || t < minT)) {
      minT = t;
    }
  }

  if (minT === null) {
    return { blocked: false, position: nextPos };
  }

  const hitDist = minT * dist;
  const safeDist = Math.max(0, hitDist - Math.min(marginPx, hitDist));
  const ratio = safeDist / dist;

  return {
    blocked: true,
    position: {
      x: Math.round((prevPos.x + dx * ratio) * 10) / 10,
      y: Math.round((prevPos.y + dy * ratio) * 10) / 10,
    },
  };
}
