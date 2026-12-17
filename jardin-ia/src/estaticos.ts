// Sirve la app (carpeta public/) desde el propio Worker.
import { ARCHIVOS } from "./estaticos.gen";

const SIN_CACHE = new Set(["/index.html", "/sw.js"]);
const decodificados = new Map<string, Uint8Array>();

export function servirEstatico(pathname: string): Response {
  const ruta = pathname === "/" ? "/index.html" : pathname;
  const archivo = ARCHIVOS[ruta];
  if (!archivo) return new Response("No encontrado", { status: 404 });

  let cuerpo = decodificados.get(ruta);
  if (!cuerpo) {
    cuerpo = Uint8Array.from(atob(archivo.b64), (c) => c.charCodeAt(0));
    decodificados.set(ruta, cuerpo);
  }
  return new Response(cuerpo, {
    headers: {
      "Content-Type": archivo.tipo,
      "Cache-Control": SIN_CACHE.has(ruta) ? "no-cache" : "public, max-age=300",
    },
  });
}
