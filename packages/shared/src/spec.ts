import { z } from "zod";

/**
 * Spec declarativa aceita por create_diagram. Exemplo:
 * {
 *   "kind": "architecture",
 *   "title": "Loja Virtual",
 *   "nodes": [{ "id": "web", "label": "Frontend React", "type": "ui", "layer": 0 }],
 *   "edges": [{ "from": "web", "to": "api", "label": "REST/JSON" }],
 *   "groups": [{ "label": "Backend", "nodeIds": ["api", "db"] }],
 *   "notes":  [{ "text": "MVP: sem fila", "near": "api" }]
 * }
 */

export const NodeTypeSchema = z.enum(["ui", "service", "db", "queue", "external", "note"]);

export const DiagramNodeSchema = z.object({
  id: z.string().min(1).describe("identificador curto e único do nó (ex.: 'api')"),
  label: z.string().min(1).describe("texto exibido dentro da forma"),
  type: NodeTypeSchema.default("service").describe(
    "ui=retângulo azul, service=retângulo arredondado verde, db=elipse roxa, queue=losango laranja, external=retângulo tracejado cinza, note=post-it amarelo"
  ),
  layer: z
    .number()
    .int()
    .min(0)
    .max(50)
    .optional()
    .describe("camada vertical (0 = topo). Se omitida, é inferida pelas conexões"),
});

export const DiagramEdgeSchema = z.object({
  from: z.string().min(1).describe("id do nó de origem"),
  to: z.string().min(1).describe("id do nó de destino"),
  label: z.string().optional().describe("rótulo da seta (ex.: 'REST/JSON', 'SQL')"),
  style: z.enum(["solid", "dashed"]).default("solid"),
});

export const DiagramGroupSchema = z.object({
  label: z.string().min(1).describe("nome do grupo (vira um frame no canvas)"),
  nodeIds: z.array(z.string()).min(1).describe("ids dos nós que pertencem ao grupo"),
});

export const DiagramNoteSchema = z.object({
  text: z.string().min(1).describe("texto da anotação (post-it amarelo)"),
  near: z.string().optional().describe("id do nó perto do qual a nota deve ficar"),
});

export const DiagramSpecSchema = z.object({
  kind: z
    .enum(["architecture", "flowchart", "er", "roadmap", "freeform"])
    .default("architecture"),
  title: z.string().optional().describe("título desenhado no topo do diagrama"),
  nodes: z.array(DiagramNodeSchema).min(1),
  edges: z.array(DiagramEdgeSchema).default([]),
  groups: z.array(DiagramGroupSchema).default([]),
  notes: z.array(DiagramNoteSchema).default([]),
});

export type DiagramNode = z.infer<typeof DiagramNodeSchema>;
export type DiagramEdge = z.infer<typeof DiagramEdgeSchema>;
export type DiagramGroup = z.infer<typeof DiagramGroupSchema>;
export type DiagramNote = z.infer<typeof DiagramNoteSchema>;
export type DiagramSpec = z.infer<typeof DiagramSpecSchema>;

/** Valida referências cruzadas da spec; lança Error com mensagem amigável. */
export function validateSpecRefs(spec: DiagramSpec): void {
  const ids = new Set<string>();
  const dups: string[] = [];
  for (const n of spec.nodes) {
    if (ids.has(n.id)) dups.push(n.id);
    ids.add(n.id);
  }
  const problems: string[] = [];
  if (dups.length) problems.push(`nós com id duplicado: ${dups.join(", ")}`);
  for (const e of spec.edges) {
    if (!ids.has(e.from)) problems.push(`edge ${e.from}->${e.to}: nó '${e.from}' não existe`);
    if (!ids.has(e.to)) problems.push(`edge ${e.from}->${e.to}: nó '${e.to}' não existe`);
  }
  for (const g of spec.groups) {
    for (const id of g.nodeIds) {
      if (!ids.has(id)) problems.push(`grupo '${g.label}': nó '${id}' não existe`);
    }
  }
  if (problems.length) {
    throw new Error("Spec inválida: " + problems.join("; "));
  }
}
