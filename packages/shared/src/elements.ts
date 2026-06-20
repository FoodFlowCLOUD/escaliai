import { generateNKeysBetween } from "fractional-indexing";
import type {
  AnyElement,
  ArrowBinding,
  EscaliaiMeta,
  NodeType,
  StrokeStyle,
} from "./types";

// ---------------- ids, seeds e índices fracionários ----------------

const ID_ALPHABET =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function randomBytes(n: number): Uint8Array {
  const arr = new Uint8Array(n);
  const g = globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => void } };
  if (g.crypto?.getRandomValues) {
    g.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < n; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return arr;
}

export function genId(len = 21): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  return out;
}

/** Inteiro positivo de 31 bits, como o Excalidraw usa em seed/versionNonce. */
export function randomSeed(): number {
  const b = randomBytes(4);
  return ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 1;
}

// Índices fracionários no formato rocicorp/fractional-indexing — o MESMO que o
// Excalidraw usa internamente (generateNKeysBetween). Gerar com formato próprio
// quebra: o Excalidraw aceita a cena (só valida ordem), mas a 1ª edição do
// usuário chama generateNKeysBetween com uma chave malformada como bound e lança
// "invalid order key". Por isso delegamos para a biblioteca oficial.

export function assignIndices(elements: AnyElement[]): void {
  if (!elements.length) return;
  const keys = generateNKeysBetween(null, null, elements.length);
  elements.forEach((el, i) => {
    el.index = keys[i];
  });
}

export function maxIndexOf(elements: AnyElement[]): string | undefined {
  let max: string | undefined;
  for (const el of elements) {
    const idx = el.index;
    if (typeof idx === "string" && (max === undefined || idx > max)) max = idx;
  }
  return max;
}

/** Gera `count` índices fracionários válidos estritamente maiores que `after`. */
export function nextIndicesAfter(after: string | undefined, count: number): string[] {
  if (count <= 0) return [];
  return generateNKeysBetween(after ?? null, null, count);
}

// ---------------- medição de texto (aproximada, sem DOM) ----------------

export function measureText(text: string, fontSize: number): { width: number; height: number } {
  const lines = text.split("\n");
  const widest = Math.max(1, ...lines.map((l) => l.length));
  return {
    width: Math.ceil(widest * fontSize * 0.6),
    height: Math.ceil(lines.length * fontSize * 1.25),
  };
}

export function wrapText(text: string, maxChars: number): string {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (!line.length) {
        line = word;
      } else if (line.length + 1 + word.length <= maxChars) {
        line += " " + word;
      } else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out.join("\n") || text;
}

// ---------------- fábrica de elementos ----------------

export function baseElement(
  type: string,
  x: number,
  y: number,
  width: number,
  height: number,
  overrides: Partial<AnyElement> = {}
): AnyElement {
  return {
    id: genId(),
    type,
    x,
    y,
    width,
    height,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    seed: randomSeed(),
    version: 1,
    versionNonce: randomSeed(),
    isDeleted: false,
    groupIds: [],
    frameId: null,
    roundness: null,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
    ...overrides,
  };
}

export interface NodeStyle {
  shape: "rectangle" | "ellipse" | "diamond";
  backgroundColor: string;
  strokeColor: string;
  strokeStyle: StrokeStyle;
  rounded: boolean;
}

export const NOTE_BG = "#ffec99";

export const NODE_STYLES: Record<NodeType, NodeStyle> = {
  ui: { shape: "rectangle", backgroundColor: "#a5d8ff", strokeColor: "#1971c2", strokeStyle: "solid", rounded: false },
  service: { shape: "rectangle", backgroundColor: "#b2f2bb", strokeColor: "#2f9e44", strokeStyle: "solid", rounded: true },
  db: { shape: "ellipse", backgroundColor: "#d0bfff", strokeColor: "#7048e8", strokeStyle: "solid", rounded: false },
  queue: { shape: "diamond", backgroundColor: "#ffd8a8", strokeColor: "#e8590c", strokeStyle: "solid", rounded: false },
  external: { shape: "rectangle", backgroundColor: "transparent", strokeColor: "#868e96", strokeStyle: "dashed", rounded: false },
  note: { shape: "rectangle", backgroundColor: NOTE_BG, strokeColor: "#f08c00", strokeStyle: "solid", rounded: true },
};

/** Texto vinculado a um container (forma ou seta): containerId + boundElements. */
export function createBoundText(
  container: AnyElement,
  label: string,
  fontSize = 20,
  color = "#1e1e1e"
): AnyElement {
  const maxChars = Math.max(8, Math.floor((container.width - 24) / (fontSize * 0.6)));
  const wrapped = container.type === "arrow" ? label : wrapText(label, maxChars);
  const m = measureText(wrapped, fontSize);
  const text = baseElement(
    "text",
    container.x + container.width / 2 - m.width / 2,
    container.y + container.height / 2 - m.height / 2,
    m.width,
    m.height,
    {
      strokeColor: color,
      backgroundColor: "transparent",
      text: wrapped,
      originalText: label,
      fontSize,
      fontFamily: 1,
      textAlign: "center",
      verticalAlign: "middle",
      containerId: container.id,
      autoResize: true,
      lineHeight: 1.25,
    }
  );
  container.boundElements = [
    ...(container.boundElements ?? []),
    { id: text.id, type: "text" as const },
  ];
  return text;
}

