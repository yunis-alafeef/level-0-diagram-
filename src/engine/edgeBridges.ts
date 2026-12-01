import type { Point, SegmentPrimitive } from '../types/dfd';

interface IndexedSegment {
  edgeIndex: number;
  segIndex: number;
  p1: Point;
  p2: Point;
  isHorizontal: boolean;
  isVertical: boolean;
  length: number;
}

interface CrossingHit {
  t: number; // parametric position on jumping segment (0..1)
  point: Point;
  otherEdgeIndex: number;
  angleRad: number;
}

const EPS = 1e-4;
const ENDPOINT_CLEARANCE = 11;

function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Exact 2D segment intersection test excluding shared endpoints and collinear overlap.
 */
function intersectSegments(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point
): { point: Point; ta: number; tb: number } | null {
  const dax = a2.x - a1.x;
  const day = a2.y - a1.y;
  const dbx = b2.x - b1.x;
  const dby = b2.y - b1.y;

  const denom = dax * dby - day * dbx;
  if (Math.abs(denom) < EPS) {
    return null; // Parallel or collinear
  }

  const dx = b1.x - a1.x;
  const dy = b1.y - a1.y;

  const ta = (dx * dby - dy * dbx) / denom;
  const tb = (dx * day - dy * dax) / denom;

  if (ta <= 0.005 || ta >= 0.995 || tb <= 0.005 || tb >= 0.995) {
    return null;
  }

  const point = {
    x: a1.x + ta * dax,
    y: a1.y + ta * day,
  };

  // Ensure intersection is not right on top of a vertex / port endpoint
  if (
    dist(point, a1) < ENDPOINT_CLEARANCE ||
    dist(point, a2) < ENDPOINT_CLEARANCE ||
    dist(point, b1) < ENDPOINT_CLEARANCE ||
    dist(point, b2) < ENDPOINT_CLEARANCE
  ) {
    return null;
  }

  return { point, ta, tb };
}

/**
 * Determines which segment jumps over the other at an intersection.
 * Rule:
 * - Horizontal segment always bridges over Vertical segment (consistent architectural convention).
 * - If one is horizontal/vertical and the other oblique, horizontal bridges first, else deterministic index rule.
 * - Never allows both edges to bridge at the same intersection.
 */
function shouldFirstJump(s1: IndexedSegment, s2: IndexedSegment): boolean {
  if (s1.isHorizontal && !s2.isHorizontal) return true;
  if (!s1.isHorizontal && s2.isHorizontal) return false;
  if (s1.isVertical && !s2.isVertical) return false;
  if (!s1.isVertical && s2.isVertical) return true;
  return s1.edgeIndex > s2.edgeIndex;
}

/**
 * Computes consistent normal vector (dx_perp, dy_perp) so bridge arch points
 * cleanly upward (for horizontal/diagonal) or leftward (for vertical).
 */
function getBridgeNormal(ux: number, uy: number): Point {
  // Normal candidate 1: (uy, -ux), candidate 2: (-uy, ux)
  const n1 = { x: uy, y: -ux };
  const n2 = { x: -uy, y: ux };

  // Prefer upward arch (negative Y in SVG screen coords)
  if (Math.abs(n1.y - n2.y) > 0.15) {
    return n1.y < n2.y ? n1 : n2;
  }
  // If purely vertical segment (uy ~= +-1, ny ~= 0), prefer leftward arch (-X)
  return n1.x < n2.x ? n1 : n2;
}

/**
 * Applies professional architectural Edge Bridges (crossover arcs) across all polylines.
 */
