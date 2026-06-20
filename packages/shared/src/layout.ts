import type { AnyElement, NodeType } from "./types";
import type { DiagramNode, DiagramSpec } from "./spec";
import { validateSpecRefs } from "./spec";
import {
  assignIndices,
  baseElement,
  createArrowBetween,
  createFrame,
  createNodeShape,
  createNote,
  measureText,
  rectsIntersect,
} from "./elements";

const GAP_X = 100; // espaçamento horizontal mínimo (>= 80 px exigidos)
const GAP_Y = 170; // espaçamento vertical entre camadas
const CENTER_X = 600;
const TOP_Y = 140;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function sizeForNode(n: DiagramNode): { w: number; h: number } {
  const m = measureText(n.label, 20);
  let w = Math.min(400, Math.max(180, m.width + 64));
  let h = 88;
  if (n.type === "db") {
    w += 50;
    h = 110;
  } else if (n.type === "queue") {
    w += 80;
    h = 130;
  }
  return { w, h };
}

/**
 * Resolve a camada de cada nó: respeita `layer` explícito; para os demais,
 * usa caminho-mais-longo a partir das origens (relaxamento com teto, seguro
 * contra ciclos).
 */
function resolveLayers(spec: DiagramSpec): Map<string, number> {
  const layer = new Map<string, number>();
  const explicit = new Set<string>();
  for (const n of spec.nodes) {
    if (n.layer !== undefined) {
      layer.set(n.id, n.layer);
      explicit.add(n.id);
    } else {
      layer.set(n.id, 0);
    }
  }
  const cap = spec.nodes.length;
  for (let pass = 0; pass < cap; pass++) {
    let changed = false;
    for (const e of spec.edges) {
      if (!layer.has(e.from) || !layer.has(e.to) || explicit.has(e.to)) continue;
      const want = (layer.get(e.from) ?? 0) + 1;
      if (want > (layer.get(e.to) ?? 0) && want <= cap) {
        layer.set(e.to, want);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return layer;
}

/**
 * Converte a spec declarativa em elementos Excalidraw com auto-layout em
 * camadas: nós da mesma camada lado a lado, setas com bindings reais, rótulos
 * vinculados, grupos como frames e notas como post-its — sem sobreposição.
 */
export function specToElements(spec: DiagramSpec): AnyElement[] {
  validateSpecRefs(spec);

  const layers = resolveLayers(spec);

  // agrupar por camada, mantendo membros de um mesmo grupo adjacentes
  const groupOf = new Map<string, number>();
  spec.groups.forEach((g, gi) => g.nodeIds.forEach((id) => groupOf.set(id, gi)));

  const byLayer = new Map<number, DiagramNode[]>();
  for (const n of spec.nodes) {
    const l = layers.get(n.id) ?? 0;
    if (!byLayer.has(l)) byLayer.set(l, []);
    byLayer.get(l)!.push(n);
  }
  for (const list of byLayer.values()) {
    list.sort((a, b) => (groupOf.get(a.id) ?? -1) - (groupOf.get(b.id) ?? -1));
  }

  const shapes = new Map<string, AnyElement>();
  const nodeTexts: AnyElement[] = [];

  let y = TOP_Y;
  const sortedLayers = [...byLayer.keys()].sort((a, b) => a - b);
  for (const lk of sortedLayers) {
    const list = byLayer.get(lk)!;
    const sizes = list.map(sizeForNode);
    const total =
      sizes.reduce((acc, s) => acc + s.w, 0) + GAP_X * Math.max(0, list.length - 1);
    let x = CENTER_X - total / 2;
    const rowH = Math.max(...sizes.map((s) => s.h));
    list.forEach((n, i) => {
      const { w, h } = sizes[i];
      const { shape, text } = createNodeShape(
        n.id,
        n.type as NodeType,
        n.label,
        x,
        y + (rowH - h) / 2,
        w,
        h,
        lk
      );
      shapes.set(n.id, shape);
      nodeTexts.push(text);
      x += w + GAP_X;
    });
    y += rowH + GAP_Y;
  }

  // frames (grupos)
  const frames: AnyElement[] = [];
  const PAD = 36;
  for (const g of spec.groups) {
    const members = g.nodeIds.map((id) => shapes.get(id)!).filter(Boolean);
    if (!members.length) continue;
    const minX = Math.min(...members.map((m) => m.x)) - PAD;
    const minY = Math.min(...members.map((m) => m.y)) - PAD;
    const maxX = Math.max(...members.map((m) => m.x + m.width)) + PAD;
    const maxY = Math.max(...members.map((m) => m.y + m.height)) + PAD;
    const frame = createFrame(g.label, minX, minY, maxX - minX, maxY - minY);
    frames.push(frame);
    for (const m of members) m.frameId = frame.id;
  }

  // empurra para a direita as formas SEM frame que invadem um frame, empilhando
  // com um cursor por frame (evita teleportar todas para o mesmo x → sobreposição)
  // e nunca movendo membros de outros frames (que seriam expulsos do próprio frame).
  const moveShape = (shape: AnyElement, dx: number) => {
    shape.x += dx;
    const label = nodeTexts.find((t) => t.containerId === shape.id);
    if (label) label.x = (label.x as number) + dx;
  };
  for (const frame of frames) {
    const invaders = [...shapes.values()]
      .filter((s) => s.frameId === null && rectsIntersect(s as Box, frame as Box, 0))
      .sort((a, b) => a.x - b.x);
    let cursor = frame.x + frame.width + GAP_X;
    for (const shape of invaders) {
      if (shape.x < cursor) moveShape(shape, cursor - shape.x);
      cursor = shape.x + shape.width + GAP_X;
    }
  }
  // passada final: separa formas ainda sobrepostas, sempre movendo a forma SEM
  // frame do par (membros de frame já foram posicionados sem sobreposição entre si).
  const allShapes = [...shapes.values()].sort((a, b) => a.x - b.x || a.y - b.y);
  for (let i = 0; i < allShapes.length; i++) {
    for (let j = i + 1; j < allShapes.length; j++) {
      const a = allShapes[i];
      const b = allShapes[j];
      if (!rectsIntersect(a as Box, b as Box, 8)) continue;
      const movable = b.frameId === null ? b : a.frameId === null ? a : null;
      if (!movable) continue;
      const anchor = movable === b ? a : b;
      moveShape(movable, anchor.x + anchor.width + GAP_X - movable.x);
    }
  }

  // textos dos nós acompanham frameId do container
  for (const t of nodeTexts) {
    const container = [...shapes.values()].find((s) => s.id === t.containerId);
    if (container?.frameId) t.frameId = container.frameId;
  }

  // setas (depois do ajuste de posição, para ancorar nas bordas corretas)
  const arrows: AnyElement[] = [];
  for (const e of spec.edges) {
    const s = shapes.get(e.from)!;
    const t = shapes.get(e.to)!;
    arrows.push(
      ...createArrowBetween(s, t, e.label, e.style, {
        kind: "edge",
        from: e.from,
        to: e.to,
      })
    );
  }

  // notas: ao lado do nó alvo (ou à direita do diagrama), sem sobrepor nada
  const placed: Box[] = [
    ...[...shapes.values()].map((s) => s as Box),
    ...frames.map((f) => f as Box),
  ];
  const notes: AnyElement[] = [];
  const allRight = Math.max(CENTER_X, ...placed.map((b) => b.x + b.width));
  let fallbackY = TOP_Y;
  for (const note of spec.notes) {
    const target = note.near ? shapes.get(note.near) : undefined;
    const [shape, text] = createNote(
      note.text,
      target ? target.x + target.width + 60 : allRight + 80,
      target ? target.y : fallbackY,
      note.near
    );
    let guard = 0;
    while (placed.some((b) => rectsIntersect(shape as Box, b, 20)) && guard++ < 200) {
      shape.y += 30;
      if (guard % 10 === 0) shape.x += 40;
    }
    text.x = shape.x + shape.width / 2 - text.width / 2;
    text.y = shape.y + shape.height / 2 - text.height / 2;
    placed.push(shape as Box);
    if (!target) fallbackY = shape.y + shape.height + 40;
    notes.push(shape, text);
  }

  // título
  const titleEls: AnyElement[] = [];
  if (spec.title) {
    const m = measureText(spec.title, 28);
    titleEls.push(
      baseElement("text", CENTER_X - m.width / 2, TOP_Y - 100, m.width, m.height, {
        text: spec.title,
        originalText: spec.title,
        fontSize: 28,
        fontFamily: 1,
        textAlign: "center",
        verticalAlign: "top",
        containerId: null,
        autoResize: true,
        lineHeight: 1.25,
        customData: { escaliai: { kind: "title" } },
      })
    );
  }

  // ordem do array = z-order: frames atrás, depois formas, setas, notas, título
  const all: AnyElement[] = [
    ...frames,
    ...[...shapes.values()],
    ...nodeTexts,
    ...arrows,
    ...notes,
    ...titleEls,
  ];
  assignIndices(all);
  return all;
}
