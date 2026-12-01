import JSZip from 'jszip';
import type { DfdDiagram, DfdNode, RoutedEdge } from '../types/dfd';
import { getCanvasMetrics, UNITS_PER_MM } from '../engine/verticalLayout';
import { wrapLabelLines } from '../engine/edgeRouter';

// 1 mm = 36000 EMUs
const EMU_PER_UNIT = Math.round(36000 / UNITS_PER_MM);

function escXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toEmu(units: number): number {
  return Math.round(units * EMU_PER_UNIT);
}

function resolveWordFont(rawFont?: string): string {
  if (!rawFont) return 'Segoe UI';
  const webFonts = new Set(['IBM Plex Sans Arabic', 'Cairo', 'Tajawal', 'Noto Sans Arabic']);
  return webFonts.has(rawFont) ? 'Segoe UI' : rawFont;
}

/**
 * Splits a mixed Arabic/Latin string into directional runs so Word never scrambles
 * embedded ASCII tokens (e.g. "DFD Level 0", "OCR", "SHA-256", "210 × 297 mm")
 * inside an RTL paragraph.
 */
function splitBidiRuns(text: string): Array<{ text: string; isRtl: boolean }> {
  const tokenRegex = /([A-Za-z0-9]+(?:[A-Za-z0-9\s.:×–\-/&+]*[A-Za-z0-9])?)/g;
  const runs: Array<{ text: string; isRtl: boolean }> = [];
  let lastIdx = 0;

  for (const match of text.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIdx) {
      runs.push({ text: text.slice(lastIdx, idx), isRtl: true });
    }
    runs.push({ text: match[0], isRtl: false });
    lastIdx = idx + match[0].length;
  }

  if (lastIdx < text.length) {
    runs.push({ text: text.slice(lastIdx), isRtl: true });
  }

  return runs.length > 0 ? runs : [{ text, isRtl: true }];
}

function buildRtlParagraphs(
  lines: string[],
  fontFamily: string,
  halfPt: number,
  colorHex: string,
  bold: boolean,
  rtl = true,
  lineTwips = 185,
  align: 'center' | 'right' | 'left' = 'center'
): string {
  const jcVal = align === 'right' ? 'right' : align === 'left' ? 'left' : 'center';
  return lines
    .map((line) => {
      const runs = rtl ? splitBidiRuns(line) : [{ text: line, isRtl: false }];
      const runsXml = runs
        .map(
          (run) => `<w:r>
            <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/>${bold ? '<w:b/><w:bCs/>' : ''}<w:color w:val="${colorHex}"/><w:sz w:val="${halfPt}"/><w:szCs w:val="${halfPt}"/>${run.isRtl ? '<w:rtl/>' : ''}</w:rPr>
            <w:t xml:space="preserve">${escXml(run.text)}</w:t>
          </w:r>`
        )
        .join('');

      return `<w:p>
        <w:pPr>${rtl ? '<w:bidi/>' : ''}<w:jc w:val="${jcVal}"/><w:spacing w:before="0" w:after="0" w:line="${lineTwips}" w:lineRule="exact"/></w:pPr>
        ${runsXml}
      </w:p>`;
    })
    .join('');
}