export function computeEdgeBridges(
  polylines: Point[][],
  bridgeRadius: number,
  enabled: boolean
): { segmentsPerEdge: SegmentPrimitive[][]; bridgeCounts: number[]; totalCrossings: number } {
  const segmentsPerEdge: SegmentPrimitive[][] = polylines.map((pts) => {
    const out: SegmentPrimitive[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      out.push({
        kind: 'line',
        x1: pts[i].x,
        y1: pts[i].y,
        x2: pts[i + 1].x,
        y2: pts[i + 1].y,
      });
    }
    return out;
  });

  if (!enabled || bridgeRadius <= 1) {
    return {
      segmentsPerEdge,
      bridgeCounts: polylines.map(() => 0),
      totalCrossings: 0,
    };
  }

  // Index all non-trivial segments across all edges
  const allSegments: IndexedSegment[] = [];
  polylines.forEach((pts, edgeIndex) => {
    for (let segIndex = 0; segIndex < pts.length - 1; segIndex++) {
      const p1 = pts[segIndex];
      const p2 = pts[segIndex + 1];
      const len = dist(p1, p2);
      if (len < 6) continue;
      allSegments.push({
        edgeIndex,
        segIndex,
        p1,
        p2,
        isHorizontal: Math.abs(p2.y - p1.y) < 1.0 && Math.abs(p2.x - p1.x) >= 4,
        isVertical: Math.abs(p2.x - p1.x) < 1.0 && Math.abs(p2.y - p1.y) >= 4,
        length: len,
      });
    }
  });

  // Collect crossings per segment key `${edgeIndex}:${segIndex}`
  const crossingsBySeg = new Map<string, CrossingHit[]>();
  let totalCrossings = 0;

  for (let i = 0; i < allSegments.length; i++) {
    const s1 = allSegments[i];
    for (let j = i + 1; j < allSegments.length; j++) {
      const s2 = allSegments[j];
      if (s1.edgeIndex === s2.edgeIndex) continue;

      const hit = intersectSegments(s1.p1, s1.p2, s2.p1, s2.p2);
      if (!hit) continue;

      totalCrossings++;
      const s1Jumps = shouldFirstJump(s1, s2);
      const jumper = s1Jumps ? s1 : s2;
      const t = s1Jumps ? hit.ta : hit.tb;
      const otherEdgeIndex = s1Jumps ? s2.edgeIndex : s1.edgeIndex;
      const key = `${jumper.edgeIndex}:${jumper.segIndex}`;

      const list = crossingsBySeg.get(key) ?? [];
      list.push({
        t,
        point: hit.point,
        otherEdgeIndex,
        angleRad: Math.atan2(jumper.p2.y - jumper.p1.y, jumper.p2.x - jumper.p1.x),
      });
      crossingsBySeg.set(key, list);
    }
  }

  const bridgeCounts = polylines.map(() => 0);

  // Rebuild segments with smooth cubic Bezier dome bridges (matching reference image 2)
  polylines.forEach((pts, edgeIndex) => {
    const rebuilt: SegmentPrimitive[] = [];
    for (let segIndex = 0; segIndex < pts.length - 1; segIndex++) {
      const p1 = pts[segIndex];
      const p2 = pts[segIndex + 1];
      const segLen = dist(p1, p2);
      const key = `${edgeIndex}:${segIndex}`;
      const hits = crossingsBySeg.get(key);

      if (!hits || hits.length === 0 || segLen < 12) {
        rebuilt.push({ kind: 'line', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
        continue;
      }

      hits.sort((a, b) => a.t - b.t);

      // Deduplicate/cluster crossings that are extremely close (< 3px)
      const deduped: CrossingHit[] = [];
      hits.forEach((h) => {
        const prev = deduped[deduped.length - 1];
        if (!prev || dist(prev.point, h.point) > 3) {
          deduped.push(h);
        }
      });

      const ux = (p2.x - p1.x) / segLen;
      const uy = (p2.y - p1.y) / segLen;
      const normal = getBridgeNormal(ux, uy);

      let cursorDist = 0;
      let cursorPt: Point = { ...p1 };

      deduped.forEach((h, idx) => {
        const centerDist = h.t * segLen;
        const prevDist = idx === 0 ? 0 : deduped[idx - 1].t * segLen;
        const nextDist = idx === deduped.length - 1 ? segLen : deduped[idx + 1].t * segLen;

        const maxLeft = idx === 0 ? centerDist - 2 : (centerDist - prevDist) * 0.46;
        const maxRight = idx === deduped.length - 1 ? segLen - centerDist - 2 : (nextDist - centerDist) * 0.46;
        const r = Math.max(2.6, Math.min(bridgeRadius, maxLeft, maxRight));

        const startDist = Math.max(cursorDist, centerDist - r);
        const endDist = Math.min(segLen, centerDist + r);
        const actualR = (endDist - startDist) / 2;

        if (actualR < 2.2) return;

        const bridgeStart: Point = {
          x: p1.x + ux * startDist,
          y: p1.y + uy * startDist,
        };
        const bridgeEnd: Point = {
          x: p1.x + ux * endDist,
          y: p1.y + uy * endDist,
        };

        if (dist(cursorPt, bridgeStart) > 0.5) {
          rebuilt.push({
            kind: 'line',
            x1: cursorPt.x,
            y1: cursorPt.y,
            x2: bridgeStart.x,
            y2: bridgeStart.y,
          });
        }

        // Smooth architectural U-arch matching Image 2 (steep clean shoulders + rounded dome)
        const archHeight = actualR * 1.45;
        const shoulderInset = actualR * 0.14;
        const cx1 = bridgeStart.x + ux * shoulderInset + normal.x * archHeight;
        const cy1 = bridgeStart.y + uy * shoulderInset + normal.y * archHeight;
        const cx2 = bridgeEnd.x - ux * shoulderInset + normal.x * archHeight;
        const cy2 = bridgeEnd.y - uy * shoulderInset + normal.y * archHeight;

        const apex: Point = {
          x: (bridgeStart.x + bridgeEnd.x) / 2 + normal.x * (archHeight * 0.75),
          y: (bridgeStart.y + bridgeEnd.y) / 2 + normal.y * (archHeight * 0.75),
        };

        rebuilt.push({
          kind: 'bridge',
          x1: bridgeStart.x,
          y1: bridgeStart.y,
          cx1,
          cy1,
          cx2,
          cy2,
          x2: bridgeEnd.x,
          y2: bridgeEnd.y,
          apex,
          crossedPoint: h.point,
        });

        bridgeCounts[edgeIndex]++;
        cursorDist = endDist;
        cursorPt = bridgeEnd;
      });

      if (dist(cursorPt, p2) > 0.5) {
        rebuilt.push({
          kind: 'line',
          x1: cursorPt.x,
          y1: cursorPt.y,
          x2: p2.x,
          y2: p2.y,
        });
      }
    }
    segmentsPerEdge[edgeIndex] = rebuilt;
  });

  return { segmentsPerEdge, bridgeCounts, totalCrossings };
}
