import type { DfdDiagram, DfdNode, PageSettings } from '../types/dfd';

export interface CanvasMetrics {
  width: number;
  height: number;
  margin: number;
  headerHeight: number;
  footerHeight: number;
  usableTop: number;
  usableBottom: number;
  usableLeft: number;
  usableRight: number;
  centerX: number;
}

/**
 * 6.5 logical SVG units per millimeter -> A4 Portrait (210x297mm) = 1365 x 1931 units.
 * Provides generous horizontal label channels (164+ units) and vertical row gutters (100+ units)
 * while maintaining exact A4 Portrait print proportions.
 */
export const UNITS_PER_MM = 6.5;

export function getCanvasMetrics(settings: PageSettings): CanvasMetrics {
  const baseW = settings.paperSize === 'A4' ? 210 : 215.9;
  const baseH = settings.paperSize === 'A4' ? 297 : 279.4;
  const widthMm = settings.orientation === 'portrait' ? baseW : baseH;
  const heightMm = settings.orientation === 'portrait' ? baseH : baseW;

  const width = Math.round(widthMm * UNITS_PER_MM);
  const height = Math.round(heightMm * UNITS_PER_MM);
  const margin = Math.max(32, Math.round(settings.marginMm * UNITS_PER_MM));
  const headerHeight = 96;
  const footerHeight = 68;

  return {
    width,
    height,
    margin,
    headerHeight,
    footerHeight,
    usableTop: margin + headerHeight,
    usableBottom: height - margin - footerHeight,
    usableLeft: margin,
    usableRight: width - margin,
    centerX: width / 2,
  };
}

function parseProcessOrder(code: string): number {
  const num = parseFloat(code.replace(/[^\d.]/g, ''));
  return Number.isFinite(num) ? num : 999;
}

function parseStoreOrder(code: string): number {
  const num = parseInt(code.replace(/[^\d]/g, ''), 10);
  return Number.isFinite(num) ? num : 999;
}

