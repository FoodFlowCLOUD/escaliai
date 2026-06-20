import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { Setup } from "./pages/Setup";
import { Login } from "./pages/Login";
import { Board } from "./pages/Board";

type Route = "loading" | "setup" | "login" | "app";

interface Me {
  setupRequired: boolean;
  user: { id: number; name: string } | null;
}

export function App() {
  const [route, setRoute] = useState<Route>("loading");
  const [user, setUser] = useState<Me["user"]>(null);

  const go = useCallback((r: Route) => {
    setRoute(r);
    const path = r === "app" ? "/app" : `/${r}`;
    if (r !== "loading" && window.location.pathname !== path) {
      window.history.replaceState(null, "", path);
    }
  }, []);

  const check = useCallback(async () => {
    try {
      const me = await api<Me>("GET", "/api/auth/me");
      if (me.setupRequired) {
        go("setup");
      } else if (!me.user) {
        go("login");
      } else {
        setUser(me.user);
        go("app");
      }
    } catch {
      go("login");
    }
  }, [go]);

  useEffect(() => {
    void check();
  }, [check]);

  if (route === "loading") {
    return <div className="center-page">Carregando…</div>;
  }
  if (route === "setup") {
    return <Setup onDone={check} />;
  }
  if (route === "login") {
    return <Login onDone={check} />;
  }
  return (
    <Board
      user={user!}
      onLogout={async () => {
        await api("POST", "/api/auth/logout");
        setUser(null);
        await check();
      }}
    />
  );
}
