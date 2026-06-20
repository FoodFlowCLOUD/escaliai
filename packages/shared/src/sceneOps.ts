import type { AnyElement, ExcalidrawScene, NodeType } from "./types";
import { metaOf } from "./types";
import type { DiagramEdge, DiagramNode } from "./spec";
import {
  computeArrowEndpoints,
  createArrowBetween,
  createBoundText,
  createNodeShape,
  createNote,
  isShapeElement,
  maxIndexOf,
  measureText,
  nextIndicesAfter,
  NODE_STYLES,
  NOTE_BG,
  randomSeed,
  rectsIntersect,
  wrapText,
} from "./elements";

// ---------------- consultas ----------------

export function liveElements(scene: ExcalidrawScene): AnyElement[] {
  return scene.elements.filter((e) => !e.isDeleted);
}

export function isNoteElement(el: AnyElement): boolean {
  if (metaOf(el)?.kind === "note") return true;
  return isShapeElement(el) && String(el.backgroundColor).toLowerCase() === NOTE_BG;
}

/** Localiza a forma de um nó pelo nodeId lógico (customData) ou pelo id do elemento. */
export function findNodeShape(scene: ExcalidrawScene, idOrNodeId: string): AnyElement | undefined {
  const live = liveElements(scene);
  return (
    live.find((el) => isShapeElement(el) && metaOf(el)?.nodeId === idOrNodeId) ??
    live.find((el) => isShapeElement(el) && el.id === idOrNodeId)
  );
}

export function boundTextOf(scene: ExcalidrawScene, el: AnyElement): AnyElement | undefined {
  const ref = (el.boundElements ?? []).find((b) => b.type === "text");
  if (!ref) return undefined;
  return scene.elements.find((e) => e.id === ref.id && !e.isDeleted);
}

function bump(el: AnyElement): void {
  el.version = (el.version ?? 1) + 1;
  el.versionNonce = randomSeed();
  el.updated = Date.now();
}

/**
 * Recalcula a geometria de todas as setas vinculadas a `shape` (via
 * startBinding/endBinding), reancorando-as nas bordas atuais das duas formas e
 * reposicionando o rótulo de cada seta. Sem isso, mover um nó deixa as setas
 * "soltas" na posição antiga até o usuário arrastá-lo manualmente.
 */
