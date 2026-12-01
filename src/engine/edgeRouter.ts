import type { DfdDiagram, DfdFlow, DfdNode, Point, PortSide, RoutedEdge } from '../types/dfd';
import { computeEdgeBridges } from './edgeBridges';
import { getCanvasMetrics } from './verticalLayout';

interface PortAttachment {
  flowId: string;
  nodeId: string;
  side: PortSide;
  otherCenter: Point;
  isSource: boolean;
}

interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function wrapLabelLines(text: string, maxChars = 24): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length > 0 ? lines : [text];
}

function estimateLabelBox(label: string, center: Point, fontSizePt: number): Rect {
  const lines = wrapLabelLines(label, 24);
  const maxLen = Math.max(...lines.map((l) => l.length), 6);
  const charW = Math.max(4.6, fontSizePt * 0.56);
  const lineH = Math.max(11, fontSizePt * 1.25);
  const w = maxLen * charW + 10;
  const h = lines.length * lineH + 6;
  return {
    x1: center.x - w / 2,
    y1: center.y - h / 2,
    x2: center.x + w / 2,
    y2: center.y + h / 2,
  };
}

function rectsOverlap(a: Rect, b: Rect, pad = 4): boolean {
  return !(a.x2 + pad <= b.x1 || b.x2 + pad <= a.x1 || a.y2 + pad <= b.y1 || b.y2 + pad <= a.y1);
}

function getCenter(n: DfdNode): Point {
  return { x: n.x + n.width / 2, y: n.y + n.height / 2 };
}

function choosePortSides(
  source: DfdNode,
  target: DfdNode,
  flow: DfdFlow
): { sSide: PortSide; tSide: PortSide } {
  if (flow.sourceSide && flow.targetSide) {
    return { sSide: flow.sourceSide, tSide: flow.targetSide };
  }

  const sc = getCenter(source);
  const tc = getCenter(target);
  const dx = tc.x - sc.x;
  const dy = tc.y - sc.y;

  // Top entity <-> Process 1.0 or upper processes
  if (source.zoneHint === 'top' || target.zoneHint === 'top') {
    if (Math.abs(dx) < 140) {
      return dy >= 0 ? { sSide: 'bottom', tSide: 'top' } : { sSide: 'top', tSide: 'bottom' };
    }
  }

  // Bottom entity <-> Process 7.0 or higher processes
  if (source.zoneHint === 'bottom' || target.zoneHint === 'bottom') {
    if (Math.abs(dx) < 140 && Math.abs(dy) < 250) {
      return dy >= 0 ? { sSide: 'bottom', tSide: 'top' } : { sSide: 'top', tSide: 'bottom' };
    }
    if (source.zoneHint === 'bottom') {
      return tc.x >= sc.x ? { sSide: 'right', tSide: 'right' } : { sSide: 'left', tSide: 'left' };
    }
    if (target.zoneHint === 'bottom') {
      return sc.x >= tc.x ? { sSide: 'right', tSide: 'right' } : { sSide: 'left', tSide: 'left' };
    }
  }

  // Same row horizontal neighbors (DataStore <-> Process)
  if (Math.abs(dy) < 60 && Math.abs(dx) > 30) {
    return dx >= 0 ? { sSide: 'right', tSide: 'left' } : { sSide: 'left', tSide: 'right' };
  }

  // Outer-left / outer-right entity to central process
  if (source.zoneHint === 'outer-left') return { sSide: 'right', tSide: 'left' };
  if (target.zoneHint === 'outer-left') return { sSide: 'left', tSide: 'right' };
  if (source.zoneHint === 'outer-right') return { sSide: 'left', tSide: 'right' };
  if (target.zoneHint === 'outer-right') return { sSide: 'right', tSide: 'left' };

  // Cross-row DataStore -> Process (reference reads)
  if (source.kind === 'datastore' && target.kind === 'process') {
    return sc.x < tc.x ? { sSide: 'bottom', tSide: 'left' } : { sSide: 'bottom', tSide: 'right' };
  }
  if (source.kind === 'process' && target.kind === 'datastore') {
    return sc.x < tc.x ? { sSide: 'right', tSide: 'left' } : { sSide: 'left', tSide: 'right' };
  }

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { sSide: 'right', tSide: 'left' } : { sSide: 'left', tSide: 'right' };
  }
  return dy >= 0 ? { sSide: 'bottom', tSide: 'top' } : { sSide: 'top', tSide: 'bottom' };
}

