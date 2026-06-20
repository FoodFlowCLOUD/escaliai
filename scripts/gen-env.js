// Gera o .env na raiz com segredos aleatórios (executado pelo firstrun.bat).
// Nunca commitar o .env.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  console.log(".env ja existe - mantendo o atual.");
  process.exit(0);
}

const lines = [
  "PORT=4818",
  `SESSION_SECRET=${crypto.randomBytes(32).toString("hex")}`,
  `MCP_INTERNAL_TOKEN=${crypto.randomBytes(48).toString("hex")}`,
  "ALLOW_LAN=false",
  "",
];
fs.writeFileSync(envPath, lines.join("\n"), "utf8");
console.log(".env gerado em " + envPath);
