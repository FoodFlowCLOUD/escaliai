// Smoke test do servidor MCP via stdio (JSON-RPC newline-delimited):
// sobe server isolado + processo MCP e exercita tools/list e tools/call.
// Uso: node scripts/smoke-mcp.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 4898;
const DATA = path.join(root, "data-smoke-mcp");
const MCP_TOKEN = "smoke-token-mcp-0123456789abcdef0123456789ab";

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

// O MCP força PORT/MCP_INTERNAL_TOKEN a partir do .env (precedência sobre o
// ambiente herdado). Para o teste, damos a ele um .env próprio via ESCALIAI_ENV_FILE.
const ENV_FILE = path.join(root, ".env.smoke-mcp");
fs.writeFileSync(ENV_FILE, `PORT=${PORT}\nMCP_INTERNAL_TOKEN=${MCP_TOKEN}\nALLOW_LAN=false\n`, "utf8");

const env = {
  ...process.env,
  PORT: String(PORT),
  ESCALIAI_DATA_DIR: DATA,
  SESSION_SECRET: "smoke-secret",
  MCP_INTERNAL_TOKEN: MCP_TOKEN,
  ALLOW_LAN: "false",
  ESCALIAI_ENV_FILE: ENV_FILE,
};

const server = spawn(process.execPath, [path.join(root, "apps", "server", "dist", "index.js")], {
  env,
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", (d) => process.stderr.write("[server] " + d));

for (let i = 0; i < 100; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/health`);
    if (res.ok) break;
  } catch {
    // ainda subindo
  }
  await new Promise((r) => setTimeout(r, 150));
}

const mcp = spawn(process.execPath, [path.join(root, "apps", "mcp", "dist", "index.js")], {
  env,
  stdio: ["pipe", "pipe", "pipe"],
});
mcp.stderr.on("data", (d) => process.stderr.write("[mcp] " + d));

// --- cliente JSON-RPC mínimo sobre stdio (mensagens delimitadas por \n) ---
let nextId = 1;
const pending = new Map();
let buffer = "";
mcp.stdout.on("data", (chunk) => {
  buffer += chunk.toString("utf8");
  let nl;
  while ((nl = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    } catch {
      failures++;
      console.error("  FAIL stdout do MCP contém linha não-JSON:", line.slice(0, 120));
    }
  }
});

function rpc(method, params) {
  const id = nextId++;
  const msg = { jsonrpc: "2.0", id, method, params };
  mcp.stdin.write(JSON.stringify(msg) + "\n");
  return new Promise((resolve, reject) => {
    pending.set(id, resolve);
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error(`timeout em ${method}`));
      }
    }, 15000);
  });
}

function notify(method, params) {
  mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

try {
  const init = await rpc("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "smoke", version: "1.0.0" },
  });
  check("initialize → serverInfo.name = escaliai", init.result?.serverInfo?.name === "escaliai", JSON.stringify(init.result?.serverInfo));
  notify("notifications/initialized", {});

  const tools = await rpc("tools/list", {});
  const names = (tools.result?.tools ?? []).map((t) => t.name).sort();
  const expected = [
    "add_node" + "s",
    "add_note",
    "connect_nodes",
    "create_diagram",
    "create_project",
    "export_image",
    "get_blueprint",
    "get_conventions",
    "list_projects",
    "read_scene",
    "remove_elements",
    "update_node",
  ].sort();
  check(
    "tools/list devolve as 12 tools",
    JSON.stringify(names) === JSON.stringify(expected),
    names.join(",")
  );

  let call = await rpc("tools/call", {
    name: "create_project",
    arguments: { name: "Projeto MCP" },
  });
  check("create_project ok", call.result?.isError !== true, JSON.stringify(call.result).slice(0, 200));

  call = await rpc("tools/call", {
    name: "create_diagram",
    arguments: {
      project: "projeto-mcp",
      spec: {
        kind: "architecture",
        title: "Teste MCP",
        nodes: [
          { id: "a", label: "App", type: "ui", layer: 0 },
          { id: "b", label: "API", type: "service", layer: 1 },
        ],
        edges: [{ from: "a", to: "b", label: "REST" }],
      },
    },
  });
  check("create_diagram ok", call.result?.isError !== true, JSON.stringify(call.result).slice(0, 300));

  call = await rpc("tools/call", { name: "get_blueprint", arguments: { project: "projeto-mcp" } });
  const bpText = call.result?.content?.[0]?.text ?? "";
  check("get_blueprint devolve componentes", bpText.includes('"components"') && bpText.includes('"App"'), bpText.slice(0, 150));

  call = await rpc("tools/call", {
    name: "read_scene",
    arguments: { project: "projeto-mcp", mode: "summary" },
  });
  const summary = call.result?.content?.[0]?.text ?? "";
  check("read_scene summary em PT", summary.includes("componente"), summary.slice(0, 120));

  call = await rpc("tools/call", { name: "get_conventions", arguments: {} });
  check(
    "get_conventions devolve o markdown",
    (call.result?.content?.[0]?.text ?? "").includes("CONVENTIONS"),
    ""
  );

  call = await rpc("tools/call", {
    name: "export_image",
    arguments: { project: "projeto-mcp", format: "png" },
  });
  const exportText = call.result?.content?.[0]?.text ?? "";
  check("export_image ok", call.result?.isError !== true && exportText.includes(".png"), exportText.slice(0, 200));

  // erro amigável para projeto inexistente
  call = await rpc("tools/call", { name: "get_blueprint", arguments: { project: "nao-existe" } });
  check(
    "projeto inexistente → isError com mensagem útil",
    call.result?.isError === true && (call.result?.content?.[0]?.text ?? "").includes("não encontrado"),
    JSON.stringify(call.result).slice(0, 200)
  );
} catch (e) {
  failures++;
  console.error("ERRO no smoke MCP:", e);
} finally {
  mcp.kill();
  server.kill();
  await new Promise((r) => setTimeout(r, 500));
  try {
    fs.rmSync(DATA, { recursive: true, force: true });
    fs.rmSync(ENV_FILE, { force: true });
  } catch {
    // sqlite pode segurar o arquivo por um instante no Windows
  }
}

console.log(failures === 0 ? "\nSMOKE MCP: tudo passou ✔" : `\nSMOKE MCP: ${failures} falha(s) ✘`);
process.exit(failures === 0 ? 0 : 1);