function getPortPoint(node: DfdNode, side: PortSide, fraction: number): Point {
  const f = Math.max(0.16, Math.min(0.84, fraction));
  switch (side) {
    case 'top':
      return { x: node.x + node.width * f, y: node.y };
    case 'bottom':
      return { x: node.x + node.width * f, y: node.y + node.height };
    case 'left':
      return { x: node.x, y: node.y + node.height * f };
    case 'right':
      return { x: node.x + node.width, y: node.y + node.height * f };
  }
}

function rectIntersectsSegment(
  rect: { x: number; y: number; w: number; h: number },
  p1: Point,
  p2: Point,
  pad = 8
): boolean {
  const rx1 = rect.x - pad;
  const ry1 = rect.y - pad;
  const rx2 = rect.x + rect.w + pad;
  const ry2 = rect.y + rect.h + pad;

  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  if (maxX <= rx1 || minX >= rx2 || maxY <= ry1 || minY >= ry2) return false;
  if (Math.abs(p1.x - p2.x) < 0.5) {
    return p1.x > rx1 && p1.x < rx2 && !(maxY <= ry1 || minY >= ry2);
  }
  if (Math.abs(p1.y - p2.y) < 0.5) {
    return p1.y > ry1 && p1.y < ry2 && !(maxX <= rx1 || minX >= rx2);
  }
  return true;
}

function pathHitsAnyObstacle(pts: Point[], obstacles: DfdNode[]): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    for (const obs of obstacles) {
      if (rectIntersectsSegment({ x: obs.x, y: obs.y, w: obs.width, h: obs.height }, pts[i], pts[i + 1], 8)) {
        return true;
      }
    }
  }
  return false;
}

function pathLength(pts: Point[]): number {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
  }
  return total;
}

function simplifyOrthogonal(pts: Point[]): Point[] {
  if (pts.length <= 2) return pts;
  const dedup: Point[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = dedup[dedup.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) > 1.2) {
      dedup.push(pts[i]);
    }
  }
  if (dedup.length <= 2) return dedup;
  const clean: Point[] = [dedup[0]];
  for (let i = 1; i < dedup.length - 1; i++) {
    const a = clean[clean.length - 1];
    const b = dedup[i];
    const c = dedup[i + 1];
    const colH = Math.abs(a.y - b.y) < 0.8 && Math.abs(b.y - c.y) < 0.8;
    const colV = Math.abs(a.x - b.x) < 0.8 && Math.abs(b.x - c.x) < 0.8;
    if (!colH && !colV) {
      clean.push(b);
    }
  }
  clean.push(dedup[dedup.length - 1]);
  return clean;
}

