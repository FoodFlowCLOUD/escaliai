import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CaptureUpdateAction, Excalidraw, restoreElements } from "@excalidraw/excalidraw";
import type { ExcalidrawInitialDataState } from "@excalidraw/excalidraw/types";
import type { ExcalidrawScene, WsEvent } from "@escaliai/shared";
import { api } from "../api";
import { getPrefs, setPrefs } from "../prefs";
import { Sidebar, type ProjectInfo } from "../components/Sidebar";
import { Topbar } from "../components/Topbar";
import { BlueprintPanel } from "../components/BlueprintPanel";
import { ToastHost, useToasts } from "../components/Toast";

// API imperativa do Excalidraw (tipada de forma frouxa de propósito:
// usamos só métodos estáveis e documentados)
type SceneElement = { id: string; version: number; isDeleted?: boolean };
type ExcalApi = {
  updateScene: (scene: { elements: readonly unknown[]; captureUpdate?: unknown }) => void;
  getSceneElements: () => readonly SceneElement[];
  getFiles: () => Record<string, unknown>;
  getAppState: () => { viewBackgroundColor?: string };
  addFiles: (files: unknown[]) => void;
  scrollToContent: (target?: unknown, opts?: { fitToContent?: boolean }) => void;
};

function fingerprint(elements: readonly SceneElement[]): string {
  return elements.map((e) => `${e.id}:${e.version}`).join("|");
}

/**
 * Mescla a cena do servidor (autoritativa para ids que ela conhece — foi ela que
 * aplicou a última mutação) preservando os elementos LOCAIS ainda não salvos (ids
 * que o servidor não tem). Assim, uma atualização do Claude que chega enquanto o
 * usuário desenha não apaga os traços recém-criados que ainda estavam no debounce.
 */
function mergeScenes(
  local: readonly SceneElement[],
  remote: readonly SceneElement[]
): SceneElement[] {
  const remoteIds = new Set(remote.map((e) => e.id));
  const localOnly = local.filter((e) => !e.isDeleted && !remoteIds.has(e.id));
  return [...remote, ...localOnly];
}

