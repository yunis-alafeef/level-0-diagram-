export type DfdNodeKind = 'process' | 'datastore' | 'entity';

export type FlowType = 'direct' | 'reference';

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export interface Point {
  x: number;
  y: number;
}

export interface DfdNode {
  id: string;
  kind: DfdNodeKind;
  code: string;
  title: string;
  subtitle?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zoneHint?: 'center' | 'inner-left' | 'inner-right' | 'top' | 'bottom' | 'outer-left' | 'outer-right';
}

export interface DfdFlow {
  id: string;
  sourceId: string;
  targetId: string;
  label: string;
  flowType: FlowType;
  waypoints?: Point[];
  labelOffset?: Point;
  sourceSide?: PortSide;
  targetSide?: PortSide;
}

export interface PageSettings {
  paperSize: 'A4' | 'Letter';
  orientation: 'portrait' | 'landscape';
  marginMm: number;
  fontSizePt: number;
  bridgeRadius: number;
  showZoneGuides: boolean;
  showBridges: boolean;
  fontFamily: string;
}

export interface DfdDiagram {
  id: string;
  title: string;
  subtitle: string;
  nodes: DfdNode[];
  flows: DfdFlow[];
  pageSettings: PageSettings;
  sourceImageUrl?: string;
}

export interface DfdBaselineSnapshot {
  title: string;
  subtitle: string;
  nodes: Array<{
    id: string;
    kind: DfdNodeKind;
    code: string;
    title: string;
    subtitle?: string;
  }>;
  flows: Array<{
    id: string;
    sourceId: string;
    targetId: string;
    label: string;
    flowType: FlowType;
  }>;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  category: 'process' | 'datastore' | 'entity' | 'flow' | 'direction' | 'label' | 'type';
  message: string;
  targetId?: string;
}

export interface ValidationReport {
  valid: boolean;
  issues: ValidationIssue[];
  stats: {
    expectedProcesses: number;
    actualProcesses: number;
    expectedDataStores: number;
    actualDataStores: number;
    expectedEntities: number;
    actualEntities: number;
    expectedFlows: number;
    actualFlows: number;
    expectedDirectFlows: number;
    actualDirectFlows: number;
    expectedReferenceFlows: number;
    actualReferenceFlows: number;
    crossingsCount: number;
    bridgesCount: number;
  };
}

export type SegmentPrimitive =
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
  | {
      kind: 'bridge';
      x1: number;
      y1: number;
      cx1: number;
      cy1: number;
      cx2: number;
      cy2: number;
      x2: number;
      y2: number;
      apex: Point;
      crossedPoint: Point;
    };

export interface RoutedEdge {
  flow: DfdFlow;
  rawPoints: Point[];
  segments: SegmentPrimitive[];
  labelPosition: Point;
  arrowTip: Point;
  arrowAngleRad: number;
  color: string;
  bridgeCount: number;
}