function buildOrthogonalCandidate(
  pStart: Point,
  pEnd: Point,
  sSide: PortSide,
  tSide: PortSide,
  source: DfdNode,
  target: DfdNode,
  allNodes: DfdNode[],
  trackOffset: number,
  diagramWidth: number,
  margin: number
): Point[] {
  const obstacles = allNodes.filter((n) => n.id !== source.id && n.id !== target.id);

  // Derive exact corridor coordinates directly from actual placed node bounds
  const procs = allNodes.filter((n) => n.kind === 'process').sort((a, b) => a.y - b.y);
  const leftStores = allNodes.filter((n) => n.kind === 'datastore' && n.x < diagramWidth / 2);
  const rightStores = allNodes.filter((n) => n.kind === 'datastore' && n.x > diagramWidth / 2);
  const leftEnts = allNodes.filter((n) => n.kind === 'entity' && n.zoneHint === 'outer-left');
  const rightEnts = allNodes.filter((n) => n.kind === 'entity' && n.zoneHint === 'outer-right');

  const leftProcEdge = procs[0]?.x ?? diagramWidth / 2 - 110;
  const rightProcEdge = (procs[0]?.x ?? diagramWidth / 2 - 110) + (procs[0]?.width ?? 220);

  const leftStoreRightEdge = leftStores.length ? Math.max(...leftStores.map((s) => s.x + s.width)) : leftProcEdge - 158;
  const leftStoreLeftEdge = leftStores.length ? Math.min(...leftStores.map((s) => s.x)) : margin + 200;
  const rightStoreLeftEdge = rightStores.length ? Math.min(...rightStores.map((s) => s.x)) : rightProcEdge + 158;
  const rightStoreRightEdge = rightStores.length ? Math.max(...rightStores.map((s) => s.x + s.width)) : diagramWidth - margin - 200;

  const leftEntRightEdge = leftEnts.length ? Math.max(...leftEnts.map((e) => e.x + e.width)) : margin + 146;
  const rightEntLeftEdge = rightEnts.length ? Math.min(...rightEnts.map((e) => e.x)) : diagramWidth - margin - 146;

  const clamp = (v: number, lo: number, hi: number) => (lo <= hi ? Math.max(lo, Math.min(hi, v)) : (lo + hi) / 2);

  const innerLeftCorridorX = clamp(leftProcEdge - 28 + trackOffset * 0.45, leftStoreRightEdge + 12, leftProcEdge - 12);
  const innerRightCorridorX = clamp(rightProcEdge + 28 + trackOffset * 0.45, rightProcEdge + 12, rightStoreLeftEdge - 12);
  const outerLeftCorridorX = clamp((leftEntRightEdge + leftStoreLeftEdge) / 2 + trackOffset * 0.6, leftEntRightEdge + 12, leftStoreLeftEdge - 12);
  const outerRightCorridorX = clamp((rightStoreRightEdge + rightEntLeftEdge) / 2 + trackOffset * 0.6, rightStoreRightEdge + 12, rightEntLeftEdge - 12);
  const farLeftX = margin + 6;
  const farRightX = diagramWidth - margin - 6;

  const rowGutters: number[] = [];
  for (let i = 0; i < procs.length - 1; i++) {
    rowGutters.push((procs[i].y + procs[i].height + procs[i + 1].y) / 2);
  }
  if (procs.length > 0) {
    rowGutters.push(procs[0].y - 26);
    rowGutters.push(procs[procs.length - 1].y + procs[procs.length - 1].height + 26);
  }

  const stub = 18;
  const outVec =
    sSide === 'left'
      ? { x: -1, y: 0 }
      : sSide === 'right'
        ? { x: 1, y: 0 }
        : sSide === 'top'
          ? { x: 0, y: -1 }
          : { x: 0, y: 1 };
  const inVec =
    tSide === 'left'
      ? { x: -1, y: 0 }
      : tSide === 'right'
        ? { x: 1, y: 0 }
        : tSide === 'top'
          ? { x: 0, y: -1 }
          : { x: 0, y: 1 };

  const s1: Point = { x: pStart.x + outVec.x * stub, y: pStart.y + outVec.y * stub };
  const e1: Point = { x: pEnd.x + inVec.x * stub, y: pEnd.y + inVec.y * stub };

  const candidates: Point[][] = [];

  // Direct horizontal alignment for same-row DataStore <-> Process
  if ((sSide === 'left' && tSide === 'right') || (sSide === 'right' && tSide === 'left')) {
    if (Math.abs(pStart.y - pEnd.y) < 22) {
      const yAvg = Math.round((pStart.y + pEnd.y) / 2);
      candidates.push([
        { x: pStart.x, y: yAvg },
        { x: pEnd.x, y: yAvg },
      ]);
    }
    const midX = (s1.x + e1.x) / 2 + trackOffset;
    candidates.push([pStart, { x: midX, y: pStart.y }, { x: midX, y: pEnd.y }, pEnd]);
  }

  // Direct vertical alignment (Top/Bottom Entities <-> 1.0 / 7.0)
  if ((sSide === 'top' && tSide === 'bottom') || (sSide === 'bottom' && tSide === 'top')) {
    if (Math.abs(pStart.x - pEnd.x) < 22) {
      const xAvg = Math.round((pStart.x + pEnd.x) / 2);
      candidates.push([
        { x: xAvg, y: pStart.y },
        { x: xAvg, y: pEnd.y },
      ]);
    }
    const midY = (s1.y + e1.y) / 2 + trackOffset * 0.5;
    candidates.push([pStart, { x: pStart.x, y: midY }, { x: pEnd.x, y: midY }, pEnd]);
  }

  if ((sSide === 'bottom' || sSide === 'top') && (tSide === 'left' || tSide === 'right')) {
    candidates.push([pStart, { x: pStart.x, y: pEnd.y }, pEnd]);
  }
  if ((sSide === 'left' || sSide === 'right') && (tSide === 'top' || tSide === 'bottom')) {
    candidates.push([pStart, { x: pEnd.x, y: pStart.y }, pEnd]);
  }

  // Corridor Z-routes
  const vCorridors = [
    innerLeftCorridorX,
    innerRightCorridorX,
    outerLeftCorridorX,
    outerRightCorridorX,
    farLeftX + Math.abs(trackOffset) * 0.45,
    farRightX - Math.abs(trackOffset) * 0.45,
  ];
  vCorridors.forEach((cx) => {
    candidates.push([pStart, s1, { x: cx, y: s1.y }, { x: cx, y: e1.y }, e1, pEnd]);
  });

  // Two-corridor + row-gutter detours (supports both outer-entity->process and process->outer-entity around datastores)
  const startCorridors =
    source.zoneHint === 'outer-right'
      ? [outerRightCorridorX, farRightX - Math.abs(trackOffset) * 0.45]
      : source.zoneHint === 'outer-left'
        ? [outerLeftCorridorX, farLeftX + Math.abs(trackOffset) * 0.45]
        : target.zoneHint === 'outer-right' || pEnd.x > diagramWidth / 2
          ? [innerRightCorridorX, outerRightCorridorX]
          : [innerLeftCorridorX, outerLeftCorridorX];

  const endCorridors =
    target.zoneHint === 'outer-right'
      ? [outerRightCorridorX, farRightX - Math.abs(trackOffset) * 0.45]
      : target.zoneHint === 'outer-left'
        ? [outerLeftCorridorX, farLeftX + Math.abs(trackOffset) * 0.45]
        : source.zoneHint === 'outer-right' || pStart.x > diagramWidth / 2
          ? [innerRightCorridorX, outerRightCorridorX]
          : [innerLeftCorridorX, outerLeftCorridorX];

  const sortedGutters = [...rowGutters].sort(
    (a, b) => Math.abs(a - (source.kind === 'process' ? pStart.y : pEnd.y)) - Math.abs(b - (source.kind === 'process' ? pStart.y : pEnd.y))
  );
  const bestGutters = sortedGutters.slice(0, 5);

  startCorridors.forEach((cx1) => {
    endCorridors.forEach((cx2) => {
      bestGutters.forEach((gy, gi) => {
        const gyOffset = gy + ((gi % 3) - 1) * 7 + trackOffset * 0.45;
        candidates.push([
          pStart,
          s1,
          { x: cx1, y: s1.y },
          { x: cx1, y: gyOffset },
          { x: cx2, y: gyOffset },
          { x: cx2, y: e1.y },
          e1,
          pEnd,
        ]);
      });
    });
  });

  const isLongEntityFlow =
    (source.kind === 'entity' || target.kind === 'entity') && Math.abs(pStart.y - pEnd.y) > 120;

  let bestPath: Point[] | null = null;
  let bestScore = Infinity;

  for (const raw of candidates) {
    const simp = simplifyOrthogonal(raw);
    if (pathHitsAnyObstacle(simp, obstacles)) continue;

    let corridorPenalty = 0;
    if (isLongEntityFlow) {
      for (let i = 0; i < simp.length - 1; i++) {
        const a = simp[i];
        const b = simp[i + 1];
        if (Math.abs(a.x - b.x) < 1.5) {
          const segLen = Math.abs(a.y - b.y);
          const inInnerLeft = a.x > leftStoreRightEdge + 2 && a.x < leftProcEdge - 2;
          const inInnerRight = a.x > rightProcEdge + 2 && a.x < rightStoreLeftEdge - 2;
          if ((inInnerLeft || inInnerRight) && segLen > 85) {
            corridorPenalty += 480 + segLen * 0.8;
          }
        }
      }
    }

    const score = pathLength(simp) + simp.length * 10 + corridorPenalty;
    if (score < bestScore) {
      bestScore = score;
      bestPath = simp;
    }
  }

  if (bestPath) return bestPath;

  const safeX = pStart.x > diagramWidth / 2 ? outerRightCorridorX : outerLeftCorridorX;
  return simplifyOrthogonal([pStart, s1, { x: safeX, y: s1.y }, { x: safeX, y: e1.y }, e1, pEnd]);
}

