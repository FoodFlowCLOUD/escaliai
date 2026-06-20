import fs from "fs";
import { Router } from "express";
import {
  addNodesOp,
  addNoteOp,
  connectNodesOp,
  DiagramEdgeSchema,
  DiagramNodeSchema,
  DiagramSpecSchema,
  emptyScene,
  removeElementsOp,
  specToElements,
  updateNodeOp,
  type ExcalidrawScene,
  type NodePatch,
} from "@escaliai/shared";
import { z } from "zod";
import type { WsHub } from "../ws";
import { config } from "../env";
import { audit, getProject, insertProject, listProjects, type ProjectRow } from "../db";
import {
  elementCount,
  ensureProjectFiles,
  HttpError,
  readBlueprint,
  readScene,
  uniqueSlug,
  writeScene,
} from "../scenes";
import { exportScene } from "../export";

/**
 * Rotas internas usadas pelo processo MCP (apps/mcp). Autenticação por Bearer
 * token (MCP_INTERNAL_TOKEN) + origem 127.0.0.1 — aplicada no index.ts.
 * Toda mutação dispara broadcast no WS para o canvas atualizar ao vivo.
 */
export function mcpRouter(hub: WsHub): Router {
  const router = Router();

  // qualquer chamada MCP acende o indicador "Claude conectado" no front
  router.use((req, _res, next) => {
    hub.broadcast({
      event: "mcp:activity",
      tool: `${req.method} ${req.path}`,
      at: Date.now(),
    });
    next();
  });

  function mustProject(slug: string): ProjectRow {
    const project = getProject(slug);
    if (!project) {
      const known = listProjects()
        .map((p) => p.slug)
        .join(", ");
      throw new HttpError(
        404,
        `Projeto '${slug}' não encontrado. Projetos existentes: ${known || "(nenhum)"}.`
      );
    }
    ensureProjectFiles(project.slug);
    return project;
  }

  /** Lê a cena, aplica a mutação, salva, audita e notifica o canvas. */
  function mutateScene(
    project: ProjectRow,
    action: string,
    fn: (scene: ExcalidrawScene) => unknown,
    payload?: unknown
  ): { result: unknown; blueprint: ReturnType<typeof writeScene> } {
    const scene = readScene(project.slug);
    let result: unknown;
    try {
      result = fn(scene);
    } catch (e) {
      // erros das ops do shared (nó inexistente, id duplicado, etc.) são erro
      // do chamador → 400, não um 500 de crash do servidor
      if (e instanceof HttpError) throw e;
      throw new HttpError(400, (e as Error).message);
    }
    const blueprint = writeScene(project.slug, scene);
    audit(project.id, "claude", action, payload);
    hub.broadcast({ event: "scene:updated", slug: project.slug, by: "claude" });
    return { result, blueprint };
  }

  router.get("/projects", (_req, res) => {
    res.json({
      projects: listProjects().map((p) => ({
        slug: p.slug,
        name: p.name,
        description: p.description,
        elementCount: elementCount(p.slug),
        updated_at: p.updated_at,
      })),
    });
  });

  router.post("/projects", (req, res) => {
    const { name, description } = (req.body ?? {}) as { name?: string; description?: string };
    const cleanName = String(name ?? "").trim();
    if (!cleanName) throw new HttpError(400, "Informe o nome do projeto.");
    const slug = uniqueSlug(cleanName);
    const project = insertProject(slug, cleanName, description?.trim() || null);
    ensureProjectFiles(slug);
    audit(project.id, "claude", "project.create", { slug, name: cleanName });
    hub.broadcast({ event: "projects:changed" });
    res.status(201).json({ project: { slug, name: project.name, description: project.description } });
  });

  router.get("/projects/:slug/scene", (req, res) => {
    const project = mustProject(req.params.slug);
    res.json({ scene: readScene(project.slug) });
  });

  router.get("/projects/:slug/blueprint", (req, res) => {
    const project = mustProject(req.params.slug);
    res.json({ blueprint: readBlueprint(project.slug) });
  });

  /** create_diagram: substitui a cena inteira pelo diagrama gerado da spec. */
  router.post("/projects/:slug/diagram", (req, res) => {
    const project = mustProject(req.params.slug);
    const parsed = DiagramSpecSchema.safeParse((req.body ?? {}).spec ?? req.body);
    if (!parsed.success) {
      throw new HttpError(400, "Spec inválida: " + parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    }
    let elements;
    try {
      elements = specToElements(parsed.data);
    } catch (e) {
      // validateSpecRefs (edge para nó inexistente, id duplicado) → 400
      throw new HttpError(400, (e as Error).message);
    }
    const scene = emptyScene();
    scene.elements = elements;
    const blueprint = writeScene(project.slug, scene);
    audit(project.id, "claude", "diagram.create", {
      kind: parsed.data.kind,
      nodes: parsed.data.nodes.length,
      edges: parsed.data.edges.length,
    });
    hub.broadcast({ event: "scene:updated", slug: project.slug, by: "claude" });
    res.json({ ok: true, elementCount: elements.length, blueprint });
  });

  router.post("/projects/:slug/nodes", (req, res) => {
    const project = mustProject(req.params.slug);
    const parsed = z.array(DiagramNodeSchema).min(1).safeParse((req.body ?? {}).nodes);
    if (!parsed.success) throw new HttpError(400, "nodes inválidos: " + parsed.error.message);
    const { result, blueprint } = mutateScene(
      project,
      "nodes.add",
      (scene) => addNodesOp(scene, parsed.data).length,
      { count: parsed.data.length }
    );
    res.json({ ok: true, added: result, blueprint });
  });

  router.post("/projects/:slug/edges", (req, res) => {
    const project = mustProject(req.params.slug);
    const parsed = z.array(DiagramEdgeSchema).min(1).safeParse((req.body ?? {}).edges);
    if (!parsed.success) throw new HttpError(400, "edges inválidos: " + parsed.error.message);
    const { result, blueprint } = mutateScene(
      project,
      "edges.connect",
      (scene) => connectNodesOp(scene, parsed.data).length,
      { count: parsed.data.length }
    );
    res.json({ ok: true, added: result, blueprint });
  });

  router.patch("/projects/:slug/nodes/:id", (req, res) => {
    const project = mustProject(req.params.slug);
    const patch = (req.body ?? {}).patch as NodePatch | undefined;
    if (!patch || typeof patch !== "object") {
      throw new HttpError(400, "Body inválido: esperado { patch: { label?, type?, x?, y? } }.");
    }
    const { blueprint } = mutateScene(
      project,
      "node.update",
      (scene) => updateNodeOp(scene, req.params.id, patch),
      { id: req.params.id, patch }
    );
    res.json({ ok: true, blueprint });
  });

  router.post("/projects/:slug/remove", (req, res) => {
    const project = mustProject(req.params.slug);
    const ids = (req.body ?? {}).ids as string[] | undefined;
    if (!Array.isArray(ids) || !ids.length) {
      throw new HttpError(400, "Body inválido: esperado { ids: [\"...\"] }.");
    }
    const { result, blueprint } = mutateScene(
      project,
      "elements.remove",
      (scene) => removeElementsOp(scene, ids),
      { ids }
    );
    res.json({ ok: true, removed: result, blueprint });
  });

  router.post("/projects/:slug/note", (req, res) => {
    const project = mustProject(req.params.slug);
    const { text, targetId } = (req.body ?? {}) as { text?: string; targetId?: string };
    if (!text || typeof text !== "string") {
      throw new HttpError(400, "Body inválido: esperado { text, targetId? }.");
    }
    const { blueprint } = mutateScene(
      project,
      "note.add",
      (scene) => addNoteOp(scene, text, targetId),
      { text, targetId }
    );
    res.json({ ok: true, blueprint });
  });

  router.post("/projects/:slug/export", (req, res) => {
    const project = mustProject(req.params.slug);
    const format = (req.body ?? {}).format === "svg" ? "svg" : "png";
    const file = exportScene(project.slug, readScene(project.slug), format);
    audit(project.id, "claude", "scene.export", { format, file });
    res.json({ ok: true, file });
  });

  router.get("/conventions", (_req, res) => {
    let content: string;
    try {
      content = fs.readFileSync(config.conventionsPath, "utf8");
    } catch {
      throw new HttpError(500, "CONVENTIONS.md não encontrado na raiz do EscaliAI.");
    }
    res.json({ content });
  });

  return router;
}
