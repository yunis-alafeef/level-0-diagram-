import type { DfdDiagram, RoutedEdge } from '../types/dfd';
import { getCanvasMetrics, UNITS_PER_MM } from '../engine/verticalLayout';

/**
 * Pure TypeScript MS-EMF (Enhanced Metafile) Binary Vector Generator.
 * Emits zero raster bitmaps — all shapes, Bezier Edge Bridges, arrowheads,
 * and UTF-16LE Arabic RTL text labels are native GDI vector records.
 */

const EMR_HEADER = 1;
const EMR_POLYBEZIER = 2;
const EMR_POLYGON = 3;
const EMR_POLYLINE = 4;
const EMR_SETWINDOWEXTEX = 9;
const EMR_SETVIEWPORTEXTEX = 11;
const EMR_EOF = 14;
const EMR_SETMAPMODE = 17;
const EMR_SETBKMODE = 18;
const EMR_SETTEXTALIGN = 22;
const EMR_SETTEXTCOLOR = 24;
const EMR_SELECTOBJECT = 37;
const EMR_CREATEPEN = 38;
const EMR_CREATEBRUSHINDIRECT = 39;
const EMR_DELETEOBJECT = 40;
const EMR_RECTANGLE = 43;
const EMR_ROUNDRECT = 44;
const EMR_EXTCREATEFONTINDIRECTW = 82;
const EMR_EXTTEXTOUTW = 84;

const MM_ANISOTROPIC = 8;
const TRANSPARENT = 1;
const PS_SOLID = 0;
const PS_DASH = 1;
const PS_NULL = 5;
const BS_SOLID = 0;
const BS_HOLLOW = 1;
const GM_ADVANCED = 2;
const ARABIC_CHARSET = 178;
const TA_CENTER = 6;
const TA_RIGHT = 2;
const TA_TOP = 0;
const TA_BASELINE = 24;
const TA_RTLREADING = 256;
const ETO_RTLREADING = 0x0080;

function hexToColorRef(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return (b << 16) | (g << 8) | r;
}

class BinaryWriter {
  private buf: number[] = [];

  get length(): number {
    return this.buf.length;
  }

  writeUint32(val: number): void {
    const v = val >>> 0;
    this.buf.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  }

  writeInt32(val: number): void {
    this.writeUint32(val | 0);
  }

  writeUint16(val: number): void {
    const v = val & 0xffff;
    this.buf.push(v & 0xff, (v >>> 8) & 0xff);
  }

  writeUint8(val: number): void {
    this.buf.push(val & 0xff);
  }

  writeFloat32(val: number): void {
    const ab = new ArrayBuffer(4);
    new DataView(ab).setFloat32(0, val, true);
    const bytes = new Uint8Array(ab);
    for (let i = 0; i < 4; i++) this.buf.push(bytes[i]);
  }

  writeUtf16Fixed(str: string, charCount: number): void {
    for (let i = 0; i < charCount; i++) {
      const code = i < str.length ? str.charCodeAt(i) : 0;
      this.writeUint16(code);
    }
  }

  writeZeros(count: number): void {
    for (let i = 0; i < count; i++) this.buf.push(0);
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.buf);
  }
}

