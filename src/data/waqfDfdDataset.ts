import type { DfdBaselineSnapshot, DfdDiagram, PageSettings } from '../types/dfd';

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  paperSize: 'A4',
  orientation: 'portrait',
  marginMm: 10,
  fontSizePt: 9.5,
  bridgeRadius: 7.5,
  showZoneGuides: true,
  showBridges: true,
  fontFamily: 'IBM Plex Sans Arabic',
};

export const WAQF_BASELINE_IMAGE_URL = '/assets/aistudio/02b_DFD_Level_0_Academic_a19a4afc.png';
export const BRIDGE_REFERENCE_IMAGE_URL = '/assets/aistudio/Screenshot_20261202_005754_Samsung_Notes_92d2f8ca.jpg';

export const WAQF_DFD_BASELINE: DfdBaselineSnapshot = {
  title: 'الشكل (3-2 ب): مخطط تدفق البيانات من المستوى الصفري — النسخة الهندسية المنسقة (DFD Level 0)',
  subtitle: 'المنصة الرقمية لإدارة وحصر الممتلكات الوقفية (تَرِكَة) — إعادة توزيع عمودي (A4 Portrait: 210 × 297 mm)',
  nodes: [
    // 7 Central Processes (1.0 - 7.0)
    { id: 'p1', kind: 'process', code: '1.0', title: 'إدارة الحسابات والصلاحيات' },
    { id: 'p2', kind: 'process', code: '2.0', title: 'إدارة الأوقاف والممتلكات الوقفية والحصر الجغرافي' },
    { id: 'p3', kind: 'process', code: '3.0', title: 'إدارة الوثائق الوقفية والأرشفة الإلكترونية' },
    { id: 'p4', kind: 'process', code: '4.0', title: 'إدارة شروط الواقفين والمستفيدين' },
    { id: 'p5', kind: 'process', code: '5.0', title: 'إدارة العقود والإيجارات' },
    { id: 'p6', kind: 'process', code: '6.0', title: 'إدارة المعاملات المالية والتحصيل' },
    { id: 'p7', kind: 'process', code: '7.0', title: 'إدارة الخدمات الإلكترونية والطلبات' },

    // 8 Data Stores (D1 - D8)
    { id: 'd1', kind: 'datastore', code: 'D1', title: 'سجل المستخدمين والصلاحيات' },
    { id: 'd2', kind: 'datastore', code: 'D2', title: 'سجل الأوقاف والممتلكات الجغرافية' },
    { id: 'd3', kind: 'datastore', code: 'D3', title: 'أرشيف الوثائق والحجج الوقفية' },
    { id: 'd4', kind: 'datastore', code: 'D4', title: 'سجل الواقفين والشروط والمستفيدين' },
    { id: 'd5', kind: 'datastore', code: 'D5', title: 'سجل العقود والإيجارات' },
    { id: 'd6', kind: 'datastore', code: 'D6', title: 'السجل المالي والتحصيل والتوزيع' },
    { id: 'd7', kind: 'datastore', code: 'D7', title: 'سجل الخدمات الإلكترونية والطلبات' },
    { id: 'd8', kind: 'datastore', code: 'D8', title: 'سجل التدقيق والرقابة' },

    // 5 External Entities
    { id: 'e_admin', kind: 'entity', code: 'E1', title: 'مدير النظام', subtitle: 'System Administrator' },
    { id: 'e_emp', kind: 'entity', code: 'E2', title: 'موظف إدارة الأوقاف', subtitle: 'Waqf Management Employee' },
    { id: 'e_tenant', kind: 'entity', code: 'E3', title: 'المستأجر', subtitle: 'Tenant' },
    { id: 'e_nazir', kind: 'entity', code: 'E4', title: 'الناظر أو الوكيل', subtitle: 'Nazir / Waqf Trustee' },
    { id: 'e_benef', kind: 'entity', code: 'E5', title: 'المستفيد', subtitle: 'Beneficiary' },
  ],
  flows: [
    // --- Data Stores <-> Processes (22 flows: 17 direct + 5 reference) ---
    { id: 'f01', sourceId: 'p1', targetId: 'd1', label: 'بيانات المستخدمين والأدوار', flowType: 'direct' },
    { id: 'f02', sourceId: 'd1', targetId: 'p1', label: 'صلاحيات التحقق (RBAC)', flowType: 'direct' },
    { id: 'f03', sourceId: 'p1', targetId: 'd8', label: 'سجل أحداث الأمان', flowType: 'direct' },
    { id: 'f04', sourceId: 'd8', targetId: 'p1', label: 'بيانات التدقيق', flowType: 'direct' },
    { id: 'f05', sourceId: 'p2', targetId: 'd8', label: 'تحديث سجل التدقيق', flowType: 'direct' },
    { id: 'f06', sourceId: 'p2', targetId: 'd2', label: 'بيانات الأصول والمضلعات (PostGIS)', flowType: 'direct' },
    { id: 'f07', sourceId: 'd2', targetId: 'p2', label: 'بيانات الحصر والخرائط', flowType: 'direct' },
    { id: 'f08', sourceId: 'd2', targetId: 'p3', label: 'مرجع العقار والوقف', flowType: 'reference' },
    { id: 'f09', sourceId: 'p3', targetId: 'd3', label: 'الصكوك والنص (OCR) وبصمة SHA-256', flowType: 'direct' },
    { id: 'f10', sourceId: 'd3', targetId: 'p3', label: 'الوثائق المفهرسة', flowType: 'direct' },
    { id: 'f11', sourceId: 'd3', targetId: 'p4', label: 'نصوص الحجج الوقفية', flowType: 'reference' },
    { id: 'f12', sourceId: 'p4', targetId: 'd4', label: 'الشروط والمستفيدون ونسب التوزيع', flowType: 'direct' },
    { id: 'f13', sourceId: 'd4', targetId: 'p4', label: 'سجل الحصص المعتمدة', flowType: 'direct' },
    { id: 'f14', sourceId: 'd2', targetId: 'p5', label: 'العقارات المتاحة للتأجير', flowType: 'reference' },
    { id: 'f15', sourceId: 'p5', targetId: 'd5', label: 'بيانات العقود وجداول السداد', flowType: 'direct' },
    { id: 'f16', sourceId: 'd5', targetId: 'p5', label: 'حالة العقود السارية', flowType: 'direct' },
    { id: 'f17', sourceId: 'd5', targetId: 'p6', label: 'جدول الدفعات المستحقة', flowType: 'reference' },
    { id: 'f18', sourceId: 'p6', targetId: 'd6', label: 'الفواتير والتحصيل وصرف الغلة', flowType: 'direct' },
    { id: 'f19', sourceId: 'd6', targetId: 'p6', label: 'الأرصدة والمطالبات المالية', flowType: 'direct' },
    { id: 'f20', sourceId: 'd4', targetId: 'p6', label: 'جدول استحقاق المستفيدين', flowType: 'reference' },
    { id: 'f21', sourceId: 'p7', targetId: 'd7', label: 'بيانات الطلبات وحالات التنفيذ', flowType: 'direct' },
    { id: 'f22', sourceId: 'd7', targetId: 'p7', label: 'تفاصيل الطلبات والردود', flowType: 'direct' },

    // --- External Entities <-> Processes (22 flows: all direct) ---
    { id: 'f23', sourceId: 'e_benef', targetId: 'p1', label: 'بيانات الدخول والتحقق (المستفيد)', flowType: 'direct' },
    { id: 'f24', sourceId: 'e_tenant', targetId: 'p1', label: 'بيانات التسجيل والتحقق (المستأجر)', flowType: 'direct' },
    { id: 'f25', sourceId: 'e_admin', targetId: 'p1', label: 'بيانات الحسابات والأدوار ومعايير الأمان', flowType: 'direct' },
    { id: 'f26', sourceId: 'p1', targetId: 'e_admin', label: 'تقارير التدقيق وإحصائيات النظام', flowType: 'direct' },
    { id: 'f27', sourceId: 'e_emp', targetId: 'p2', label: 'بيانات الحصر والإحداثيات الجغرافية', flowType: 'direct' },
    { id: 'f28', sourceId: 'p2', targetId: 'e_emp', label: 'سجلات الحصر والخرائط والتقارير', flowType: 'direct' },
    { id: 'f29', sourceId: 'e_emp', targetId: 'p3', label: 'ملفات الصكوك والحجج الوقفية', flowType: 'direct' },
    { id: 'f30', sourceId: 'p3', targetId: 'e_emp', label: 'نتائج (OCR / SHA-256)', flowType: 'direct' },
    { id: 'f31', sourceId: 'e_emp', targetId: 'p4', label: 'شروط الواقفين والمستفيدون', flowType: 'direct' },
    { id: 'f32', sourceId: 'p4', targetId: 'e_benef', label: 'بيانات الاستحقاق وحوالات العوائد', flowType: 'direct' },
    { id: 'f33', sourceId: 'e_emp', targetId: 'p5', label: 'مسودات العقود', flowType: 'direct' },
    { id: 'f34', sourceId: 'e_tenant', targetId: 'p5', label: 'طلبات الاستئجار والتجديد', flowType: 'direct' },
    { id: 'f35', sourceId: 'p5', targetId: 'e_tenant', label: 'نسخ العقود وجدول الدفعات', flowType: 'direct' },
    { id: 'f36', sourceId: 'e_nazir', targetId: 'p5', label: 'اعتمادات العقود وشروط التوزيع', flowType: 'direct' },
    { id: 'f37', sourceId: 'e_emp', targetId: 'p6', label: 'أذونات الصرف والقيود', flowType: 'direct' },
    { id: 'f38', sourceId: 'e_tenant', targetId: 'p6', label: 'بيانات سداد الإيجارات', flowType: 'direct' },
    { id: 'f39', sourceId: 'p6', targetId: 'e_tenant', label: 'فواتير الإيجار وإيصالات السداد', flowType: 'direct' },
    { id: 'f40', sourceId: 'p6', targetId: 'e_nazir', label: 'تقارير الغلة والوضع المالي', flowType: 'direct' },
    { id: 'f41', sourceId: 'p7', targetId: 'e_nazir', label: 'إشعارات الطلبات والمصادقات المعلقة', flowType: 'direct' },
    { id: 'f42', sourceId: 'e_benef', targetId: 'p7', label: 'طلبات الاستحقاق والخدمات الإلكترونية', flowType: 'direct' },
    { id: 'f43', sourceId: 'p7', targetId: 'e_benef', label: 'حالة الطلبات والإشعارات', flowType: 'direct' },
    { id: 'f44', sourceId: 'e_emp', targetId: 'p7', label: 'قرارات المعالجة والقيود المالية وشروط الواقفين', flowType: 'direct' },
  ],
};

export function createInitialDiagramFromBaseline(
  baseline: DfdBaselineSnapshot = WAQF_DFD_BASELINE,
  sourceImageUrl: string = WAQF_BASELINE_IMAGE_URL,
  pageSettings: PageSettings = DEFAULT_PAGE_SETTINGS
): DfdDiagram {
  return {
    id: 'dfd-portrait-1',
    title: baseline.title,
    subtitle: baseline.subtitle,
    nodes: baseline.nodes.map((n) => ({
      ...n,
      x: 0,
      y: 0,
      width: n.kind === 'process' ? 210 : n.kind === 'datastore' ? 168 : 148,
      height: n.kind === 'process' ? 78 : n.kind === 'datastore' ? 54 : 64,
    })),
    flows: baseline.flows.map((f) => ({ ...f })),
    pageSettings: { ...pageSettings },
    sourceImageUrl,
  };
}
