import fs from "fs";
import http from "http";
import path from "path";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { assertConfig, config } from "./env";
import { countUsers } from "./db";
import { checkOrigin, requireAuth, requireMcpToken } from "./auth";
import { HttpError } from "./scenes";
import { setupWs } from "./ws";
import { authRouter } from "./routes/authRoutes";
import { projectRouter } from "./routes/projectRoutes";
import { mcpRouter } from "./routes/mcpRoutes";

assertConfig();

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "30mb" }));

const server = http.createServer(app);
const hub = setupWs(server);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, name: "escaliai", version: "1.0.0" });
});

// máquina↔máquina (processo MCP): Bearer token + loopback, sem cookie
app.use("/api/mcp", requireMcpToken, mcpRouter(hub));

// navegador: anti-CSRF por Origin + sessão em cookie httpOnly
app.use("/api/auth", checkOrigin, authRouter);
app.use("/api", checkOrigin, requireAuth, projectRouter(hub));

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Rota de API não encontrada." });
});

// frontend buildado (apps/web/dist) + fallback de SPA
const indexHtml = path.join(config.webDist, "index.html");
app.use(express.static(config.webDist));
app.get("*", (req, res) => {
  if (req.path.startsWith("/api/") || req.path === "/ws") {
    res.status(404).json({ error: "Não encontrado." });
    return;
  }
  // primeiro acesso: enquanto não houver usuário, tudo leva ao /setup
  if (countUsers() === 0 && req.path !== "/setup") {
    res.redirect("/setup");
    return;
  }
  if (!fs.existsSync(indexHtml)) {
    res
      .status(503)
      .send("Frontend não compilado. Rode firstrun.bat (ou npm run build) primeiro.");
    return;
  }
  res.sendFile(indexHtml);
});

// erros: HttpError vira status próprio; o resto vira 500 genérico (a mensagem
// bruta da exceção fica só no log do servidor, nunca no corpo da resposta).
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof SyntaxError && "body" in (err as object)) {
    res.status(400).json({ error: "JSON inválido no corpo da requisição." });
    return;
  }
  console.error("[escaliai] erro não tratado:", err);
  res.status(500).json({ error: "Erro interno do servidor." });
});

// rede malformada (ou bug pontual) nunca deve encerrar o processo silenciosamente
process.on("uncaughtException", (err) => {
  console.error("[escaliai] uncaughtException (servidor segue no ar):", err);
});
process.on("unhandledRejection", (reason) => {
  console.error("[escaliai] unhandledRejection:", reason);
});

const host = config.allowLan ? "0.0.0.0" : "127.0.0.1";
server.listen(config.port, host, () => {
  console.log("==========================================");
  console.log("  EscaliAI Server");
  console.log(`  URL:    http://localhost:${config.port}`);
  console.log(`  Host:   ${host} (ALLOW_LAN=${config.allowLan})`);
  console.log(`  Dados:  ${config.dataDir}`);
  console.log("  Pare com Ctrl+C ou fechando esta janela.");
  console.log("==========================================");
});