function wrapTextLines(text: string, maxChars: number): string[] {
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

export function generateVectorEmf(diagram: DfdDiagram, edges: RoutedEdge[]): Uint8Array {
  const m = getCanvasMetrics(diagram.pageSettings);
  // Scale logical coordinates by 2x for crisp integer GDI precision (A4: 2100 x 2970)
  const S = 2;
  const W = m.width * S;
  const H = m.height * S;
  const widthMm = Math.round(m.width / UNITS_PER_MM);
  const heightMm = Math.round(m.height / UNITS_PER_MM);

  const records: Uint8Array[] = [];
  let nextHandle = 1;
  const createdHandles: number[] = [];

  const pushRec = (type: number, writeBody: (w: BinaryWriter) => void) => {
    const body = new BinaryWriter();
    writeBody(body);
    const pad = (4 - (body.length % 4)) % 4;
    if (pad > 0) body.writeZeros(pad);
    const totalSize = 8 + body.length;
    const rec = new BinaryWriter();
    rec.writeUint32(type);
    rec.writeUint32(totalSize);
    const arr = new Uint8Array(totalSize);
    arr.set(rec.toUint8Array(), 0);
    arr.set(body.toUint8Array(), 8);
    records.push(arr);
  };

  const createPen = (style: number, width: number, hexColor: string): number => {
    const h = nextHandle++;
    createdHandles.push(h);
    pushRec(EMR_CREATEPEN, (w) => {
      w.writeUint32(h);
      w.writeUint32(style);
      w.writeInt32(width);
      w.writeInt32(0);
      w.writeUint32(hexToColorRef(hexColor));
    });
    return h;
  };

  const createBrush = (style: number, hexColor: string): number => {
    const h = nextHandle++;
    createdHandles.push(h);
    pushRec(EMR_CREATEBRUSHINDIRECT, (w) => {
      w.writeUint32(h);
      w.writeUint32(style);
      w.writeUint32(hexToColorRef(hexColor));
      w.writeUint32(0);
    });
    return h;
  };

  const createFont = (heightPx: number, bold: boolean, faceName: string): number => {
    const h = nextHandle++;
    createdHandles.push(h);
    pushRec(EMR_EXTCREATEFONTINDIRECTW, (w) => {
      w.writeUint32(h);
      w.writeInt32(-Math.round(heightPx)); // negative = character height
      w.writeInt32(0); // width
      w.writeInt32(0); // escapement
      w.writeInt32(0); // orientation
      w.writeInt32(bold ? 700 : 400); // weight
      w.writeUint8(0); // italic
      w.writeUint8(0); // underline
      w.writeUint8(0); // strikeout
      w.writeUint8(ARABIC_CHARSET);
      w.writeUint8(0); // out precision
      w.writeUint8(0); // clip precision
      w.writeUint8(5); // ClearType quality
      w.writeUint8(0); // pitch and family
      w.writeUtf16Fixed(faceName, 32); // 64 bytes
      w.writeUtf16Fixed(faceName, 64); // elfFullName 128 bytes
      w.writeUtf16Fixed(bold ? 'Bold' : 'Regular', 32); // elfStyle 64 bytes
      w.writeZeros(28); // version..panose padding (total body = 324 -> record = 332 bytes)
    });
    return h;
  };

  const selectObj = (h: number) => {
    pushRec(EMR_SELECTOBJECT, (w) => w.writeUint32(h));
  };

  const setTextColor = (hex: string) => {
    pushRec(EMR_SETTEXTCOLOR, (w) => w.writeUint32(hexToColorRef(hex)));
  };

  const setTextAlign = (flags: number) => {
    pushRec(EMR_SETTEXTALIGN, (w) => w.writeUint32(flags));
  };

  const drawRect = (x1: number, y1: number, x2: number, y2: number) => {
    pushRec(EMR_RECTANGLE, (w) => {
      w.writeInt32(Math.round(x1 * S));
      w.writeInt32(Math.round(y1 * S));
      w.writeInt32(Math.round(x2 * S));
      w.writeInt32(Math.round(y2 * S));
    });
  };

  const drawRoundRect = (x1: number, y1: number, x2: number, y2: number, rx: number, ry: number) => {
    pushRec(EMR_ROUNDRECT, (w) => {
      w.writeInt32(Math.round(x1 * S));
      w.writeInt32(Math.round(y1 * S));
      w.writeInt32(Math.round(x2 * S));
      w.writeInt32(Math.round(y2 * S));
      w.writeInt32(Math.round(rx * S * 2));
      w.writeInt32(Math.round(ry * S * 2));
    });
  };

  const drawPolyline = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length < 2) return;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const scaled = pts.map((p) => {
      const sx = Math.round(p.x * S);
      const sy = Math.round(p.y * S);
      minX = Math.min(minX, sx);
      minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx);
      maxY = Math.max(maxY, sy);
      return { x: sx, y: sy };
    });
    pushRec(EMR_POLYLINE, (w) => {
      w.writeInt32(minX);
      w.writeInt32(minY);
      w.writeInt32(maxX);
      w.writeInt32(maxY);
      w.writeUint32(scaled.length);
      scaled.forEach((p) => {
        w.writeInt32(p.x);
        w.writeInt32(p.y);
      });
    });
  };

  const drawPolygon = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length < 3) return;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const scaled = pts.map((p) => {
      const sx = Math.round(p.x * S);
      const sy = Math.round(p.y * S);
      minX = Math.min(minX, sx);
      minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx);
      maxY = Math.max(maxY, sy);
      return { x: sx, y: sy };
    });
    pushRec(EMR_POLYGON, (w) => {
      w.writeInt32(minX);
      w.writeInt32(minY);
      w.writeInt32(maxX);
      w.writeInt32(maxY);
      w.writeUint32(scaled.length);
      scaled.forEach((p) => {
        w.writeInt32(p.x);
        w.writeInt32(p.y);
      });
    });
  };

  const drawPolyBezier = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length < 4) return;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const scaled = pts.map((p) => {
      const sx = Math.round(p.x * S);
      const sy = Math.round(p.y * S);
      minX = Math.min(minX, sx);
      minY = Math.min(minY, sy);
      maxX = Math.max(maxX, sx);
      maxY = Math.max(maxY, sy);
      return { x: sx, y: sy };
    });
    pushRec(EMR_POLYBEZIER, (w) => {
      w.writeInt32(minX);
      w.writeInt32(minY);
      w.writeInt32(maxX);
      w.writeInt32(maxY);
      w.writeUint32(scaled.length);
      scaled.forEach((p) => {
        w.writeInt32(p.x);
        w.writeInt32(p.y);
      });
    });
  };

  const drawText = (text: string, x: number, y: number, rtl = true) => {
    if (!text) return;
    pushRec(EMR_EXTTEXTOUTW, (w) => {
      const sx = Math.round(x * S);
      const sy = Math.round(y * S);
      w.writeInt32(0);
      w.writeInt32(0);
      w.writeInt32(W);
      w.writeInt32(H);
      w.writeUint32(GM_ADVANCED);
      w.writeFloat32(1.0);
      w.writeFloat32(1.0);
      // EmrText header starts at offset 36 inside record; string starts at offset 76
      w.writeInt32(sx);
      w.writeInt32(sy);
      w.writeUint32(text.length);
      w.writeUint32(76); // offString from start of record
      w.writeUint32(rtl ? ETO_RTLREADING : 0);
      w.writeInt32(0);
      w.writeInt32(0);
      w.writeInt32(0);
      w.writeInt32(0);
      w.writeUint32(0); // offDx = 0
      w.writeUtf16Fixed(text, text.length);
    });
  };

  // Setup coordinate space & modes
  pushRec(EMR_SETMAPMODE, (w) => w.writeUint32(MM_ANISOTROPIC));
  pushRec(EMR_SETWINDOWEXTEX, (w) => {
    w.writeInt32(W);
    w.writeInt32(H);
  });
  pushRec(EMR_SETVIEWPORTEXTEX, (w) => {
    w.writeInt32(W);
    w.writeInt32(H);
  });
  pushRec(EMR_SETBKMODE, (w) => w.writeUint32(TRANSPARENT));

  // GDI Pens, Brushes & Fonts
  const nullPen = createPen(PS_NULL, 0, '#000000');
  const navyPen = createPen(PS_SOLID, 3, '#142E54');
  const tealPen = createPen(PS_SOLID, 3, '#0D6E6E');
  const tealDashPen = createPen(PS_DASH, 2, '#0D6E6E');
  const slatePen = createPen(PS_SOLID, 3, '#334155');
  const accentSlatePen = createPen(PS_SOLID, 2, '#64748B');
  const zoneDashPen = createPen(PS_DASH, 2, '#CBD5E1');
  const zoneBluePen = createPen(PS_SOLID, 2, '#BFDBFE');

  const whiteBrush = createBrush(BS_SOLID, '#FFFFFF');
  const hollowBrush = createBrush(BS_HOLLOW, '#FFFFFF');
  const navyBrush = createBrush(BS_SOLID, '#142E54');
  const navyTintBrush = createBrush(BS_SOLID, '#F4F8FD');
  const tealBrush = createBrush(BS_SOLID, '#0D6E6E');
  const tealTintBrush = createBrush(BS_SOLID, '#F0FAF8');
  const entityBrush = createBrush(BS_SOLID, '#F1F5F9');
  const legendBrush = createBrush(BS_SOLID, '#F8FAFC');
  const zoneBlueTint = createBrush(BS_SOLID, '#EFF6FF');

  const baseFontPx = Math.max(9.5, diagram.pageSettings.fontSizePt * 1.24) * S;
  const titleFont = createFont(18 * S, true, 'Segoe UI');
  const subFont = createFont(12.5 * S, false, 'Segoe UI');
  const bodyBoldFont = createFont(baseFontPx * 1.0, true, 'Segoe UI');
  const bodyRegFont = createFont(baseFontPx * 0.94, false, 'Segoe UI');
  const labelFont = createFont(baseFontPx * 0.85, true, 'Segoe UI');
  const smallFont = createFont(baseFontPx * 0.78, false, 'Segoe UI');

  // 1. White page background
  selectObj(nullPen);
  selectObj(whiteBrush);
  drawRect(0, 0, m.width, m.height);

  // 2. Header Title & Subtitle
  setTextAlign(TA_CENTER | TA_BASELINE | TA_RTLREADING);
  selectObj(titleFont);
  setTextColor('#142E54');
  drawText(diagram.title, m.centerX, m.margin + 30, true);

  selectObj(subFont);
  setTextColor('#475569');
  drawText(diagram.subtitle, m.centerX, m.margin + 56, true);

  selectObj(navyPen);
  drawPolyline([
    { x: m.usableLeft, y: m.margin + 72 },
    { x: m.usableRight, y: m.margin + 72 },
  ]);

  // 3. Optional Zone Guides
  if (diagram.pageSettings.showZoneGuides) {
    selectObj(zoneDashPen);
    selectObj(hollowBrush);
    drawRoundRect(m.usableLeft, m.usableTop, m.usableRight, m.usableBottom, 10, 10);

    selectObj(zoneBluePen);
    selectObj(zoneBlueTint);
    drawRoundRect(m.centerX - 126, m.usableTop + 142, m.centerX + 126, m.usableBottom - 132, 10, 10);
  }

  // 4. Edges + Edge Bridges + Vector Arrowheads
  edges.forEach((edge) => {
    const isRef = edge.flow.flowType === 'reference';
    const isTeal = edge.color === '#0D6E6E';
    selectObj(isRef ? tealDashPen : isTeal ? tealPen : navyPen);
    selectObj(hollowBrush);

    let lineRun: Array<{ x: number; y: number }> = [];
    const flushLineRun = () => {
      if (lineRun.length >= 2) drawPolyline(lineRun);
      lineRun = [];
    };

    edge.segments.forEach((seg) => {
      if (seg.kind === 'line') {
        if (lineRun.length === 0) lineRun.push({ x: seg.x1, y: seg.y1 });
        lineRun.push({ x: seg.x2, y: seg.y2 });
      } else {
        flushLineRun();
        drawPolyBezier([
          { x: seg.x1, y: seg.y1 },
          { x: seg.cx1, y: seg.cy1 },
          { x: seg.cx2, y: seg.cy2 },
          { x: seg.x2, y: seg.y2 },
        ]);
      }
    });
    flushLineRun();

    const size = 8.5;
    const tipX = edge.arrowTip.x;
    const tipY = edge.arrowTip.y;
    const a1 = edge.arrowAngleRad + Math.PI * 0.84;
    const a2 = edge.arrowAngleRad - Math.PI * 0.84;
    selectObj(nullPen);
    selectObj(isTeal ? tealBrush : navyBrush);
    drawPolygon([
      { x: tipX, y: tipY },
      { x: tipX + Math.cos(a1) * size, y: tipY + Math.sin(a1) * size },
      { x: tipX + Math.cos(a2) * size, y: tipY + Math.sin(a2) * size },
    ]);

    selectObj(labelFont);
    setTextColor('#0F172A');
    setTextAlign(TA_CENTER | TA_BASELINE | TA_RTLREADING);
    const lblLines = wrapTextLines(edge.flow.label, 24);
    const lblLineH = (baseFontPx / S) * 0.85 * 1.25;
    const lblStartY = edge.labelPosition.y - ((lblLines.length - 1) * lblLineH) / 2 + 3;
    lblLines.forEach((ln, li) => drawText(ln, edge.labelPosition.x, lblStartY + li * lblLineH, true));
  });

  // 5. Nodes (Processes, Data Stores, External Entities)
  diagram.nodes.forEach((node) => {
    if (node.kind === 'process') {
      const headerH = 22;
      selectObj(navyPen);
      selectObj(navyTintBrush);
      drawRoundRect(node.x, node.y, node.x + node.width, node.y + node.height, 8, 8);

      selectObj(nullPen);
      selectObj(navyBrush);
      drawRoundRect(node.x, node.y, node.x + node.width, node.y + headerH, 6, 6);
      drawRect(node.x, node.y + headerH - 6, node.x + node.width, node.y + headerH);

      selectObj(bodyBoldFont);
      setTextColor('#FFFFFF');
      setTextAlign(TA_CENTER | TA_BASELINE);
      drawText(node.code, node.x + node.width / 2, node.y + 15, false);

      const lines = wrapTextLines(node.title, 24);
      const lineH = (baseFontPx / S) * 1.32;
      const bodyMidY = node.y + headerH + (node.height - headerH) / 2;
      const startY = bodyMidY - ((lines.length - 1) * lineH) / 2 + 4;
      setTextColor('#0F172A');
      setTextAlign(TA_CENTER | TA_BASELINE | TA_RTLREADING);
      lines.forEach((ln, i) => drawText(ln, node.x + node.width / 2, startY + i * lineH, true));
    } else if (node.kind === 'datastore') {
      const idBoxW = 34;
      selectObj(nullPen);
      selectObj(tealTintBrush);
      drawRect(node.x, node.y, node.x + node.width, node.y + node.height);

      selectObj(tealBrush);
      drawRect(node.x, node.y, node.x + idBoxW, node.y + node.height);

      selectObj(tealPen);
      drawPolyline([
        { x: node.x + node.width, y: node.y },
        { x: node.x, y: node.y },
        { x: node.x, y: node.y + node.height },
        { x: node.x + node.width, y: node.y + node.height },
      ]);

      selectObj(bodyBoldFont);
      setTextColor('#FFFFFF');
      setTextAlign(TA_CENTER | TA_BASELINE);
      drawText(node.code, node.x + idBoxW / 2, node.y + node.height / 2 + 4, false);

      selectObj(bodyRegFont);
      setTextColor('#0F172A');
      setTextAlign(TA_CENTER | TA_BASELINE | TA_RTLREADING);
      const lines = wrapTextLines(node.title, 18);
      const lineH = (baseFontPx / S) * 1.28;
      const startY = node.y + node.height / 2 - ((lines.length - 1) * lineH) / 2 + 4;
      const cx = node.x + idBoxW + (node.width - idBoxW) / 2;
      lines.forEach((ln, i) => drawText(ln, cx, startY + i * lineH, true));
    } else {
      // External Entity
      selectObj(slatePen);
      selectObj(entityBrush);
      drawRoundRect(node.x, node.y, node.x + node.width, node.y + node.height, 4, 4);

      selectObj(accentSlatePen);
      drawPolyline([
        { x: node.x + 6, y: node.y },
        { x: node.x + 6, y: node.y + node.height },
      ]);
      drawPolyline([
        { x: node.x, y: node.y + 5 },
        { x: node.x + node.width, y: node.y + 5 },
      ]);

      selectObj(bodyBoldFont);
      setTextColor('#0F172A');
      setTextAlign(TA_CENTER | TA_BASELINE | TA_RTLREADING);
      const lines = wrapTextLines(node.title, 18);
      const lineH = (baseFontPx / S) * 1.25;
      const startY = node.subtitle
        ? node.y + node.height / 2 - (lines.length * lineH) / 2 + 2
        : node.y + node.height / 2 - ((lines.length - 1) * lineH) / 2 + 4;
      lines.forEach((ln, i) => drawText(ln, node.x + node.width / 2, startY + i * lineH, true));

      if (node.subtitle) {
        selectObj(smallFont);
        setTextColor('#475569');
        setTextAlign(TA_CENTER | TA_BASELINE);
        drawText(node.subtitle, node.x + node.width / 2, node.y + node.height - 10, false);
      }
    }
  });

  // 6. Legend Footer
  const legendY = m.height - m.margin - 40;
  selectObj(zoneBluePen);
  selectObj(legendBrush);
  drawRoundRect(m.usableLeft, legendY, m.usableRight, legendY + 38, 6, 6);

  selectObj(bodyBoldFont);
  setTextColor('#142E54');
  setTextAlign(TA_RIGHT | TA_TOP | TA_RTLREADING);
  drawText('مفتاح الرموز (Gane & Sarson): كيان خارجي | عملية رئيسية | مخزن بيانات | تدفق مباشر | قراءة مرجعية متقطعة', m.usableRight - 14, legendY + 12, true);

  // Clean up GDI objects
  createdHandles.forEach((h) => {
    pushRec(EMR_DELETEOBJECT, (w) => w.writeUint32(h));
  });

  // EOF
  pushRec(EMR_EOF, (w) => {
    w.writeUint32(0);
    w.writeUint32(16);
    w.writeUint32(20);
  });

  const bodyBytes = records.reduce((sum, r) => sum + r.length, 0);
  const headerSize = 108;
  const totalBytes = headerSize + bodyBytes;

  const hdr = new BinaryWriter();
  hdr.writeUint32(EMR_HEADER);
  hdr.writeUint32(headerSize);
  // Bounds (RECTL)
  hdr.writeInt32(0);
  hdr.writeInt32(0);
  hdr.writeInt32(W);
  hdr.writeInt32(H);
  // Frame (0.01 mm)
  hdr.writeInt32(0);
  hdr.writeInt32(0);
  hdr.writeInt32(widthMm * 100);
  hdr.writeInt32(heightMm * 100);
  // dSignature (' EMF')
  hdr.writeUint32(0x464d4520);
  // nVersion
  hdr.writeUint32(0x00010000);
  // nBytes
  hdr.writeUint32(totalBytes);
  // nRecords (header + body)
  hdr.writeUint32(records.length + 1);
  // nHandles (1-indexed + 1)
  hdr.writeUint16(nextHandle);
  hdr.writeUint16(0); // sReserved
  hdr.writeUint32(0); // nDescription
  hdr.writeUint32(0); // offDescription
  hdr.writeUint32(0); // nPalEntries
  // szlDevice
  hdr.writeInt32(W);
  hdr.writeInt32(H);
  // szlMillimeters
  hdr.writeInt32(widthMm);
  hdr.writeInt32(heightMm);
  // cbPixelFormat, offPixelFormat, bOpenGL
  hdr.writeUint32(0);
  hdr.writeUint32(0);
  hdr.writeUint32(0);
  // szlMicrometers
  hdr.writeInt32(widthMm * 1000);
  hdr.writeInt32(heightMm * 1000);

  const out = new Uint8Array(totalBytes);
  out.set(hdr.toUint8Array(), 0);
  let offset = headerSize;
  for (const r of records) {
    out.set(r, offset);
    offset += r.length;
  }

  return out;
}
