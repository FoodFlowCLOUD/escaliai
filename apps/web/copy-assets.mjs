// Copia as fontes do pacote @excalidraw/excalidraw para dist/fonts, para que
// tudo funcione offline (sem o fallback de CDN esm.sh do próprio pacote).
// Executado como passo final do build do apps/web.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, "../../node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const dest = path.resolve(here, "dist/fonts");

if (!fs.existsSync(src)) {
  console.error("copy-assets: pasta de fontes do Excalidraw não encontrada em " + src);
  process.exit(1);
}
fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
const count = fs.readdirSync(dest, { recursive: true }).length;
console.log(`copy-assets: ${count} arquivos de fonte copiados para dist/fonts`);
