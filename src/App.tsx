import React, { useMemo, useRef, useState } from 'react';
import {
  BRIDGE_REFERENCE_IMAGE_URL,
  createInitialDiagramFromBaseline,
  WAQF_BASELINE_IMAGE_URL,
  WAQF_DFD_BASELINE,
} from './data/waqfDfdDataset';
import type {
  DfdBaselineSnapshot,
  DfdDiagram,
  DfdFlow,
  DfdNode,
  FlowType,
  PageSettings,
  Point,
} from './types/dfd';
import { applyVerticalPortraitLayout } from './engine/verticalLayout';
import { routeAllEdges } from './engine/edgeRouter';
import { validateDiagramAgainstBaseline } from './engine/validator';
import { generateVectorSvg } from './exporters/svgExporter';
import { generateVectorEmf } from './exporters/emfExporter';
import { generateEditableDocx } from './exporters/docxExporter';
import { DfdCanvas } from './components/DfdCanvas';
import { ElementsReviewPanel } from './components/ElementsReviewPanel';
import { InspectorSidebar } from './components/InspectorSidebar';
import {
  AlertCircle,
  Columns2,
  FileCheck2,
  LayoutGrid,
  Loader2,
  PenTool,
  RotateCcw,
  Upload,
} from 'lucide-react';

type WorkspaceView = 'compare' | 'editor' | 'review' | 'preview';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

interface AnalyzedApiPayload {
  title?: string;
  subtitle?: string;
  processes?: Array<{ id: string; code: string; title: string }>;
  dataStores?: Array<{ id: string; code: string; title: string }>;
  externalEntities?: Array<{ id: string; title: string; subtitle?: string }>;
  flows?: Array<{
    id: string;
    sourceId: string;
    targetId: string;
    label: string;
    flowType?: string;
  }>;
}