export function Board({
  user,
  onLogout,
}: {
  user: { id: number; name: string };
  onLogout: () => void;
}) {
  const clientId = useMemo(() => Math.random().toString(36).slice(2), []);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [initialData, setInitialData] = useState<ExcalidrawInitialDataState | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(getPrefs().theme ?? "light");
  const [claudeAt, setClaudeAt] = useState(0);
  const [, setTick] = useState(0);
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [bpVersion, setBpVersion] = useState(0);

  const excalRef = useRef<ExcalApi | null>(null);
  const currentRef = useRef<string | null>(null);
  const lastSavedFp = useRef("");
  const generation = useRef(0); // token de sequência: invalida ops async obsoletas
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsConnectedOnce = useRef(false);
  const { toasts, addToast } = useToasts();

  // ---------- persistência da cena ----------

  /** Monta o payload da cena a partir do estado atual do canvas. */
  const buildScenePayload = useCallback((excal: ExcalApi) => ({
    type: "excalidraw",
    version: 2,
    source: "escaliai-web",
    elements: excal.getSceneElements(),
    appState: {
      viewBackgroundColor: excal.getAppState().viewBackgroundColor ?? "#ffffff",
    },
    files: excal.getFiles(),
  }), []);

  /** Salva imediatamente a cena de `slug` (usado no autosave e ao trocar/fechar). */
  const saveNow = useCallback(
    async (slug: string, excal: ExcalApi) => {
      const elements = excal.getSceneElements();
      const fp = fingerprint(elements);
      if (fp === lastSavedFp.current) return;
      const scene = buildScenePayload(excal);
      try {
        await api("PUT", `/api/projects/${slug}/scene`, { scene }, {
          "x-escaliai-client": clientId,
        });
        if (currentRef.current === slug) lastSavedFp.current = fp;
        setBpVersion((v) => v + 1);
      } catch (e) {
        addToast(`Falha ao salvar: ${(e as Error).message}`);
      }
    },
    [buildScenePayload, clientId, addToast]
  );

  const flushPending = useCallback(() => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const slug = currentRef.current;
    const excal = excalRef.current;
    if (slug && excal) void saveNow(slug, excal);
  }, [saveNow]);

  // autosave com debounce de 800 ms
  const scheduleSave = useCallback(() => {
    const slug = currentRef.current;
    const excal = excalRef.current;
    if (!slug || !excal) return;
    if (fingerprint(excal.getSceneElements()) === lastSavedFp.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      if (currentRef.current === slug && excalRef.current) {
        void saveNow(slug, excalRef.current);
      }
    }, 800);
  }, [saveNow]);

  // ---------- projetos ----------

  const refreshProjects = useCallback(async () => {
    const data = await api<{ projects: ProjectInfo[] }>("GET", "/api/projects");
    setProjects(data.projects);
    return data.projects;
  }, []);

  const openProject = useCallback(
    async (slug: string) => {
      // não descarta o trabalho do projeto atual ao trocar
      flushPending();
      const myGen = ++generation.current;
      const data = await api<{ project: ProjectInfo; scene: ExcalidrawScene }>(
        "GET",
        `/api/projects/${slug}`
      );
      if (myGen !== generation.current) return; // outro openProject venceu
      currentRef.current = slug;
      setCurrent(slug);
      setProject(data.project);
      const elements = restoreElements(data.scene.elements as never[], null);
      lastSavedFp.current = fingerprint(elements as never[]);
      setInitialData({
        elements,
        appState: {
          viewBackgroundColor:
            (data.scene.appState?.viewBackgroundColor as string) ?? "#ffffff",
        },
        files: (data.scene.files ?? {}) as ExcalidrawInitialDataState["files"],
      });
      setPrefs({ lastProject: slug });
      setBpVersion((v) => v + 1);
    },
    [flushPending]
  );

  useEffect(() => {
    void (async () => {
      const list = await refreshProjects();
      const last = getPrefs().lastProject;
      const target = list.find((p) => p.slug === last) ?? list[0];
      if (target) await openProject(target.slug);
    })();
  }, [refreshProjects, openProject]);

  // ---------- atualização ao vivo (WebSocket) ----------

  const applyRemote = useCallback(
    async (by: "user" | "claude") => {
      const slug = currentRef.current;
      const excal = excalRef.current;
      if (!slug || !excal) return;
      const myGen = generation.current;
      try {
        const data = await api<{ scene: ExcalidrawScene }>("GET", `/api/projects/${slug}`);
        // o usuário pode ter trocado de projeto durante o fetch
        if (myGen !== generation.current || currentRef.current !== slug) return;
        const live = excalRef.current;
        if (!live) return;
        const remote = restoreElements(data.scene.elements as never[], null) as unknown as SceneElement[];
        const merged = mergeScenes(live.getSceneElements(), remote);
        live.addFiles(Object.values(data.scene.files ?? {}));
        live.updateScene({ elements: merged, captureUpdate: CaptureUpdateAction.NEVER });
        // baseline = estado do servidor; se o merge preservou elementos locais,
        // o onChange seguinte detecta a diferença e os persiste.
        lastSavedFp.current = fingerprint(remote);
        setBpVersion((v) => v + 1);
        if (by === "claude") {
          addToast("🤖 Claude atualizou o diagrama");
          live.scrollToContent(undefined, { fitToContent: true });
        }
      } catch {
        // falha de rede transitória: a próxima notificação/reconexão ressincroniza
      }
    },
    [addToast]
  );

  const handleWsRef = useRef<(msg: WsEvent) => void>(() => undefined);
  handleWsRef.current = (msg: WsEvent) => {
    if (msg.event === "mcp:activity") {
      setClaudeAt(Date.now());
    } else if (msg.event === "projects:changed") {
      void refreshProjects();
    } else if (msg.event === "scene:updated") {
      if (msg.by === "claude") setClaudeAt(Date.now());
      if (msg.slug === currentRef.current && msg.sourceClientId !== clientId) {
        void applyRemote(msg.by);
      }
    }
  };

  useEffect(() => {
    let ws: WebSocket | null = null;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const connect = () => {
      ws = new WebSocket(`ws://${window.location.host}/ws`);
      ws.onopen = () => {
        // numa RECONEXÃO, ressincroniza: eventos perdidos enquanto offline (ex.:
        // mutações do Claude) não podem ser sobrescritos pelo próximo autosave.
        if (wsConnectedOnce.current) {
          void refreshProjects();
          if (currentRef.current) void applyRemote("user");
        }
        wsConnectedOnce.current = true;
      };
      ws.onmessage = (ev) => {
        try {
          handleWsRef.current(JSON.parse(ev.data as string) as WsEvent);
        } catch {
          // mensagem malformada: ignora
        }
      };
      ws.onclose = () => {
        if (!stopped) retry = setTimeout(connect, 3000);
      };
    };
    connect();
    return () => {
      stopped = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    };
  }, [refreshProjects, applyRemote]);

  // flush ao fechar/atualizar a aba (keepalive garante a entrega da requisição)
  useEffect(() => {
    const onBeforeUnload = () => {
      const slug = currentRef.current;
      const excal = excalRef.current;
      if (!slug || !excal) return;
      const elements = excal.getSceneElements();
      if (fingerprint(elements) === lastSavedFp.current) return;
      const scene = buildScenePayload(excal);
      try {
        fetch(`/api/projects/${slug}/scene`, {
          method: "PUT",
          credentials: "same-origin",
          keepalive: true,
          headers: { "content-type": "application/json", "x-escaliai-client": clientId },
          body: JSON.stringify({ scene }),
        });
      } catch {
        // navegador encerrando: nada a fazer
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [buildScenePayload, clientId]);

  // re-render periódico para o indicador "Claude conectado" (janela de 30 s)
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 5000);
    return () => clearInterval(t);
  }, []);

  // ---------- ações da topbar ----------

  const doExport = useCallback(
    async (format: "png" | "svg") => {
      if (!currentRef.current) return;
      try {
        const data = await api<{ file: string }>(
          "POST",
          `/api/projects/${currentRef.current}/export`,
          { format }
        );
        addToast(`Exportado: ${data.file}`);
      } catch (e) {
        addToast(`Falha no export: ${(e as Error).message}`);
      }
    },
    [addToast]
  );

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === "light" ? "dark" : "light";
      setPrefs({ theme: next });
      return next;
    });
  }, []);

  const createProject = useCallback(
    async (name: string) => {
      const data = await api<{ project: ProjectInfo }>("POST", "/api/projects", { name });
      await refreshProjects();
      await openProject(data.project.slug);
    },
    [refreshProjects, openProject]
  );

  const deleteProject = useCallback(
    async (slug: string) => {
      await api("DELETE", `/api/projects/${slug}`);
      const list = await refreshProjects();
      if (currentRef.current === slug) {
        generation.current++;
        if (list[0]) {
          await openProject(list[0].slug);
        } else {
          currentRef.current = null;
          setCurrent(null);
          setProject(null);
          setInitialData(null);
        }
      }
    },
    [refreshProjects, openProject]
  );

  const claudeOnline = Date.now() - claudeAt < 30_000;

  return (
    <div className="app-shell" data-theme={theme}>
      <Sidebar
        projects={projects}
        current={current}
        onOpen={(slug) => void openProject(slug)}
        onCreate={(name) => void createProject(name)}
        onDelete={(slug) => void deleteProject(slug)}
      />
      <div className="main-col">
        <Topbar
          projectName={project?.name ?? "—"}
          userName={user.name}
          claudeOnline={claudeOnline}
          theme={theme}
          onToggleTheme={toggleTheme}
          onExport={(f) => void doExport(f)}
          onToggleBlueprint={() => setShowBlueprint((v) => !v)}
          blueprintOpen={showBlueprint}
          onLogout={onLogout}
        />
        <div className="canvas-row">
          <div className="canvas-host">
            {initialData && current ? (
              <Excalidraw
                key={current}
                theme={theme}
                initialData={initialData}
                excalidrawAPI={(apiInstance) => {
                  excalRef.current = apiInstance as unknown as ExcalApi;
                }}
                onChange={scheduleSave}
                langCode="pt-BR"
              />
            ) : (
              <div className="center-page muted">
                Crie um projeto na barra lateral para começar.
              </div>
            )}
          </div>
          {showBlueprint && current && (
            <BlueprintPanel
              slug={current}
              version={bpVersion}
              onToast={addToast}
              onClose={() => setShowBlueprint(false)}
            />
          )}
        </div>
      </div>
      <ToastHost toasts={toasts} />
    </div>
  );
}
