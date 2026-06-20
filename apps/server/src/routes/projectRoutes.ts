import { Router } from "express";
import type { WsHub } from "../ws";
import {
  audit,
  deleteProjectRow,
  getProject,
  insertProject,
  listProjects,
} from "../db";
import {
  elementCount,
  ensureProjectFiles,
  HttpError,
  readBlueprint,
  readScene,
  removeProjectDir,
  uniqueSlug,
  validateSceneBody,
  writeScene,
} from "../scenes";
import { exportScene } from "../export";

/** Rotas autenticadas por cookie (uso do navegador). */
export function projectRouter(hub: WsHub): Router {
  const router = Router();

  router.get("/projects", (_req, res) => {
    res.json({
      projects: listProjects().map((p) => ({ ...p, elementCount: elementCount(p.slug) })),
    });
  });

  router.post("/projects", (req, res) => {
    const { name, description } = (req.body ?? {}) as { name?: string; description?: string };
    const cleanName = String(name ?? "").trim();
    if (!cleanName || cleanName.length > 120) {
      throw new HttpError(400, "Informe um nome de projeto (até 120 caracteres).");
    }
    const slug = uniqueSlug(cleanName);
    const project = insertProject(slug, cleanName, description?.trim() || null);
    ensureProjectFiles(slug);
    audit(project.id, "user", "project.create", { slug, name: cleanName });
    hub.broadcast({ event: "projects:changed" });
    res.status(201).json({ project });
  });

  router.get("/projects/:slug", (req, res) => {
    const project = getProject(req.params.slug);
    if (!project) throw new HttpError(404, "Projeto não encontrado.");
    ensureProjectFiles(project.slug);
    res.json({ project, scene: readScene(project.slug) });
  });

  router.put("/projects/:slug/scene", (req, res) => {
    const project = getProject(req.params.slug);
    if (!project) throw new HttpError(404, "Projeto não encontrado.");
    const scene = validateSceneBody(req.body);
    const blueprint = writeScene(project.slug, scene);
    audit(project.id, "user", "scene.save", {
      elements: scene.elements.filter((e) => !e.isDeleted).length,
    });
    const sourceClientId =
      typeof req.headers["x-escaliai-client"] === "string"
        ? (req.headers["x-escaliai-client"] as string)
        : undefined;
    hub.broadcast({ event: "scene:updated", slug: project.slug, by: "user", sourceClientId });
    res.json({ ok: true, blueprint });
  });

  router.delete("/projects/:slug", (req, res) => {
    const project = getProject(req.params.slug);
    if (!project) throw new HttpError(404, "Projeto não encontrado.");
    audit(project.id, "user", "project.delete", { slug: project.slug });
    deleteProjectRow(project.slug);
    removeProjectDir(project.slug);
    hub.broadcast({ event: "projects:changed" });
    res.json({ ok: true });
  });

  router.get("/projects/:slug/blueprint", (req, res) => {
    const project = getProject(req.params.slug);
    if (!project) throw new HttpError(404, "Projeto não encontrado.");
    res.json({ blueprint: readBlueprint(project.slug) });
  });

  router.post("/projects/:slug/export", (req, res) => {
    const project = getProject(req.params.slug);
    if (!project) throw new HttpError(404, "Projeto não encontrado.");
    const format = (req.body ?? {}).format === "svg" ? "svg" : "png";
    const file = exportScene(project.slug, readScene(project.slug), format);
    audit(project.id, "user", "scene.export", { format, file });
    res.json({ ok: true, file });
  });

  return router;
}
