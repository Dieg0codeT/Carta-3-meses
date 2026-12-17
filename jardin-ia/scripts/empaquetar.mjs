// Empaqueta los archivos de public/ dentro del Worker (src/estaticos.gen.ts).
// Wrangler lo corre solo antes de cada deploy (ver "build" en wrangler.jsonc).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

const archivos = {};
for (const nombre of readdirSync("public")) {
  const ext = nombre.slice(nombre.lastIndexOf("."));
  if (!TIPOS[ext]) continue;
  const datos = readFileSync(`public/${nombre}`);
  const etag = `"${createHash("sha256").update(datos).digest("hex").slice(0, 16)}"`;
  archivos["/" + nombre] = { tipo: TIPOS[ext], etag, b64: datos.toString("base64") };
}

const SALIDA = "src/estaticos.gen.ts";
const contenido =
  "// Generado por scripts/empaquetar.mjs — no editar a mano.\n" +
  `export const ARCHIVOS: Record<string, { tipo: string; etag: string; b64: string }> = ${JSON.stringify(archivos, null, 1)};\n`;
// Solo se reescribe si cambió algo (evita recompilaciones en bucle con wrangler dev).
if (!existsSync(SALIDA) || readFileSync(SALIDA, "utf8") !== contenido) writeFileSync(SALIDA, contenido);
console.log(`Empaquetados ${Object.keys(archivos).length} archivos de public/`);
