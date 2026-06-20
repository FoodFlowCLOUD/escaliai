/**
 * Servidor MCP "escaliai" (transporte stdio).
 *
 * NUNCA tocar arquivos diretamente: toda operação passa pelo apps/server via
 * HTTP em 127.0.0.1 com Bearer token interno — assim cada mutação dispara o
 * broadcast no WebSocket e o canvas do navegador atualiza ao vivo.
 *
 * IMPORTANTE: nada pode ser escrito em stdout além do protocolo MCP.
 * Logs/diagnósticos vão para stderr (console.error).
 */
import fs from "fs";
import path from "path";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  blueprintSummary,
  DiagramEdgeSchema,
  DiagramNodeSchema,
  DiagramSpecSchema,
  type Blueprint,
} from "@escaliai/shared";

// dist/index.js fica em apps/mcp/dist → raiz do repo = ../../..
const ROOT = path.resolve(__dirname, "..", "..", "..");

// PORT e MCP_INTERNAL_TOKEN precisam casar com o servidor gerado pelo firstrun.bat.
// O processo MCP é iniciado pelo Claude Code e herda o ambiente de quem o lançou
// (que pode ter, p.ex., PORT=3000 de um setup de dev web) — por isso, para essas
// duas variáveis de pareamento, o .env da raiz do EscaliAI tem precedência sobre
// o ambiente herdado. As demais variáveis seguem a regra usual (env > arquivo).
const FORCE_FROM_FILE = new Set(["PORT", "MCP_INTERNAL_TOKEN"]);

function loadEnvFile(p: string): void {
  let txt: string;
  try {
    txt = fs.readFileSync(p, "utf8");
  } catch {
    return;
  }
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    if (FORCE_FROM_FILE.has(m[1]) || process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2];
    }
  }
}

// ESCALIAI_ENV_FILE permite apontar para um .env alternativo (testes / setups avançados)
loadEnvFile(process.env.ESCALIAI_ENV_FILE || path.join(ROOT, ".env"));

const PORT = process.env.PORT || "4818";
const TOKEN = process.env.MCP_INTERNAL_TOKEN || "";
const BASE = `http://127.0.0.1:${PORT}/api/mcp`;

if (!TOKEN) {
  console.error(
    "[escaliai-mcp] MCP_INTERNAL_TOKEN ausente. Rode firstrun.bat para gerar o .env na raiz do EscaliAI."
  );
  process.exit(1);
}

async function api<T = Record<string, unknown>>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  apiPath: string,
  body?: unknown
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + apiPath, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${TOKEN}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    throw new Error(
      `Não consegui falar com o servidor EscaliAI em ${BASE}. Ele está rodando? ` +
        `Inicie com run.bat. Detalhe: ${(e as Error).message}`
    );
  }
  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg = (data as { error?: string })?.error ?? text.slice(0, 300);
    throw new Error(`Servidor EscaliAI respondeu ${res.status}: ${msg}`);
  }
  return data as T;
}

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

function ok(data: unknown): ToolResult {
  return {
    content: [
      {
        type: "text",
        text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
      },
    ],
  };
}

function wrap<A>(fn: (args: A) => Promise<unknown>): (args: A) => Promise<ToolResult> {
  return async (args: A) => {
    try {
      return ok(await fn(args));
    } catch (e) {
      return {
        content: [{ type: "text", text: `Erro: ${(e as Error).message}` }],
        isError: true,
      };
    }
  };
}

const projectArg = z
  .string()
  .min(1)
  .describe("slug do projeto (use list_projects para descobrir os slugs existentes)");

const server = new McpServer({ name: "escaliai", version: "1.0.0" });

server.registerTool(
  "list_projects",
  {
    title: "Listar projetos",
    description:
      "Lista os projetos (quadros) do EscaliAI com slug, nome, descrição, número de elementos e data da última modificação. Use antes de qualquer outra tool para descobrir o slug correto.",
    inputSchema: {},
  },
  wrap(async () => api("GET", "/projects"))
);

server.registerTool(
  "create_project",
  {
    title: "Criar projeto",
    description:
      "Cria um novo projeto (quadro) com uma cena vazia e devolve o slug gerado. O slug é derivado do nome (ex.: 'Loja Virtual' → 'loja-virtual').",
    inputSchema: {
      name: z.string().min(1).describe("nome legível do projeto"),
      description: z.string().optional().describe("descrição curta (opcional)"),
    },
  },
  wrap(async ({ name, description }) => api("POST", "/projects", { name, description }))
);

server.registerTool(
  "create_diagram",
  {
    title: "Criar diagrama completo",
    description:
      "Tool principal: desenha um diagrama INTEIRO de uma vez a partir de uma spec declarativa (nós, conexões, grupos e notas), com auto-layout em camadas. SUBSTITUI o conteúdo atual do canvas do projeto — para edições pontuais use add_nodes/connect_nodes/update_node. O desenho aparece ao vivo no navegador do usuário. Tipos de nó: ui (retângulo azul), service (retângulo arredondado verde), db (elipse roxa), queue (losango laranja), external (retângulo tracejado cinza), note (post-it amarelo). Use 'layer' para controlar as camadas verticais (0 = topo, ex.: frontend na 0, APIs na 1, bancos na 2).",
    inputSchema: {
      project: projectArg,
      spec: DiagramSpecSchema.describe(
        "spec declarativa do diagrama: { kind, title?, nodes[], edges[], groups[], notes[] }"
      ),
    },
  },
  wrap(async ({ project, spec }) => api("POST", `/projects/${project}/diagram`, { spec }))
);

