// Smoke test E2E do server (REST): sobe uma instância isolada (porta 4899,
// dados em data-smoke/) e valida auth, cookies, CSRF, rotas MCP e exports.
// Uso: node scripts/smoke.mjs
import { spawn } from "node:child_process";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyBetween } from "fractional-indexing";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4899;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = path.join(root, "data-smoke");
const MCP_TOKEN = "smoke-token-0123456789abcdef0123456789abcdef";

let failures = 0;
function check(name, cond, detail = "") {
  if (cond) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.error(`  FAIL ${name} ${detail}`);
  }
}

fs.rmSync(DATA, { recursive: true, force: true });

const child = spawn(process.execPath, [path.join(root, "apps", "server", "dist", "index.js")], {
  env: {
    ...process.env,
    PORT: String(PORT),
    ESCALIAI_DATA_DIR: DATA,
    SESSION_SECRET: "smoke-secret",
    MCP_INTERNAL_TOKEN: MCP_TOKEN,
    ALLOW_LAN: "false",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
child.stderr.on("data", (d) => process.stderr.write("[server] " + d));

async function waitForHealth() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("server não respondeu /api/health em 15s");
}

const mcpHeaders = {
  "content-type": "application/json",
  authorization: `Bearer ${MCP_TOKEN}`,
};

try {
  await waitForHealth();
  console.log("server de smoke no ar.\n");

  // ---- 401s ----
  let res = await fetch(`${BASE}/api/projects`);
  check("GET /api/projects sem cookie → 401", res.status === 401, `(${res.status})`);

  res = await fetch(`${BASE}/api/mcp/projects`);
  check("GET /api/mcp/projects sem token → 401", res.status === 401, `(${res.status})`);

  res = await fetch(`${BASE}/api/mcp/projects`, {
    headers: { authorization: "Bearer token-errado" },
  });
  check("GET /api/mcp/projects token errado → 401", res.status === 401, `(${res.status})`);

  // ---- redirect para /setup quando não há usuário ----
  res = await fetch(`${BASE}/qualquer-rota`, { redirect: "manual" });
  check(
    "rota HTML sem usuário → redirect /setup",
    res.status === 302 && res.headers.get("location") === "/setup",
    `(${res.status} → ${res.headers.get("location")})`
  );

  // ---- setup ----
  res = await fetch(`${BASE}/api/auth/setup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "smoke", password: "12345678" }),
  });
  check("POST /api/auth/setup → 200", res.status === 200, `(${res.status})`);
  let setCookie = res.headers.get("set-cookie") ?? "";
  check("cookie httpOnly + SameSite=Strict", /HttpOnly/i.test(setCookie) && /SameSite=Strict/i.test(setCookie), setCookie);
  check("cookie sem flag Secure (HTTP local)", !/;\s*Secure/i.test(setCookie), setCookie);

  res = await fetch(`${BASE}/api/auth/setup`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "x", password: "12345678" }),
  });
  check("setup repetido → 403", res.status === 403, `(${res.status})`);

  // ---- login ----
  res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "smoke", password: "senha-errada" }),
  });
  check("login com senha errada → 401", res.status === 401, `(${res.status})`);

  res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "smoke", password: "12345678" }),
  });
  check("login → 200", res.status === 200, `(${res.status})`);
  setCookie = res.headers.get("set-cookie") ?? "";
  const sessionCookie = setCookie.split(";")[0];
  check("login devolve escaliai_session", sessionCookie.startsWith("escaliai_session="), setCookie);

  // ---- CSRF: Origin estranho em request mutante → 403 ----
  res = await fetch(`${BASE}/api/projects`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: sessionCookie,
      origin: "http://evil.example",
    },
    body: JSON.stringify({ name: "x" }),
  });
  check("POST com Origin estranho → 403", res.status === 403, `(${res.status})`);

  // ---- CRUD de projeto com cookie ----
  res = await fetch(`${BASE}/api/projects`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({ name: "Loja Virtual" }),
  });
  check("POST /api/projects → 201", res.status === 201, `(${res.status})`);
  const { project } = await res.json();
  check("slug gerado = loja-virtual", project?.slug === "loja-virtual", project?.slug);

  // ---- create_diagram via rota MCP ----
  const spec = {
    kind: "architecture",
    title: "Loja Virtual",
    nodes: [
      { id: "web", label: "Frontend React", type: "ui", layer: 0 },
      { id: "api", label: "API Express", type: "service", layer: 1 },
      { id: "db", label: "PostgreSQL", type: "db", layer: 2 },
      { id: "pay", label: "Gateway Pgto", type: "external", layer: 2 },
    ],
    edges: [
      { from: "web", to: "api", label: "REST/JSON" },
      { from: "api", to: "db", label: "SQL" },
      { from: "api", to: "pay", label: "HTTPS", style: "dashed" },
    ],
    groups: [{ label: "Backend", nodeIds: ["api", "db"] }],
    notes: [{ text: "MVP: sem fila por enquanto", near: "api" }],
  };
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/diagram`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ spec }),
  });
  const diagramBody = await res.json();
  check("POST diagram (MCP) → 200", res.status === 200, JSON.stringify(diagramBody).slice(0, 200));

  // ---- blueprint coerente ----
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/blueprint`, { headers: mcpHeaders });
  const { blueprint } = await res.json();
  check("blueprint: 4 componentes", blueprint?.components?.length === 4, String(blueprint?.components?.length));
  check("blueprint: 3 conexões", blueprint?.connections?.length === 3, String(blueprint?.connections?.length));
  check("blueprint: 1 grupo", blueprint?.groups?.length === 1, String(blueprint?.groups?.length));
  check("blueprint: 1 nota", blueprint?.notes?.length === 1, String(blueprint?.notes?.length));
  const conn = blueprint?.connections?.find((c) => c.from === "web" && c.to === "api");
  check("conexão web→api com label", conn?.label === "REST/JSON", JSON.stringify(conn));

  // ---- sem sobreposição de formas ----
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/scene`, { headers: mcpHeaders });
  const { scene } = await res.json();
  const shapes = scene.elements.filter(
    (e) => !e.isDeleted && ["rectangle", "ellipse", "diamond"].includes(e.type)
  );
  let overlap = false;
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i];
      const b = shapes[j];
      if (
        a.x < b.x + b.width &&
        b.x < a.x + a.width &&
        a.y < b.y + b.height &&
        b.y < a.y + a.height
      ) {
        overlap = true;
        console.error(`    sobreposição: ${a.id} x ${b.id}`);
      }
    }
  }
  check("nenhuma forma sobreposta", !overlap);
  const arrows = scene.elements.filter((e) => e.type === "arrow");
  check(
    "setas com bindings reais",
    arrows.length === 3 && arrows.every((a) => a.startBinding?.elementId && a.endBinding?.elementId)
  );

  // ---- edição incremental ----
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/nodes`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ nodes: [{ id: "cache", label: "Redis Cache", type: "queue", layer: 2 }] }),
  });
  check("add_nodes → 200", res.status === 200, `(${res.status})`);
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/edges`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ edges: [{ from: "api", to: "cache", label: "cache" }] }),
  });
  check("connect_nodes → 200", res.status === 200, `(${res.status})`);
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/nodes/cache`, {
    method: "PATCH",
    headers: mcpHeaders,
    body: JSON.stringify({ patch: { label: "Redis" } }),
  });
  check("update_node → 200", res.status === 200, `(${res.status})`);

  // ---- exports ----
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/export`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ format: "png" }),
  });
  const pngBody = await res.json();
  check("export png → 200", res.status === 200, JSON.stringify(pngBody).slice(0, 200));
  if (pngBody.file) {
    const buf = fs.readFileSync(pngBody.file);
    check(
      "PNG válido (assinatura 89 50 4E 47)",
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf.length > 1000,
      `${buf.length} bytes`
    );
  }
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/export`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ format: "svg" }),
  });
  const svgBody = await res.json();
  check("export svg → 200", res.status === 200);
  if (svgBody.file) {
    const svg = fs.readFileSync(svgBody.file, "utf8");
    check("SVG contém <svg", svg.startsWith("<svg"), svg.slice(0, 60));
  }

  // ---- persistência: PUT scene (usuário) e releitura do blueprint ----
  // re-busca a cena (já com o nó "cache" adicionado) antes da edição manual
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/scene`, { headers: mcpHeaders });
  const { scene: scene2 } = await res.json();
  scene2.elements.push({
    ...scene2.elements.find((e) => e.type === "rectangle"),
    id: "manualrect0000000000",
    x: 2000,
    y: 2000,
    boundElements: null,
    customData: undefined,
  });
  res = await fetch(`${BASE}/api/projects/loja-virtual/scene`, {
    method: "PUT",
    headers: { "content-type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({ scene: scene2 }),
  });
  check("PUT scene (usuário) → 200", res.status === 200, `(${res.status})`);
  res = await fetch(`${BASE}/api/projects/loja-virtual/blueprint`, {
    headers: { cookie: sessionCookie },
  });
  const bp2 = (await res.json()).blueprint;
  check(
    "blueprint reflete edição manual (6 componentes)",
    bp2?.components?.length === 6,
    String(bp2?.components?.length)
  );

  // ---- regressão: fractional index válido com 63+ elementos ----
  const bigNodes = [];
  const bigEdges = [];
  for (let i = 0; i < 20; i++) {
    bigNodes.push({ id: `n${i}`, label: `Serviço ${i}`, type: "service", layer: i % 4 });
    if (i > 0) bigEdges.push({ from: `n${i - 1}`, to: `n${i}`, label: `e${i}` });
  }
  await fetch(`${BASE}/api/projects`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: sessionCookie },
    body: JSON.stringify({ name: "Big Diagram" }),
  });
  res = await fetch(`${BASE}/api/mcp/projects/big-diagram/diagram`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ spec: { kind: "architecture", nodes: bigNodes, edges: bigEdges } }),
  });
  const bigDiagram = await res.json();
  check("diagrama grande gera 63+ elementos", bigDiagram.elementCount >= 63, String(bigDiagram.elementCount));
  res = await fetch(`${BASE}/api/mcp/projects/big-diagram/scene`, { headers: mcpHeaders });
  const bigScene = (await res.json()).scene;
  let badIndex = null;
  for (const el of bigScene.elements) {
    try {
      // generateKeyBetween lança "invalid order key" em índice malformado —
      // exatamente o que quebraria o canvas na 1ª edição do usuário
      generateKeyBetween(el.index, null);
    } catch (e) {
      badIndex = `${el.index} (${e.message})`;
      break;
    }
  }
  check("todos os fractional indices são válidos (formato rocicorp)", badIndex === null, badIndex ?? "");

  // ---- regressão: erro de domínio do MCP vira 4xx, não 500 ----
  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/edges`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ edges: [{ from: "web", to: "nao-existe" }] }),
  });
  check("connect_nodes para nó inexistente → 400 (não 500)", res.status === 400, `(${res.status})`);

  res = await fetch(`${BASE}/api/mcp/projects/loja-virtual/diagram`, {
    method: "POST",
    headers: mcpHeaders,
    body: JSON.stringify({ spec: { kind: "architecture", nodes: [{ id: "a", label: "A", type: "ui" }], edges: [{ from: "a", to: "x" }] } }),
  });
  check("spec com edge inválida → 400 (não 500)", res.status === 400, `(${res.status})`);

  // ---- regressão: cookie malformado no handshake do WS não derruba o servidor ----
  await new Promise((resolve) => {
    const sock = net.connect(PORT, "127.0.0.1", () => {
      sock.write(
        "GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
          "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\nCookie: x=%\r\n\r\n"
      );
    });
    sock.on("data", () => {});
    sock.on("error", () => {});
    sock.on("close", resolve);
    setTimeout(() => {
      sock.destroy();
      resolve();
    }, 600);
  });
  await new Promise((r) => setTimeout(r, 200));
  let aliveAfterBadCookie = false;
  try {
    const h = await fetch(`${BASE}/api/health`);
    aliveAfterBadCookie = h.ok;
  } catch {
    aliveAfterBadCookie = false;
  }
  check("servidor sobrevive a cookie malformado no /ws (sem DoS)", aliveAfterBadCookie);

  // ---- logout ----
  res = await fetch(`${BASE}/api/auth/logout`, {
    method: "POST",
    headers: { cookie: sessionCookie },
  });
  check("logout → 200 + Max-Age=0", /Max-Age=0/.test(res.headers.get("set-cookie") ?? ""));
  res = await fetch(`${BASE}/api/projects`, { headers: { cookie: sessionCookie } });
  check("cookie revogado → 401", res.status === 401, `(${res.status})`);
} catch (e) {
  failures++;
  console.error("ERRO no smoke:", e);
} finally {
  child.kill();
  await new Promise((r) => setTimeout(r, 500));
  try {
    fs.rmSync(DATA, { recursive: true, force: true });
  } catch {
    // arquivos do sqlite podem demorar a soltar no Windows
  }
}

console.log(failures === 0 ? "\nSMOKE REST: tudo passou ✔" : `\nSMOKE REST: ${failures} falha(s) ✘`);
process.exit(failures === 0 ? 0 : 1);
