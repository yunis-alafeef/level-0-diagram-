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
    if (Math.abs(dx) < 120) {
      return dy >= 0 ? { sSide: 'bottom', tSide: 'top' } : { sSide: 'top', tSide: 'bottom' };
    }
  }

  // Bottom entity <-> Process 7.0 or higher processes
  if (source.zoneHint === 'bottom' || target.zoneHint === 'bottom') {
    if (Math.abs(dx) < 120 && Math.abs(dy) < 200) {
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
  if (Math.abs(dy) < 55 && Math.abs(dx) > 30) {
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
  const f = Math.max(0.14, Math.min(0.86, fraction));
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
  pad = 6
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
      if (rectIntersectsSegment({ x: obs.x, y: obs.y, w: obs.width, h: obs.height }, pts[i], pts[i + 1], 6)) {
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

/**
 * Generates obstacle-free orthogonal candidates using explicit vertical corridors
 * and clear horizontal row gutters between processes.
 */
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

  // Determine exact vertical corridors from actual placed nodes
  const innerLeftCorridorX = diagramWidth / 2 - 120;
  const innerRightCorridorX = diagramWidth / 2 + 120;
  const outerLeftCorridorX = margin + 154;
  const outerRightCorridorX = diagramWidth - margin - 154;
  const farLeftX = margin + 6;
  const farRightX = diagramWidth - margin - 6;

  // Determine horizontal gutter Y positions (gaps above/below central processes)
  const procs = allNodes.filter((n) => n.kind === 'process').sort((a, b) => a.y - b.y);
  const rowGutters: number[] = [];
  for (let i = 0; i < procs.length - 1; i++) {
    rowGutters.push((procs[i].y + procs[i].height + procs[i + 1].y) / 2);
  }
  if (procs.length > 0) {
    rowGutters.push(procs[0].y - 16);
    rowGutters.push(procs[procs.length - 1].y + procs[procs.length - 1].height + 16);
  }

  const stub = 14;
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

  // 1. Direct straight / simple L / simple Z
  if ((sSide === 'left' && tSide === 'right') || (sSide === 'right' && tSide === 'left')) {
    if (Math.abs(pStart.y - pEnd.y) < 4) {
      candidates.push([pStart, { x: pEnd.x, y: pStart.y }, pEnd]);
    }
    const midX = (s1.x + e1.x) / 2 + trackOffset;
    candidates.push([pStart, { x: midX, y: pStart.y }, { x: midX, y: pEnd.y }, pEnd]);
  }
  if ((sSide === 'top' && tSide === 'bottom') || (sSide === 'bottom' && tSide === 'top')) {
    if (Math.abs(pStart.x - pEnd.x) < 4) {
      candidates.push([pStart, { x: pStart.x, y: pEnd.y }, pEnd]);
    }
    const midY = (s1.y + e1.y) / 2 + trackOffset;
    candidates.push([pStart, { x: pStart.x, y: midY }, { x: pEnd.x, y: midY }, pEnd]);
  }
  if ((sSide === 'bottom' || sSide === 'top') && (tSide === 'left' || tSide === 'right')) {
    candidates.push([pStart, { x: pStart.x, y: pEnd.y }, pEnd]);
  }
  if ((sSide === 'left' || sSide === 'right') && (tSide === 'top' || tSide === 'bottom')) {
    candidates.push([pStart, { x: pEnd.x, y: pStart.y }, pEnd]);
  }

  // 2. Corridor Z-routes (3 segments)
  const vCorridors = [
    innerLeftCorridorX + trackOffset * 0.65,
    innerRightCorridorX + trackOffset * 0.65,
    outerLeftCorridorX + trackOffset * 0.75,
    outerRightCorridorX + trackOffset * 0.75,
    farLeftX + Math.abs(trackOffset) * 0.5,
    farRightX - Math.abs(trackOffset) * 0.5,
  ];

  vCorridors.forEach((cx) => {
    candidates.push([pStart, s1, { x: cx, y: s1.y }, { x: cx, y: e1.y }, e1, pEnd]);
  });

  // 3. Two-Corridor + Row-Gutter Detour (for crossing around inner Data Stores cleanly!)
  const startCorridors =
    sSide === 'left' || source.zoneHint === 'outer-right'
      ? [outerRightCorridorX + trackOffset * 0.7, farRightX - Math.abs(trackOffset) * 0.5]
      : [outerLeftCorridorX + trackOffset * 0.7, farLeftX + Math.abs(trackOffset) * 0.5];

  const endCorridors =
    tSide === 'right' || target.zoneHint === 'outer-right'
      ? [innerRightCorridorX + trackOffset * 0.65, outerRightCorridorX + trackOffset * 0.7]
      : [innerLeftCorridorX + trackOffset * 0.65, outerLeftCorridorX + trackOffset * 0.7];

  // Pick nearest 2 row gutters to target Y and source Y
  const sortedGutters = [...rowGutters].sort(
    (a, b) => Math.abs(a - pEnd.y) - Math.abs(b - pEnd.y)
  );
  const bestGutters = sortedGutters.slice(0, 4);

  startCorridors.forEach((cx1) => {
    endCorridors.forEach((cx2) => {
      bestGutters.forEach((gy, gi) => {
        const gyOffset = gy + ((gi % 3) - 1) * 5 + trackOffset * 0.35;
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

  // Select the shortest obstacle-free simplified candidate
  let bestPath: Point[] | null = null;
  let bestScore = Infinity;

  for (const raw of candidates) {
    const simp = simplifyOrthogonal(raw);
    if (pathHitsAnyObstacle(simp, obstacles)) continue;
    const score = pathLength(simp) + simp.length * 8;
    if (score < bestScore) {
      bestScore = score;
      bestPath = simp;
    }
  }

  if (bestPath) return bestPath;

  // Fallback outer perimeter
  const safeX =
    pStart.x > diagramWidth / 2
      ? outerRightCorridorX + trackOffset * 0.5
      : outerLeftCorridorX + trackOffset * 0.5;
  return simplifyOrthogonal([pStart, s1, { x: safeX, y: s1.y }, { x: safeX, y: e1.y }, e1, pEnd]);
}

function pickLabelPosition(pts: Point[], nodes: DfdNode[], offset?: Point): Point {
  let bestPos: Point = {
    x: (pts[0].x + pts[pts.length - 1].x) / 2,
    y: (pts[0].y + pts[pts.length - 1].y) / 2,
  };
  let bestScore = -Infinity;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 22) continue;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const isHorizontal = Math.abs(a.y - b.y) < 2;

    let minNodeDist = Infinity;
    for (const n of nodes) {
      const dx = Math.max(n.x - mid.x, 0, mid.x - (n.x + n.width));
      const dy = Math.max(n.y - mid.y, 0, mid.y - (n.y + n.height));
      minNodeDist = Math.min(minNodeDist, Math.hypot(dx, dy));
    }

    const score = len + (isHorizontal ? 55 : 0) + Math.min(minNodeDist, 45) * 1.6;
    if (score > bestScore) {
      bestScore = score;
      bestPos = isHorizontal ? { x: mid.x, y: mid.y - 6 } : { x: mid.x, y: mid.y };
    }
  }

  return {
    x: bestPos.x + (offset?.x ?? 0),
    y: bestPos.y + (offset?.y ?? 0),
  };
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
      const frac = count === 1 ? 0.5 : 0.16 + (idx / (count - 1)) * 0.68;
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

    const sFrac = portFractionMap.get(`${flow.id}:s`) ?? 0.5;
    const tFrac = portFractionMap.get(`${flow.id}:t`) ?? 0.5;
    const pStart = getPortPoint(src, sides.sSide, sFrac);
    const pEnd = getPortPoint(tgt, sides.tSide, tFrac);

    let pts: Point[];
    if (flow.waypoints && flow.waypoints.length > 0) {
      pts = [pStart, ...flow.waypoints, pEnd];
    } else {
      const laneOffset = ((idx % 7) - 3) * 6.8;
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

  const labelPositions = rawPolylines.map((pts, i) =>
    pickLabelPosition(pts, diagram.nodes, validFlows[i].labelOffset)
  );

  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < labelPositions.length; i++) {
      for (let j = i + 1; j < labelPositions.length; j++) {
        const a = labelPositions[i];
        const b = labelPositions[j];
        if (Math.abs(a.x - b.x) < 78 && Math.abs(a.y - b.y) < 15) {
          a.y -= 7;
          b.y += 7;
        }
      }
    }
  }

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