server.registerTool(
  "get_blueprint",
  {
    title: "Ler blueprint",
    description:
      "Devolve a visão estruturada do diagrama (componentes, conexões, camadas, grupos e notas) — é assim que você 'lê' o desenho antes de gerar código. Reflete também edições manuais que o usuário fez no canvas. Combine com get_conventions para transformar o blueprint em estrutura de projeto.",
    inputSchema: { project: projectArg },
  },
  wrap(async ({ project }) => api("GET", `/projects/${project}/blueprint`))
);

server.registerTool(
  "add_nodes",
  {
    title: "Adicionar nós",
    description:
      "Edição incremental: adiciona novos nós ao diagrama existente sem apagar o que já está lá. Cada nó é posicionado automaticamente na camada indicada (ou abaixo das existentes), sem sobrepor nada.",
    inputSchema: {
      project: projectArg,
      nodes: z.array(DiagramNodeSchema).min(1).describe("nós a adicionar"),
    },
  },
  wrap(async ({ project, nodes }) => api("POST", `/projects/${project}/nodes`, { nodes }))
);

server.registerTool(
  "connect_nodes",
  {
    title: "Conectar nós",
    description:
      "Edição incremental: cria setas conectadas (com bindings reais) entre nós existentes, identificados pelo id lógico usado na spec (ex.: 'api') ou pelo id do elemento. Use style 'dashed' para integrações externas/assíncronas.",
    inputSchema: {
      project: projectArg,
      edges: z.array(DiagramEdgeSchema).min(1).describe("conexões a criar"),
    },
  },
  wrap(async ({ project, edges }) => api("POST", `/projects/${project}/edges`, { edges }))
);

server.registerTool(
  "update_node",
  {
    title: "Atualizar nó",
    description:
      "Manutenção: altera rótulo, tipo (forma/cor) e/ou posição de um nó existente. O id pode ser o id lógico (ex.: 'api') ou o id do elemento Excalidraw.",
    inputSchema: {
      project: projectArg,
      id: z.string().min(1).describe("id lógico do nó ou id do elemento"),
      patch: z
        .object({
          label: z.string().optional(),
          type: z.enum(["ui", "service", "db", "queue", "external", "note"]).optional(),
          x: z.number().optional(),
          y: z.number().optional(),
        })
        .describe("campos a alterar"),
    },
  },
  wrap(async ({ project, id, patch }) =>
    api("PATCH", `/projects/${project}/nodes/${encodeURIComponent(id)}`, { patch })
  )
);

server.registerTool(
  "remove_elements",
  {
    title: "Remover elementos",
    description:
      "Manutenção: remove elementos do diagrama (aceita ids lógicos de nós ou ids de elementos). Remove em cascata os textos vinculados e as setas que apontavam para eles.",
    inputSchema: {
      project: projectArg,
      ids: z.array(z.string()).min(1).describe("ids a remover"),
    },
  },
  wrap(async ({ project, ids }) => api("POST", `/projects/${project}/remove`, { ids }))
);

server.registerTool(
  "add_note",
  {
    title: "Adicionar nota",
    description:
      "Adiciona um post-it amarelo de anotação ao diagrama — útil para registrar decisões de escopo (ex.: 'MVP: sem fila por enquanto'). Se targetId for informado, a nota é posicionada perto daquele nó.",
    inputSchema: {
      project: projectArg,
      text: z.string().min(1).describe("texto da anotação"),
      targetId: z.string().optional().describe("id do nó perto do qual posicionar (opcional)"),
    },
  },
  wrap(async ({ project, text, targetId }) =>
    api("POST", `/projects/${project}/note`, { text, targetId })
  )
);

server.registerTool(
  "read_scene",
  {
    title: "Ler cena",
    description:
      "Lê a cena do projeto. mode 'summary' (padrão) devolve um resumo textual legível do diagrama; mode 'full' devolve o JSON bruto no formato nativo do Excalidraw (verboso — use só quando precisar de detalhes de elementos).",
    inputSchema: {
      project: projectArg,
      mode: z.enum(["summary", "full"]).default("summary"),
    },
  },
  wrap(async ({ project, mode }) => {
    if (mode === "full") {
      return api("GET", `/projects/${project}/scene`);
    }
    const { blueprint } = await api<{ blueprint: Blueprint }>(
      "GET",
      `/projects/${project}/blueprint`
    );
    return blueprintSummary(blueprint, project);
  })
);

server.registerTool(
  "export_image",
  {
    title: "Exportar imagem",
    description:
      "Exporta o diagrama como PNG ou SVG para a pasta exports/ do projeto (100% offline) e devolve o caminho absoluto do arquivo gerado — útil para incluir no README de projetos gerados a partir do blueprint.",
    inputSchema: {
      project: projectArg,
      format: z.enum(["png", "svg"]).default("png"),
    },
  },
  wrap(async ({ project, format }) => api("POST", `/projects/${project}/export`, { format }))
);

server.registerTool(
  "get_conventions",
  {
    title: "Ler convenções",
    description:
      "Devolve o CONVENTIONS.md do EscaliAI: as regras de como transformar um blueprint em estrutura real de pastas/código (mapeamento de tipos de nó, contratos por conexão, fluxo obrigatório). SEMPRE leia isto antes de gerar um projeto a partir de um diagrama.",
    inputSchema: {},
  },
  wrap(async () => {
    const { content } = await api<{ content: string }>("GET", "/conventions");
    return content;
  })
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[escaliai-mcp] conectado (server HTTP esperado em ${BASE})`);
}

main().catch((e) => {
  console.error("[escaliai-mcp] erro fatal:", e);
  process.exit(1);
});
