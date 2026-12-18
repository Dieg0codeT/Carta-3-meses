import Anthropic from "@anthropic-ai/sdk";
import { analizarPlanta, identificarPlanta, type ImagenEntrada } from "./planta";
import { buscarPorCientifico, guardarEnNotion, leerVista, listarCatalogo, vistaDeFicha, type Tarjeta, type Vista } from "./notion";
import { servirEstatico } from "./estaticos";
import { esClaveSugerida, fotoSugerida } from "./sugeridas";
import type { Cerrojo } from "./cerrojo";

export { Cerrojo } from "./cerrojo";

interface Env {
  CERROJO: DurableObjectNamespace<Cerrojo>;
  ANTHROPIC_API_KEY: string;
  NOTION_TOKEN: string;
  NOTION_DATABASE_ID: string;
  APP_PIN: string;
  REGION: string;
  NEGOCIO: string;
  WHATSAPP: string;
  LIMITE_DIARIO_CLIENTE: string;
  LIMITE_DIARIO_TOTAL: string;
}

const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
const MAX_BYTES = 5 * 1024 * 1024; // límite de Claude por imagen

const json = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra },
  });

const ipDe = (request: Request) => request.headers.get("CF-Connecting-IP") ?? "desconocida";
const cerrojoDe = (env: Env) => env.CERROJO.get(env.CERROJO.idFromName("global"));
const limiteCliente = (env: Env) => Number(env.LIMITE_DIARIO_CLIENTE) || 5;
const limiteTotal = (env: Env) => Number(env.LIMITE_DIARIO_TOTAL) || 100;

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binario);
}

