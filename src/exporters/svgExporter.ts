import type { DfdDiagram, DfdNode, RoutedEdge } from '../types/dfd';
import { getCanvasMetrics, UNITS_PER_MM } from '../engine/verticalLayout';

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapArabicLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [text];
}

export function buildEdgeSvgPath(edge: RoutedEdge): string {
  const parts: string[] = [];
  edge.segments.forEach((seg, idx) => {
    if (idx === 0) {
      parts.push(`M ${seg.x1.toFixed(2)} ${seg.y1.toFixed(2)}`);
    }
    if (seg.kind === 'line') {
      parts.push(`L ${seg.x2.toFixed(2)} ${seg.y2.toFixed(2)}`);
    } else {
      parts.push(
        `C ${seg.cx1.toFixed(2)} ${seg.cy1.toFixed(2)}, ${seg.cx2.toFixed(2)} ${seg.cy2.toFixed(2)}, ${seg.x2.toFixed(2)} ${seg.y2.toFixed(2)}`
      );
    }
  });
  return parts.join(' ');
}

export function buildArrowheadPoints(tipX: number, tipY: number, angleRad: number, size = 8.5): string {
  const backAngle1 = angleRad + Math.PI * 0.84;
  const backAngle2 = angleRad - Math.PI * 0.84;
  const p1x = tipX + Math.cos(backAngle1) * size;
  const p1y = tipY + Math.sin(backAngle1) * size;
  const p2x = tipX + Math.cos(backAngle2) * size;
  const p2y = tipY + Math.sin(backAngle2) * size;
  return `${tipX.toFixed(2)},${tipY.toFixed(2)} ${p1x.toFixed(2)},${p1y.toFixed(2)} ${p2x.toFixed(2)},${p2y.toFixed(2)}`;
}

function renderNodeSvg(node: DfdNode, fontFamily: string, baseFontPx: number): string {
  if (node.kind === 'process') {
    const headerH = 22;
    const lines = wrapArabicLines(node.title, 24);
    const lineHeight = baseFontPx * 1.32;
    const bodyCenterY = node.y + headerH + (node.height - headerH) / 2;
    const startY = bodyCenterY - ((lines.length - 1) * lineHeight) / 2 + baseFontPx * 0.35;

    const tspans = lines
      .map(
        (ln, i) =>
          `<tspan x="${(node.x + node.width / 2).toFixed(1)}" y="${(startY + i * lineHeight).toFixed(1)}">${escXml(ln)}</tspan>`
      )
      .join('');

    return `
    <g id="node-${escXml(node.id)}">
      <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="8" ry="8" fill="#F4F8FD" stroke="#142E54" stroke-width="1.6"/>
      <path d="M ${node.x} ${node.y + headerH} L ${node.x} ${node.y + 8} Q ${node.x} ${node.y} ${node.x + 8} ${node.y} L ${node.x + node.width - 8} ${node.y} Q ${node.x + node.width} ${node.y} ${node.x + node.width} ${node.y + 8} L ${node.x + node.width} ${node.y + headerH} Z" fill="#142E54"/>
      <text x="${(node.x + node.width / 2).toFixed(1)}" y="${(node.y + 15).toFixed(1)}" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="${(baseFontPx * 1.02).toFixed(1)}" font-weight="700" fill="#FFFFFF">${escXml(node.code)}</text>
      <text text-anchor="middle" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', 'Cairo', sans-serif" font-size="${(baseFontPx * 1.02).toFixed(1)}" font-weight="600" fill="#0F172A">${tspans}</text>
    </g>`;
  }

  if (node.kind === 'datastore') {
    const idBoxW = 34;
    const lines = wrapArabicLines(node.title, 18);
    const lineHeight = baseFontPx * 1.28;
    const textCenterX = node.x + idBoxW + (node.width - idBoxW) / 2;
    const startY = node.y + node.height / 2 - ((lines.length - 1) * lineHeight) / 2 + baseFontPx * 0.34;
    const tspans = lines
      .map(
        (ln, i) =>
          `<tspan x="${textCenterX.toFixed(1)}" y="${(startY + i * lineHeight).toFixed(1)}">${escXml(ln)}</tspan>`
      )
      .join('');

    return `
    <g id="node-${escXml(node.id)}">
      <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" fill="#F0FAF8" stroke="none"/>
      <rect x="${node.x}" y="${node.y}" width="${idBoxW}" height="${node.height}" fill="#0D6E6E"/>
      <line x1="${node.x}" y1="${node.y}" x2="${node.x + node.width}" y2="${node.y}" stroke="#0D6E6E" stroke-width="1.6"/>
      <line x1="${node.x}" y1="${node.y + node.height}" x2="${node.x + node.width}" y2="${node.y + node.height}" stroke="#0D6E6E" stroke-width="1.6"/>
      <line x1="${node.x}" y1="${node.y}" x2="${node.x}" y2="${node.y + node.height}" stroke="#0D6E6E" stroke-width="1.6"/>
      <text x="${(node.x + idBoxW / 2).toFixed(1)}" y="${(node.y + node.height / 2 + 4).toFixed(1)}" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="${(baseFontPx * 1.0).toFixed(1)}" font-weight="700" fill="#FFFFFF">${escXml(node.code)}</text>
      <text text-anchor="middle" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', 'Cairo', sans-serif" font-size="${(baseFontPx * 0.94).toFixed(1)}" font-weight="600" fill="#0F172A">${tspans}</text>
    </g>`;
  }

  // External Entity (Gane & Sarson double-accent rectangle)
  const titleLines = wrapArabicLines(node.title, 18);
  const lineH = baseFontPx * 1.25;
  const centerX = node.x + node.width / 2;
  const baseTitleY = node.subtitle
    ? node.y + node.height / 2 - (titleLines.length * lineH) / 2 + 2
    : node.y + node.height / 2 - ((titleLines.length - 1) * lineH) / 2 + 3;

  const tspans = titleLines
    .map(
      (ln, i) =>
        `<tspan x="${centerX.toFixed(1)}" y="${(baseTitleY + i * lineH).toFixed(1)}">${escXml(ln)}</tspan>`
    )
    .join('');

  return `
  <g id="node-${escXml(node.id)}">
    <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="4" ry="4" fill="#F1F5F9" stroke="#334155" stroke-width="1.6"/>
    <line x1="${node.x + 6}" y1="${node.y}" x2="${node.x + 6}" y2="${node.y + node.height}" stroke="#64748B" stroke-width="0.9"/>
    <line x1="${node.x}" y1="${node.y + 5}" x2="${node.x + node.width}" y2="${node.y + 5}" stroke="#64748B" stroke-width="0.9"/>
    <text text-anchor="middle" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', 'Cairo', sans-serif" font-size="${(baseFontPx * 1.02).toFixed(1)}" font-weight="700" fill="#0F172A">${tspans}</text>
    ${
      node.subtitle
        ? `<text x="${centerX.toFixed(1)}" y="${(node.y + node.height - 10).toFixed(1)}" text-anchor="middle" font-family="'IBM Plex Sans Arabic', sans-serif" font-size="${(baseFontPx * 0.78).toFixed(1)}" fill="#475569">${escXml(node.subtitle)}</text>`
        : ''
    }
  </g>`;
}

