import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "./env";
import { getSessionUser, type UserRow } from "./db";

export const SESSION_COOKIE = "escaliai_session";
export const SESSION_MAX_AGE_S = 7 * 24 * 60 * 60; // 7 dias

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function newSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function sessionCookieHeader(token: string): string {
  // sem Secure: é HTTP em localhost; httpOnly neutraliza roubo por XSS
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE_S}`;
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (!key) continue;
    // decodeURIComponent lança URIError em percent-encoding inválido (ex.: "%").
    // No caminho do WS isso viraria uncaughtException e derrubaria o processo,
    // então tratamos como valor cru em vez de propagar.
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

/** Valida o cookie de sessão de uma Request (HTTP ou handshake de WS). */
export function userFromCookieHeader(cookieHeader: string | undefined): UserRow | undefined {
  const token = parseCookies(cookieHeader)[SESSION_COOKIE];
  if (!token || token.length < 32) return undefined;
  return getSessionUser(sha256(token));
}

export interface AuthedRequest extends Request {
  user?: UserRow;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = userFromCookieHeader(req.headers.cookie);
  if (!user) {
    res.status(401).json({ error: "Não autenticado." });
    return;
  }
  req.user = user;
  next();
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Anti-CSRF: além de SameSite=Strict no cookie, rejeita requisições mutantes
 * cujo Origin não seja o do próprio app (localhost/127.0.0.1 na porta local).
 */
export function checkOrigin(req: Request, res: Response, next: NextFunction): void {
  if (!MUTATING.has(req.method)) {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (origin === undefined) {
    // requisições sem Origin (curl, MCP interno) não são navegador → sem CSRF
    next();
    return;
  }
  const allowed = new Set([
    `http://localhost:${config.port}`,
    `http://127.0.0.1:${config.port}`,
  ]);
  if (!allowed.has(origin)) {
    res.status(403).json({ error: `Origin não permitido: ${origin}` });
    return;
  }
  next();
}

function isLoopback(addr: string | undefined): boolean {
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}

/** Auth máquina↔máquina das rotas /api/mcp/*: Bearer token + origem 127.0.0.1. */
export function requireMcpToken(req: Request, res: Response, next: NextFunction): void {
  if (!isLoopback(req.socket.remoteAddress)) {
    res.status(403).json({ error: "Rotas /api/mcp/* só aceitam conexões de 127.0.0.1." });
    return;
  }
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!config.mcpToken || !token) {
    res.status(401).json({
      error:
        "Token MCP ausente. Envie 'Authorization: Bearer <MCP_INTERNAL_TOKEN>' (gerado pelo firstrun.bat no .env).",
    });
    return;
  }
  const a = Buffer.from(sha256(token));
  const b = Buffer.from(sha256(config.mcpToken));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    res.status(401).json({
      error: "Token MCP inválido. Confira o MCP_INTERNAL_TOKEN no .env da raiz do EscaliAI.",
    });
    return;
  }
  next();
}

// rate-limit simples de login (memória): 10 falhas/minuto por IP
const failures = new Map<string, { count: number; resetAt: number }>();

export function loginRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.socket.remoteAddress ?? "?";
  const entry = failures.get(key);
  if (entry && entry.resetAt > Date.now() && entry.count >= 10) {
    res.status(429).json({ error: "Muitas tentativas. Aguarde um minuto." });
    return;
  }
  next();
}

export function registerLoginFailure(req: Request): void {
  const key = req.socket.remoteAddress ?? "?";
  const now = Date.now();
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) {
    failures.set(key, { count: 1, resetAt: now + 60_000 });
  } else {
    entry.count++;
  }
}
