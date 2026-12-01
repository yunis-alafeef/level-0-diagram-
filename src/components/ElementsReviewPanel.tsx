import React, { useMemo, useState } from 'react';
import type { DfdDiagram, DfdFlow, DfdNode, FlowType } from '../types/dfd';
import { ArrowLeftRight, Search, RotateCcw } from 'lucide-react';

interface ElementsReviewPanelProps {
  diagram: DfdDiagram;
  onUpdateNode: (nodeId: string, patch: Partial<DfdNode>) => void;
  onUpdateFlow: (flowId: string, patch: Partial<DfdFlow>) => void;
  onSelectNodeOnCanvas: (nodeId: string) => void;
  onSelectFlowOnCanvas: (flowId: string) => void;
}

type FilterTab = 'all' | 'processes' | 'datastores' | 'entities' | 'flows';

export const ElementsReviewPanel: React.FC<ElementsReviewPanelProps> = ({
  diagram,
  onUpdateNode,
  onUpdateFlow,
  onSelectNodeOnCanvas,
  onSelectFlowOnCanvas,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');

  const nodeMap = useMemo(
    () => new Map(diagram.nodes.map((n) => [n.id, n])),
    [diagram.nodes]
  );

  const q = search.trim().toLowerCase();

  const filteredNodes = useMemo(() => {
    return diagram.nodes.filter((n) => {
      if (filter === 'processes' && n.kind !== 'process') return false;
      if (filter === 'datastores' && n.kind !== 'datastore') return false;
      if (filter === 'entities' && n.kind !== 'entity') return false;
      if (filter === 'flows') return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.code.toLowerCase().includes(q) ||
        (n.subtitle ?? '').toLowerCase().includes(q)
      );
    });
  }, [diagram.nodes, filter, q]);

  const filteredFlows = useMemo(() => {
    if (filter !== 'all' && filter !== 'flows') return [];
    return diagram.flows.filter((f) => {
      if (!q) return true;
      const src = nodeMap.get(f.sourceId);
      const tgt = nodeMap.get(f.targetId);
      return (
        f.label.toLowerCase().includes(q) ||
        (src?.title.toLowerCase().includes(q) ?? false) ||
        (tgt?.title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [diagram.flows, filter, q, nodeMap]);

  const kindLabel = (kind: DfdNode['kind']) =>
    kind === 'process' ? 'عملية' : kind === 'datastore' ? 'مخزن بيانات' : 'كيان خارجي';

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col h-full">
      {/* Filter & Search Bar */}
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'processes', label: 'العمليات (7)' },
              { id: 'datastores', label: 'المخازن (8)' },
              { id: 'entities', label: 'الكيانات (5)' },
              { id: 'flows', label: `التدفقات (${diagram.flows.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1 max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في العناصر والتدفقات..."
            className="w-full pr-9 pl-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>
      </div>

      {/* Tables */}
      <div className="flex-1 overflow-auto divide-y divide-slate-200">
        {filteredNodes.length > 0 && (
          <div className="p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              العناصر المستخرجة ({filteredNodes.length})
            </h3>
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold w-24">الرمز</th>
                    <th className="py-2.5 px-3 font-semibold w-28">النوع</th>
                    <th className="py-2.5 px-3 font-semibold">الاسم الأساسي</th>
                    <th className="py-2.5 px-3 font-semibold w-52">الاسم الثانوي</th>
                    <th className="py-2.5 px-3 font-semibold w-24 text-center">معاينة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredNodes.map((node) => (
                    <tr key={node.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={node.code}
                          onChange={(e) => onUpdateNode(node.id, { code: e.target.value })}
                          className="w-20 px-2 py-1 text-xs font-mono-num font-semibold border border-slate-200 rounded bg-white text-slate-800"
                        />
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {kindLabel(node.kind)}
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={node.title}
                          onChange={(e) => onUpdateNode(node.id, { title: e.target.value })}
                          className="w-full px-2.5 py-1 text-sm border border-slate-200 rounded bg-white text-slate-900"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={node.subtitle ?? ''}
                          placeholder="—"
                          onChange={(e) => onUpdateNode(node.id, { subtitle: e.target.value })}
                          className="w-full px-2.5 py-1 text-xs border border-slate-200 rounded bg-white text-slate-700"
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => onSelectNodeOnCanvas(node.id)}
                          className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
                        >
                          تحديد
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {filteredFlows.length > 0 && (
          <div className="p-4">
            <h3 className="text-sm font-bold text-slate-900 mb-3">
              تدفقات البيانات والأسهم ({filteredFlows.length})
            </h3>
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold w-14">#</th>
                    <th className="py-2.5 px-3 font-semibold w-44">المصدر</th>
                    <th className="py-2.5 px-3 font-semibold w-44">الوجهة</th>
                    <th className="py-2.5 px-3 font-semibold">نص التدفق</th>
                    <th className="py-2.5 px-3 font-semibold w-32">النوع</th>
                    <th className="py-2.5 px-3 font-semibold w-28 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFlows.map((flow, idx) => {
                    const src = nodeMap.get(flow.sourceId);
                    const tgt = nodeMap.get(flow.targetId);
                    return (
                      <tr key={flow.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-mono-num text-xs text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 text-xs font-medium text-slate-800">
                          {src ? `${src.code} · ${src.title}` : flow.sourceId}
                        </td>
                        <td className="py-2 px-3 text-xs font-medium text-slate-800">
                          {tgt ? `${tgt.code} · ${tgt.title}` : flow.targetId}
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            value={flow.label}
                            onChange={(e) => onUpdateFlow(flow.id, { label: e.target.value })}
                            className="w-full px-2.5 py-1 text-sm border border-slate-200 rounded bg-white text-slate-900"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <select
                            value={flow.flowType}
                            onChange={(e) =>
                              onUpdateFlow(flow.id, { flowType: e.target.value as FlowType })
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white text-slate-800"
                          >
                            <option value="direct">تدفق مباشر</option>
                            <option value="reference">قراءة مرجعية</option>
                          </select>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateFlow(flow.id, {
                                  sourceId: flow.targetId,
                                  targetId: flow.sourceId,
                                  waypoints: undefined,
                                })
                              }
                              title="عكس اتجاه السهم"
                              className="p-1 rounded hover:bg-slate-100 text-slate-600"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>
                            {flow.waypoints && (
                              <button
                                type="button"
                                onClick={() => onUpdateFlow(flow.id, { waypoints: undefined })}
                                title="إعادة المسار التلقائي"
                                className="p-1 rounded hover:bg-slate-100 text-slate-600"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelectFlowOnCanvas(flow.id)}
                              className="text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap"
                            >
                              تحديد
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
