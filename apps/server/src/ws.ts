import type { IncomingMessage, Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import type { WsEvent } from "@escaliai/shared";
import { userFromCookieHeader } from "./auth";

export interface WsHub {
  broadcast: (event: WsEvent) => void;
}

/** WebSocket em /ws — o handshake valida o mesmo cookie httpOnly da sessão. */
export function setupWs(server: Server): WsHub {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req: IncomingMessage, socket, head) => {
    try {
      const url = (req.url ?? "").split("?")[0];
      if (url !== "/ws") {
        socket.destroy();
        return;
      }
      const user = userFromCookieHeader(req.headers.cookie);
      if (!user) {
        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } catch (e) {
      // entrada de rede malformada nunca deve derrubar o servidor
      console.error("[escaliai] erro no handshake do WebSocket:", (e as Error).message);
      try {
        socket.destroy();
      } catch {
        // socket já fechado
      }
    }
  });

  return {
    broadcast(event: WsEvent) {
      const payload = JSON.stringify(event);
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) client.send(payload);
      }
    },
  };
}
