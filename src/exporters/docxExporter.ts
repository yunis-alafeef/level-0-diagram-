import JSZip from 'jszip';
import type { DfdDiagram, DfdNode, RoutedEdge } from '../types/dfd';
import { getCanvasMetrics, UNITS_PER_MM } from '../engine/verticalLayout';

// 1 mm = 36000 EMUs; 1 logical unit = 1/5 mm = 7200 EMUs
const EMU_PER_UNIT = Math.round(36000 / UNITS_PER_MM); // 7200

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

function buildEditableNodeShapes(
  node: DfdNode,
  nextId: () => number,
  fontPt: number,
  fontFamily: string
): string {
  const x = toEmu(node.x);
  const y = toEmu(node.y);
  const w = toEmu(node.width);
  const h = toEmu(node.height);
  const pt100 = Math.round(fontPt * 100);

  if (node.kind === 'process') {
    const headerH = toEmu(22);
    const idMain = nextId();
    const idHdr = nextId();
    return `
      <wps:wsp>
        <wps:cNvPr id="${idMain}" name="Process_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>
          <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom>
          <a:solidFill><a:srgbClr val="F4F8FD"/></a:solidFill>
          <a:ln w="19050"><a:solidFill><a:srgbClr val="142E54"/></a:solidFill></a:ln>
        </wps:spPr>
        <wps:txbx>
          <w:txbxContent>
            <w:p>
              <w:pPr><w:bidi/><w:jc w:val="center"/><w:spacing w:before="280" w:after="0"/></w:pPr>
              <w:r>
                <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:b/><w:color w:val="0F172A"/><w:sz w:val="${Math.round(fontPt * 2)}"/><w:szCs w:val="${Math.round(fontPt * 2)}"/><w:rtl/></w:rPr>
                <w:t>${escXml(node.title)}</w:t>
              </w:r>
            </w:p>
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="45720" tIns="22860" rIns="45720" bIns="22860" anchor="ctr"/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idHdr}" name="ProcessHeader_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${headerH}"/></a:xfrm>
          <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom>
          <a:solidFill><a:srgbClr val="142E54"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:txbx>
          <w:txbxContent>
            <w:p>
              <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>
              <w:r>
                <w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="${Math.round(fontPt * 2)}"/><w:szCs w:val="${Math.round(fontPt * 2)}"/></w:rPr>
                <w:t>${escXml(node.code)}</w:t>
              </w:r>
            </w:p>
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="none" lIns="18000" tIns="9000" rIns="18000" bIns="9000" anchor="ctr"/>
      </wps:wsp>`;
  }

  if (node.kind === 'datastore') {
    const idW = toEmu(34);
    const idBox = nextId();
    const idCode = nextId();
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
        <wps:txbx>
          <w:txbxContent>
            <w:p>
              <w:pPr><w:bidi/><w:jc w:val="center"/><w:ind w:left="480"/><w:spacing w:before="0" w:after="0"/></w:pPr>
              <w:r>
                <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:b/><w:color w:val="0F172A"/><w:sz w:val="${Math.round(fontPt * 1.85)}"/><w:szCs w:val="${Math.round(fontPt * 1.85)}"/><w:rtl/></w:rPr>
                <w:t>${escXml(node.title)}</w:t>
              </w:r>
            </w:p>
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="36000" tIns="18000" rIns="36000" bIns="18000" anchor="ctr"/>
      </wps:wsp>
      <wps:wsp>
        <wps:cNvPr id="${idCode}" name="DataStoreCode_${escXml(node.code)}"/>
        <wps:cNvSpPr/>
        <wps:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${idW}" cy="${h}"/></a:xfrm>
          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
          <a:solidFill><a:srgbClr val="0D6E6E"/></a:solidFill>
          <a:ln><a:noFill/></a:ln>
        </wps:spPr>
        <wps:txbx>
          <w:txbxContent>
            <w:p>
              <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>
              <w:r>
                <w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="${Math.round(fontPt * 1.9)}"/><w:szCs w:val="${Math.round(fontPt * 1.9)}"/></w:rPr>
                <w:t>${escXml(node.code)}</w:t>
              </w:r>
            </w:p>
          </w:txbxContent>
        </wps:txbx>
        <wps:bodyPr rot="0" vert="horz" wrap="none" lIns="9000" tIns="9000" rIns="9000" bIns="9000" anchor="ctr"/>
      </wps:wsp>`;
  }

  // External Entity
  const idEnt = nextId();
  return `
    <wps:wsp>
      <wps:cNvPr id="${idEnt}" name="Entity_${escXml(node.id)}"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst></a:prstGeom>
        <a:solidFill><a:srgbClr val="F1F5F9"/></a:solidFill>
        <a:ln w="19050"><a:solidFill><a:srgbClr val="334155"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          <w:p>
            <w:pPr><w:bidi/><w:jc w:val="center"/><w:spacing w:before="0" w:after="20"/></w:pPr>
            <w:r>
              <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:b/><w:color w:val="0F172A"/><w:sz w:val="${Math.round(fontPt * 2)}"/><w:szCs w:val="${Math.round(fontPt * 2)}"/><w:rtl/></w:rPr>
              <w:t>${escXml(node.title)}</w:t>
            </w:r>
          </w:p>
          ${
            node.subtitle
              ? `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}"/><w:color w:val="475569"/><w:sz w:val="${Math.max(12, Math.round(pt100 / 70))}"/><w:szCs w:val="${Math.max(12, Math.round(pt100 / 70))}"/></w:rPr><w:t>${escXml(node.subtitle)}</w:t></w:r></w:p>`
              : ''
          }
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="27000" tIns="18000" rIns="27000" bIns="18000" anchor="ctr"/>
    </wps:wsp>`;
}

function buildEditableEdgeShape(
  edge: RoutedEdge,
  nextId: () => number,
  fontPt: number,
  fontFamily: string
): string {
  // Compute bounding box of all path points & bridge control points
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
  const dashXml = edge.flow.flowType === 'reference' ? '<a:prstDash val="dash"/>' : '<a:prstDash val="solid"/>';
  const idLine = nextId();
  const idLabel = nextId();

  const lblW = toEmu(130);
  const lblH = toEmu(22);
  const lblX = toEmu(edge.labelPosition.x) - lblW / 2;
  const lblY = toEmu(edge.labelPosition.y) - lblH / 2;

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
        <a:ln w="16510" cap="rnd">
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
        <a:solidFill><a:srgbClr val="FFFFFF"/><a:alpha val="85000"/></a:solidFill>
        <a:ln><a:noFill/></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          <w:p>
            <w:pPr><w:bidi/><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>
            <w:r>
              <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:b/><w:color w:val="0F172A"/><w:sz w:val="${Math.max(13, Math.round(fontPt * 1.65))}"/><w:szCs w:val="${Math.max(13, Math.round(fontPt * 1.65))}"/><w:rtl/></w:rPr>
              <w:t>${escXml(edge.flow.label)}</w:t>
            </w:r>
          </w:p>
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="9000" tIns="0" rIns="9000" bIns="0" anchor="ctr"/>
    </wps:wsp>`;
}

export async function generateEditableDocx(diagram: DfdDiagram, edges: RoutedEdge[]): Promise<Uint8Array> {
  const m = getCanvasMetrics(diagram.pageSettings);
  const widthMm = m.width / UNITS_PER_MM;
  const heightMm = m.height / UNITS_PER_MM;

  // Word twips: 1 mm = 56.6929 twips
  const pgW = Math.round(widthMm * 56.6929);
  const pgH = Math.round(heightMm * 56.6929);
  const marTwip = Math.round(diagram.pageSettings.marginMm * 56.6929);

  // Drawing group fills usable page body (leaving room for Word header paragraphs)
  const contentWidthUnits = m.width - m.margin * 2;
  const contentHeightUnits = m.height - m.margin * 2 - 64;
  const grpCx = toEmu(contentWidthUnits);
  const grpCy = toEmu(contentHeightUnits);

  // Offset every shape inside the DrawingML group relative to (m.margin, m.margin + 64)
  let idCounter = 10;
  const nextId = () => idCounter++;

  const shiftedEdges = edges.map((e) => ({
    ...e,
    labelPosition: { x: e.labelPosition.x - m.margin, y: e.labelPosition.y - (m.margin + 64) },
    segments: e.segments.map((s) =>
      s.kind === 'line'
        ? { ...s, x1: s.x1 - m.margin, y1: s.y1 - (m.margin + 64), x2: s.x2 - m.margin, y2: s.y2 - (m.margin + 64) }
        : {
            ...s,
            x1: s.x1 - m.margin,
            y1: s.y1 - (m.margin + 64),
            cx1: s.cx1 - m.margin,
            cy1: s.cy1 - (m.margin + 64),
            cx2: s.cx2 - m.margin,
            cy2: s.cy2 - (m.margin + 64),
            x2: s.x2 - m.margin,
            y2: s.y2 - (m.margin + 64),
          }
    ),
  }));

  const shiftedNodes = diagram.nodes.map((n) => ({
    ...n,
    x: n.x - m.margin,
    y: n.y - (m.margin + 64),
  }));

  const fontFamily = diagram.pageSettings.fontFamily || 'Segoe UI';
  const fontPt = diagram.pageSettings.fontSizePt;

  const edgesXml = shiftedEdges
    .map((e) => buildEditableEdgeShape(e, nextId, fontPt, fontFamily))
    .join('\n');
  const nodesXml = shiftedNodes
    .map((n) => buildEditableNodeShapes(n, nextId, fontPt, fontFamily))
    .join('\n');

  const legendId = nextId();
  const legendY = toEmu(contentHeightUnits - 38);
  const legendXml = `
    <wps:wsp>
      <wps:cNvPr id="${legendId}" name="LegendBar"/>
      <wps:cNvSpPr/>
      <wps:spPr>
        <a:xfrm><a:off x="0" y="${legendY}"/><a:ext cx="${grpCx}" cy="${toEmu(34)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 8000"/></a:avLst></a:prstGeom>
        <a:solidFill><a:srgbClr val="F8FAFC"/></a:solidFill>
        <a:ln w="12700"><a:solidFill><a:srgbClr val="CBD5E1"/></a:solidFill></a:ln>
      </wps:spPr>
      <wps:txbx>
        <w:txbxContent>
          <w:p>
            <w:pPr><w:bidi/><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>
            <w:r>
              <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:b/><w:color w:val="142E54"/><w:sz w:val="17"/><w:szCs w:val="17"/><w:rtl/></w:rPr>
              <w:t>مفتاح الرموز (Gane &amp; Sarson):   [■ عملية رئيسية]   [▬ مخزن بيانات]   [□ كيان خارجي]   [← تدفق مباشر]   [⇠ قراءة مرجعية متقطعة]</w:t>
            </w:r>
          </w:p>
        </w:txbxContent>
      </wps:txbx>
      <wps:bodyPr rot="0" vert="horz" wrap="square" lIns="36000" tIns="18000" rIns="36000" bIns="18000" anchor="ctr"/>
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
      <w:pPr><w:bidi/><w:jc w:val="center"/><w:spacing w:before="0" w:after="40"/></w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:b/><w:color w:val="142E54"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:rtl/></w:rPr>
        <w:t>${escXml(diagram.title)}</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr><w:bidi/><w:jc w:val="center"/><w:spacing w:before="0" w:after="80"/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="142E54"/></w:pBdr></w:pPr>
      <w:r>
        <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:color w:val="475569"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:rtl/></w:rPr>
        <w:t>${escXml(diagram.subtitle)}</w:t>
      </w:r>
    </w:p>
    <w:p>
      <w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>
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
      <w:pgMar w:top="${marTwip}" w:right="${marTwip}" w:bottom="${marTwip}" w:left="${marTwip}" w:header="400" w:footer="400" w:gutter="0"/>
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
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:bidi/></w:pPr>
    <w:rPr><w:rFonts w:ascii="${escXml(fontFamily)}" w:hAnsi="${escXml(fontFamily)}" w:cs="${escXml(fontFamily)}"/><w:rtl/></w:rPr>
  </w:style>
</w:styles>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', stylesXml);
  zip.file('word/_rels/document.xml.rels', docRelsXml);

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
