import fs from "fs";
import path from "path";
import {
  emptyScene,
  extractBlueprint,
  type Blueprint,
  type ExcalidrawScene,
} from "@escaliai/shared";
import { config } from "./env";
import { getProject, touchProject } from "./db";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

export function assertSlug(slug: string): void {
  if (!SLUG_RE.test(slug)) throw new HttpError(400, "Slug de projeto inválido.");
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function slugify(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "projeto";
}

export function uniqueSlug(name: string): string {
  const base = slugify(name);
  let slug = base;
  let i = 2;
  while (getProject(slug)) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

export function projectDir(slug: string): string {
  assertSlug(slug);
  return path.join(config.projectsDir, slug);
}

export function scenePath(slug: string): string {
  return path.join(projectDir(slug), "scene.excalidraw");
}

export function blueprintPath(slug: string): string {
  return path.join(projectDir(slug), "blueprint.json");
}

export function exportsDir(slug: string): string {
  return path.join(projectDir(slug), "exports");
}

export function ensureProjectFiles(slug: string): void {
  fs.mkdirSync(projectDir(slug), { recursive: true });
  if (!fs.existsSync(scenePath(slug))) {
    writeScene(slug, emptyScene());
  }
}

/**
 * Lê a cena. Só ENOENT (arquivo ainda não existe) vira cena vazia; qualquer
 * outro erro (JSON corrompido, arquivo truncado, EBUSY/EPERM do antivírus no
 * Windows) é PROPAGADO — caso contrário uma mutação subsequente sobrescreveria
 * o diagrama do usuário com uma cena vazia, perdendo o trabalho em definitivo.
 */
export function readScene(slug: string): ExcalidrawScene {
  let raw: string;
  try {
    raw = fs.readFileSync(scenePath(slug), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return emptyScene();
    throw new HttpError(
      500,
      `Não foi possível ler scene.excalidraw do projeto '${slug}' (${(e as Error).message}). Nada foi alterado.`
    );
  }
  try {
    const parsed = JSON.parse(raw) as ExcalidrawScene;
    if (!Array.isArray(parsed.elements)) throw new Error("scene sem elements[]");
    return parsed;
  } catch (e) {
    throw new HttpError(
      500,
      `scene.excalidraw do projeto '${slug}' está corrompido (${(e as Error).message}). Nada foi sobrescrito — verifique o arquivo em data/projects/${slug}/.`
    );
  }
}

/** Escreve o arquivo de forma atômica (tmp + rename) para não truncar em um kill. */
function atomicWrite(filePath: string, content: string): void {
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, filePath);
}

/** Único ponto de escrita da cena: persiste, regenera o blueprint e atualiza updated_at. */
export function writeScene(slug: string, scene: ExcalidrawScene): Blueprint {
  fs.mkdirSync(projectDir(slug), { recursive: true });
  const normalized: ExcalidrawScene = {
    type: "excalidraw",
    version: 2,
    source: "escaliai",
    elements: scene.elements ?? [],
    appState: scene.appState ?? { viewBackgroundColor: "#ffffff" },
    files: scene.files ?? {},
  };
  atomicWrite(scenePath(slug), JSON.stringify(normalized, null, 2));
  const project = getProject(slug);
  const blueprint = extractBlueprint(normalized, project?.name);
  atomicWrite(blueprintPath(slug), JSON.stringify(blueprint, null, 2));
  if (project) touchProject(slug);
  return blueprint;
}

export function readBlueprint(slug: string): Blueprint {
  try {
    return JSON.parse(fs.readFileSync(blueprintPath(slug), "utf8")) as Blueprint;
  } catch {
    return extractBlueprint(readScene(slug), getProject(slug)?.name);
  }
}

export function elementCount(slug: string): number {
  try {
    return readScene(slug).elements.filter((e) => !e.isDeleted).length;
  } catch {
    return 0;
  }
}

export function removeProjectDir(slug: string): void {
  fs.rmSync(projectDir(slug), { recursive: true, force: true });
}

export function validateSceneBody(body: unknown): ExcalidrawScene {
  const scene = (body as { scene?: ExcalidrawScene })?.scene;
  if (!scene || typeof scene !== "object" || !Array.isArray(scene.elements)) {
    throw new HttpError(400, "Body inválido: esperado { scene: { elements: [...] } }.");
  }
  if (scene.elements.length > 20000) {
    throw new HttpError(413, "Cena grande demais (limite de 20.000 elementos).");
  }
  return scene;
}
