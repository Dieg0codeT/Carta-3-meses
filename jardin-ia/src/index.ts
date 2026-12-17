import Anthropic from "@anthropic-ai/sdk";
import { analizarPlanta, type ImagenEntrada } from "./planta";
import { guardarEnNotion } from "./notion";
import { servirEstatico } from "./estaticos";
import type { Cerrojo } from "./cerrojo";

export { Cerrojo } from "./cerrojo";

interface Env {
  CERROJO: DurableObjectNamespace<Cerrojo>;
  ANTHROPIC_API_KEY: string;
  NOTION_TOKEN: string;
  NOTION_DATABASE_ID: string;
  APP_PIN: string;
  REGION: string;
}

const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const MAX_BYTES = 5 * 1024 * 1024; // límite de Claude por imagen

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binario);
}

// Comparación en tiempo constante para que el PIN no se pueda adivinar midiendo tiempos.
async function pinValido(recibido: string | null, esperado: string): Promise<boolean> {
  if (!recibido || !esperado) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(recibido)),
    crypto.subtle.digest("SHA-256", enc.encode(esperado)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/**
 * Revisa el PIN pasando por el cerrojo de intentos.
 * Devuelve null si está bien, o la respuesta de error que hay que mandar.
 */
async function autorizar(request: Request, env: Env): Promise<Response | null> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "desconocida";
  const cerrojo = env.CERROJO.get(env.CERROJO.idFromName("global"));

  const bloqueado = (esperar: number) =>
    new Response(
      JSON.stringify({
        error: `Demasiados intentos. Espera ${Math.ceil(esperar / 60)} min y vuelve a intentar.`,
      }),
      {
        status: 429,
        headers: { "Content-Type": "application/json; charset=utf-8", "Retry-After": String(esperar) },
      },
    );

  // Primero el cerrojo: si está bloqueado, ni siquiera se compara el PIN.
  const antes = await cerrojo.consultar(ip);
  if (!antes.permitido) return bloqueado(antes.esperarSegundos);

  if (await pinValido(request.headers.get("X-App-Pin"), env.APP_PIN)) {
    await cerrojo.registrarExito(ip);
    return null;
  }
  const despues = await cerrojo.registrarFallo(ip);
  if (!despues.permitido) return bloqueado(despues.esperarSegundos);
  return json({ error: "PIN incorrecto" }, 401);
}

async function manejarPlanta(request: Request, env: Env): Promise<Response> {
  const rechazo = await autorizar(request, env);
  if (rechazo) return rechazo;

  const form = await request.formData().catch(() => null);
  const foto = form?.get("foto");
  const nota = (form?.get("nota") as string | null) ?? undefined;
  if (!foto || typeof foto === "string") return json({ error: "Falta la foto" }, 400);
  if (!TIPOS_IMAGEN.includes(foto.type as any)) {
    return json({ error: `Formato no soportado: ${foto.type || "desconocido"}` }, 400);
  }
  if (foto.size > MAX_BYTES) return json({ error: "La foto pesa más de 5 MB" }, 413);

  const imagen: ImagenEntrada = {
    base64: base64(await foto.arrayBuffer()),
    mediaType: foto.type as ImagenEntrada["mediaType"],
  };

  try {
    const ficha = await analizarPlanta(env.ANTHROPIC_API_KEY, imagen, env.REGION, nota);
    if (!ficha.es_planta) {
      return json({ error: "No encontré ninguna planta en la foto 🤔" }, 422);
    }
    const url = await guardarEnNotion(env.NOTION_TOKEN, env.NOTION_DATABASE_ID, ficha, foto, nota);
    return json({ ficha, notionUrl: url });
  } catch (err) {
    console.error(err);
    if (err instanceof Anthropic.AuthenticationError) {
      return json({ error: "La clave de Anthropic no es válida" }, 500);
    }
    if (err instanceof Anthropic.RateLimitError) {
      return json({ error: "Demasiadas fotos seguidas, espera un momento" }, 429);
    }
    if (err instanceof Anthropic.APIError) {
      return json({ error: `Error de Claude (${err.status ?? "red"}). Intenta de nuevo.` }, 502);
    }
    return json({ error: err instanceof Error ? err.message : "Error inesperado" }, 500);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/plantas" && request.method === "POST") {
      return manejarPlanta(request, env);
    }
    if (url.pathname === "/api/ping") {
      return (await autorizar(request, env)) ?? json({ ok: true });
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "No encontrado" }, 404);
    return servirEstatico(url.pathname);
  },
} satisfies ExportedHandler<Env>;
