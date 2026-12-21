#!/usr/bin/env node
// Instala a extensão Josué AE Bridge no After Effects e registra o MCP no Claude Code e no Codex.
// Uso: node install.mjs [--claude] [--codex] [--so-extensao]   (sem opção: registra nos dois, se existirem)
import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(ROOT, "server");
const ENTRY = path.join(SERVER, "dist", "index.js");
const NAME = "josue-after-effects";
const win = process.platform === "win32";
const args = process.argv.slice(2);
const known = ["--claude", "--codex", "--so-extensao"];
const bad = args.find((a) => !known.includes(a));
if (bad) { console.error(`Opção desconhecida: ${bad}. Use: ${known.join(" ")}`); process.exit(1); }
if (!win && process.platform !== "darwin") { console.error("O After Effects só roda em macOS e Windows."); process.exit(1); }
if (Number(process.versions.node.split(".")[0]) < 22) { console.error("Precisa do Node.js 22 ou mais novo: https://nodejs.org"); process.exit(1); }
const all = args.length === 0;

// 1. Dependências do servidor
console.log("1/3 Instalando dependências…");
// shell no Windows: npm é um .cmd
execFileSync("npm", ["ci", "--omit=dev", "--no-audit", "--no-fund"], { cwd: SERVER, stdio: "inherit", shell: win });

// 2. Extensão do After
console.log("2/3 Instalando a extensão no After…");
const extensions = win
  ? path.join(process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "Adobe", "CEP", "extensions")
  : path.join(os.homedir(), "Library", "Application Support", "Adobe", "CEP", "extensions");
const dest = path.join(extensions, "com.josue.aebridge");
const staging = dest + ".new";
fs.rmSync(staging, { recursive: true, force: true });
fs.mkdirSync(extensions, { recursive: true });
fs.cpSync(path.join(ROOT, "panel"), staging, { recursive: true });
// Junta os #include num arquivo só, para o $.evalFile
const jsx = (f) => fs.readFileSync(path.join(SERVER, "jsx", f), "utf8");
const bundle = jsx("bridge.jsx").replace(/^[ \t]*#include[ \t]+"([^"]+)"[ \t]*\r?$/gm,
  (_, f) => `\n// ---- bundled: ${f} ----\n${jsx(f).replace(/^\uFEFF/, "").trimStart()}\n`);
if (/^\s*#include\s/m.test(bundle)) throw new Error("sobrou #include em bridge.jsx");
fs.mkdirSync(path.join(staging, "jsx"), { recursive: true });
fs.writeFileSync(path.join(staging, "jsx", "bridge.jsx"), bundle);
fs.rmSync(dest, { recursive: true, force: true });
fs.renameSync(staging, dest);
// A extensão não é assinada: o CEP só a carrega com PlayerDebugMode ligado
for (const v of [11, 12, 13]) {
  if (win) execFileSync("reg", ["add", `HKCU\\Software\\Adobe\\CSXS.${v}`, "/v", "PlayerDebugMode", "/t", "REG_SZ", "/d", "1", "/f"], { stdio: "ignore" });
  else execFileSync("defaults", ["write", `com.adobe.CSXS.${v}`, "PlayerDebugMode", "1"]);
}
console.log("    " + dest);

// 3. Clientes
console.log("3/3 Registrando o MCP…");
if (all || args.includes("--codex")) registerCodex(args.includes("--codex"));
if (all || args.includes("--claude")) registerClaude();
console.log("\nPronto. Feche e abra o After Effects, e reinicie o Claude/Codex.");

function registerCodex(asked) {
  // O app, a extensão de IDE e o CLI do Codex leem este mesmo arquivo
  const dir = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  if (!asked && !fs.existsSync(dir)) return console.log("    Codex: não encontrado, pulei (force com --codex)");
  const file = path.join(dir, "config.toml");
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  if (new RegExp(`^\\s*\\[\\s*mcp_servers\\s*\\.\\s*"?${NAME}"?\\s*\\]`, "m").test(current))
    return console.log(`    Codex: já registrado em ${file} (se mudou a pasta de lugar, corrija o caminho lá)`);
  fs.mkdirSync(dir, { recursive: true });
  if (current) fs.copyFileSync(file, file + ".antes-josue-ae");
  const block = [`[mcp_servers.${NAME}]`, `command = ${JSON.stringify(process.execPath)}`, `args = [${JSON.stringify(ENTRY)}]`,
    "startup_timeout_sec = 30", "tool_timeout_sec = 660", ""].join("\n");
  fs.appendFileSync(file, (current ? (current.endsWith("\n") ? "\n" : "\n\n") : "") + block);
  console.log(`    Codex: registrado em ${file}`);
}

function registerClaude() {
  const r = spawnSync("claude", ["mcp", "add", "--scope", "user", NAME, "--", process.execPath, ENTRY].map((a) => win ? `"${a}"` : a),
    { encoding: "utf8", shell: win });
  if (r.status === 0) return console.log("    Claude Code: registrado");
  if (/already exists/i.test(`${r.stdout}${r.stderr}`)) return console.log("    Claude Code: já registrado");
  console.log(`    Claude Code: não registrei sozinho. Se você usa, rode:\n      claude mcp add --scope user ${NAME} -- "${process.execPath}" "${ENTRY}"`);
}