function repositionArrowsOf(scene: ExcalidrawScene, shape: AnyElement): void {
  const byId = new Map(scene.elements.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  for (const arrow of liveElements(scene)) {
    if (arrow.type !== "arrow") continue;
    const sb = arrow.startBinding as { elementId?: string } | null;
    const eb = arrow.endBinding as { elementId?: string } | null;
    if (sb?.elementId !== shape.id && eb?.elementId !== shape.id) continue;
    const source = sb?.elementId ? byId.get(sb.elementId) : undefined;
    const target = eb?.elementId ? byId.get(eb.elementId) : undefined;
    if (!source || !target) continue;
    const { start, end } = computeArrowEndpoints(source, target);
    arrow.x = start.x;
    arrow.y = start.y;
    arrow.points = [
      [0, 0],
      [end.x - start.x, end.y - start.y],
    ];
    arrow.width = Math.abs(end.x - start.x);
    arrow.height = Math.abs(end.y - start.y);
    bump(arrow);
    const label = boundTextOf(scene, arrow);
    if (label) {
      label.x = start.x + (end.x - start.x) / 2 - (label.width as number) / 2;
      label.y = start.y + (end.y - start.y) / 2 - (label.height as number) / 2;
      bump(label);
    }
  }
}

function appendWithIndices(scene: ExcalidrawScene, els: AnyElement[]): void {
  const keys = nextIndicesAfter(maxIndexOf(scene.elements), els.length);
  els.forEach((el, i) => {
    el.index = keys[i];
  });
  scene.elements.push(...els);
}

// ---------------- mutações incrementais ----------------

/** Adiciona nós novos, posicionando-os na camada indicada (ou abaixo de tudo). */
export function addNodesOp(scene: ExcalidrawScene, nodes: DiagramNode[]): AnyElement[] {
  const added: AnyElement[] = [];
  for (const n of nodes) {
    if (findNodeShape(scene, n.id)) {
      throw new Error(`Já existe um nó com id '${n.id}' neste projeto.`);
    }
    const live = liveElements(scene);
    const shapes = live.filter((el) => isShapeElement(el) && metaOf(el)?.kind === "node");
    const layer =
      n.layer ??
      (shapes.length
        ? Math.max(...shapes.map((s) => metaOf(s)?.layer ?? 0))
        : 0);

    const sameLayer = shapes.filter((s) => (metaOf(s)?.layer ?? -1) === layer);
    const m = measureText(n.label, 20);
    const w = Math.min(400, Math.max(180, m.width + 64));
    const h = n.type === "db" ? 110 : n.type === "queue" ? 130 : 88;

    let x: number;
    let y: number;
    if (sameLayer.length) {
      x = Math.max(...sameLayer.map((s) => s.x + s.width)) + 100;
      y = Math.min(...sameLayer.map((s) => s.y));
    } else if (shapes.length) {
      x = Math.min(...shapes.map((s) => s.x));
      y = Math.max(...shapes.map((s) => s.y + s.height)) + 170;
    } else {
      x = 600 - w / 2;
      y = 140;
    }

    const { shape, text } = createNodeShape(n.id, n.type as NodeType, n.label, x, y, w, h, layer);
    // garante que não nasce em cima de nada
    let guard = 0;
    while (
      live.some((b) => isShapeElement(b) && rectsIntersect(shape, b, 20)) &&
      guard++ < 100
    ) {
      shape.x += 60;
      text.x = (text.x as number) + 60;
    }
    appendWithIndices(scene, [shape, text]);
    added.push(shape, text);
  }
  return added;
}

/** Conecta nós existentes com setas vinculadas. */
export function connectNodesOp(scene: ExcalidrawScene, edges: DiagramEdge[]): AnyElement[] {
  const added: AnyElement[] = [];
  for (const e of edges) {
    const s = findNodeShape(scene, e.from);
    const t = findNodeShape(scene, e.to);
    if (!s) throw new Error(`Nó '${e.from}' não encontrado.`);
    if (!t) throw new Error(`Nó '${e.to}' não encontrado.`);
    const els = createArrowBetween(s, t, e.label, e.style ?? "solid", {
      kind: "edge",
      from: e.from,
      to: e.to,
    });
    bump(s);
    bump(t);
    appendWithIndices(scene, els);
    added.push(...els);
  }
  return added;
}

export interface NodePatch {
  label?: string;
  type?: NodeType;
  x?: number;
  y?: number;
}

/** Atualiza rótulo/tipo/posição de um nó existente. */
export function updateNodeOp(scene: ExcalidrawScene, id: string, patch: NodePatch): AnyElement {
  const shape = findNodeShape(scene, id);
  if (!shape) throw new Error(`Nó '${id}' não encontrado.`);

  if (patch.type) {
    const style = NODE_STYLES[patch.type];
    shape.type = style.shape;
    shape.backgroundColor = style.backgroundColor;
    shape.strokeColor = style.strokeColor;
    shape.strokeStyle = style.strokeStyle;
    shape.roundness = style.rounded ? { type: 3 } : null;
    const meta = metaOf(shape);
    if (meta) meta.nodeType = patch.type;
  }
  let moved = false;
  if (patch.x !== undefined || patch.y !== undefined) {
    const dx = (patch.x ?? shape.x) - shape.x;
    const dy = (patch.y ?? shape.y) - shape.y;
    shape.x += dx;
    shape.y += dy;
    moved = dx !== 0 || dy !== 0;
    const text = boundTextOf(scene, shape);
    if (text) {
      text.x = (text.x as number) + dx;
      text.y = (text.y as number) + dy;
      bump(text);
    }
  }
  if (patch.label !== undefined) {
    const text = boundTextOf(scene, shape);
    if (text) {
      const fontSize = (text.fontSize as number) ?? 20;
      // re-quebra pelo mesmo critério de createBoundText e cresce o nó se preciso
      const maxChars = Math.max(8, Math.floor((shape.width - 24) / (fontSize * 0.6)));
      const wrapped = wrapText(patch.label, maxChars);
      const m = measureText(wrapped, fontSize);
      text.text = wrapped;
      text.originalText = patch.label;
      text.width = m.width;
      text.height = m.height;
      if (m.height + 24 > shape.height) shape.height = m.height + 24;
      text.x = shape.x + shape.width / 2 - m.width / 2;
      text.y = shape.y + shape.height / 2 - m.height / 2;
      bump(text);
    } else {
      appendWithIndices(scene, [createBoundText(shape, patch.label)]);
    }
  }
  if (moved || patch.label !== undefined) repositionArrowsOf(scene, shape);
  bump(shape);
  return shape;
}

/**
 * Remove elementos (e dependentes): textos vinculados e setas que apontavam
 * para eles. Aceita tanto ids de elemento quanto nodeIds lógicos.
 */
export function removeElementsOp(scene: ExcalidrawScene, ids: string[]): string[] {
  const toRemove = new Set<string>();
  for (const id of ids) {
    const byNode = findNodeShape(scene, id);
    const el = byNode ?? scene.elements.find((e) => e.id === id && !e.isDeleted);
    if (el) toRemove.add(el.id);
  }
  if (!toRemove.size) throw new Error("Nenhum elemento encontrado para remover.");

  // cascata: setas ligadas a formas removidas + textos vinculados
  for (const el of liveElements(scene)) {
    if (el.type === "arrow") {
      const sb = el.startBinding as { elementId?: string } | null;
      const eb = el.endBinding as { elementId?: string } | null;
      if ((sb?.elementId && toRemove.has(sb.elementId)) || (eb?.elementId && toRemove.has(eb.elementId))) {
        toRemove.add(el.id);
      }
    }
  }
  for (const el of liveElements(scene)) {
    if (el.containerId && toRemove.has(el.containerId as string)) toRemove.add(el.id);
  }

  for (const el of scene.elements) {
    if (toRemove.has(el.id)) {
      el.isDeleted = true;
      bump(el);
    } else if (el.boundElements?.some((b) => toRemove.has(b.id))) {
      el.boundElements = el.boundElements!.filter((b) => !toRemove.has(b.id));
      bump(el);
    }
  }
  return [...toRemove];
}

/** Post-it amarelo, opcionalmente perto de um nó alvo. */
export function addNoteOp(scene: ExcalidrawScene, text: string, targetId?: string): AnyElement[] {
  const live = liveElements(scene);
  const target = targetId ? findNodeShape(scene, targetId) : undefined;
  const right = live.length ? Math.max(...live.map((e) => e.x + e.width)) : 600;
  const [shape, label] = createNote(
    text,
    target ? target.x + target.width + 60 : right + 80,
    target ? target.y : 140,
    target ? (metaOf(target)?.nodeId ?? target.id) : undefined
  );
  let guard = 0;
  while (
    live.some((b) => (isShapeElement(b) || b.type === "frame") && rectsIntersect(shape, b, 20)) &&
    guard++ < 200
  ) {
    shape.y += 30;
  }
  label.x = shape.x + shape.width / 2 - label.width / 2;
  label.y = shape.y + shape.height / 2 - label.height / 2;
  appendWithIndices(scene, [shape, label]);
  return [shape, label];
}
