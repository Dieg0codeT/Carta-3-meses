// Sirve la app (carpeta public/) desde el propio Worker.
import { ARCHIVOS } from "./estaticos.gen";

const SIN_CACHE = new Set(["/index.html", "/admin.html", "/sw.js"]);
const RUTAS: Record<string, string> = { "/": "/index.html", "/admin": "/admin.html" };

// Cabeceras de seguridad: solo se ejecuta código propio, nadie puede meter la app
// en un iframe y no se manda la dirección de la página a otros sitios.
const SEGURIDAD = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "img-src 'self' data: blob: https:",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "geolocation=(), microphone=(), payment=()",
  "Strict-Transport-Security": "max-age=31536000",
};
const decodificados = new Map<string, Uint8Array>();

export function servirEstatico(pathname: string): Response {
  const ruta = RUTAS[pathname] ?? pathname;
  const archivo = ARCHIVOS[ruta];
  if (!archivo) return new Response("No encontrado", { status: 404, headers: SEGURIDAD });

  let cuerpo = decodificados.get(ruta);
  if (!cuerpo) {
    cuerpo = Uint8Array.from(atob(archivo.b64), (c) => c.charCodeAt(0));
    decodificados.set(ruta, cuerpo);
  }
  return new Response(cuerpo, {
    headers: {
      ...SEGURIDAD,
      "Content-Type": archivo.tipo,
      "Cache-Control": SIN_CACHE.has(ruta) ? "no-cache" : "public, max-age=300",
    },
  });
}