function buildEditableNodeShapes(
  node: DfdNode,
  nextId: () => number,
  fontFamily: string
): string {
  const x = toEmu(node.x);
  const y = toEmu(node.y);
  const w = toEmu(node.width);
  const h = toEmu(node.height);

  if (node.kind === 'process') {
    const headerUnits = 24;
    const headerH = toEmu(headerUnits);
    const bodyH = h - headerH;
    const idBox = nextId();
    const idHdrBg = nextId();
    const idHdrTxt = nextId();
    const idBodyTxt = nextId();
    const titleLines = wrapLabelLines(node.title, 24);

    return `
      <wps:wsp>
        <wps:cNvPr id="${idBox}" name="ProcessBox_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>
          <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 9000"/></a:avLst></a:prstGeom>
          <a:solidFill><a:srgbClr val="F4F8FD"/></a:solidFill>
          <a:ln w="19050"><a:solidFill><a:srgbClr val="142E54"/></a:solidFill></a:ln>
        </wps:spPr>
        <wps:bodyPr/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idHdrBg}" name="ProcessHeaderBg_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${headerH}"/></a:xfrm>
          <a:prstGeom prst="round2SameRect"><a:avLst><a:gd name="adj1" fmla="val 25000"/><a:gd name="adj2" fmla="val 0"/></a:avLst></a:prstGeom>
          <a:solidFill><a:srgbClr val="142E54"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:bodyPr/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idHdrTxt}" name="ProcessHeaderCode_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${headerH}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:noFill/>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:txbx>
          <w:txbxContent>
            ${buildRtlParagraphs([node.code], 'Consolas', 15, 'FFFFFF', true, false, 175)}
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idBodyTxt}" name="ProcessTitle_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y + headerH}"/><a:ext cx="${w}" cy="${bodyH}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:noFill/>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:txbx>
          <w:txbxContent>
            ${buildRtlParagraphs(titleLines, fontFamily, 14, '0F172A', true, true, 175)}
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="14000" tIns="4000" rIns="14000" bIns="4000" anchor="ctr"><a:normAutofit fontScale="82000" lnSpcReduction="10000"/></wps:bodyPr>
      </wps:wsp>`;
  }

  if (node.kind === 'datastore') {
    const idUnits = 34;
    const idW = toEmu(idUnits);
    const idBox = nextId();
    const idCodeBg = nextId();
    const idCodeTxt = nextId();
    const idTxt = nextId();
    const titleLines = wrapLabelLines(node.title, 18);

    return `
      <wps:wsp>
        <wps:cNvPr id="${idBox}" name="DataStore_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="F0FAF8"/></a:solidFill>
          <a:ln w="19050"><a:solidFill><a:srgbClr val="0D6E6E"/></a:solidFill></a:ln>
        </wps:spPr>
        <wps:bodyPr/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idCodeBg}" name="DataStoreCodeBg_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${idW}" cy="${h}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="0D6E6E"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:bodyPr/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idCodeTxt}" name="DataStoreCode_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${idW}" cy="${h}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:noFill/>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:txbx>
          <w:txbxContent>
            ${buildRtlParagraphs([node.code], 'Consolas', 15, 'FFFFFF', true, false, 175)}
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idTxt}" name="DataStoreTitle_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x + idW}" y="${y}"/><a:ext cx="${w - idW}" cy="${h}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:noFill/>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:txbx>
          <w:txbxContent>
            ${buildRtlParagraphs(titleLines, fontFamily, 13, '0F172A', true, true, 160)}
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="8000" tIns="4000" rIns="8000" bIns="4000" anchor="ctr"><a:normAutofit fontScale="80000" lnSpcReduction="12000"/></wps:bodyPr>
      </wps:wsp>`;
  }

  // External Entity
  const idEnt = nextId();
  const idEntTxt = nextId();
  const titleLines = wrapLabelLines(node.title, 18);
  const subParagraphs = node.subtitle
    ? buildRtlParagraphs([node.subtitle], 'Consolas', 12, '475569', false, false, 145)
    : '';

  return `
    <wps:wsp>
      <wps:cNvPr id="${idEnt}" name="EntityBox_${escXml(node.id)}"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst></a:prstGeom>
        <a:solidFill><a:srgbClr val="F1F5F9"/></a:solidFill>
        <a:ln w="19050"><a:solidFill><a:srgbClr val="334155"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${idEntTxt}" name="EntityTitle_${escXml(node.id)}"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          ${buildRtlParagraphs(titleLines, fontFamily, 14, '0F172A', true, true, 175)}
          ${subParagraphs}
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="10000" tIns="4000" rIns="10000" bIns="4000" anchor="ctr"><a:normAutofit fontScale="82000" lnSpcReduction="10000"/></wps:bodyPr>
    </wps:wsp>`;
}