export default function App() {
  const [baseline, setBaseline] = useState<DfdBaselineSnapshot>(WAQF_DFD_BASELINE);
  const [diagram, setDiagram] = useState<DfdDiagram>(() =>
    applyVerticalPortraitLayout(
      createInitialDiagramFromBaseline(WAQF_DFD_BASELINE, WAQF_BASELINE_IMAGE_URL)
    )
  );
  const [activeView, setActiveView] = useState<WorkspaceView>('compare');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedFlowId, setSelectedFlowId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<'svg' | 'emf' | 'docx' | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const routed = useMemo(() => routeAllEdges(diagram), [diagram]);

  const validation = useMemo(
    () =>
      validateDiagramAgainstBaseline(
        diagram,
        baseline,
        routed.totalCrossings,
        routed.totalBridges
      ),
    [diagram, baseline, routed.totalCrossings, routed.totalBridges]
  );

  const selectedNode = useMemo(
    () => diagram.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [diagram.nodes, selectedNodeId]
  );

  const selectedFlow = useMemo(
    () => diagram.flows.find((f) => f.id === selectedFlowId) ?? null,
    [diagram.flows, selectedFlowId]
  );

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleMoveNode = (nodeId: string, x: number, y: number) => {
    setDiagram((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, x, y } : n)),
    }));
  };

  const handleUpdateNode = (nodeId: string, patch: Partial<DfdNode>) => {
    setDiagram((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
    }));
  };

  const handleUpdateFlow = (flowId: string, patch: Partial<DfdFlow>) => {
    setDiagram((prev) => ({
      ...prev,
      flows: prev.flows.map((f) => (f.id === flowId ? { ...f, ...patch } : f)),
    }));
  };

  const handleUpdateFlowWaypoints = (flowId: string, waypoints: Point[]) => {
    handleUpdateFlow(flowId, { waypoints });
  };

  const handleUpdateFlowLabelOffset = (flowId: string, labelOffset: Point) => {
    handleUpdateFlow(flowId, { labelOffset });
  };

  const handleUpdateSettings = (patch: Partial<PageSettings>) => {
    setDiagram((prev) => {
      const next: DfdDiagram = {
        ...prev,
        pageSettings: { ...prev.pageSettings, ...patch },
      };
      if (
        patch.paperSize !== undefined ||
        patch.orientation !== undefined ||
        patch.marginMm !== undefined
      ) {
        return applyVerticalPortraitLayout(next, false);
      }
      return next;
    });
  };

  const handleAutoVerticalLayout = () => {
    setDiagram((prev) => applyVerticalPortraitLayout(prev, true));
    showToast('تمت إعادة توزيع المخطط عمودياً لورق A4 بنجاح');
  };

  const handleRestoreBaseline = () => {
    setDiagram((prev) =>
      applyVerticalPortraitLayout(
        createInitialDiagramFromBaseline(
          baseline,
          prev.sourceImageUrl ?? WAQF_BASELINE_IMAGE_URL,
          prev.pageSettings
        ),
        true
      )
    );
    showToast('تمت استعادة جميع العناصر والتدفقات المطابقة للأصل');
  };

  const handleApproveBaseline = () => {
    setBaseline({
      title: diagram.title,
      subtitle: diagram.subtitle,
      nodes: diagram.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        code: n.code,
        title: n.title,
        subtitle: n.subtitle,
      })),
      flows: diagram.flows.map((f) => ({
        id: f.id,
        sourceId: f.sourceId,
        targetId: f.targetId,
        label: f.label,
        flowType: f.flowType,
      })),
    });
    showToast('تم اعتماد التعديلات كمرجع قياسي جديد للتحقق');
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setAnalyzeError(null);
    setAnalyzing(true);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/analyze-dfd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: file.type || 'image/png',
        }),
      });

      const payload = (await res.json()) as {
        diagram?: AnalyzedApiPayload;
        message?: string;
      };

      if (!res.ok || !payload.diagram) {
        throw new Error(payload.message || 'فشل استخراج عناصر المخطط من الصورة.');
      }

      const d = payload.diagram;
      const processes = (d.processes ?? []).map((p, idx) => ({
        id: p.id || `p${idx + 1}`,
        kind: 'process' as const,
        code: p.code || `${idx + 1}.0`,
        title: p.title,
      }));
      const dataStores = (d.dataStores ?? []).map((ds, idx) => ({
        id: ds.id || `d${idx + 1}`,
        kind: 'datastore' as const,
        code: ds.code || `D${idx + 1}`,
        title: ds.title,
      }));
      const entities = (d.externalEntities ?? []).map((ent, idx) => ({
        id: ent.id || `e${idx + 1}`,
        kind: 'entity' as const,
        code: `E${idx + 1}`,
        title: ent.title,
        subtitle: ent.subtitle,
      }));

      const allNodes = [...processes, ...dataStores, ...entities];
      const validIds = new Set(allNodes.map((n) => n.id));

      const flows = (d.flows ?? [])
        .filter((f) => validIds.has(f.sourceId) && validIds.has(f.targetId))
        .map((f, idx) => ({
          id: f.id || `f${idx + 1}`,
          sourceId: f.sourceId,
          targetId: f.targetId,
          label: f.label,
          flowType: (f.flowType === 'reference' ? 'reference' : 'direct') as FlowType,
        }));

      const nextBaseline: DfdBaselineSnapshot = {
        title: d.title || 'مخطط تدفق البيانات المعاد بناؤه عمودياً (DFD)',
        subtitle:
          d.subtitle ||
          'إعادة بناء هندسي عمودي لورق A4 Portrait (210 × 297 mm)',
        nodes: allNodes,
        flows,
      };

      setBaseline(nextBaseline);
      setDiagram((prev) =>
        applyVerticalPortraitLayout(
          createInitialDiagramFromBaseline(nextBaseline, dataUrl, prev.pageSettings),
          true
        )
      );
      setSelectedNodeId(null);
      setSelectedFlowId(null);
      setActiveView('compare');
      showToast(
        `تم استخراج ${processes.length} عمليات، ${dataStores.length} مخازن، ${entities.length} كيانات، و${flows.length} تدفقاً`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء تحليل الصورة.';
      setAnalyzeError(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleExportSvg = () => {
    if (!validation.valid) return;
    setExportBusy('svg');
    try {
      const svgText = generateVectorSvg(diagram, routed.edges);
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
      triggerDownload(blob, 'DFD_A4_Portrait_Vector.svg');
      showToast('تم تصدير ملف SVG المتجهي بدقة A4 عمودي');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportEmf = () => {
    if (!validation.valid) return;
    setExportBusy('emf');
    try {
      const emfBytes = generateVectorEmf(diagram, routed.edges);
      const copy = new Uint8Array(emfBytes.byteLength);
      copy.set(emfBytes);
      const blob = new Blob([copy.buffer], { type: 'image/emf' });
      triggerDownload(blob, 'DFD_A4_Portrait_Vector.emf');
      showToast('تم تصدير ملف EMF المتجهي الجاهز للإدراج في Word');
    } finally {
      setExportBusy(null);
    }
  };

  const handleExportDocx = async () => {
    if (!validation.valid) return;
    setExportBusy('docx');
    try {
      const docxBytes = await generateEditableDocx(diagram, routed.edges);
      const copy = new Uint8Array(docxBytes.byteLength);
      copy.set(docxBytes);
      const blob = new Blob([copy.buffer], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      triggerDownload(blob, 'DFD_A4_Portrait_Editable.docx');
      showToast('تم تصدير ملف Word (.docx) بأشكال وأسهم ونصوص قابلة للتحرير');
    } finally {
      setExportBusy(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: Single row, 3 distinct zones */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 h-14 flex items-center justify-between gap-8">
        <a
          href="/"
          className="text-base sm:text-lg font-bold tracking-tight text-[#142E54] whitespace-nowrap shrink-0 font-display"
        >
          مُهندس مخططات DFD
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {(
            [
              { id: 'compare', label: 'المقارنة والمعاينة' },
              { id: 'editor', label: 'المحرر الهندسي' },
              { id: 'review', label: 'مراجعة العناصر' },
              { id: 'preview', label: 'الطباعة A4' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeView === item.id
                  ? 'border-[#0D6E6E] text-[#142E54] font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleUploadImage}
            className="hidden"
          />
          <button
            type="button"
            disabled={analyzing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#142E54] hover:bg-[#0f2340] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {analyzing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {analyzing ? 'جارٍ التحليل...' : 'رفع صورة مخطط'}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Tabs */}
      <div className="no-print md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1 overflow-x-auto">
        {(
          [
            { id: 'compare', label: 'المقارنة', icon: Columns2 },
            { id: 'editor', label: 'المحرر', icon: PenTool },
            { id: 'review', label: 'العناصر', icon: LayoutGrid },
            { id: 'preview', label: 'الطباعة', icon: FileCheck2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                activeView === tab.id
                  ? 'bg-[#142E54] text-white'
                  : 'text-slate-600 bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Notifications / Error Banner */}
      {analyzeError && (
        <div className="no-print mx-4 lg:mx-6 mt-3 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{analyzeError}</span>
          </div>
          <button
            type="button"
            onClick={() => setAnalyzeError(null)}
            className="text-xs font-semibold underline shrink-0"
          >
            إغلاق
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="no-print fixed bottom-5 left-5 z-50 bg-[#142E54] text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Main Workspace */}
      <main className="flex-1 p-4 lg:p-6 flex flex-col lg:flex-row gap-5 items-stretch">
        <div className="flex-1 min-w-0 flex flex-col gap-4">
          {activeView === 'compare' && (
            <>
              {/* Workspace Quick Action Strip */}
              <div className="no-print bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-bold text-slate-900">المقارنة الهندسية</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-mono-num text-slate-900">
                      {validation.stats.actualProcesses}
                    </strong>{' '}
                    عمليات
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-mono-num text-slate-900">
                      {validation.stats.actualDataStores}
                    </strong>{' '}
                    مخازن بيانات
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-mono-num text-slate-900">
                      {validation.stats.actualEntities}
                    </strong>{' '}
                    كيانات
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong className="font-mono-num text-slate-900">
                      {validation.stats.actualFlows}
                    </strong>{' '}
                    تدفقاً
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-teal-800 font-semibold">
                    <strong className="font-mono-num">{routed.totalBridges}</strong> قوس تقاطع
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoVerticalLayout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    إعادة الترتيب العمودي
                  </button>
                </div>
              </div>

              {/* Side-by-Side Split: Original Horizontal Image + Reconstructed A4 Portrait */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-h-[720px]">
                <div className="xl:col-span-5 flex flex-col gap-4">
                  {/* Original Reference Image Card */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                    <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">المخطط الأصلي المرفق (المرجع)</span>
                      <span className="font-mono-num text-slate-500">A4 Landscape</span>
                    </div>
                    <div className="p-3 bg-slate-100/70 flex items-center justify-center">
                      <img
                        src={diagram.sourceImageUrl || WAQF_BASELINE_IMAGE_URL}
                        alt="المخطط الأصلي"
                        referrerPolicy="no-referrer"
                        className="w-full h-auto rounded border border-slate-200 object-contain max-h-[380px] bg-white"
                      />
                    </div>
                  </div>

                  {/* Edge Bridge Reference Comparison Card */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        نموذج قوس التقاطع (Edge Bridge)
                      </span>
                      <span className="text-teal-800 font-semibold">تطبيق تلقائي هندسي</span>
                    </div>
                    <div className="p-3 grid grid-cols-2 gap-3 items-center">
                      <div className="bg-slate-950 rounded-lg p-2 flex flex-col items-center">
                        <img
                          src={BRIDGE_REFERENCE_IMAGE_URL}
                          alt="مرجع شكل القفزة المقوسة"
                          referrerPolicy="no-referrer"
                          className="h-24 w-full object-contain rounded"
                        />
                        <span className="text-[11px] text-slate-300 mt-1">
                          الشكل المرجعي المرفق
                        </span>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 flex flex-col items-center">
                        <svg viewBox="0 0 180 96" className="h-24 w-full">
                          <line
                            x1={90}
                            y1={10}
                            x2={90}
                            y2={86}
                            stroke="#0D6E6E"
                            strokeWidth={2.2}
                          />
                          <polygon points="90,88 85,78 95,78" fill="#0D6E6E" />
                          <path
                            d="M 16 54 L 78 54 C 80 35, 100 35, 102 54 L 164 54"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeWidth={6}
                            strokeLinecap="round"
                          />
                          <path
                            d="M 16 54 L 78 54 C 80 35, 100 35, 102 54 L 164 54"
                            fill="none"
                            stroke="#142E54"
                            strokeWidth={2.2}
                            strokeLinecap="round"
                          />
                          <polygon points="168,54 158,49 158,59" fill="#142E54" />
                        </svg>
                        <span className="text-[11px] text-slate-600 mt-1">
                          التنفيذ المتجهي في النظام
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Reconstructed Vertical A4 Diagram */}
                <div className="xl:col-span-7 min-h-[720px]">
                  <DfdCanvas
                    diagram={diagram}
                    edges={routed.edges}
                    editable={true}
                    selectedNodeId={selectedNodeId}
                    selectedFlowId={selectedFlowId}
                    onSelectNode={setSelectedNodeId}
                    onSelectFlow={setSelectedFlowId}
                    onMoveNode={handleMoveNode}
                    onUpdateFlowWaypoints={handleUpdateFlowWaypoints}
                    onUpdateFlowLabelOffset={handleUpdateFlowLabelOffset}
                  />
                </div>
              </div>
            </>
          )}

          {activeView === 'editor' && (
            <div className="flex-1 min-h-[760px]">
              <DfdCanvas
                diagram={diagram}
                edges={routed.edges}
                editable={true}
                selectedNodeId={selectedNodeId}
                selectedFlowId={selectedFlowId}
                onSelectNode={setSelectedNodeId}
                onSelectFlow={setSelectedFlowId}
                onMoveNode={handleMoveNode}
                onUpdateFlowWaypoints={handleUpdateFlowWaypoints}
                onUpdateFlowLabelOffset={handleUpdateFlowLabelOffset}
              />
            </div>
          )}

          {activeView === 'review' && (
            <div className="flex-1 min-h-[760px]">
              <ElementsReviewPanel
                diagram={diagram}
                onUpdateNode={handleUpdateNode}
                onUpdateFlow={handleUpdateFlow}
                onSelectNodeOnCanvas={(nodeId) => {
                  setSelectedFlowId(null);
                  setSelectedNodeId(nodeId);
                  setActiveView('editor');
                }}
                onSelectFlowOnCanvas={(flowId) => {
                  setSelectedNodeId(null);
                  setSelectedFlowId(flowId);
                  setActiveView('editor');
                }}
              />
            </div>
          )}

          {activeView === 'preview' && (
            <div className="flex-1 min-h-[760px]">
              <DfdCanvas
                diagram={diagram}
                edges={routed.edges}
                editable={false}
                selectedNodeId={null}
                selectedFlowId={null}
                onSelectNode={() => {}}
                onSelectFlow={() => {}}
                onMoveNode={() => {}}
                onUpdateFlowWaypoints={() => {}}
                onUpdateFlowLabelOffset={() => {}}
              />
            </div>
          )}
        </div>

        <InspectorSidebar
          diagram={diagram}
          selectedNode={selectedNode}
          selectedFlow={selectedFlow}
          validation={validation}
          exportBusy={exportBusy}
          onUpdateNode={handleUpdateNode}
          onUpdateFlow={handleUpdateFlow}
          onUpdateSettings={handleUpdateSettings}
          onUpdateTitle={(title, subtitle) =>
            setDiagram((prev) => ({ ...prev, title, subtitle }))
          }
          onAutoLayout={handleAutoVerticalLayout}
          onRestoreBaseline={handleRestoreBaseline}
          onApproveBaseline={handleApproveBaseline}
          onExportSvg={handleExportSvg}
          onExportEmf={handleExportEmf}
          onExportDocx={handleExportDocx}
          onPrint={() => window.print()}
        />
      </main>
    </div>
  );
}
