import { Router } from "express";
import bcrypt from "bcryptjs";
import {
  clearSessionCookieHeader,
  loginRateLimit,
  newSessionToken,
  parseCookies,
  registerLoginFailure,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  sessionCookieHeader,
  sha256,
  userFromCookieHeader,
} from "../auth";
import { countUsers, createSession, createUser, deleteSession, getUserByName } from "../db";

export const authRouter = Router();

function startSession(userId: number, userAgent: string | null): string {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_S * 1000).toISOString();
  createSession(sha256(token), userId, expiresAt, userAgent);
  return token;
}

/** Estado de auth para o frontend decidir a rota (/setup, /login ou /app). */
authRouter.get("/me", (req, res) => {
  const setupRequired = countUsers() === 0;
  const user = userFromCookieHeader(req.headers.cookie);
  res.json({
    setupRequired,
    user: user ? { id: user.id, name: user.name } : null,
  });
});

/** Primeiro acesso: cria o único usuário e já inicia a sessão. */
authRouter.post("/setup", (req, res) => {
  if (countUsers() > 0) {
    res.status(403).json({ error: "Setup já foi concluído. Faça login." });
    return;
  }
  const { name, password } = (req.body ?? {}) as { name?: string; password?: string };
  const cleanName = String(name ?? "").trim();
  if (!cleanName || cleanName.length > 64) {
    res.status(400).json({ error: "Informe um nome (até 64 caracteres)." });
    return;
  }
  if (typeof password !== "string" || password.length < 8) {
    res.status(400).json({ error: "A senha precisa ter no mínimo 8 caracteres." });
    return;
  }
  const user = createUser(cleanName, bcrypt.hashSync(password, 12));
  const token = startSession(user.id, req.headers["user-agent"] ?? null);
  res.setHeader("Set-Cookie", sessionCookieHeader(token));
  res.json({ user: { id: user.id, name: user.name } });
});

authRouter.post("/login", loginRateLimit, (req, res) => {
  const { name, password } = (req.body ?? {}) as { name?: string; password?: string };
  const user = getUserByName(String(name ?? "").trim());
  if (!user || typeof password !== "string" || !bcrypt.compareSync(password, user.password_hash)) {
    registerLoginFailure(req);
    res.status(401).json({ error: "Nome ou senha incorretos." });
    return;
  }
  const token = startSession(user.id, req.headers["user-agent"] ?? null);
  res.setHeader("Set-Cookie", sessionCookieHeader(token));
  res.json({ user: { id: user.id, name: user.name } });
});

authRouter.post("/logout", (req, res) => {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token) deleteSession(sha256(token));
  res.setHeader("Set-Cookie", clearSessionCookieHeader());
  res.json({ ok: true });
});