function buildEditableEdgeShape(
  edge: RoutedEdge,
  nextId: () => number,
  fontFamily: string
): string {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;

  edge.segments.forEach((s) => {
    minX = Math.min(minX, s.x1, s.x2);
    minY = Math.min(minY, s.y1, s.y2);
    maxX = Math.max(maxX, s.x1, s.x2);
    maxY = Math.max(maxY, s.y1, s.y2);
    if (s.kind === 'bridge') {
      minX = Math.min(minX, s.cx1, s.cx2);
      minY = Math.min(minY, s.cy1, s.cy2);
      maxX = Math.max(maxX, s.cx1, s.cx2);
      maxY = Math.max(maxY, s.cy1, s.cy2);
    }
  });

  if (!Number.isFinite(minX)) return '';

  const spanX = Math.max(10, maxX - minX);
  const spanY = Math.max(10, maxY - minY);
  const geomW = 10000;
  const geomH = 10000;

  const mapX = (vx: number) => Math.round(((vx - minX) / spanX) * geomW);
  const mapY = (vy: number) => Math.round(((vy - minY) / spanY) * geomH);

  const pathCommands: string[] = [];
  edge.segments.forEach((s, idx) => {
    if (idx === 0) {
      pathCommands.push(`<a:moveTo><a:pt x="${mapX(s.x1)}" y="${mapY(s.y1)}"/></a:moveTo>`);
    }
    if (s.kind === 'line') {
      pathCommands.push(`<a:lnTo><a:pt x="${mapX(s.x2)}" y="${mapY(s.y2)}"/></a:lnTo>`);
    } else {
      pathCommands.push(
        `<a:cubicBezTo><a:pt x="${mapX(s.cx1)}" y="${mapY(s.cy1)}"/><a:pt x="${mapX(s.cx2)}" y="${mapY(s.cy2)}"/><a:pt x="${mapX(s.x2)}" y="${mapY(s.y2)}"/></a:cubicBezTo>`
      );
    }
  });

  const colorHex = edge.color.replace('#', '');
  const dashXml =
    edge.flow.flowType === 'reference'
      ? '<a:prstDash val="dash"/>'
      : '<a:prstDash val="solid"/>';
  const idLine = nextId();
  const idLabel = nextId();

  const lblLines = wrapLabelLines(edge.flow.label, 24);
  const lblW = toEmu(210);
  const lblH = toEmu(lblLines.length > 1 ? 42 : 24);
  const lblX = Math.max(0, toEmu(edge.labelPosition.x) - lblW / 2);
  const lblY = Math.max(0, toEmu(edge.labelPosition.y) - lblH / 2);

  return `
    <wps:wsp>
      <wps:cNvPr id="${idLine}" name="Flow_${escXml(edge.flow.id)}"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(minX)}" y="${toEmu(minY)}"/><a:ext cx="${toEmu(spanX)}" cy="${toEmu(spanY)}"/></a:xfrm>
        <a:custGeom>
          <a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="${geomW}" b="${geomH}"/>
          <a:pathLst>
            <a:path w="${geomW}" h="${geomH}" fill="none" stroke="1">
              ${pathCommands.join('')}
            </a:path>
          </a:pathLst>
        </a:custGeom>
        <a:noFill/>
        <a:ln w="15875" cap="rnd">
          <a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>
          ${dashXml}
          <a:tailEnd type="triangle" w="med" len="med"/>
        </a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${idLabel}" name="FlowLabel_${escXml(edge.flow.id)}"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${lblX}" y="${lblY}"/><a:ext cx="${lblW}" cy="${lblH}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          ${buildRtlParagraphs(lblLines, fontFamily, 13, '0F172A', true, true, 160)}
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit fontScale="82000" lnSpcReduction="10000"/></wps:bodyPr>
    </wps:wsp>`;
}