// ---------- PIN del administrador ----------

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
async function autorizarAdmin(request: Request, env: Env): Promise<Response | null> {
  const ip = ipDe(request);
  const cerrojo = cerrojoDe(env);
  const bloqueado = (esperar: number) =>
    json(
      { error: `Demasiados intentos. Espera ${Math.ceil(esperar / 60)} min y vuelve a intentar.` },
      429,
      { "Retry-After": String(esperar) },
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

// ---------- Foto recibida ----------

type FotoRecibida = { foto: File; imagen: ImagenEntrada; nota?: string };

async function leerFoto(request: Request): Promise<FotoRecibida | Response> {
  const form = await request.formData().catch(() => null);
  const foto = form?.get("foto");
  const nota = form?.get("nota");
  if (!foto || typeof foto === "string") return json({ error: "Falta la foto" }, 400);
  if (!TIPOS_IMAGEN.includes(foto.type as any)) {
    return json({ error: "Formato de imagen no soportado" }, 400);
  }
  if (foto.size > MAX_BYTES) return json({ error: "La foto pesa más de 5 MB" }, 413);
  return {
    foto,
    imagen: {
      base64: base64(await foto.arrayBuffer()),
      mediaType: foto.type as ImagenEntrada["mediaType"],
    },
    nota: typeof nota === "string" ? nota.slice(0, 300) : undefined,
  };
}

/** Mensajes genéricos: los detalles técnicos se quedan en el registro del servidor. */
function respuestaDeError(err: unknown): Response {
  console.error(err);
  if (err instanceof Anthropic.RateLimitError) {
    return json({ error: "Hay muchas fotos en fila. Intenta en un minuto." }, 429);
  }
  if (err instanceof Error && err.message.startsWith("Claude no pudo")) {
    return json({ error: err.message }, 422);
  }
  return json({ error: "Algo falló de nuestro lado. Intenta de nuevo en un momento." }, 502);
}

// ---------- El proceso: identificar → buscar en el catálogo → (si es nueva) ficha completa ----------

type Resultado = { vista: Vista; yaEnCatalogo: boolean; catalogoId?: string; notionUrl?: string };

async function procesarPlanta(
  env: Env,
  recibida: FotoRecibida,
  origen: "Admin" | "Cliente",
): Promise<Resultado | "no-es-planta"> {
  const esAdmin = origen === "Admin";
  const id = await identificarPlanta(env.ANTHROPIC_API_KEY, recibida.imagen);
  if (!id.es_planta) return "no-es-planta";

  // Si la especie ya está en el catálogo, se muestra esa ficha: no se paga una nueva.
  const existente = await buscarPorCientifico(env.NOTION_TOKEN, env.NOTION_DATABASE_ID, id.nombre_cientifico);
  if (existente) {
    const { url, ...vista } = await leerVista(env.NOTION_TOKEN, existente);
    return { vista, yaEnCatalogo: true, catalogoId: vista.aprobada ? existente : undefined, notionUrl: url };
  }

  const nota = esAdmin ? recibida.nota : undefined; // la nota del cliente no se usa ni se guarda
  const ficha = await analizarPlanta(env.ANTHROPIC_API_KEY, recibida.imagen, env.REGION, nota);
  if (!ficha.es_planta) return "no-es-planta";
  const vista = vistaDeFicha(ficha, esAdmin);
  try {
    const pagina = await guardarEnNotion(env.NOTION_TOKEN, env.NOTION_DATABASE_ID, ficha, recibida.foto, {
      aprobada: esAdmin,
      origen,
      nota,
    });
    return { vista, yaEnCatalogo: false, notionUrl: pagina.url };
  } catch (err) {
    if (esAdmin) throw err;
    // El cliente recibe su ficha aunque no se haya podido guardar.
    console.error("No se pudo guardar en Notion:", err);
    return { vista, yaEnCatalogo: false };
  }
}

// ---------- Rutas ----------

async function identificarPublico(request: Request, env: Env): Promise<Response> {
  const recibida = await leerFoto(request);
  if (recibida instanceof Response) return recibida;

  const ip = ipDe(request);
  const cerrojo = cerrojoDe(env);
  const cuota = await cerrojo.reservarAnalisis(ip, limiteCliente(env), limiteTotal(env));
  if (!cuota.permitido) {
    return json(
      {
        error:
          cuota.motivo === "cliente"
            ? "Ya usaste tus análisis de hoy. Vuelve mañana 🌱"
            : "Por hoy ya no hay más análisis disponibles. Vuelve mañana 🌱",
        restantes: 0,
      },
      429,
    );
  }

  try {
    const r = await procesarPlanta(env, recibida, "Cliente");
    if (r === "no-es-planta") {
      return json({ error: "No encontré ninguna planta en la foto 🤔", restantes: cuota.restantes }, 422);
    }
    // El cliente nunca recibe ligas a tu Notion.
    return json({ vista: r.vista, yaEnCatalogo: r.yaEnCatalogo, catalogoId: r.catalogoId, restantes: cuota.restantes });
  } catch (err) {
    await cerrojo.devolverAnalisis(ip);
    return respuestaDeError(err);
  }
}

// ---------- Catálogo público (solo plantas aprobadas; no usa a Claude) ----------

// Copia en memoria por 5 minutos: aunque alguien recargue mil veces, a Notion le llega
// como mucho una consulta cada 5 minutos. (Las fotos de Notion caducan a la hora.)
const VIGENCIA_MS = 5 * 60 * 1000;
const copias = new Map<string, { hasta: number; datos: Promise<unknown> }>();

function conCopia<T>(clave: string, cargar: () => Promise<T>): Promise<T> {
  const ahora = Date.now();
  const guardada = copias.get(clave);
  if (guardada && guardada.hasta > ahora) return guardada.datos as Promise<T>;
  if (copias.size > 300) copias.clear();
  const datos = cargar();
  copias.set(clave, { hasta: ahora + VIGENCIA_MS, datos });
  datos.catch(() => copias.delete(clave)); // un error no se queda guardado
  return datos;
}

const ID_NOTION = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const CACHE_CORTO = { "Cache-Control": "public, max-age=60" };

async function catalogoPublico(env: Env): Promise<Response> {
  try {
    const plantas = await conCopia<Tarjeta[]>("catalogo", () => listarCatalogo(env.NOTION_TOKEN, env.NOTION_DATABASE_ID));
    return json({ plantas }, 200, CACHE_CORTO);
  } catch (err) {
    return respuestaDeError(err);
  }
}

async function fichaPublica(env: Env, id: string): Promise<Response> {
  if (!ID_NOTION.test(id)) return json({ error: "No encontrado" }, 404);
  try {
    const vista = await conCopia<Vista | null>(`ficha:${id.replace(/-/g, "").toLowerCase()}`, async () => {
      const { url, salud, confianza, ...v } = await leerVista(env.NOTION_TOKEN, id);
      return v.aprobada ? v : null; // las pendientes no se enseñan por esta vía
    });
    if (!vista) return json({ error: "No encontrado" }, 404);
    return json({ vista }, 200, CACHE_CORTO);
  } catch (err) {
    // Un id que no es de esta base también cae aquí: se responde igual que "no existe".
    console.error(err);
    return json({ error: "No encontrado" }, 404);
  }
}

async function plantaAdmin(request: Request, env: Env): Promise<Response> {
  const rechazo = await autorizarAdmin(request, env);
  if (rechazo) return rechazo;
  const recibida = await leerFoto(request);
  if (recibida instanceof Response) return recibida;
  try {
    const r = await procesarPlanta(env, recibida, "Admin");
    if (r === "no-es-planta") return json({ error: "No encontré ninguna planta en la foto 🤔" }, 422);
    return json(r);
  } catch (err) {
    return respuestaDeError(err);
  }
}

export default {
  async fetch(request, env): Promise<Response> {
    const ruta = new URL(request.url).pathname;

    if (ruta === "/api/identificar" && request.method === "POST") return identificarPublico(request, env);
    if (ruta === "/api/config") {
      return json({
        negocio: env.NEGOCIO || "",
        whatsapp: (env.WHATSAPP || "").replace(/\D/g, ""),
        limiteCliente: limiteCliente(env),
      });
    }
    if (ruta === "/api/catalogo" && request.method === "GET") return catalogoPublico(env);
    if (ruta.startsWith("/api/catalogo/") && request.method === "GET") {
      return fichaPublica(env, ruta.slice("/api/catalogo/".length));
    }
    if (ruta.startsWith("/api/sugerida/foto/") && request.method === "GET") {
      const clave = ruta.slice("/api/sugerida/foto/".length);
      if (!esClaveSugerida(clave)) return json({ error: "No encontrado" }, 404);
      const datos = await conCopia(`sugerida:${clave}`, () => fotoSugerida(clave));
      return json(datos, 200, { "Cache-Control": `public, max-age=${datos.foto ? 604800 : 3600}` });
    }
    if (ruta === "/api/admin/plantas" && request.method === "POST") return plantaAdmin(request, env);
    if (ruta === "/api/admin/ping") return (await autorizarAdmin(request, env)) ?? json({ ok: true });
    if (ruta.startsWith("/api/")) return json({ error: "No encontrado" }, 404);
    return servirEstatico(ruta, request.headers.get("If-None-Match"));
  },
} satisfies ExportedHandler<Env>;
