import { useEffect, useState } from "react";
import type { Blueprint } from "@escaliai/shared";
import { api } from "../api";

export function BlueprintPanel({
  slug,
  version,
  onToast,
  onClose,
}: {
  slug: string;
  version: number;
  onToast: (msg: string) => void;
  onClose: () => void;
}) {
  const [bp, setBp] = useState<Blueprint | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await api<{ blueprint: Blueprint }>(
          "GET",
          `/api/projects/${slug}/blueprint`
        );
        if (!cancelled) {
          setBp(data.blueprint);
          setError("");
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, version]);

  async function copyPrompt() {
    const prompt = [
      `Leia o blueprint do projeto "${slug}" pelo MCP escaliai e gere a estrutura real do projeto:`,
      ``,
      `1. Chame get_conventions() para ler as regras de mapeamento (CONVENTIONS.md).`,
      `2. Chame get_blueprint({ project: "${slug}" }) para obter componentes, conexões, grupos e notas.`,
      `3. Proponha a árvore de pastas derivada do blueprint e confirme comigo antes de criar arquivos.`,
      `4. Gere o código seguindo exatamente o CONVENTIONS.md (contratos por conexão, docker-compose para db/queue, TODO.md a partir das notas).`,
      `5. Exporte o diagrama com export_image({ project: "${slug}", format: "png" }) e inclua o PNG no README.`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(prompt);
      onToast("Prompt de scaffolding copiado!");
    } catch {
      onToast("Não consegui acessar a área de transferência.");
    }
  }

  return (
    <aside className="blueprint-panel">
      <div className="bp-head">
        <strong>Blueprint</strong>
        <button className="icon-btn" onClick={onClose} title="Fechar">
          ×
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      {!bp && !error && <div className="muted pad">Carregando…</div>}
      {bp && (
        <div className="bp-body">
          <button className="primary" onClick={() => void copyPrompt()}>
            Copiar prompt de scaffolding
          </button>
          <h4>Componentes ({bp.components.length})</h4>
          <ul>
            {bp.components.map((c) => (
              <li key={c.elementId}>
                <code>{c.id}</code> <span className={`tag tag-${c.type}`}>{c.type}</span>
                <br />
                <span className="muted">{c.label}</span>
              </li>
            ))}
            {!bp.components.length && <li className="muted">nenhum</li>}
          </ul>
          <h4>Conexões ({bp.connections.length})</h4>
          <ul>
            {bp.connections.map((e, i) => (
              <li key={i}>
                <code>{e.from}</code> → <code>{e.to}</code>
                {e.label ? <span className="muted"> ({e.label})</span> : null}
              </li>
            ))}
            {!bp.connections.length && <li className="muted">nenhuma</li>}
          </ul>
          {bp.groups.length > 0 && (
            <>
              <h4>Grupos</h4>
              <ul>
                {bp.groups.map((g, i) => (
                  <li key={i}>
                    <strong>{g.label}</strong>:{" "}
                    <span className="muted">{g.nodeIds.join(", ")}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {bp.notes.length > 0 && (
            <>
              <h4>Notas</h4>
              <ul>
                {bp.notes.map((n, i) => (
                  <li key={i} className="note-item">
                    “{n.text}”{n.near ? <span className="muted"> · perto de {n.near}</span> : null}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
