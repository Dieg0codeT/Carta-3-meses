// Empaqueta los archivos de public/ dentro del Worker (src/estaticos.gen.ts).
// Wrangler lo corre solo antes de cada deploy (ver "build" en wrangler.jsonc).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const archivos = {};
for (const nombre of readdirSync("public")) {
  const ext = nombre.slice(nombre.lastIndexOf("."));
  if (!TIPOS[ext]) continue;
  archivos["/" + nombre] = { tipo: TIPOS[ext], b64: readFileSync(`public/${nombre}`).toString("base64") };
}

writeFileSync(
  "src/estaticos.gen.ts",
  "// Generado por scripts/empaquetar.mjs — no editar a mano.\n" +
    `export const ARCHIVOS: Record<string, { tipo: string; b64: string }> = ${JSON.stringify(archivos, null, 1)};\n`,
);
console.log(`Empaquetados ${Object.keys(archivos).length} archivos de public/`);
