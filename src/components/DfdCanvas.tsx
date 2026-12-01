import React, { useMemo, useRef, useState } from 'react';
import type { DfdDiagram, DfdNode, Point, RoutedEdge } from '../types/dfd';
import { getCanvasMetrics } from '../engine/verticalLayout';
import { wrapLabelLines } from '../engine/edgeRouter';
import { buildArrowheadPoints, buildEdgeSvgPath } from '../exporters/svgExporter';
import { ZoomIn, ZoomOut, Maximize2, Move } from 'lucide-react';

interface DfdCanvasProps {
  diagram: DfdDiagram;
  edges: RoutedEdge[];
  editable: boolean;
  selectedNodeId: string | null;
  selectedFlowId: string | null;
  onSelectNode: (nodeId: string | null) => void;
  onSelectFlow: (flowId: string | null) => void;
  onMoveNode: (nodeId: string, x: number, y: number) => void;
  onUpdateFlowWaypoints: (flowId: string, waypoints: Point[]) => void;
  onUpdateFlowLabelOffset: (flowId: string, offset: Point) => void;
}

function wrapLines(text: string, maxChars: number): string[] {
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

export const DfdCanvas: React.FC<DfdCanvasProps> = ({
  diagram,
  edges,
  editable,
  selectedNodeId,
  selectedFlowId,
  onSelectNode,
  onSelectFlow,
  onMoveNode,
  onUpdateFlowWaypoints,
  onUpdateFlowLabelOffset,
}) => {
  const metrics = useMemo(() => getCanvasMetrics(diagram.pageSettings), [diagram.pageSettings]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [dragState, setDragState] = useState<
    | { type: 'node'; nodeId: string; offsetX: number; offsetY: number }
    | { type: 'waypoint'; flowId: string; wpIndex: number; basePoints: Point[] }
    | { type: 'label'; flowId: string; startSvg: Point; startOffset: Point }
    | null
  >(null);

  const fontFamily = diagram.pageSettings.fontFamily || 'IBM Plex Sans Arabic';
  const baseFontPx = Math.max(9.5, diagram.pageSettings.fontSizePt * 1.24);
  const labelFontPx = Math.max(8.5, baseFontPx * 0.85);

  const clientToSvgCoords = (clientX: number, clientY: number): Point => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = metrics.width / Math.max(1, rect.width);
    const scaleY = metrics.height / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDownNode = (e: React.PointerEvent, node: DfdNode) => {
    e.stopPropagation();
    onSelectFlow(null);
    onSelectNode(node.id);
    if (!editable) return;
    const pt = clientToSvgCoords(e.clientX, e.clientY);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragState({
      type: 'node',
      nodeId: node.id,
      offsetX: pt.x - node.x,
      offsetY: pt.y - node.y,
    });
  };

  const handlePointerDownWaypoint = (
    e: React.PointerEvent,
    flowId: string,
    wpIndex: number,
    innerPoints: Point[]
  ) => {
    e.stopPropagation();
    if (!editable) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragState({
      type: 'waypoint',
      flowId,
      wpIndex,
      basePoints: innerPoints.map((p) => ({ ...p })),
    });
  };

  const handlePointerDownLabel = (e: React.PointerEvent, edge: RoutedEdge) => {
    e.stopPropagation();
    onSelectNode(null);
    onSelectFlow(edge.flow.id);
    if (!editable) return;
    const pt = clientToSvgCoords(e.clientX, e.clientY);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragState({
      type: 'label',
      flowId: edge.flow.id,
      startSvg: pt,
      startOffset: edge.flow.labelOffset ?? { x: 0, y: 0 },
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    const pt = clientToSvgCoords(e.clientX, e.clientY);

    if (dragState.type === 'node') {
      const snap = (v: number) => Math.round(v / 5) * 5;
      const nx = Math.max(12, Math.min(metrics.width - 60, snap(pt.x - dragState.offsetX)));
      const ny = Math.max(80, Math.min(metrics.height - 60, snap(pt.y - dragState.offsetY)));
      onMoveNode(dragState.nodeId, nx, ny);
    } else if (dragState.type === 'waypoint') {
      const updated = dragState.basePoints.map((p, i) =>
        i === dragState.wpIndex ? { x: Math.round(pt.x / 5) * 5, y: Math.round(pt.y / 5) * 5 } : p
      );
      onUpdateFlowWaypoints(dragState.flowId, updated);
    } else if (dragState.type === 'label') {
      onUpdateFlowLabelOffset(dragState.flowId, {
        x: Math.round(dragState.startOffset.x + (pt.x - dragState.startSvg.x)),
        y: Math.round(dragState.startOffset.y + (pt.y - dragState.startSvg.y)),
      });
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const legendY = metrics.height - metrics.margin - 48;
  const legendW = metrics.usableRight - metrics.usableLeft;

  return (
    <div className="flex flex-col h-full bg-slate-100/80 border border-slate-200 rounded-xl overflow-hidden">
      {/* Canvas Mini Toolbar */}
      <div className="no-print flex items-center justify-between gap-4 px-4 py-2 bg-white border-b border-slate-200 text-xs text-slate-600">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-semibold text-slate-800 whitespace-nowrap">
            ورق {diagram.pageSettings.paperSize} ({diagram.pageSettings.orientation === 'portrait' ? 'عمودي' : 'أفقي'})
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-mono-num whitespace-nowrap">
            {diagram.pageSettings.orientation === 'portrait' ? '210 × 297 mm' : '297 × 210 mm'}
          </span>
          {editable && (
            <>
              <span aria-hidden="true" className="text-slate-300 hidden sm:inline">·</span>
              <span className="hidden sm:inline-flex items-center gap-1 text-teal-800 truncate">
                <Move className="w-3.5 h-3.5 shrink-0" />
                اسحب العناصر أو النصوص أو نقاط الأسهم للتعديل الحر
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 rounded-md hover:bg-slate-100 text-slate-700 transition-colors"
            title="تصغير"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono-num w-12 text-center font-medium text-slate-800">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 rounded-md hover:bg-slate-100 text-slate-700 transition-colors"
            title="تكبير"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="p-1.5 rounded-md hover:bg-slate-100 text-slate-700 transition-colors"
            title="ملاءمة الصفحة"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 Sheet Viewport */}
      <div className="flex-1 overflow-auto p-4 sm:p-6 flex justify-center items-start">
        <div
          className="print-only-sheet bg-white shadow-sm border border-slate-200 transition-transform origin-top"
          style={{
            width: `${Math.round(metrics.width * 0.62 * zoom)}px`,
            aspectRatio: `${metrics.width} / ${metrics.height}`,
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${metrics.width} ${metrics.height}`}
            className="w-full h-full select-none block"
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onClick={() => {
              onSelectNode(null);
              onSelectFlow(null);
            }}
          >
            <rect x={0} y={0} width={metrics.width} height={metrics.height} fill="#FFFFFF" />

            {/* Header */}
            <g>
              <text
                x={metrics.centerX}
                y={metrics.margin + 30}
                textAnchor="middle"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'Cairo', '${fontFamily}', sans-serif`}
                fontSize={18}
                fontWeight={700}
                fill="#142E54"
              >
                {diagram.title}
              </text>
              <text
                x={metrics.centerX}
                y={metrics.margin + 56}
                textAnchor="middle"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'${fontFamily}', sans-serif`}
                fontSize={12.5}
                fill="#475569"
              >
                {diagram.subtitle}
              </text>
              <line
                x1={metrics.usableLeft}
                y1={metrics.margin + 72}
                x2={metrics.usableRight}
                y2={metrics.margin + 72}
                stroke="#142E54"
                strokeWidth={1.8}
              />
            </g>

            {/* Zone Guides */}
            {diagram.pageSettings.showZoneGuides && (
              <g pointerEvents="none">
                <rect
                  x={metrics.usableLeft}
                  y={metrics.usableTop}
                  width={metrics.usableRight - metrics.usableLeft}
                  height={metrics.usableBottom - metrics.usableTop}
                  rx={10}
                  ry={10}
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth={1.2}
                  strokeDasharray="5 5"
                />
                <rect
                  x={metrics.centerX - 126}
                  y={metrics.usableTop + 142}
                  width={252}
                  height={metrics.usableBottom - metrics.usableTop - 274}
                  rx={10}
                  ry={10}
                  fill="#EFF6FF"
                  fillOpacity={0.34}
                  stroke="#BFDBFE"
                  strokeWidth={1.2}
                />
                <text
                  x={metrics.usableRight - 16}
                  y={metrics.usableTop + 22}
                  textAnchor="end"
                  direction="rtl"
                  unicode-bidi="embed"
                  fontFamily={`'${fontFamily}', sans-serif`}
                  fontSize={10.5}
                  fontWeight={700}
                  fill="#1E3A8A"
                >
                  منطقة العمليات المركزية (1.0 – 7.0)
                </text>
              </g>
            )}

            {/* Edges + Edge Bridges */}
            <g>
              {edges.map((edge) => {
                const isSelected = selectedFlowId === edge.flow.id;
                const d = buildEdgeSvgPath(edge);
                const arrowPts = buildArrowheadPoints(
                  edge.arrowTip.x,
                  edge.arrowTip.y,
                  edge.arrowAngleRad,
                  8.5
                );
                const strokeColor = isSelected ? '#D97706' : edge.color;
                const innerWaypoints = edge.flow.waypoints ?? edge.rawPoints.slice(1, -1);
                const lblLines = wrapLabelLines(edge.flow.label, 24);
                const lblLineH = labelFontPx * 1.25;
                const lblStartY =
                  edge.labelPosition.y - ((lblLines.length - 1) * lblLineH) / 2 + labelFontPx * 0.32;

                return (
                  <g
                    key={edge.flow.id}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectNode(null);
                      onSelectFlow(edge.flow.id);
                    }}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={13} />
                    <path
                      d={d}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth={4.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={0.88}
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 2.4 : 1.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={edge.flow.flowType === 'reference' ? '6.5 4' : undefined}
                    />
                    <polygon points={arrowPts} fill={strokeColor} />

                    <text
                      textAnchor="middle"
                      direction="rtl"
                      unicode-bidi="embed"
                      fontFamily={`'${fontFamily}', sans-serif`}
                      fontSize={labelFontPx}
                      fontWeight={600}
                      fill={isSelected ? '#B45309' : '#0F172A'}
                      stroke="#FFFFFF"
                      strokeWidth={4.2}
                      paintOrder="stroke"
                      onPointerDown={(e) => handlePointerDownLabel(e, edge)}
                      className={editable ? 'cursor-move' : 'cursor-pointer'}
                    >
                      {lblLines.map((ln, li) => (
                        <tspan
                          key={li}
                          x={edge.labelPosition.x}
                          y={lblStartY + li * lblLineH}
                        >
                          {ln}
                        </tspan>
                      ))}
                    </text>

                    {editable && isSelected && (
                      <g>
                        {innerWaypoints.map((wp, idx) => (
                          <circle
                            key={`${edge.flow.id}-wp-${idx}`}
                            cx={wp.x}
                            cy={wp.y}
                            r={6}
                            fill="#F59E0B"
                            stroke="#FFFFFF"
                            strokeWidth={1.8}
                            className="cursor-grab active:cursor-grabbing"
                            onPointerDown={(e) =>
                              handlePointerDownWaypoint(e, edge.flow.id, idx, innerWaypoints)
                            }
                          />
                        ))}
                      </g>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Nodes */}
            <g>
              {diagram.nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;

                if (node.kind === 'process') {
                  const headerH = 22;
                  const lines = wrapLines(node.title, 24);
                  const lineH = baseFontPx * 1.32;
                  const bodyMidY = node.y + headerH + (node.height - headerH) / 2;
                  const startY = bodyMidY - ((lines.length - 1) * lineH) / 2 + baseFontPx * 0.35;

                  return (
                    <g
                      key={node.id}
                      onPointerDown={(e) => handlePointerDownNode(e, node)}
                      onClick={(e) => e.stopPropagation()}
                      className={editable ? 'cursor-move' : 'cursor-pointer'}
                    >
                      <rect
                        x={node.x}
                        y={node.y}
                        width={node.width}
                        height={node.height}
                        rx={8}
                        ry={8}
                        fill="#F4F8FD"
                        stroke={isSelected ? '#D97706' : '#142E54'}
                        strokeWidth={isSelected ? 2.4 : 1.6}
                      />
                      <path
                        d={`M ${node.x} ${node.y + headerH} L ${node.x} ${node.y + 8} Q ${node.x} ${node.y} ${node.x + 8} ${node.y} L ${node.x + node.width - 8} ${node.y} Q ${node.x + node.width} ${node.y} ${node.x + node.width} ${node.y + 8} L ${node.x + node.width} ${node.y + headerH} Z`}
                        fill="#142E54"
                      />
                      <text
                        x={node.x + node.width / 2}
                        y={node.y + 15}
                        textAnchor="middle"
                        fontFamily="'IBM Plex Mono', monospace"
                        fontSize={baseFontPx * 1.02}
                        fontWeight={700}
                        fill="#FFFFFF"
                      >
                        {node.code}
                      </text>
                      <text
                        textAnchor="middle"
                        direction="rtl"
                        unicode-bidi="embed"
                        fontFamily={`'${fontFamily}', 'Cairo', sans-serif`}
                        fontSize={baseFontPx * 1.02}
                        fontWeight={600}
                        fill="#0F172A"
                      >
                        {lines.map((ln, i) => (
                          <tspan key={i} x={node.x + node.width / 2} y={startY + i * lineH}>
                            {ln}
                          </tspan>
                        ))}
                      </text>
                    </g>
                  );
                }

                if (node.kind === 'datastore') {
                  const idBoxW = 34;
                  const lines = wrapLines(node.title, 18);
                  const lineH = baseFontPx * 1.28;
                  const textCenterX = node.x + idBoxW + (node.width - idBoxW) / 2;
                  const startY =
                    node.y + node.height / 2 - ((lines.length - 1) * lineH) / 2 + baseFontPx * 0.34;
                  const strokeCol = isSelected ? '#D97706' : '#0D6E6E';

                  return (
                    <g
                      key={node.id}
                      onPointerDown={(e) => handlePointerDownNode(e, node)}
                      onClick={(e) => e.stopPropagation()}
                      className={editable ? 'cursor-move' : 'cursor-pointer'}
                    >
                      <rect
                        x={node.x}
                        y={node.y}
                        width={node.width}
                        height={node.height}
                        fill="#F0FAF8"
                      />
                      <rect
                        x={node.x}
                        y={node.y}
                        width={idBoxW}
                        height={node.height}
                        fill="#0D6E6E"
                      />
                      <line
                        x1={node.x}
                        y1={node.y}
                        x2={node.x + node.width}
                        y2={node.y}
                        stroke={strokeCol}
                        strokeWidth={isSelected ? 2.4 : 1.6}
                      />
                      <line
                        x1={node.x}
                        y1={node.y + node.height}
                        x2={node.x + node.width}
                        y2={node.y + node.height}
                        stroke={strokeCol}
                        strokeWidth={isSelected ? 2.4 : 1.6}
                      />
                      <line
                        x1={node.x}
                        y1={node.y}
                        x2={node.x}
                        y2={node.y + node.height}
                        stroke={strokeCol}
                        strokeWidth={isSelected ? 2.4 : 1.6}
                      />
                      <text
                        x={node.x + idBoxW / 2}
                        y={node.y + node.height / 2 + 4}
                        textAnchor="middle"
                        fontFamily="'IBM Plex Mono', monospace"
                        fontSize={baseFontPx}
                        fontWeight={700}
                        fill="#FFFFFF"
                      >
                        {node.code}
                      </text>
                      <text
                        textAnchor="middle"
                        direction="rtl"
                        unicode-bidi="embed"
                        fontFamily={`'${fontFamily}', 'Cairo', sans-serif`}
                        fontSize={baseFontPx * 0.94}
                        fontWeight={600}
                        fill="#0F172A"
                      >
                        {lines.map((ln, i) => (
                          <tspan key={i} x={textCenterX} y={startY + i * lineH}>
                            {ln}
                          </tspan>
                        ))}
                      </text>
                    </g>
                  );
                }

                // External Entity
                const titleLines = wrapLines(node.title, 18);
                const lineH = baseFontPx * 1.25;
                const centerX = node.x + node.width / 2;
                const baseTitleY = node.subtitle
                  ? node.y + node.height / 2 - (titleLines.length * lineH) / 2 + 2
                  : node.y + node.height / 2 - ((titleLines.length - 1) * lineH) / 2 + 3;

                return (
                  <g
                    key={node.id}
                    onPointerDown={(e) => handlePointerDownNode(e, node)}
                    onClick={(e) => e.stopPropagation()}
                    className={editable ? 'cursor-move' : 'cursor-pointer'}
                  >
                    <rect
                      x={node.x}
                      y={node.y}
                      width={node.width}
                      height={node.height}
                      rx={4}
                      ry={4}
                      fill="#F1F5F9"
                      stroke={isSelected ? '#D97706' : '#334155'}
                      strokeWidth={isSelected ? 2.4 : 1.6}
                    />
                    <line
                      x1={node.x + 6}
                      y1={node.y}
                      x2={node.x + 6}
                      y2={node.y + node.height}
                      stroke="#64748B"
                      strokeWidth={0.9}
                    />
                    <line
                      x1={node.x}
                      y1={node.y + 5}
                      x2={node.x + node.width}
                      y2={node.y + 5}
                      stroke="#64748B"
                      strokeWidth={0.9}
                    />
                    <text
                      textAnchor="middle"
                      direction="rtl"
                      unicode-bidi="embed"
                      fontFamily={`'${fontFamily}', 'Cairo', sans-serif`}
                      fontSize={baseFontPx * 1.02}
                      fontWeight={700}
                      fill="#0F172A"
                    >
                      {titleLines.map((ln, i) => (
                        <tspan key={i} x={centerX} y={baseTitleY + i * lineH}>
                          {ln}
                        </tspan>
                      ))}
                    </text>
                    {node.subtitle && (
                      <text
                        x={centerX}
                        y={node.y + node.height - 10}
                        textAnchor="middle"
                        fontFamily="'IBM Plex Sans Arabic', sans-serif"
                        fontSize={baseFontPx * 0.78}
                        fill="#475569"
                      >
                        {node.subtitle}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>

            {/* Legend */}
            <g pointerEvents="none">
              <rect
                x={metrics.usableLeft}
                y={legendY}
                width={legendW}
                height={38}
                rx={6}
                ry={6}
                fill="#F8FAFC"
                stroke="#CBD5E1"
                strokeWidth={1}
              />
              <text
                x={metrics.usableRight - 16}
                y={legendY + 23}
                textAnchor="end"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'${fontFamily}', sans-serif`}
                fontSize={10}
                fontWeight={700}
                fill="#142E54"
              >
                مفتاح الرموز (Gane &amp; Sarson):
              </text>

              <rect
                x={metrics.usableRight - 210}
                y={legendY + 10}
                width={26}
                height={18}
                rx={3}
                fill="#F1F5F9"
                stroke="#334155"
                strokeWidth={1.2}
              />
              <text
                x={metrics.usableRight - 218}
                y={legendY + 23}
                textAnchor="end"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'${fontFamily}', sans-serif`}
                fontSize={9.5}
                fill="#1E293B"
              >
                كيان خارجي
              </text>

              <rect
                x={metrics.usableRight - 340}
                y={legendY + 10}
                width={28}
                height={18}
                rx={4}
                fill="#F4F8FD"
                stroke="#142E54"
                strokeWidth={1.2}
              />
              <rect
                x={metrics.usableRight - 340}
                y={legendY + 10}
                width={28}
                height={6}
                rx={2}
                fill="#142E54"
              />
              <text
                x={metrics.usableRight - 348}
                y={legendY + 23}
                textAnchor="end"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'${fontFamily}', sans-serif`}
                fontSize={9.5}
                fill="#1E293B"
              >
                عملية رئيسية
              </text>

              <rect
                x={metrics.usableRight - 480}
                y={legendY + 10}
                width={30}
                height={18}
                fill="#F0FAF8"
                stroke="#0D6E6E"
                strokeWidth={1.2}
              />
              <rect
                x={metrics.usableRight - 480}
                y={legendY + 10}
                width={9}
                height={18}
                fill="#0D6E6E"
              />
              <text
                x={metrics.usableRight - 488}
                y={legendY + 23}
                textAnchor="end"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'${fontFamily}', sans-serif`}
                fontSize={9.5}
                fill="#1E293B"
              >
                مخزن بيانات
              </text>

              <line
                x1={metrics.usableRight - 595}
                y1={legendY + 19}
                x2={metrics.usableRight - 635}
                y2={legendY + 19}
                stroke="#142E54"
                strokeWidth={1.5}
              />
              <polygon
                points={`${metrics.usableRight - 639},${legendY + 19} ${metrics.usableRight - 632},${legendY + 15.5} ${metrics.usableRight - 632},${legendY + 22.5}`}
                fill="#142E54"
              />
              <text
                x={metrics.usableRight - 645}
                y={legendY + 23}
                textAnchor="end"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'${fontFamily}', sans-serif`}
                fontSize={9.5}
                fill="#1E293B"
              >
                تدفق مباشر
              </text>

              <line
                x1={metrics.usableRight - 740}
                y1={legendY + 19}
                x2={metrics.usableRight - 780}
                y2={legendY + 19}
                stroke="#0D6E6E"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <polygon
                points={`${metrics.usableRight - 784},${legendY + 19} ${metrics.usableRight - 777},${legendY + 15.5} ${metrics.usableRight - 777},${legendY + 22.5}`}
                fill="#0D6E6E"
              />
              <text
                x={metrics.usableRight - 790}
                y={legendY + 23}
                textAnchor="end"
                direction="rtl"
                unicode-bidi="embed"
                fontFamily={`'${fontFamily}', sans-serif`}
                fontSize={9.5}
                fill="#1E293B"
              >
                قراءة مرجعية
              </text>
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
};