export async function generateEditableDocx(
  diagram: DfdDiagram,
  edges: RoutedEdge[]
): Promise<Uint8Array> {
  const m = getCanvasMetrics(diagram.pageSettings);
  const widthMm = m.width / UNITS_PER_MM;
  const heightMm = m.height / UNITS_PER_MM;

  const pgW = Math.round(widthMm * 56.6929);
  const pgH = Math.round(heightMm * 56.6929);
  const marTwip = Math.round(diagram.pageSettings.marginMm * 56.6929);

  // Entire page content (Header + Zones + Edges + Nodes + Legend) lives inside one exact-fit A4 Group
  const contentWidthUnits = m.width - m.margin * 2;
  const contentHeightUnits = m.height - m.margin * 2;
  const grpCx = toEmu(contentWidthUnits);
  const grpCy = toEmu(contentHeightUnits);

  let idCounter = 10;
  const nextId = () => idCounter++;

  const shiftX = (v: number) => v - m.margin;
  const shiftY = (v: number) => v - m.margin;

  const shiftedEdges = edges.map((e) => ({
    ...e,
    labelPosition: { x: shiftX(e.labelPosition.x), y: shiftY(e.labelPosition.y) },
    segments: e.segments.map((s) =>
      s.kind === 'line'
        ? {
            ...s,
            x1: shiftX(s.x1),
            y1: shiftY(s.y1),
            x2: shiftX(s.x2),
            y2: shiftY(s.y2),
          }
        : {
            ...s,
            x1: shiftX(s.x1),
            y1: shiftY(s.y1),
            cx1: shiftX(s.cx1),
            cy1: shiftY(s.cy1),
            cx2: shiftX(s.cx2),
            cy2: shiftY(s.cy2),
            x2: shiftX(s.x2),
            y2: shiftY(s.y2),
          }
    ),
  }));

  const shiftedNodes = diagram.nodes.map((n) => ({
    ...n,
    x: shiftX(n.x),
    y: shiftY(n.y),
  }));

  const fontFamily = resolveWordFont(diagram.pageSettings.fontFamily);

  // Header inside DrawingML group (guaranteed zero page-overflow and zero BiDi scrambling)
  const hdrTitleId = nextId();
  const hdrLineId = nextId();
  const headerXml = `
    <wps:wsp>
      <wps:cNvPr id="${hdrTitleId}" name="DiagramHeader"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="0" y="0"/><a:ext cx="${grpCx}" cy="${toEmu(68)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          ${buildRtlParagraphs([diagram.title], fontFamily, 20, '142E54', true, true, 260)}
          ${buildRtlParagraphs([diagram.subtitle], fontFamily, 14, '475569', false, true, 200)}
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit fontScale="85000" lnSpcReduction="10000"/></wps:bodyPr>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${hdrLineId}" name="HeaderDivider"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="0" y="${toEmu(71)}"/><a:ext cx="${grpCx}" cy="19050"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:solidFill><a:srgbClr val="142E54"/></a:solidFill>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>`;

  const zonesXml = diagram.pageSettings.showZoneGuides
    ? `
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="OuterFrame"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="0" y="${toEmu(shiftY(m.usableTop))}"/><a:ext cx="${grpCx}" cy="${toEmu(m.usableBottom - m.usableTop)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 1200"/></a:avLst></a:prstGeom>
        <a:noFill/>
        <a:ln w="12700"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill><a:prstDash val="dash"/></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="CentralProcessZone"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(shiftX(m.centerX - 126))}" y="${toEmu(shiftY(m.usableTop + 142))}"/><a:ext cx="${toEmu(252)}" cy="${toEmu(m.usableBottom - m.usableTop - 274)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 2000"/></a:avLst></a:prstGeom>
        <a:solidFill><a:srgbClr val="EFF6FF"/><a:alpha val="35000"/></a:solidFill>
        <a:ln w="12700"><a:solidFill><a:srgbClr val="BFDBFE"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="CentralZoneLabel"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 290)}" y="${toEmu(shiftY(m.usableTop + 8))}"/><a:ext cx="${toEmu(274)}" cy="${toEmu(24)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          ${buildRtlParagraphs(['منطقة العمليات المركزية (1.0 – 7.0)'], fontFamily, 14, '1E3A8A', true, true, 175, 'right')}
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
    </wps:wsp>`
    : '';

  const edgesXml = shiftedEdges
    .map((e) => buildEditableEdgeShape(e, nextId, fontFamily))
    .join('\n');
  const nodesXml = shiftedNodes
    .map((n) => buildEditableNodeShapes(n, nextId, fontFamily))
    .join('\n');

  const legendUnitsY = contentHeightUnits - 44;
  const legendY = toEmu(legendUnitsY);
  const legendXml = `
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendBar"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="0" y="${legendY}"/><a:ext cx="${grpCx}" cy="${toEmu(40)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 8000"/></a:avLst></a:prstGeom>
        <a:solidFill><a:srgbClr val="F8FAFC"/></a:solidFill>
        <a:ln w="12700"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          ${buildRtlParagraphs(
            ['مفتاح الرموز (Gane & Sarson):'],
            fontFamily,
            15,
            '142E54',
            true,
            true,
            180,
            'right'
          )}
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="24000" tIns="4000" rIns="42000" bIns="4000" anchor="ctr"/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendEntityIcon"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 260)}" y="${toEmu(legendUnitsY + 11)}"/><a:ext cx="${toEmu(26)}" cy="${toEmu(18)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom>
        <a:solidFill><a:srgbClr val="F1F5F9"/></a:solidFill>
        <a:ln w="15240"><a:solidFill><a:srgbClr val="334155"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendEntityLabel"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 380)}" y="${toEmu(legendUnitsY + 6)}"/><a:ext cx="${toEmu(114)}" cy="${toEmu(28)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>${buildRtlParagraphs(['كيان خارجي'], fontFamily, 14, '1E293B', true, true, 165, 'right')}</w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendProcIcon"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 430)}" y="${toEmu(legendUnitsY + 11)}"/><a:ext cx="${toEmu(28)}" cy="${toEmu(18)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 15000"/></a:avLst></a:prstGeom>
        <a:solidFill><a:srgbClr val="F4F8FD"/></a:solidFill>
        <a:ln w="15240"><a:solidFill><a:srgbClr val="142E54"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendProcTop"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 430)}" y="${toEmu(legendUnitsY + 11)}"/><a:ext cx="${toEmu(28)}" cy="${toEmu(6)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:solidFill><a:srgbClr val="142E54"/></a:solidFill>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendProcLabel"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 560)}" y="${toEmu(legendUnitsY + 6)}"/><a:ext cx="${toEmu(124)}" cy="${toEmu(28)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>${buildRtlParagraphs(['عملية رئيسية'], fontFamily, 14, '1E293B', true, true, 165, 'right')}</w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendStoreIcon"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 610)}" y="${toEmu(legendUnitsY + 11)}"/><a:ext cx="${toEmu(30)}" cy="${toEmu(18)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:solidFill><a:srgbClr val="F0FAF8"/></a:solidFill>
        <a:ln w="15240"><a:solidFill><a:srgbClr val="0D6E6E"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendStoreCode"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 610)}" y="${toEmu(legendUnitsY + 11)}"/><a:ext cx="${toEmu(9)}" cy="${toEmu(18)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:solidFill><a:srgbClr val="0D6E6E"/></a:solidFill>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendStoreLabel"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 740)}" y="${toEmu(legendUnitsY + 6)}"/><a:ext cx="${toEmu(124)}" cy="${toEmu(28)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>${buildRtlParagraphs(['مخزن بيانات'], fontFamily, 14, '1E293B', true, true, 165, 'right')}</w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendDirectArrow"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 815)}" y="${toEmu(legendUnitsY + 19)}"/><a:ext cx="${toEmu(46)}" cy="${toEmu(2)}"/></a:xfrm>
        <a:custGeom>
          <a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="1000" b="100"/>
          <a:pathLst><a:path w="1000" h="100" fill="none" stroke="1"><a:moveTo><a:pt x="1000" y="50"/></a:moveTo><a:lnTo><a:pt x="0" y="50"/></a:lnTo></a:path></a:pathLst>
        </a:custGeom>
        <a:noFill/>
        <a:ln w="19050"><a:solidFill><a:srgbClr val="142E54"/></a:solidFill><a:tailEnd type="triangle" w="med" len="med"/></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendDirectLabel"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 940)}" y="${toEmu(legendUnitsY + 6)}"/><a:ext cx="${toEmu(118)}" cy="${toEmu(28)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>${buildRtlParagraphs(['تدفق مباشر'], fontFamily, 14, '1E293B', true, true, 165, 'right')}</w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendRefArrow"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(contentWidthUnits - 1015)}" y="${toEmu(legendUnitsY + 19)}"/><a:ext cx="${toEmu(46)}" cy="${toEmu(2)}"/></a:xfrm>
        <a:custGeom>
          <a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="1000" b="100"/>
          <a:pathLst><a:path w="1000" h="100" fill="none" stroke="1"><a:moveTo><a:pt x="1000" y="50"/></a:moveTo><a:lnTo><a:pt x="0" y="50"/></a:lnTo></a:path></a:pathLst>
        </a:custGeom>
        <a:noFill/>
        <a:ln w="19050"><a:solidFill><a:srgbClr val="0D6E6E"/></a:solidFill><a:prstDash val="dash"/><a:tailEnd type="triangle" w="med" len="med"/></a:ln>
      </wps:spPr>
      <wps:bodyPr/>
    </wps:wsp>
    <wps:wsp>
      <wps:cNvPr id="${nextId()}" name="LegendRefLabel"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${toEmu(18)}" y="${toEmu(legendUnitsY + 6)}"/><a:ext cx="${toEmu(contentWidthUnits - 1040)}" cy="${toEmu(28)}"/></a:xfrm>
        <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
        <a:noFill/>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>${buildRtlParagraphs(['قراءة مرجعية'], fontFamily, 14, '1E293B', true, true, 165, 'right')}</w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/>
    </wps:wsp>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup"
  xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"
  xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
  mc:Ignorable="wpg wps">
  <w:body>
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>
      <w:r>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0">
            <wp:extent cx="${grpCx}" cy="${grpCy}"/>
            <wp:effectExtent l="0" t="0" r="0" b="0"/>
            <wp:docPr id="1" name="DFD_Portrait_Diagram"/>
            <wp:cNvGraphicFramePr/>
            <a:graphic>
              <a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup">
                <wpg:wgp>
                  <wpg:cNvGrpSpPr/>
                  <wpg:grpSpPr>
                    <a:xfrm>
                      <a:off x="0" y="0"/>
                      <a:ext cx="${grpCx}" cy="${grpCy}"/>
                      <a:chOff x="0" y="0"/>
                      <a:chExt cx="${grpCx}" cy="${grpCy}"/>
                    </a:xfrm>
                  </wpg:grpSpPr>
                  ${headerXml}
                  ${zonesXml}
                  ${edgesXml}
                  ${nodesXml}
                  ${legendXml}
                </wpg:wgp>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>
    </w:p>
    <w:sectPr>
      <w:pgSz w:w="${pgW}" w:h="${pgH}" w:orient="${diagram.pageSettings.orientation}"/>
      <w:pgMar w:top="${marTwip}" w:right="${marTwip}" w:bottom="${marTwip}" w:left="${marTwip}" w:header="0" w:footer="0" w:gutter="0"/>
      <w:bidi/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>`;

  const settingsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:compat>
    <w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word/2013/wordml" w:val="15"/>
  </w:compat>
</w:settings>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:bidi/><w:spacing w:before="0" w:after="0" w:line="220" w:lineRule="auto"/></w:pPr>
    <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/></w:rPr>
  </w:style>
</w:styles>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/settings.xml', settingsXml);
  zip.file('word/_rels/document.xml.rels', docRelsXml);

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
