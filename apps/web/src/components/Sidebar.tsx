import { useState } from "react";

export interface ProjectInfo {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  elementCount?: number;
}

export function Sidebar({
  projects,
  current,
  onOpen,
  onCreate,
  onDelete,
}: {
  projects: ProjectInfo[];
  current: string | null;
  onOpen: (slug: string) => void;
  onCreate: (name: string) => void;
  onDelete: (slug: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  const visible = projects.filter(
    (p) =>
      !filter.trim() ||
      p.name.toLowerCase().includes(filter.toLowerCase()) ||
      p.slug.includes(filter.toLowerCase())
  );

  function submitCreate() {
    const name = newName.trim();
    if (!name) return;
    onCreate(name);
    setNewName("");
    setCreating(false);
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <span className="logo">EscaliAI</span>
        <button
          className="icon-btn"
          title="Novo projeto"
          onClick={() => setCreating((v) => !v)}
        >
          +
        </button>
      </div>
      {creating && (
        <div className="new-project">
          <input
            autoFocus
            placeholder="Nome do projeto"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
              if (e.key === "Escape") setCreating(false);
            }}
          />
          <button onClick={submitCreate}>Criar</button>
        </div>
      )}
      <input
        className="search"
        placeholder="Buscar…"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="project-list">
        {visible.map((p) => (
          <div
            key={p.slug}
            className={`project-item${p.slug === current ? " active" : ""}`}
            onClick={() => onOpen(p.slug)}
          >
            <div className="project-name">{p.name}</div>
            <div className="project-meta">
              {p.elementCount ?? 0} elemento{(p.elementCount ?? 0) === 1 ? "" : "s"}
            </div>
            <button
              className="icon-btn danger"
              title="Excluir projeto"
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`Excluir o projeto "${p.name}"? Essa ação é definitiva.`)) {
                  onDelete(p.slug);
                }
              }}
            >
              ×
            </button>
          </div>
        ))}
        {!visible.length && <div className="muted pad">Nenhum projeto.</div>}
      </div>
    </aside>
  );
}