export function applyVerticalPortraitLayout(
  diagram: DfdDiagram,
  resetWaypoints = true
): DfdDiagram {
  const m = getCanvasMetrics(diagram.pageSettings);
  const isPortrait = diagram.pageSettings.orientation === 'portrait';

  const processes = diagram.nodes
    .filter((n) => n.kind === 'process')
    .sort((a, b) => parseProcessOrder(a.code) - parseProcessOrder(b.code));

  const dataStores = diagram.nodes
    .filter((n) => n.kind === 'datastore')
    .sort((a, b) => parseStoreOrder(a.code) - parseStoreOrder(b.code));

  const entities = diagram.nodes.filter((n) => n.kind === 'entity');

  const hasTopEntity = entities.length >= 2;
  const hasBottomEntity = entities.length >= 1;

  const topZoneReserve = hasTopEntity ? 156 : 20;
  const bottomZoneReserve = hasBottomEntity ? 156 : 20;

  const procAreaTop = m.usableTop + topZoneReserve;
  const procAreaBottom = m.usableBottom - bottomZoneReserve;
  const procCount = Math.max(1, processes.length);

  // 5-column symmetric grid with wide 162-unit inner label channels and 54-unit outer corridors
  const procWidth = isPortrait ? 220 : 256;
  const storeWidth = isPortrait ? 160 : 196;
  const entityWidth = isPortrait ? 146 : 180;

  const innerLabelChannel = isPortrait ? 158 : 210;
  const outerCorridor = isPortrait ? 60 : 76;

  const procHeight = Math.min(90, Math.max(68, Math.floor((procAreaBottom - procAreaTop) / (procCount * 1.95))));
  const procGap =
    procCount > 1
      ? Math.max(54, (procAreaBottom - procAreaTop - procCount * procHeight) / (procCount - 1))
      : 0;

  const placedNodes = new Map<string, DfdNode>();

  // 1. Central Processes (1.0 -> 7.0)
  const procIndexById = new Map<string, number>();
  processes.forEach((p, idx) => {
    const y = procAreaTop + idx * (procHeight + procGap);
    const x = m.centerX - procWidth / 2;
    procIndexById.set(p.id, idx);
    placedNodes.set(p.id, {
      ...p,
      x: Math.round(x),
      y: Math.round(y),
      width: procWidth,
      height: procHeight,
      zoneHint: 'center',
    });
  });

  // 2. Alternating Data Stores flanking Central Processes with wide label channels
  const storeHeight = 72;
  const innerLeftX = m.centerX - procWidth / 2 - innerLabelChannel - storeWidth;
  const innerRightX = m.centerX + procWidth / 2 + innerLabelChannel;

  const storeBuckets = new Map<number, DfdNode[]>();
  dataStores.forEach((ds) => {
    const connectedProcIndices: number[] = [];
    diagram.flows.forEach((f) => {
      if (f.sourceId === ds.id && procIndexById.has(f.targetId)) {
        connectedProcIndices.push(procIndexById.get(f.targetId)!);
      } else if (f.targetId === ds.id && procIndexById.has(f.sourceId)) {
        connectedProcIndices.push(procIndexById.get(f.sourceId)!);
      }
    });
    const primaryIdx = connectedProcIndices.length > 0 ? Math.min(...connectedProcIndices) : 0;
    const list = storeBuckets.get(primaryIdx) ?? [];
    list.push(ds);
    storeBuckets.set(primaryIdx, list);
  });

  const leftOccupiedY: Array<{ top: number; bottom: number }> = [];
  const rightOccupiedY: Array<{ top: number; bottom: number }> = [];

  const findFreeY = (occupied: Array<{ top: number; bottom: number }>, desiredY: number): number => {
    let candidate = desiredY;
    const minSep = 28;
    for (let attempt = 0; attempt < 20; attempt++) {
      const conflict = occupied.find(
        (box) => !(candidate + storeHeight + minSep <= box.top || candidate >= box.bottom + minSep)
      );
      if (!conflict) break;
      candidate = conflict.bottom + minSep;
    }
    occupied.push({ top: candidate, bottom: candidate + storeHeight });
    return candidate;
  };

  let alternateSide: 'left' | 'right' = 'left';
  Array.from(storeBuckets.keys())
    .sort((a, b) => a - b)
    .forEach((procIdx) => {
      const group = storeBuckets.get(procIdx) ?? [];
      const targetProc = processes[procIdx] ? placedNodes.get(processes[procIdx].id) : undefined;
      const baseCenterY = targetProc ? targetProc.y + targetProc.height / 2 : procAreaTop;

      group.forEach((ds, localIdx) => {
        let side: 'left' | 'right';
        if (group.length >= 2) {
          side = localIdx % 2 === 0 ? 'left' : 'right';
        } else {
          side = alternateSide;
          alternateSide = alternateSide === 'left' ? 'right' : 'left';
        }

        const x = side === 'left' ? innerLeftX : innerRightX;
        const desiredY = baseCenterY - storeHeight / 2;
        const y = findFreeY(side === 'left' ? leftOccupiedY : rightOccupiedY, desiredY);

        placedNodes.set(ds.id, {
          ...ds,
          x: Math.round(x),
          y: Math.round(y),
          width: storeWidth,
          height: storeHeight,
          zoneHint: side === 'left' ? 'inner-left' : 'inner-right',
        });
      });
    });

  // 3. External Entities across Top, Bottom, Outer Left, and Outer Right zones
  const entityHeight = 68;
  const entityStats = entities.map((ent) => {
    const connIndices: number[] = [];
    diagram.flows.forEach((f) => {
      if (f.sourceId === ent.id && procIndexById.has(f.targetId)) {
        connIndices.push(procIndexById.get(f.targetId)!);
      } else if (f.targetId === ent.id && procIndexById.has(f.sourceId)) {
        connIndices.push(procIndexById.get(f.sourceId)!);
      }
    });
    const avgIdx =
      connIndices.length > 0
        ? connIndices.reduce((s, v) => s + v, 0) / connIndices.length
        : (procCount - 1) / 2;
    const maxIdx = connIndices.length > 0 ? Math.max(...connIndices) : procCount - 1;
    const minIdx = connIndices.length > 0 ? Math.min(...connIndices) : 0;
    const hasLastProc = connIndices.includes(procCount - 1);
    return { ent, connIndices, avgIdx, minIdx, maxIdx, hasLastProc, degree: connIndices.length };
  });

  const remaining = [...entityStats];
  let topEntity: (typeof entityStats)[number] | undefined;
  let bottomEntity: (typeof entityStats)[number] | undefined;

  if (remaining.length >= 2) {
    remaining.sort((a, b) => a.avgIdx - b.avgIdx || a.degree - b.degree);
    topEntity = remaining.shift();
  }
  if (remaining.length >= 1) {
    // High-degree hub entities belong on outer flanks; bottom gets the lowest-oriented remaining entity
    remaining.sort((a, b) => {
      const aHub = a.degree >= 6 ? 1 : 0;
      const bHub = b.degree >= 6 ? 1 : 0;
      if (aHub !== bHub) return aHub - bHub;
      return Number(b.hasLastProc) - Number(a.hasLastProc) || b.maxIdx - a.maxIdx || a.degree - b.degree;
    });
    bottomEntity = remaining.shift();
  }

  if (topEntity) {
    placedNodes.set(topEntity.ent.id, {
      ...topEntity.ent,
      x: Math.round(m.centerX - entityWidth / 2),
      y: Math.round(m.usableTop + 4),
      width: entityWidth,
      height: entityHeight,
      zoneHint: 'top',
    });
  }

  if (bottomEntity) {
    placedNodes.set(bottomEntity.ent.id, {
      ...bottomEntity.ent,
      x: Math.round(m.centerX - entityWidth / 2),
      y: Math.round(m.usableBottom - entityHeight - 4),
      width: entityWidth,
      height: entityHeight,
      zoneHint: 'bottom',
    });
  }

  remaining.sort((a, b) => a.avgIdx - b.avgIdx);
  const outerLeftX = Math.max(m.usableLeft, innerLeftX - outerCorridor - entityWidth);
  const outerRightX = Math.min(m.usableRight - entityWidth, innerRightX + storeWidth + outerCorridor);

  const leftEntY: Array<{ top: number; bottom: number }> = [];
  const rightEntY: Array<{ top: number; bottom: number }> = [];

  remaining.forEach((item, idx) => {
    // Place highest-degree hub on outer-right upper/mid, alternate others cleanly
    const side: 'left' | 'right' = idx % 2 === 0 ? 'right' : 'left';
    const x = side === 'left' ? outerLeftX : outerRightX;
    const targetProcIdx = Math.min(procCount - 1, Math.max(0, Math.round(item.avgIdx)));
    const refProc = placedNodes.get(processes[targetProcIdx]?.id ?? '');
    const desiredY = refProc
      ? Math.max(
          procAreaTop + 10,
          Math.min(procAreaBottom - entityHeight - 10, refProc.y + refProc.height / 2 - entityHeight / 2)
        )
      : (procAreaTop + procAreaBottom) / 2 - entityHeight / 2;

    const occupied = side === 'left' ? leftEntY : rightEntY;
    let y = desiredY;
    for (let k = 0; k < 15; k++) {
      const hit = occupied.find((b) => !(y + entityHeight + 90 <= b.top || y >= b.bottom + 90));
      if (!hit) break;
      y = hit.bottom + 95;
    }
    occupied.push({ top: y, bottom: y + entityHeight });

    placedNodes.set(item.ent.id, {
      ...item.ent,
      x: Math.round(x),
      y: Math.round(y),
      width: entityWidth,
      height: entityHeight,
      zoneHint: side === 'left' ? 'outer-left' : 'outer-right',
    });
  });

  const updatedNodes = diagram.nodes.map((n) => placedNodes.get(n.id) ?? n);
  const updatedFlows = resetWaypoints
    ? diagram.flows.map((f) => ({
        ...f,
        waypoints: undefined,
        labelOffset: undefined,
        sourceSide: undefined,
        targetSide: undefined,
      }))
    : diagram.flows;

  return {
    ...diagram,
    nodes: updatedNodes,
    flows: updatedFlows,
  };
}
