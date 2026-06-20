export function Topbar({
  projectName,
  userName,
  claudeOnline,
  theme,
  onToggleTheme,
  onExport,
  onToggleBlueprint,
  blueprintOpen,
  onLogout,
}: {
  projectName: string;
  userName: string;
  claudeOnline: boolean;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onExport: (format: "png" | "svg") => void;
  onToggleBlueprint: () => void;
  blueprintOpen: boolean;
  onLogout: () => void;
}) {
  return (
    <header className="topbar">
      <strong className="project-title">{projectName}</strong>
      <span
        className={`claude-dot${claudeOnline ? " online" : ""}`}
        title={
          claudeOnline
            ? "Claude conectado (atividade MCP nos últimos 30 s)"
            : "Sem atividade MCP recente"
        }
      >
        ● {claudeOnline ? "Claude conectado" : "Claude inativo"}
      </span>
      <div className="spacer" />
      <button onClick={() => onExport("png")} title="Exportar PNG para exports/">
        PNG
      </button>
      <button onClick={() => onExport("svg")} title="Exportar SVG para exports/">
        SVG
      </button>
      <button
        onClick={onToggleBlueprint}
        className={blueprintOpen ? "active" : ""}
        title="Painel Blueprint"
      >
        Blueprint
      </button>
      <button onClick={onToggleTheme} title="Alternar tema">
        {theme === "light" ? "🌙" : "☀️"}
      </button>
      <span className="muted user-name">{userName}</span>
      <button onClick={onLogout} title="Sair">
        Sair
      </button>
    </header>
  );
}