export function generateVectorSvg(diagram: DfdDiagram, edges: RoutedEdge[]): string {
  const m = getCanvasMetrics(diagram.pageSettings);
  const widthMm = (m.width / UNITS_PER_MM).toFixed(1);
  const heightMm = (m.height / UNITS_PER_MM).toFixed(1);
  const fontFamily = diagram.pageSettings.fontFamily || 'IBM Plex Sans Arabic';
  const baseFontPx = Math.max(9.5, diagram.pageSettings.fontSizePt * 1.24);
  const labelFontPx = Math.max(8.5, baseFontPx * 0.85);

  const zonesMarkup = diagram.pageSettings.showZoneGuides
    ? `
    <g id="layer-zones">
      <rect x="${m.usableLeft}" y="${m.usableTop}" width="${m.usableRight - m.usableLeft}" height="${m.usableBottom - m.usableTop}" rx="10" ry="10" fill="none" stroke="#CBD5E1" stroke-width="1.2" stroke-dasharray="5 5"/>
      <rect x="${m.centerX - 126}" y="${m.usableTop + 142}" width="252" height="${m.usableBottom - m.usableTop - 274}" rx="10" ry="10" fill="#EFF6FF" fill-opacity="0.34" stroke="#BFDBFE" stroke-width="1.2"/>
      <text x="${m.usableRight - 16}" y="${m.usableTop + 22}" text-anchor="end" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="10.5" font-weight="700" fill="#1E3A8A">منطقة العمليات المركزية (1.0 – 7.0)</text>
    </g>`
    : '';

  const edgesMarkup = edges
    .map((edge) => {
      const pathD = buildEdgeSvgPath(edge);
      const dash = edge.flow.flowType === 'reference' ? ' stroke-dasharray="6.5 4"' : '';
      const arrowPts = buildArrowheadPoints(edge.arrowTip.x, edge.arrowTip.y, edge.arrowAngleRad, 8.5);
      const lblLines = wrapArabicLines(edge.flow.label, 24);
      const lblLineH = labelFontPx * 1.25;
      const lblStartY = edge.labelPosition.y - ((lblLines.length - 1) * lblLineH) / 2 + labelFontPx * 0.32;
      const tspans = lblLines
        .map(
          (ln, li) =>
            `<tspan x="${edge.labelPosition.x.toFixed(1)}" y="${(lblStartY + li * lblLineH).toFixed(1)}">${escXml(ln)}</tspan>`
        )
        .join('');
      return `
      <g id="edge-${escXml(edge.flow.id)}">
        <path d="${pathD}" fill="none" stroke="#FFFFFF" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/>
        <path d="${pathD}" fill="none" stroke="${edge.color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"${dash}/>
        <polygon points="${arrowPts}" fill="${edge.color}"/>
        <text text-anchor="middle" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="${labelFontPx.toFixed(1)}" font-weight="600" fill="#0F172A" stroke="#FFFFFF" stroke-width="4.2" paint-order="stroke">${tspans}</text>
      </g>`;
    })
    .join('\n');

  const nodesMarkup = diagram.nodes.map((n) => renderNodeSvg(n, fontFamily, baseFontPx)).join('\n');

  const legendY = m.height - m.margin - 48;
  const legendW = m.usableRight - m.usableLeft;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${widthMm}mm" height="${heightMm}mm" viewBox="0 0 ${m.width} ${m.height}" xml:lang="ar">
  <rect x="0" y="0" width="${m.width}" height="${m.height}" fill="#FFFFFF"/>

  <g id="layer-header">
    <text x="${m.centerX}" y="${m.margin + 30}" text-anchor="middle" direction="rtl" unicode-bidi="embed" font-family="'Cairo', '${escXml(fontFamily)}', sans-serif" font-size="18" font-weight="700" fill="#142E54">${escXml(diagram.title)}</text>
    <text x="${m.centerX}" y="${m.margin + 56}" text-anchor="middle" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="12.5" fill="#475569">${escXml(diagram.subtitle)}</text>
    <line x1="${m.usableLeft}" y1="${m.margin + 72}" x2="${m.usableRight}" y2="${m.margin + 72}" stroke="#142E54" stroke-width="1.8"/>
  </g>

  ${zonesMarkup}

  <g id="layer-edges">
    ${edgesMarkup}
  </g>

  <g id="layer-nodes">
    ${nodesMarkup}
  </g>

  <g id="layer-legend">
    <rect x="${m.usableLeft}" y="${legendY}" width="${legendW}" height="38" rx="6" ry="6" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
    <text x="${m.usableRight - 16}" y="${legendY + 23}" text-anchor="end" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="10" font-weight="700" fill="#142E54">مفتاح الرموز (Gane &amp; Sarson):</text>

    <rect x="${m.usableRight - 210}" y="${legendY + 10}" width="26" height="18" rx="3" fill="#F1F5F9" stroke="#334155" stroke-width="1.2"/>
    <text x="${m.usableRight - 218}" y="${legendY + 23}" text-anchor="end" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="9.5" fill="#1E293B">كيان خارجي</text>

    <rect x="${m.usableRight - 340}" y="${legendY + 10}" width="28" height="18" rx="4" fill="#F4F8FD" stroke="#142E54" stroke-width="1.2"/>
    <rect x="${m.usableRight - 340}" y="${legendY + 10}" width="28" height="6" rx="2" fill="#142E54"/>
    <text x="${m.usableRight - 348}" y="${legendY + 23}" text-anchor="end" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="9.5" fill="#1E293B">عملية رئيسية</text>

    <rect x="${m.usableRight - 480}" y="${legendY + 10}" width="30" height="18" fill="#F0FAF8" stroke="#0D6E6E" stroke-width="1.2"/>
    <rect x="${m.usableRight - 480}" y="${legendY + 10}" width="9" height="18" fill="#0D6E6E"/>
    <text x="${m.usableRight - 488}" y="${legendY + 23}" text-anchor="end" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="9.5" fill="#1E293B">مخزن بيانات</text>

    <line x1="${m.usableRight - 595}" y1="${legendY + 19}" x2="${m.usableRight - 635}" y2="${legendY + 19}" stroke="#142E54" stroke-width="1.5"/>
    <polygon points="${m.usableRight - 639},${legendY + 19} ${m.usableRight - 632},${legendY + 15.5} ${m.usableRight - 632},${legendY + 22.5}" fill="#142E54"/>
    <text x="${m.usableRight - 645}" y="${legendY + 23}" text-anchor="end" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="9.5" fill="#1E293B">تدفق مباشر</text>

    <line x1="${m.usableRight - 740}" y1="${legendY + 19}" x2="${m.usableRight - 780}" y2="${legendY + 19}" stroke="#0D6E6E" stroke-width="1.5" stroke-dasharray="4 3"/>
    <polygon points="${m.usableRight - 784},${legendY + 19} ${m.usableRight - 777},${legendY + 15.5} ${m.usableRight - 777},${legendY + 22.5}" fill="#0D6E6E"/>
    <text x="${m.usableRight - 790}" y="${legendY + 23}" text-anchor="end" direction="rtl" unicode-bidi="embed" font-family="'${escXml(fontFamily)}', sans-serif" font-size="9.5" fill="#1E293B">قراءة مرجعية</text>
  </g>
</svg>`;
}
