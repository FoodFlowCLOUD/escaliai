import fs from "fs";
import path from "path";
import { sceneToSvg, type ExcalidrawScene } from "@escaliai/shared";
import { exportsDir } from "./scenes";

/**
 * Exporta a cena para SVG (renderizador próprio, offline) ou PNG
 * (rasterização local via @resvg/resvg-js — sem navegador, sem rede).
 * Devolve o caminho absoluto do arquivo gerado.
 */
export function exportScene(slug: string, scene: ExcalidrawScene, format: "png" | "svg"): string {
  const dir = exportsDir(slug);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace("T", "-")
    .slice(0, 15);
  const file = path.join(dir, `diagram-${stamp}.${format}`);

  const svg = sceneToSvg(scene);
  if (format === "svg") {
    fs.writeFileSync(file, svg, "utf8");
    return file;
  }

  // import dinâmico para o server subir mesmo se o binário nativo faltar
  // (o erro só aparece — com mensagem clara — na hora do export)
  let Resvg: typeof import("@resvg/resvg-js").Resvg;
  try {
    ({ Resvg } = require("@resvg/resvg-js") as typeof import("@resvg/resvg-js"));
  } catch (e) {
    throw new Error(
      "Falha ao carregar @resvg/resvg-js (rasterizador PNG). Rode 'npm install' novamente. Detalhe: " +
        (e as Error).message
    );
  }
  const resvg = new Resvg(svg, {
    background: "#ffffff",
    fitTo: { mode: "zoom", value: 2 },
    font: { loadSystemFonts: true },
  });
  const png = resvg.render().asPng();
  fs.writeFileSync(file, png);
  return file;
}
