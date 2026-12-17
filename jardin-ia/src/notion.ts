import type { FichaPlanta } from "./planta";

const NOTION_API = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

type FileUploadRef = { type: "file_upload"; file_upload: { id: string } };

export class NotionError extends Error {}

async function notion(token: string, path: string, init: RequestInit = {}): Promise<any> {
  const res = await fetch(`${NOTION_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": NOTION_VERSION,
      ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...init.headers,
    },
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new NotionError(`Notion respondió ${res.status}: ${data.message ?? res.statusText}`);
  }
  return data;
}

// ---------- Lo que ve quien usa la app ----------

export type Seccion = { titulo: string; parrafos: string[]; vinetas: string[] };

/** Ficha lista para mostrar, venga de Claude (planta nueva) o de Notion (ya existía). */
export type Vista = {
  nombre_comun: string;
  nombre_cientifico: string;
  familia: string;
  tipo: string;
  luz: string;
  riego: string;
  ubicacion: string;
  dificultad: string;
  toxicidad: string;
  salud?: string;
  confianza?: string;
  descripcion: string;
  secciones: Seccion[];
  foto: string | null;
  aprobada: boolean;
};

function seccionesDe(f: FichaPlanta): Seccion[] {
  const s = (titulo: string, ...parrafos: string[]): Seccion => ({ titulo, parrafos, vinetas: [] });
  const lista: Seccion[] = [
    s(`☀️ Luz: ${f.luz}`, f.luz_detalle),
    s(`💧 Riego: ${f.riego}`, f.riego_detalle),
    s("📍 ¿Dónde y cuándo plantarla?", f.donde_plantar, `Tamaño adulto: ${f.tamano_adulto}`),
    s("🪴 Suelo", f.suelo),
    s("🌡️ Temperatura y humedad", f.temperatura, f.humedad),
    s("🧪 Fertilización", f.fertilizacion),
    s("✂️ Poda", f.poda),
    s("🌿 Propagación", f.propagacion),
    s(`🩺 Salud en la foto: ${f.salud}`, f.salud_detalle),
    s(`⚠️ Toxicidad: ${f.toxicidad}`, f.toxicidad_detalle),
  ];
  if (f.plagas_comunes.length) lista.push({ titulo: "🐛 Plagas comunes", parrafos: [], vinetas: f.plagas_comunes });
  if (f.consejos.length) lista.push({ titulo: "💡 Consejos", parrafos: [], vinetas: f.consejos });
  return lista;
}

export function vistaDeFicha(f: FichaPlanta, aprobada: boolean): Vista {
  return {
    nombre_comun: f.nombre_comun,
    nombre_cientifico: f.nombre_cientifico,
    familia: f.familia,
    tipo: f.tipo,
    luz: f.luz,
    riego: f.riego,
    ubicacion: f.ubicacion,
    dificultad: f.dificultad,
    toxicidad: f.toxicidad,
    salud: f.salud,
    confianza: f.confianza,
    descripcion: f.descripcion,
    secciones: seccionesDe(f),
    foto: null,
    aprobada,
  };
}

// ---------- Buscar en el catálogo ----------

/** "Monstera deliciosa 'Thai'" → "monstera deliciosa" */
export function binomio(nombre: string): string {
  return nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[×]/g, " ")
    .replace(/\bx\b/g, " ")
    .replace(/[^a-z\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join(" ");
}

const plano = (rt: any[] | undefined) => (rt ?? []).map((t) => t.plain_text).join("");

/** Devuelve el id de la página si la especie ya está en la base (aprobada o pendiente). */
export async function buscarPorCientifico(
  token: string,
  databaseId: string,
  nombreCientifico: string,
): Promise<string | null> {
  const buscado = binomio(nombreCientifico);
  const genero = buscado.split(" ")[0];
  if (!genero) return null;

  const datos = await notion(token, `/databases/${databaseId}/query`, {
    method: "POST",
    body: JSON.stringify({
      // Los géneros se escriben con mayúscula ("Monstera"), así se guardan en Notion.
      filter: { property: "Nombre científico", rich_text: { contains: genero[0].toUpperCase() + genero.slice(1) } },
      sorts: [{ property: "Aprobada", direction: "descending" }],
      page_size: 25,
    }),
  });
  for (const p of datos.results ?? []) {
    if (binomio(plano(p.properties["Nombre científico"]?.rich_text)) === buscado) return p.id;
  }
  return null;
}

/** Lee una página del catálogo y la convierte en Vista (incluye correcciones hechas a mano en Notion). */
export async function leerVista(token: string, pageId: string): Promise<Vista & { url: string }> {
  const [pagina, hijos] = await Promise.all([
    notion(token, `/pages/${pageId}`),
    notion(token, `/blocks/${pageId}/children?page_size=100`),
  ]);
  const pr = pagina.properties;
  const sel = (nombre: string) => pr[nombre]?.select?.name ?? "";

  let descripcion = "";
  const secciones: Seccion[] = [];
  for (const b of hijos.results ?? []) {
    if (b.type === "heading_2") {
      secciones.push({ titulo: plano(b.heading_2.rich_text), parrafos: [], vinetas: [] });
    } else if (b.type === "callout" && !descripcion && !secciones.length) {
      descripcion = plano(b.callout.rich_text);
    } else if (b.type === "paragraph" && secciones.length) {
      const t = plano(b.paragraph.rich_text);
      if (t) secciones.at(-1)!.parrafos.push(...t.split(/\n\n+/));
    } else if (b.type === "bulleted_list_item" && secciones.length) {
      secciones.at(-1)!.vinetas.push(plano(b.bulleted_list_item.rich_text));
    }
  }

  const portada = pagina.cover;
  return {
    nombre_comun: plano(pr["Nombre"]?.title),
    nombre_cientifico: plano(pr["Nombre científico"]?.rich_text),
    familia: plano(pr["Familia"]?.rich_text),
    tipo: sel("Tipo"),
    luz: sel("Luz"),
    riego: sel("Riego"),
    ubicacion: sel("Ubicación"),
    dificultad: sel("Dificultad"),
    toxicidad: sel("Toxicidad"),
    salud: sel("Salud") || undefined,
    confianza: sel("Confianza") || undefined,
    descripcion,
    // Quitamos la sección "Salud en la foto": habla de la foto de otra persona.
    secciones: secciones.filter((s) => !s.titulo.includes("Salud en la foto")),
    foto: portada?.file?.url ?? portada?.external?.url ?? null,
    aprobada: pr["Aprobada"]?.checkbox === true,
    url: pagina.url,
  };
}

// ---------- Catálogo público ----------

/** Lo mínimo para la tarjeta del catálogo. Nada de ligas a Notion, notas ni origen. */
export type Tarjeta = {
  id: string;
  nombre_comun: string;
  nombre_cientifico: string;
  tipo: string;
  luz: string;
  riego: string;
  ubicacion: string;
  dificultad: string;
  toxicidad: string;
  foto: string | null;
};

/** Todas las plantas con "Aprobada" marcada, en orden alfabético (hasta 500). */
export async function listarCatalogo(token: string, databaseId: string): Promise<Tarjeta[]> {
  const tarjetas: Tarjeta[] = [];
  let cursor: string | undefined;
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    const datos = await notion(token, `/databases/${databaseId}/query`, {
      method: "POST",
      body: JSON.stringify({
        filter: { property: "Aprobada", checkbox: { equals: true } },
        sorts: [{ property: "Nombre", direction: "ascending" }],
        page_size: 100,
        ...(cursor ? { start_cursor: cursor } : {}),
      }),
    });
    for (const p of datos.results ?? []) {
      const pr = p.properties;
      const sel = (nombre: string) => pr[nombre]?.select?.name ?? "";
      tarjetas.push({
        id: p.id,
        nombre_comun: plano(pr["Nombre"]?.title),
        nombre_cientifico: plano(pr["Nombre científico"]?.rich_text),
        tipo: sel("Tipo"),
        luz: sel("Luz"),
        riego: sel("Riego"),
        ubicacion: sel("Ubicación"),
        dificultad: sel("Dificultad"),
        toxicidad: sel("Toxicidad"),
        foto: p.cover?.file?.url ?? p.cover?.external?.url ?? null,
      });
    }
    if (!datos.has_more) break;
    cursor = datos.next_cursor;
  }
  return tarjetas;
}

// ---------- Guardar una planta nueva ----------

/** Sube la foto a Notion (File Upload API) y devuelve su id. */
async function subirFoto(token: string, foto: Blob, nombre: string): Promise<string> {
  const creado = await notion(token, "/file_uploads", {
    method: "POST",
    body: JSON.stringify({ filename: nombre, content_type: foto.type || "image/jpeg" }),
  });
  const form = new FormData();
  form.append("file", foto, nombre);
  await notion(token, `/file_uploads/${creado.id}/send`, { method: "POST", body: form });
  return creado.id;
}

// Notion limita cada fragmento de texto a 2000 caracteres.
const texto = (t: string) => [{ type: "text", text: { content: t.slice(0, 2000) } }];

const bloque = (type: string, contenido: object) => ({ object: "block", type, [type]: contenido });

function bloquesDeFicha(f: FichaPlanta, foto: FileUploadRef, nota?: string) {
  const bloques: any[] = [
    bloque("image", foto),
    bloque("callout", { icon: { type: "emoji", emoji: "🌱" }, rich_text: texto(f.descripcion) }),
  ];
  if (nota?.trim()) {
    bloques.push(bloque("callout", { icon: { type: "emoji", emoji: "📝" }, rich_text: texto(`Nota: ${nota.trim()}`) }));
  }
  for (const s of seccionesDe(f)) {
    bloques.push(bloque("heading_2", { rich_text: texto(s.titulo) }));
    if (s.parrafos.length) bloques.push(bloque("paragraph", { rich_text: texto(s.parrafos.join("\n\n")) }));
    for (const v of s.vinetas) bloques.push(bloque("bulleted_list_item", { rich_text: texto(v) }));
  }
  return bloques;
}

type Opciones = { aprobada: boolean; origen: "Admin" | "Cliente"; nota?: string };

function propiedades(f: FichaPlanta, foto: FileUploadRef, nombreArchivo: string, o: Opciones) {
  const sel = (name: string) => ({ select: { name } });
  return {
    Nombre: { title: texto(f.nombre_comun) },
    "Nombre científico": { rich_text: texto(f.nombre_cientifico) },
    "Otros nombres": { rich_text: texto(f.otros_nombres.join(", ")) },
    Familia: { rich_text: texto(f.familia) },
    Foto: { files: [{ ...foto, name: nombreArchivo }] },
    Tipo: sel(f.tipo),
    Luz: sel(f.luz),
    Riego: sel(f.riego),
    Ubicación: sel(f.ubicacion),
    Dificultad: sel(f.dificultad),
    Toxicidad: sel(f.toxicidad),
    Salud: sel(f.salud),
    Confianza: sel(f.confianza),
    Nota: { rich_text: texto(o.nota?.trim() ?? "") },
    Aprobada: { checkbox: o.aprobada },
    Origen: sel(o.origen),
  };
}

/** Crea la página de la planta en la base de datos. */
export async function guardarEnNotion(
  token: string,
  databaseId: string,
  ficha: FichaPlanta,
  foto: Blob,
  opciones: Opciones,
): Promise<{ id: string; url: string }> {
  const nombreArchivo = `${ficha.nombre_comun.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "planta"}.jpg`;

  // La misma foto se usa como portada (lo que ves en la vista Galería),
  // en la columna "Foto" y al inicio de la página.
  const crear = (portada: string, columna: string, primerBloque: string) => {
    const ref = (id: string): FileUploadRef => ({ type: "file_upload", file_upload: { id } });
    return notion(token, "/pages", {
      method: "POST",
      body: JSON.stringify({
        parent: { database_id: databaseId },
        icon: { type: "emoji", emoji: "🌿" },
        cover: ref(portada),
        properties: propiedades(ficha, ref(columna), nombreArchivo, opciones),
        children: bloquesDeFicha(ficha, ref(primerBloque), opciones.nota),
      }),
    });
  };

  const id = await subirFoto(token, foto, nombreArchivo);
  let pagina;
  try {
    pagina = await crear(id, id, id);
  } catch (err) {
    // Si Notion no deja reutilizar una subida en varios lugares, sube copias.
    if (!(err instanceof NotionError) || !/file.?upload/i.test(err.message)) throw err;
    const [id2, id3] = await Promise.all([
      subirFoto(token, foto, nombreArchivo),
      subirFoto(token, foto, nombreArchivo),
    ]);
    pagina = await crear(id, id2, id3);
  }
  return { id: pagina.id, url: pagina.url };
}
