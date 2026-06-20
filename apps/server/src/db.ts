import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { config } from "./env";

fs.mkdirSync(config.projectsDir, { recursive: true });

export const db = new Database(path.join(config.dataDir, "escaliai.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Schema espelhado em scripts/init-db.js (manter em sincronia).
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash  TEXT NOT NULL UNIQUE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at  TEXT NOT NULL,
  user_agent  TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user  ON sessions(user_id);
CREATE TABLE IF NOT EXISTS projects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_projects_slug ON projects(slug);
CREATE TABLE IF NOT EXISTS audit_log (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id   INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  actor        TEXT NOT NULL CHECK (actor IN ('user','claude')),
  action       TEXT NOT NULL,
  payload_json TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_project ON audit_log(project_id);
`);

export interface UserRow {
  id: number;
  name: string;
  password_hash: string;
  created_at: string;
}

export interface SessionRow {
  id: number;
  token_hash: string;
  user_id: number;
  created_at: string;
  expires_at: string;
  user_agent: string | null;
}

export interface ProjectRow {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export function countUsers(): number {
  return (db.prepare("SELECT COUNT(*) AS c FROM users").get() as { c: number }).c;
}

export function createUser(name: string, passwordHash: string): UserRow {
  const info = db
    .prepare("INSERT INTO users (name, password_hash) VALUES (?, ?)")
    .run(name, passwordHash);
  return db.prepare("SELECT * FROM users WHERE id = ?").get(info.lastInsertRowid) as UserRow;
}

export function getUserByName(name: string): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE name = ?").get(name) as UserRow | undefined;
}

export function createSession(
  tokenHash: string,
  userId: number,
  expiresAt: string,
  userAgent: string | null
): void {
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, user_agent) VALUES (?, ?, ?, ?)"
  ).run(tokenHash, userId, expiresAt, userAgent);
}

export function getSessionUser(tokenHash: string): UserRow | undefined {
  const session = db
    .prepare("SELECT * FROM sessions WHERE token_hash = ?")
    .get(tokenHash) as SessionRow | undefined;
  if (!session) return undefined;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(session.id);
    return undefined;
  }
  return db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id) as
    | UserRow
    | undefined;
}

export function deleteSession(tokenHash: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

export function listProjects(): ProjectRow[] {
  return db.prepare("SELECT * FROM projects ORDER BY updated_at DESC").all() as ProjectRow[];
}

export function getProject(slug: string): ProjectRow | undefined {
  return db.prepare("SELECT * FROM projects WHERE slug = ?").get(slug) as
    | ProjectRow
    | undefined;
}

export function insertProject(slug: string, name: string, description: string | null): ProjectRow {
  db.prepare("INSERT INTO projects (slug, name, description) VALUES (?, ?, ?)").run(
    slug,
    name,
    description
  );
  return getProject(slug)!;
}

export function touchProject(slug: string): void {
  db.prepare("UPDATE projects SET updated_at = datetime('now') WHERE slug = ?").run(slug);
}

export function deleteProjectRow(slug: string): void {
  db.prepare("DELETE FROM projects WHERE slug = ?").run(slug);
}

export function audit(
  projectId: number | null,
  actor: "user" | "claude",
  action: string,
  payload?: unknown
): void {
  db.prepare(
    "INSERT INTO audit_log (project_id, actor, action, payload_json) VALUES (?, ?, ?, ?)"
  ).run(projectId, actor, action, payload === undefined ? null : JSON.stringify(payload));
}
