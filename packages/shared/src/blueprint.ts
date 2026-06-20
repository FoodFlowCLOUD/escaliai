import type {
  AnyElement,
  Blueprint,
  BlueprintComponent,
  ExcalidrawScene,
  NodeType,
} from "./types";
import { metaOf } from "./types";
import { isShapeElement, NOTE_BG } from "./elements";
import { isNoteElement, liveElements } from "./sceneOps";

/**
 * Infere o tipo lógico de uma forma desenhada à mão (sem customData),
 * invertendo o mapeamento tipo → forma/cor do EscaliAI.
 */
export function inferNodeType(el: AnyElement): NodeType {
  const meta = metaOf(el);
  if (meta?.nodeType) return meta.nodeType;
  if (String(el.backgroundColor).toLowerCase() === NOTE_BG) return "note";
  if (el.type === "ellipse") return "db";
  if (el.type === "diamond") return "queue";
  if (el.strokeStyle === "dashed") return "external";
  if (el.roundness && (el.roundness as { type: number }).type === 3) return "service";
  return "ui";
}

/**
 * Extrai a visão estruturada (blueprint) de uma cena — funciona tanto para
 * diagramas criados via MCP quanto para edições manuais do usuário no canvas.
 */
export function extractBlueprint(scene: ExcalidrawScene, title?: string): Blueprint {
  const live = liveElements(scene);
  const textById = new Map(live.filter((e) => e.type === "text").map((e) => [e.id, e]));

  const labelOf = (el: AnyElement): string => {
    const ref = (el.boundElements ?? []).find((b) => b.type === "text");
    const t = ref ? textById.get(ref.id) : undefined;
    return String(t?.originalText ?? t?.text ?? "").trim();
  };

  const components: BlueprintComponent[] = [];
  const notes: Blueprint["notes"] = [];

  for (const el of live) {
    if (!isShapeElement(el)) continue;
    if (isNoteElement(el)) {
      const text = labelOf(el);
      if (text) notes.push({ text, near: metaOf(el)?.near });
      continue;
    }
    const meta = metaOf(el);
    components.push({
      id: meta?.nodeId ?? el.id,
      elementId: el.id,
      label: labelOf(el) || meta?.nodeId || el.id,
      type: inferNodeType(el),
      layer: meta?.layer,
      x: Math.round(el.x),
      y: Math.round(el.y),
      width: Math.round(el.width),
      height: Math.round(el.height),
    });
  }

  const byElementId = new Map(components.map((c) => [c.elementId, c]));

  const connections: Blueprint["connections"] = [];
  for (const el of live) {
    if (el.type !== "arrow") continue;
    const sb = el.startBinding as { elementId?: string } | null;
    const eb = el.endBinding as { elementId?: string } | null;
    const from = sb?.elementId ? byElementId.get(sb.elementId) : undefined;
    const to = eb?.elementId ? byElementId.get(eb.elementId) : undefined;
    if (!from || !to) continue;
    const label = labelOf(el);
    connections.push({
      from: from.id,
      to: to.id,
      label: label || undefined,
      style: el.strokeStyle === "dashed" ? "dashed" : "solid",
    });
  }

  const groups: Blueprint["groups"] = [];
  for (const el of live) {
    if (el.type !== "frame") continue;
    const members = components.filter((c) => {
      const shape = live.find((s) => s.id === c.elementId);
      return shape?.frameId === el.id;
    });
    groups.push({
      label: String(el.name ?? ""),
      nodeIds: members.map((m) => m.id),
    });
  }

  let derivedTitle = title;
  if (!derivedTitle) {
    const titleEl = live.find((e) => metaOf(e)?.kind === "title");
    if (titleEl) derivedTitle = String(titleEl.originalText ?? titleEl.text ?? "");
  }

  return {
    title: derivedTitle,
    components,
    connections,
    groups,
    notes,
    extractedAt: new Date().toISOString(),
  };
}

/** Resumo textual (PT-BR) de um blueprint, para read_scene mode:"summary". */
export function blueprintSummary(bp: Blueprint, slug?: string): string {
  const lines: string[] = [];
  lines.push(
    `Diagrama${slug ? ` do projeto '${slug}'` : ""}${bp.title ? ` — "${bp.title}"` : ""}: ` +
      `${bp.components.length} componente(s), ${bp.connections.length} conexão(ões), ` +
      `${bp.groups.length} grupo(s), ${bp.notes.length} nota(s).`
  );
  if (bp.components.length) {
    lines.push("", "Componentes:");
    for (const c of bp.components) {
      lines.push(`  - ${c.id} [${c.type}] "${c.label}"${c.layer !== undefined ? ` (camada ${c.layer})` : ""}`);
    }
  }
  if (bp.connections.length) {
    lines.push("", "Conexões:");
    for (const e of bp.connections) {
      lines.push(`  - ${e.from} → ${e.to}${e.label ? ` (${e.label})` : ""}${e.style === "dashed" ? " [tracejada]" : ""}`);
    }
  }
  if (bp.groups.length) {
    lines.push("", "Grupos:");
    for (const g of bp.groups) lines.push(`  - ${g.label}: ${g.nodeIds.join(", ")}`);
  }
  if (bp.notes.length) {
    lines.push("", "Notas:");
    for (const n of bp.notes) lines.push(`  - "${n.text}"${n.near ? ` (perto de ${n.near})` : ""}`);
  }
  return lines.join("\n");
}