function segmentIntersectsRect(p1: Point, p2: Point, r: Rect, pad = 2): boolean {
  const rx1 = r.x1 - pad;
  const ry1 = r.y1 - pad;
  const rx2 = r.x2 + pad;
  const ry2 = r.y2 + pad;
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);
  if (maxX <= rx1 || minX >= rx2 || maxY <= ry1 || minY >= ry2) return false;
  if (Math.abs(p1.x - p2.x) < 1) return p1.x > rx1 && p1.x < rx2;
  if (Math.abs(p1.y - p2.y) < 1) return p1.y > ry1 && p1.y < ry2;
  return true;
}

/**
 * Generates candidate label anchor coordinates along an edge polyline and picks
 * the clearest, non-overlapping placement avoiding nodes, other labels, and crossing wires.
 */
function solveForceFreeLabelPositions(
  polylines: Point[][],
  flows: DfdFlow[],
  nodes: DfdNode[],
  fontSizePt: number,
  canvasWidth: number,
  margin: number
): Point[] {
  const nodeRects: Rect[] = nodes.map((n) => ({
    x1: n.x,
    y1: n.y,
    x2: n.x + n.width,
    y2: n.y + n.height,
  }));

  const order = flows
    .map((f, idx) => ({ idx, len: pathLength(polylines[idx]), hasOffset: Boolean(f.labelOffset) }))
    .sort((a, b) => a.len - b.len);

  const placedLabels: Rect[] = [];
  const results: Point[] = new Array(flows.length);

  order.forEach(({ idx }) => {
    const flow = flows[idx];
    const pts = polylines[idx];
    const manualOff = flow.labelOffset;

    const flowBox0 = estimateLabelBox(flow.label, { x: 0, y: 0 }, fontSizePt);
    const halfH = (flowBox0.y2 - flowBox0.y1) / 2;
    const offClose = Math.round(halfH + 5);
    const offFar = Math.round(halfH + 17);

    const candidates: Array<{ pt: Point; bonus: number }> = [];

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 20) continue;

      const isH = Math.abs(a.y - b.y) < 2;
      const isV = Math.abs(a.x - b.x) < 2;

      const ts =
        len > 180
          ? [0.5, 0.36, 0.64, 0.22, 0.78]
          : len > 100
            ? [0.5, 0.41, 0.59, 0.32, 0.68]
            : [0.5];

      ts.forEach((t) => {
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        const tBonus = t === 0.5 ? 25 : 0;

        if (isH) {
          candidates.push({ pt: { x: px, y: py - offClose }, bonus: len + 65 + tBonus });
          candidates.push({ pt: { x: px, y: py + offClose }, bonus: len + 60 + tBonus });
          candidates.push({ pt: { x: px, y: py - offFar }, bonus: len + 25 + tBonus });
          candidates.push({ pt: { x: px, y: py + offFar }, bonus: len + 20 + tBonus });
        } else if (isV) {
          candidates.push({ pt: { x: px - 68, y: py }, bonus: len * 0.72 + tBonus });
          candidates.push({ pt: { x: px + 68, y: py }, bonus: len * 0.72 + tBonus });
          candidates.push({ pt: { x: px - 96, y: py }, bonus: len * 0.68 + tBonus });
          candidates.push({ pt: { x: px + 96, y: py }, bonus: len * 0.68 + tBonus });
          candidates.push({ pt: { x: px, y: py }, bonus: len * 0.48 + tBonus });
        } else {
          candidates.push({ pt: { x: px, y: py - offClose }, bonus: len * 0.5 });
        }
      });
    }

    const spanMidX = (pts[0].x + pts[pts.length - 1].x) / 2;
    const minY = Math.min(pts[0].y, pts[pts.length - 1].y);
    const maxY = Math.max(pts[0].y, pts[pts.length - 1].y);
    if (Math.abs(pts[0].x - pts[pts.length - 1].x) > 100 && maxY - minY < 60) {
      candidates.push({ pt: { x: spanMidX, y: minY - 18 }, bonus: 145 });
      candidates.push({ pt: { x: spanMidX, y: maxY + 20 }, bonus: 140 });
    }

    if (candidates.length === 0) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      candidates.push({
        pt: { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 },
        bonus: 0,
      });
    }

    let bestPt = candidates[0].pt;
    let bestScore = -Infinity;

    for (const c of candidates) {
      const box = estimateLabelBox(flow.label, c.pt, fontSizePt);

      let penalty = 0;
      if (box.x1 < margin || box.x2 > canvasWidth - margin) {
        penalty += 15000;
      }

      for (const nr of nodeRects) {
        if (rectsOverlap(box, nr, 6)) {
          penalty += 50000;
        }
      }

      for (const lr of placedLabels) {
        if (rectsOverlap(box, lr, 7)) {
          penalty += 14000;
        }
      }

      // Penalize crossing other arrows' line segments so labels sit in clean white space
      for (let eIdx = 0; eIdx < polylines.length; eIdx++) {
        const ePts = polylines[eIdx];
        for (let s = 0; s < ePts.length - 1; s++) {
          if (segmentIntersectsRect(ePts[s], ePts[s + 1], box, 1)) {
            penalty += eIdx === idx ? 180 : 1200;
          }
        }
      }

      const score = c.bonus - penalty;
      if (score > bestScore) {
        bestScore = score;
        bestPt = c.pt;
      }
    }

    const finalPt: Point = {
      x: bestPt.x + (manualOff?.x ?? 0),
      y: bestPt.y + (manualOff?.y ?? 0),
    };
    placedLabels.push(estimateLabelBox(flow.label, finalPt, fontSizePt));
    results[idx] = finalPt;
  });

  return results;
}