/** Forma de um nó do diagrama, com metadados em customData. */
export function createNodeShape(
  nodeId: string,
  nodeType: NodeType,
  label: string,
  x: number,
  y: number,
  width: number,
  height: number,
  layer?: number
): { shape: AnyElement; text: AnyElement } {
  const style = NODE_STYLES[nodeType] ?? NODE_STYLES.service;
  const meta: EscaliaiMeta = { kind: "node", nodeId, nodeType };
  if (layer !== undefined) meta.layer = layer;
  const shape = baseElement(style.shape, x, y, width, height, {
    backgroundColor: style.backgroundColor,
    strokeColor: style.strokeColor,
    strokeStyle: style.strokeStyle,
    roundness: style.rounded ? { type: 3 } : null,
    customData: { escaliai: meta },
  });
  const text = createBoundText(shape, label);
  return { shape, text };
}

function centerOf(el: AnyElement): { x: number; y: number } {
  return { x: el.x + el.width / 2, y: el.y + el.height / 2 };
}

/** Pontos de ancoragem (nas bordas) de uma seta entre source e target. */
export function computeArrowEndpoints(
  source: AnyElement,
  target: AnyElement
): { start: { x: number; y: number }; end: { x: number; y: number } } {
  const sc = centerOf(source);
  const tc = centerOf(target);
  const dx = tc.x - sc.x;
  const dy = tc.y - sc.y;
  if (Math.abs(dy) >= Math.abs(dx)) {
    return {
      start: { x: sc.x, y: dy > 0 ? source.y + source.height : source.y },
      end: { x: tc.x, y: dy > 0 ? target.y : target.y + target.height },
    };
  }
  return {
    start: { x: dx > 0 ? source.x + source.width : source.x, y: sc.y },
    end: { x: dx > 0 ? target.x : target.x + target.width, y: tc.y },
  };
}

/**
 * Seta conectada entre duas formas, com startBinding/endBinding reais e
 * entradas espelhadas em boundElements das formas. Retorna [seta, rótulo?].
 */
export function createArrowBetween(
  source: AnyElement,
  target: AnyElement,
  label?: string,
  style: "solid" | "dashed" = "solid",
  meta?: EscaliaiMeta
): AnyElement[] {
  const { start, end } = computeArrowEndpoints(source, target);

  const startBinding: ArrowBinding = { elementId: source.id, focus: 0, gap: 4 };
  const endBinding: ArrowBinding = { elementId: target.id, focus: 0, gap: 4 };

  const arrow = baseElement(
    "arrow",
    start.x,
    start.y,
    Math.abs(end.x - start.x),
    Math.abs(end.y - start.y),
    {
      points: [
        [0, 0],
        [end.x - start.x, end.y - start.y],
      ],
      lastCommittedPoint: null,
      startBinding,
      endBinding,
      startArrowhead: null,
      endArrowhead: "arrow",
      elbowed: false,
      strokeStyle: style,
      strokeColor: "#495057",
      roundness: { type: 2 },
      ...(meta ? { customData: { escaliai: meta } } : {}),
    }
  );

  source.boundElements = [
    ...(source.boundElements ?? []),
    { id: arrow.id, type: "arrow" as const },
  ];
  target.boundElements = [
    ...(target.boundElements ?? []),
    { id: arrow.id, type: "arrow" as const },
  ];

  const out: AnyElement[] = [arrow];
  if (label) {
    const text = createBoundText(arrow, label, 14, "#495057");
    text.x = start.x + (end.x - start.x) / 2 - text.width / 2;
    text.y = start.y + (end.y - start.y) / 2 - text.height / 2;
    out.push(text);
  }
  return out;
}

/** Post-it amarelo de anotação. Retorna [forma, texto]. */
export function createNote(text: string, x: number, y: number, near?: string): AnyElement[] {
  const wrapped = wrapText(text, 24);
  const m = measureText(wrapped, 16);
  const w = Math.max(190, m.width + 36);
  const h = Math.max(90, m.height + 36);
  const meta: EscaliaiMeta = { kind: "note" };
  if (near) meta.near = near;
  const shape = baseElement("rectangle", x, y, w, h, {
    backgroundColor: NOTE_BG,
    strokeColor: "#f08c00",
    roundness: { type: 3 },
    customData: { escaliai: meta },
  });
  const t = createBoundText(shape, text, 16, "#5c4400");
  return [shape, t];
}

/** Frame (grupo visual) ao redor de um bounding box. */
export function createFrame(name: string, x: number, y: number, width: number, height: number): AnyElement {
  return baseElement("frame", x, y, width, height, {
    name,
    strokeColor: "#bbbbbb",
    backgroundColor: "transparent",
    strokeWidth: 1,
    roughness: 0,
    customData: { escaliai: { kind: "group" } satisfies EscaliaiMeta },
  });
}

export function isShapeElement(el: AnyElement): boolean {
  return el.type === "rectangle" || el.type === "ellipse" || el.type === "diamond";
}

export function rectsIntersect(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  pad = 0
): boolean {
  return !(
    a.x + a.width + pad < b.x ||
    b.x + b.width + pad < a.x ||
    a.y + a.height + pad < b.y ||
    b.y + b.height + pad < a.y
  );
}
