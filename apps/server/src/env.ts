import fs from "fs";
import path from "path";

// dist/index.js fica em apps/server/dist → raiz do repo = ../../..
const ROOT = path.resolve(__dirname, "..", "..", "..");

/** Parser .env minimalista (sem dependências; variáveis já setadas têm prioridade). */
function loadEnvFile(p: string): void {
  let txt: string;
  try {
    txt = fs.readFileSync(p, "utf8");
  } catch {
    return;
  }
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

loadEnvFile(path.join(ROOT, ".env"));

const dataDir = process.env.ESCALIAI_DATA_DIR
  ? path.resolve(process.env.ESCALIAI_DATA_DIR)
  : path.join(ROOT, "data");

export const config = {
  rootDir: ROOT,
  dataDir,
  projectsDir: path.join(dataDir, "projects"),
  webDist: path.join(ROOT, "apps", "web", "dist"),
  conventionsPath: path.join(ROOT, "CONVENTIONS.md"),
  port: Number.parseInt(process.env.PORT || "4818", 10),
  sessionSecret: process.env.SESSION_SECRET || "",
  mcpToken: process.env.MCP_INTERNAL_TOKEN || "",
  allowLan: process.env.ALLOW_LAN === "true",
};

export function assertConfig(): void {
  if (!config.mcpToken) {
    console.warn(
      "[escaliai] AVISO: MCP_INTERNAL_TOKEN ausente no .env — as rotas /api/mcp/* ficarão indisponíveis. Rode firstrun.bat."
    );
  }
}
