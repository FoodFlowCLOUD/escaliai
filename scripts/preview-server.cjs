// Sobe o server numa instância ISOLADA (porta 4897, dados em data-preview/)
// para inspeção visual/manual sem tocar no banco real em data/.
process.env.PORT = "4897";
process.env.ESCALIAI_DATA_DIR = require("path").join(__dirname, "..", "data-preview");
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "preview-secret";
process.env.MCP_INTERNAL_TOKEN = process.env.MCP_INTERNAL_TOKEN || "preview-token-0123456789abcdef0123456789abcdef";
process.env.ALLOW_LAN = "false";
require("../apps/server/dist/index.js");
