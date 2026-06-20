// Tipos espelhando o schema REAL dos elementos do Excalidraw.
// Antes de mudar campos, conferir node_modules/@excalidraw/excalidraw (types).

export type NodeType = "ui" | "service" | "db" | "queue" | "external" | "note";

export type FillStyle = "solid" | "hachure" | "cross-hatch" | "zigzag";
export type StrokeStyle = "solid" | "dashed" | "dotted";

export interface BoundElementRef {
  id: string;
  type: "arrow" | "text";
}

export interface ExcalidrawElementBase {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  opacity: number;
  seed: number;
  version: number;
  versionNonce: number;
  index?: string;
  isDeleted: boolean;
  groupIds: string[];
  frameId: string | null;
  roundness: { type: number } | null;
  boundElements: BoundElementRef[] | null;
  updated: number;
  link: string | null;
  locked: boolean;
  customData?: Record<string, unknown>;
}

/** Elemento genérico: base + campos específicos de texto/seta/frame. */
export type AnyElement = ExcalidrawElementBase & { [key: string]: unknown };

export interface ArrowBinding {
  elementId: string;
  focus: number;
  gap: number;
}

export interface ExcalidrawScene {
  type: "excalidraw";
  version: number;
  source: string;
  elements: AnyElement[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
}

export function emptyScene(): ExcalidrawScene {
  return {
    type: "excalidraw",
    version: 2,
    source: "escaliai",
    elements: [],
    appState: { viewBackgroundColor: "#ffffff" },
    files: {},
  };
}

// ---------------- Blueprint (visão estruturada do diagrama) ----------------

export interface BlueprintComponent {
  id: string;
  elementId: string;
  label: string;
  type: NodeType;
  layer?: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BlueprintConnection {
  from: string;
  to: string;
  label?: string;
  style: "solid" | "dashed";
}

export interface BlueprintGroup {
  label: string;
  nodeIds: string[];
}

export interface BlueprintNote {
  text: string;
  near?: string;
}

export interface Blueprint {
  title?: string;
  components: BlueprintComponent[];
  connections: BlueprintConnection[];
  groups: BlueprintGroup[];
  notes: BlueprintNote[];
  extractedAt: string;
}

// ---------------- Metadados que o EscaliAI guarda em customData ----------------

export interface EscaliaiMeta {
  kind: "node" | "edge" | "note" | "group" | "title";
  nodeId?: string;
  nodeType?: NodeType;
  layer?: number;
  from?: string;
  to?: string;
  near?: string;
}

export function metaOf(el: AnyElement): EscaliaiMeta | undefined {
  const cd = el.customData as { escaliai?: EscaliaiMeta } | undefined;
  return cd?.escaliai;
}

// ---------------- Eventos do WebSocket ----------------

export type WsEvent =
  | { event: "scene:updated"; slug: string; by: "user" | "claude"; sourceClientId?: string }
  | { event: "projects:changed" }
  | { event: "mcp:activity"; tool: string; slug?: string; at: number };
