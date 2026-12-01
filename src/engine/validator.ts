import type { DfdBaselineSnapshot, DfdDiagram, ValidationIssue, ValidationReport } from '../types/dfd';

function normalizeText(s: string | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim();
}

export function validateDiagramAgainstBaseline(
  diagram: DfdDiagram,
  baseline: DfdBaselineSnapshot,
  crossingsCount: number,
  bridgesCount: number
): ValidationReport {
  const issues: ValidationIssue[] = [];

  const expectedProcs = baseline.nodes.filter((n) => n.kind === 'process');
  const expectedStores = baseline.nodes.filter((n) => n.kind === 'datastore');
  const expectedEntities = baseline.nodes.filter((n) => n.kind === 'entity');

  const actualProcs = diagram.nodes.filter((n) => n.kind === 'process');
  const actualStores = diagram.nodes.filter((n) => n.kind === 'datastore');
  const actualEntities = diagram.nodes.filter((n) => n.kind === 'entity');

  const nodeById = new Map(diagram.nodes.map((n) => [n.id, n]));

  // Check Processes
  expectedProcs.forEach((exp) => {
    const found =
      nodeById.get(exp.id) ??
      actualProcs.find((p) => normalizeText(p.code) === normalizeText(exp.code));
    if (!found) {
      issues.push({
        id: `missing-proc-${exp.id}`,
        severity: 'error',
        category: 'process',
        targetId: exp.id,
        message: `العملية المركزية (${exp.code}: ${exp.title}) مفقودة من المخطط الجديد.`,
      });
    } else if (normalizeText(found.title) !== normalizeText(exp.title)) {
      issues.push({
        id: `mismatch-proc-${exp.id}`,
        severity: 'error',
        category: 'process',
        targetId: exp.id,
        message: `اختلاف اسم العملية (${exp.code}): المتوقع "${exp.title}" والحالي "${found.title}".`,
      });
    }
  });

  // Check Data Stores
  expectedStores.forEach((exp) => {
    const found =
      nodeById.get(exp.id) ??
      actualStores.find((d) => normalizeText(d.code) === normalizeText(exp.code));
    if (!found) {
      issues.push({
        id: `missing-store-${exp.id}`,
        severity: 'error',
        category: 'datastore',
        targetId: exp.id,
        message: `مخزن البيانات (${exp.code}: ${exp.title}) مفقود من المخطط الجديد.`,
      });
    } else if (normalizeText(found.title) !== normalizeText(exp.title)) {
      issues.push({
        id: `mismatch-store-${exp.id}`,
        severity: 'error',
        category: 'datastore',
        targetId: exp.id,
        message: `اختلاف اسم مخزن البيانات (${exp.code}): المتوقع "${exp.title}" والحالي "${found.title}".`,
      });
    }
  });

  // Check External Entities
  expectedEntities.forEach((exp) => {
    const found =
      nodeById.get(exp.id) ??
      actualEntities.find((e) => normalizeText(e.title) === normalizeText(exp.title));
    if (!found) {
      issues.push({
        id: `missing-ent-${exp.id}`,
        severity: 'error',
        category: 'entity',
        targetId: exp.id,
        message: `الكيان الخارجي (${exp.title}) مفقود من المخطط الجديد.`,
      });
    } else if (normalizeText(found.title) !== normalizeText(exp.title)) {
      issues.push({
        id: `mismatch-ent-${exp.id}`,
        severity: 'error',
        category: 'entity',
        targetId: exp.id,
        message: `اختلاف اسم الكيان الخارجي: المتوقع "${exp.title}" والحالي "${found.title}".`,
      });
    }
  });

  // Check every Flow (source, target, direction, label, flowType)
  const flowById = new Map(diagram.flows.map((f) => [f.id, f]));

  baseline.flows.forEach((expFlow) => {
    const byId = flowById.get(expFlow.id);
    const bySig =
      byId ??
      diagram.flows.find(
        (f) =>
          f.sourceId === expFlow.sourceId &&
          f.targetId === expFlow.targetId &&
          normalizeText(f.label) === normalizeText(expFlow.label)
      );

    if (!bySig) {
      // Check if reversed direction exists
      const reversed = diagram.flows.find(
        (f) =>
          f.sourceId === expFlow.targetId &&
          f.targetId === expFlow.sourceId &&
          normalizeText(f.label) === normalizeText(expFlow.label)
      );
      if (reversed) {
        issues.push({
          id: `dir-flow-${expFlow.id}`,
          severity: 'error',
          category: 'direction',
          targetId: expFlow.id,
          message: `اتجاه التدفق "${expFlow.label}" معكوس (المتوقع: ${expFlow.sourceId} ← ${expFlow.targetId}).`,
        });
      } else {
        issues.push({
          id: `missing-flow-${expFlow.id}`,
          severity: 'error',
          category: 'flow',
          targetId: expFlow.id,
          message: `التدفق المفقود: "${expFlow.label}" (${expFlow.sourceId} → ${expFlow.targetId}).`,
        });
      }
      return;
    }

    if (bySig.sourceId !== expFlow.sourceId || bySig.targetId !== expFlow.targetId) {
      issues.push({
        id: `endpoint-flow-${expFlow.id}`,
        severity: 'error',
        category: 'direction',
        targetId: expFlow.id,
        message: `عدم تطابق مصدر أو وجهة التدفق "${expFlow.label}".`,
      });
    }

    if (normalizeText(bySig.label) !== normalizeText(expFlow.label)) {
      issues.push({
        id: `label-flow-${expFlow.id}`,
        severity: 'error',
        category: 'label',
        targetId: expFlow.id,
        message: `تغير نص التدفق: المتوقع "${expFlow.label}" والحالي "${bySig.label}".`,
      });
    }

    if (bySig.flowType !== expFlow.flowType) {
      issues.push({
        id: `type-flow-${expFlow.id}`,
        severity: 'error',
        category: 'type',
        targetId: expFlow.id,
        message: `تغير نوع التدفق "${expFlow.label}" (مباشر/مرجعي متقطع).`,
      });
    }
  });

  const expectedDirect = baseline.flows.filter((f) => f.flowType === 'direct').length;
  const expectedRef = baseline.flows.filter((f) => f.flowType === 'reference').length;
  const actualDirect = diagram.flows.filter((f) => f.flowType === 'direct').length;
  const actualRef = diagram.flows.filter((f) => f.flowType === 'reference').length;

  return {
    valid: issues.length === 0,
    issues,
    stats: {
      expectedProcesses: expectedProcs.length,
      actualProcesses: actualProcs.length,
      expectedDataStores: expectedStores.length,
      actualDataStores: actualStores.length,
      expectedEntities: expectedEntities.length,
      actualEntities: actualEntities.length,
      expectedFlows: baseline.flows.length,
      actualFlows: diagram.flows.length,
      expectedDirectFlows: expectedDirect,
      actualDirectFlows: actualDirect,
      expectedReferenceFlows: expectedRef,
      actualReferenceFlows: actualRef,
      crossingsCount,
      bridgesCount,
    },
  };
}
