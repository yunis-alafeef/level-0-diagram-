import React from 'react';
import type {
  DfdDiagram,
  DfdFlow,
  DfdNode,
  FlowType,
  PageSettings,
  ValidationReport,
} from '../types/dfd';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';

interface InspectorSidebarProps {
  diagram: DfdDiagram;
  selectedNode: DfdNode | null;
  selectedFlow: DfdFlow | null;
  validation: ValidationReport;
  exportBusy: 'svg' | 'emf' | 'docx' | null;
  onUpdateNode: (nodeId: string, patch: Partial<DfdNode>) => void;
  onUpdateFlow: (flowId: string, patch: Partial<DfdFlow>) => void;
  onUpdateSettings: (patch: Partial<PageSettings>) => void;
  onUpdateTitle: (title: string, subtitle: string) => void;
  onAutoLayout: () => void;
  onRestoreBaseline: () => void;
  onApproveBaseline: () => void;
  onExportSvg: () => void;
  onExportEmf: () => void;
  onExportDocx: () => void;
  onPrint: () => void;
}

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  diagram,
  selectedNode,
  selectedFlow,
  validation,
  exportBusy,
  onUpdateNode,
  onUpdateFlow,
  onUpdateSettings,
  onUpdateTitle,
  onAutoLayout,
  onRestoreBaseline,
  onApproveBaseline,
  onExportSvg,
  onExportEmf,
  onExportDocx,
  onPrint,
}) => {
  const s = diagram.pageSettings;

  return (
    <aside className="no-print w-full lg:w-88 shrink-0 flex flex-col gap-4">
      {/* Contextual Selection Inspector */}
      {selectedNode && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900">تعديل العنصر المحدد</h3>
            <span className="text-xs font-mono-num text-slate-500">{selectedNode.code}</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">الرمز / الترقيم</label>
            <input
              type="text"
              value={selectedNode.code}
              onChange={(e) => onUpdateNode(selectedNode.id, { code: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">الاسم</label>
            <textarea
              rows={2}
              value={selectedNode.title}
              onChange={(e) => onUpdateNode(selectedNode.id, { title: e.target.value })}
              className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          {selectedNode.kind === 'entity' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">الاسم الإنجليزي</label>
              <input
                type="text"
                value={selectedNode.subtitle ?? ''}
                onChange={(e) => onUpdateNode(selectedNode.id, { subtitle: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <div>
              <label className="block text-xs text-slate-500 mb-1">العرض</label>
              <input
                type="number"
                value={selectedNode.width}
                min={100}
                max={320}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { width: Math.max(100, Number(e.target.value)) })
                }
                className="w-full px-2.5 py-1 text-xs font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">الارتفاع</label>
              <input
                type="number"
                value={selectedNode.height}
                min={42}
                max={140}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { height: Math.max(42, Number(e.target.value)) })
                }
                className="w-full px-2.5 py-1 text-xs font-mono-num border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </section>
      )}

      {selectedFlow && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900">تعديل تدفق البيانات</h3>
            <span className="text-xs font-mono-num text-slate-500">{selectedFlow.id}</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">نص التدفق</label>
            <textarea
              rows={2}
              value={selectedFlow.label}
              onChange={(e) => onUpdateFlow(selectedFlow.id, { label: e.target.value })}
              className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">نوع التدفق</label>
            <select
              value={selectedFlow.flowType}
              onChange={(e) =>
                onUpdateFlow(selectedFlow.id, { flowType: e.target.value as FlowType })
              }
              className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="direct">تدفق مباشر (خط متصل)</option>
              <option value="reference">قراءة مرجعية (خط متقطع)</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onUpdateFlow(selectedFlow.id, {
                  sourceId: selectedFlow.targetId,
                  targetId: selectedFlow.sourceId,
                  waypoints: undefined,
                })
              }
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              عكس الاتجاه
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateFlow(selectedFlow.id, {
                  waypoints: undefined,
                  labelOffset: undefined,
                })
              }
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              مسار تلقائي
            </button>
          </div>
        </section>
      )}

      {/* Page, Typography & Bridge Settings */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-sm font-bold text-slate-900">إعدادات الصفحة والهندسة</h3>
          <button
            type="button"
            onClick={onAutoLayout}
            className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
          >
            إعادة الترتيب العمودي
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-slate-600 mb-1">حجم الورق</label>
            <select
              value={s.paperSize}
              onChange={(e) => onUpdateSettings({ paperSize: e.target.value as 'A4' | 'Letter' })}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="A4">A4 (210×297 mm)</option>
              <option value="Letter">Letter</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">الاتجاه</label>
            <select
              value={s.orientation}
              onChange={(e) =>
                onUpdateSettings({ orientation: e.target.value as 'portrait' | 'landscape' })
              }
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="portrait">عمودي (Portrait)</option>
              <option value="landscape">أفقي (Landscape)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs text-slate-600 mb-1">الهوامش mm</label>
            <input
              type="number"
              min={5}
              max={25}
              value={s.marginMm}
              onChange={(e) =>
                onUpdateSettings({ marginMm: Math.max(5, Math.min(25, Number(e.target.value))) })
              }
              className="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">الخط pt</label>
            <input
              type="number"
              min={7}
              max={13}
              step={0.5}
              value={s.fontSizePt}
              onChange={(e) =>
                onUpdateSettings({ fontSizePt: Math.max(7, Math.min(13, Number(e.target.value))) })
              }
              className="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">نصف قطر القوس</label>
            <input
              type="number"
              min={4}
              max={14}
              step={0.5}
              value={s.bridgeRadius}
              onChange={(e) =>
                onUpdateSettings({
                  bridgeRadius: Math.max(4, Math.min(14, Number(e.target.value))),
                })
              }
              className="w-full px-2 py-1 text-xs font-mono-num border border-slate-200 rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-600 mb-1">عنوان المخطط</label>
          <input
            type="text"
            value={diagram.title}
            onChange={(e) => onUpdateTitle(e.target.value, diagram.subtitle)}
            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
          />
        </div>

        <div className="flex flex-col gap-2 pt-1 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={s.showBridges}
              onChange={(e) => onUpdateSettings({ showBridges: e.target.checked })}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            تفعيل أقواس القفز عند التقاطعات (Edge Bridges)
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={s.showZoneGuides}
              onChange={(e) => onUpdateSettings({ showZoneGuides: e.target.checked })}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            إظهار إطار المناطق الأكاديمية
          </label>
        </div>
      </section>

      {/* Automated Lossless Integrity Validation */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-slate-800" />
            <h3 className="text-sm font-bold text-slate-900">التحقق الآلي من المطابقة</h3>
          </div>
          {validation.valid ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              مطابق 100%
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
              <AlertTriangle className="w-3.5 h-3.5" />
              تعارض ({validation.issues.length})
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-slate-700">
          <div className="flex justify-between">
            <span>العمليات:</span>
            <span className="font-mono-num font-semibold">
              {validation.stats.actualProcesses}/{validation.stats.expectedProcesses}
            </span>
          </div>
          <div className="flex justify-between">
            <span>المخازن:</span>
            <span className="font-mono-num font-semibold">
              {validation.stats.actualDataStores}/{validation.stats.expectedDataStores}
            </span>
          </div>
          <div className="flex justify-between">
            <span>الكيانات:</span>
            <span className="font-mono-num font-semibold">
              {validation.stats.actualEntities}/{validation.stats.expectedEntities}
            </span>
          </div>
          <div className="flex justify-between">
            <span>التدفقات:</span>
            <span className="font-mono-num font-semibold">
              {validation.stats.actualFlows}/{validation.stats.expectedFlows}
            </span>
          </div>
          <div className="flex justify-between">
            <span>المرجعية المتقطعة:</span>
            <span className="font-mono-num font-semibold">
              {validation.stats.actualReferenceFlows}/{validation.stats.expectedReferenceFlows}
            </span>
          </div>
          <div className="flex justify-between">
            <span>الأقواس المنشأة:</span>
            <span className="font-mono-num font-semibold text-teal-800">
              {validation.stats.bridgesCount} / {validation.stats.crossingsCount}
            </span>
          </div>
        </div>

        {!validation.valid && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 space-y-2">
            <p className="text-xs font-semibold text-red-800">
              تم إيقاف التصدير النهائي حتى معالجة العناصر التالية:
            </p>
            <ul className="space-y-1 max-h-28 overflow-y-auto text-xs text-red-700 list-disc pr-4">
              {validation.issues.slice(0, 8).map((iss) => (
                <li key={iss.id}>{iss.message}</li>
              ))}
            </ul>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onRestoreBaseline}
                className="flex-1 py-1.5 px-2 text-xs font-semibold bg-white border border-red-300 text-red-800 rounded-md hover:bg-red-100 transition-colors"
              >
                استعادة من الأصل
              </button>
              <button
                type="button"
                onClick={onApproveBaseline}
                className="flex-1 py-1.5 px-2 text-xs font-semibold bg-red-700 text-white rounded-md hover:bg-red-800 transition-colors"
              >
                اعتماد التعديلات
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Export Actions */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
          التصدير الهندسي (A4)
        </h3>

        <button
          type="button"
          disabled={!validation.valid || exportBusy !== null}
          onClick={onExportSvg}
          className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold rounded-lg bg-[#142E54] text-white hover:bg-[#0f2340] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <span className="flex items-center gap-2">
            <FileCode2 className="w-4 h-4" />
            تصدير SVG متجهي (Vector)
          </span>
          <Download className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!validation.valid || exportBusy !== null}
          onClick={onExportEmf}
          className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold rounded-lg bg-[#0D6E6E] text-white hover:bg-[#0a5757] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <span className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4" />
            تصدير EMF لبرنامج Word
          </span>
          <Download className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!validation.valid || exportBusy !== null}
          onClick={onExportDocx}
          className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <span className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#142E54]" />
            {exportBusy === 'docx' ? 'جارٍ إنشاء ملف Word...' : 'تصدير Word (.docx قابل للتحرير)'}
          </span>
          <Download className="w-4 h-4 text-slate-600" />
        </button>

        <button
          type="button"
          disabled={!validation.valid}
          onClick={onPrint}
          className="w-full flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
        >
          <Printer className="w-3.5 h-3.5" />
          معاينة الطباعة / PDF (A4)
        </button>
      </section>
    </aside>
  );
};