export function routeAllEdges(diagram: DfdDiagram): {
  edges: RoutedEdge[];
  totalCrossings: number;
  totalBridges: number;
} {
  const m = getCanvasMetrics(diagram.pageSettings);
  const nodeMap = new Map<string, DfdNode>();
  diagram.nodes.forEach((n) => nodeMap.set(n.id, n));

  const sideBuckets = new Map<string, PortAttachment[]>();
  const flowSides = new Map<string, { sSide: PortSide; tSide: PortSide }>();

  diagram.flows.forEach((flow) => {
    const src = nodeMap.get(flow.sourceId);
    const tgt = nodeMap.get(flow.targetId);
    if (!src || !tgt) return;

    const { sSide, tSide } = choosePortSides(src, tgt, flow);
    flowSides.set(flow.id, { sSide, tSide });

    const sKey = `${src.id}:${sSide}`;
    const tKey = `${tgt.id}:${tSide}`;

    const sList = sideBuckets.get(sKey) ?? [];
    sList.push({
      flowId: flow.id,
      nodeId: src.id,
      side: sSide,
      otherCenter: getCenter(tgt),
      isSource: true,
    });
    sideBuckets.set(sKey, sList);

    const tList = sideBuckets.get(tKey) ?? [];
    tList.push({
      flowId: flow.id,
      nodeId: tgt.id,
      side: tSide,
      otherCenter: getCenter(src),
      isSource: false,
    });
    sideBuckets.set(tKey, tList);
  });

  const portFractionMap = new Map<string, number>();
  sideBuckets.forEach((list, key) => {
    const side = list[0].side;
    list.sort((a, b) => {
      if (side === 'left' || side === 'right') {
        return a.otherCenter.y - b.otherCenter.y;
      }
      return a.otherCenter.x - b.otherCenter.x;
    });

    const count = list.length;
    list.forEach((att, idx) => {
      // Spread parallel ports further apart so parallel arrows & labels breathe cleanly
      const frac = count === 1 ? 0.5 : count === 2 ? (idx === 0 ? 0.25 : 0.75) : 0.16 + (idx / (count - 1)) * 0.68;
      portFractionMap.set(`${att.flowId}:${att.isSource ? 's' : 't'}`, frac);
    });
    sideBuckets.set(key, list);
  });

  const validFlows: DfdFlow[] = [];
  const rawPolylines: Point[][] = [];

  diagram.flows.forEach((flow, idx) => {
    const src = nodeMap.get(flow.sourceId);
    const tgt = nodeMap.get(flow.targetId);
    const sides = flowSides.get(flow.id);
    if (!src || !tgt || !sides) return;

    let sFrac = portFractionMap.get(`${flow.id}:s`) ?? 0.5;
    let tFrac = portFractionMap.get(`${flow.id}:t`) ?? 0.5;

    // For adjacent same-row Process <-> DataStore flows, softly align the DataStore's port
    // when it has <= 2 ports on that side so the line runs cleanly horizontal without a zig-zag.
    if (
      ((src.kind === 'process' && tgt.kind === 'datastore') ||
        (src.kind === 'datastore' && tgt.kind === 'process')) &&
      (sides.sSide === 'left' || sides.sSide === 'right') &&
      Math.abs(getCenter(src).y - getCenter(tgt).y) < 40
    ) {
      const sBucket = sideBuckets.get(`${src.id}:${sides.sSide}`) ?? [];
      const tBucket = sideBuckets.get(`${tgt.id}:${sides.tSide}`) ?? [];
      if (tgt.kind === 'datastore' && tBucket.length <= 2) {
        const py = src.y + src.height * sFrac;
        const desiredT = (py - tgt.y) / tgt.height;
        if (desiredT >= 0.2 && desiredT <= 0.8) {
          const conflict = tBucket.some(
            (b) =>
              b.flowId !== flow.id &&
              Math.abs((portFractionMap.get(`${b.flowId}:${b.isSource ? 's' : 't'}`) ?? 0.5) - desiredT) < 0.22
          );
          if (!conflict) tFrac = desiredT;
        }
      } else if (src.kind === 'datastore' && sBucket.length <= 2) {
        const py = tgt.y + tgt.height * tFrac;
        const desiredS = (py - src.y) / src.height;
        if (desiredS >= 0.2 && desiredS <= 0.8) {
          const conflict = sBucket.some(
            (b) =>
              b.flowId !== flow.id &&
              Math.abs((portFractionMap.get(`${b.flowId}:${b.isSource ? 's' : 't'}`) ?? 0.5) - desiredS) < 0.22
          );
          if (!conflict) sFrac = desiredS;
        }
      }
    }

    const pStart = getPortPoint(src, sides.sSide, sFrac);
    const pEnd = getPortPoint(tgt, sides.tSide, tFrac);

    let pts: Point[];
    if (flow.waypoints && flow.waypoints.length > 0) {
      pts = [pStart, ...flow.waypoints, pEnd];
    } else {
      const laneOffset = ((idx % 7) - 3) * 8.5;
      pts = buildOrthogonalCandidate(
        pStart,
        pEnd,
        sides.sSide,
        sides.tSide,
        src,
        tgt,
        diagram.nodes,
        laneOffset,
        m.width,
        m.margin
      );
    }

    validFlows.push(flow);
    rawPolylines.push(pts);
  });

  const { segmentsPerEdge, bridgeCounts, totalCrossings } = computeEdgeBridges(
    rawPolylines,
    diagram.pageSettings.bridgeRadius,
    diagram.pageSettings.showBridges
  );

  const labelPositions = solveForceFreeLabelPositions(
    rawPolylines,
    validFlows,
    diagram.nodes,
    diagram.pageSettings.fontSizePt,
    m.width,
    m.margin
  );

  const edges: RoutedEdge[] = validFlows.map((flow, idx) => {
    const pts = rawPolylines[idx];
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2] ?? pts[0];
    const angle = Math.atan2(last.y - prev.y, last.x - prev.x);

    const srcNode = nodeMap.get(flow.sourceId);
    const color =
      flow.flowType === 'reference'
        ? '#0D6E6E'
        : srcNode?.kind === 'process'
          ? '#0D6E6E'
          : '#142E54';

    return {
      flow,
      rawPoints: pts,
      segments: segmentsPerEdge[idx],
      labelPosition: labelPositions[idx],
      arrowTip: last,
      arrowAngleRad: angle,
      color,
      bridgeCount: bridgeCounts[idx],
    };
  });

  const totalBridges = bridgeCounts.reduce((sum, c) => sum + c, 0);
  return { edges, totalCrossings, totalBridges };
}
