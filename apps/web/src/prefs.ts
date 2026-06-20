// Cookie de preferências NÃO sensível (legível pelo front, sem httpOnly).
// Nunca guardar nada sensível aqui.

export interface Prefs {
  theme?: "light" | "dark";
  lastProject?: string;
  zoom?: number;
}

const COOKIE = "escaliai_prefs";

export function getPrefs(): Prefs {
  const match = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(COOKIE + "="));
  if (!match) return {};
  try {
    return JSON.parse(decodeURIComponent(match.slice(COOKIE.length + 1))) as Prefs;
  } catch {
    return {};
  }
}

export function setPrefs(patch: Partial<Prefs>): void {
  const next = { ...getPrefs(), ...patch };
  document.cookie = `${COOKIE}=${encodeURIComponent(JSON.stringify(next))}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`;
}
