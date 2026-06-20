import type { AnyElement, ExcalidrawScene } from "./types";
import { liveElements } from "./sceneOps";

// Renderizador SVG próprio (sem DOM): cobre o subconjunto de elementos que o
// EscaliAI gera e o que o usuário desenha com as formas básicas. Usado pelo
// export offline (SVG direto; PNG via rasterização no server).

const FONT_STACK = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

function esc(s: unknown): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fill(el: AnyElement): string {
  const bg = String(el.backgroundColor ?? "transparent");
  return bg === "transparent" ? "none" : bg;
}

function dash(el: AnyElement): string {
  if (el.strokeStyle === "dashed") return ' stroke-dasharray="10 6"';
  if (el.strokeStyle === "dotted") return ' stroke-dasharray="2 5"';
  return "";
}

export function sceneToSvg(scene: ExcalidrawScene): string {
  const els = liveElements(scene);
  if (!els.length) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" viewBox="0 0 400 200"><rect width="400" height="200" fill="#ffffff"/><text x="200" y="100" text-anchor="middle" font-family=${JSON.stringify(FONT_STACK)} font-size="16" fill="#999">(cena vazia)</text></svg>`;
  }

  const PAD = 50;
  const minX = Math.min(...els.map((e) => e.x)) - PAD;
  const minY = Math.min(...els.map((e) => e.y)) - PAD;
  const maxX = Math.max(...els.map((e) => e.x + e.width)) + PAD;
  const maxY = Math.max(...els.map((e) => e.y + e.height)) + PAD;
  const W = Math.ceil(maxX - minX);
  const H = Math.ceil(maxY - minY);
  const tx = (x: number) => +(x - minX).toFixed(2);
  const ty = (y: number) => +(y - minY).toFixed(2);

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
  );
  parts.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);

  for (const el of els) {
    const sw = (el.strokeWidth as number) || 2;
    const stroke = String(el.strokeColor ?? "#1e1e1e");
    const opacity = ((el.opacity as number) ?? 100) / 100;
    const common = `stroke="${esc(stroke)}" stroke-width="${sw}"${dash(el)} opacity="${opacity}"`;

    switch (el.type) {
      case "frame": {
        parts.push(
          `<rect x="${tx(el.x)}" y="${ty(el.y)}" width="${el.width}" height="${el.height}" rx="8" fill="none" stroke="#a0a0a0" stroke-width="1.5" opacity="${opacity}"/>`
        );
        if (el.name) {
          parts.push(
            `<text x="${tx(el.x)}" y="${ty(el.y) - 8}" font-family=${JSON.stringify(FONT_STACK)} font-size="14" fill="#888">${esc(el.name)}</text>`
          );
        }
        break;
      }
      case "rectangle": {
        const rx = el.roundness ? 14 : 2;
        parts.push(
          `<rect x="${tx(el.x)}" y="${ty(el.y)}" width="${el.width}" height="${el.height}" rx="${rx}" fill="${esc(fill(el))}" ${common}/>`
        );
        break;
      }
      case "ellipse": {
        parts.push(
          `<ellipse cx="${tx(el.x + el.width / 2)}" cy="${ty(el.y + el.height / 2)}" rx="${el.width / 2}" ry="${el.height / 2}" fill="${esc(fill(el))}" ${common}/>`
        );
        break;
      }
      case "diamond": {
        const cx = el.x + el.width / 2;
        const cy = el.y + el.height / 2;
        const pts = [
          `${tx(cx)},${ty(el.y)}`,
          `${tx(el.x + el.width)},${ty(cy)}`,
          `${tx(cx)},${ty(el.y + el.height)}`,
          `${tx(el.x)},${ty(cy)}`,
        ].join(" ");
        parts.push(`<polygon points="${pts}" fill="${esc(fill(el))}" ${common}/>`);
        break;
      }
      case "arrow":
      case "line": {
        const points = (el.points as [number, number][]) ?? [[0, 0]];
        const abs = points.map(([px, py]) => [tx(el.x + px), ty(el.y + py)] as const);
        const d = abs.map(([px, py], i) => `${i === 0 ? "M" : "L"}${px} ${py}`).join(" ");
        parts.push(`<path d="${d}" fill="none" ${common}/>`);
        if (el.type === "arrow" && el.endArrowhead && abs.length >= 2) {
          const [x1, y1] = abs[abs.length - 2];
          const [x2, y2] = abs[abs.length - 1];
          const ang = Math.atan2(y2 - y1, x2 - x1);
          const size = 12;
          const a1x = x2 - size * Math.cos(ang - Math.PI / 7);
          const a1y = y2 - size * Math.sin(ang - Math.PI / 7);
          const a2x = x2 - size * Math.cos(ang + Math.PI / 7);
          const a2y = y2 - size * Math.sin(ang + Math.PI / 7);
          parts.push(
            `<polyline points="${a1x.toFixed(1)},${a1y.toFixed(1)} ${x2},${y2} ${a2x.toFixed(1)},${a2y.toFixed(1)}" fill="none" ${common}/>`
          );
        }
        break;
      }
      case "text": {
        const fontSize = (el.fontSize as number) ?? 20;
        const lineHeight = ((el.lineHeight as number) ?? 1.25) * fontSize;
        const lines = String(el.text ?? "").split("\n");
        const cx = tx(el.x + el.width / 2);
        // fundo branco atrás de rótulos de seta, para legibilidade
        if (el.containerId) {
          const container = els.find((c) => c.id === el.containerId);
          if (container?.type === "arrow") {
            parts.push(
              `<rect x="${tx(el.x) - 4}" y="${ty(el.y) - 2}" width="${el.width + 8}" height="${el.height + 4}" fill="#ffffff" opacity="0.9"/>`
            );
          }
        }
        lines.forEach((line, i) => {
          const baseY = ty(el.y) + fontSize * 0.85 + i * lineHeight;
          parts.push(
            `<text x="${cx}" y="${baseY.toFixed(1)}" text-anchor="middle" font-family=${JSON.stringify(FONT_STACK)} font-size="${fontSize}" fill="${esc(stroke)}" opacity="${opacity}">${esc(line)}</text>`
          );
        });
        break;
      }
      default:
        // tipos não suportados (freedraw, image...) são ignorados no export
        break;
    }
  }

  parts.push("</svg>");
  return parts.join("\n");
}
