import type { FichaPlanta } from "./planta";

const NOTION_API = "https://api.notion.com/v1";
const NOTION_VERSION = "2022-06-28";

type FileUploadRef = { type: "file_upload"; file_upload: { id: string } };

class NotionError extends Error {}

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

const titulo = (t: string) => ({
  object: "block",
  type: "heading_2",
  heading_2: { rich_text: texto(t) },
});
const parrafo = (t: string) => ({
  object: "block",
  type: "paragraph",
  paragraph: { rich_text: texto(t) },
});
const vineta = (t: string) => ({
  object: "block",
  type: "bulleted_list_item",
  bulleted_list_item: { rich_text: texto(t) },
});
const callout = (emoji: string, t: string) => ({
  object: "block",
  type: "callout",
  callout: { icon: { type: "emoji", emoji }, rich_text: texto(t) },
});

function seccion(emoji: string, nombre: string, contenido: string) {
  return [titulo(`${emoji} ${nombre}`), parrafo(contenido)];
}

function bloquesDeFicha(f: FichaPlanta, foto: FileUploadRef, nota?: string) {
  const bloques: any[] = [
    { object: "block", type: "image", image: foto },
    callout("🌱", f.descripcion),
  ];
  if (nota?.trim()) bloques.push(callout("📝", `Tu nota: ${nota.trim()}`));
  bloques.push(
    ...seccion("☀️", `Luz: ${f.luz}`, f.luz_detalle),
    ...seccion("💧", `Riego: ${f.riego}`, f.riego_detalle),
    ...seccion("📍", "¿Dónde y cuándo plantarla?", `${f.donde_plantar}\n\nTamaño adulto: ${f.tamano_adulto}`),
    ...seccion("🪴", "Suelo", f.suelo),
    ...seccion("🌡️", "Temperatura y humedad", `${f.temperatura}\n\n${f.humedad}`),
    ...seccion("🧪", "Fertilización", f.fertilizacion),
    ...seccion("✂️", "Poda", f.poda),
    ...seccion("🌿", "Propagación", f.propagacion),
    ...seccion("🩺", `Salud en la foto: ${f.salud}`, f.salud_detalle),
    ...seccion("⚠️", `Toxicidad: ${f.toxicidad}`, f.toxicidad_detalle),
  );
  if (f.plagas_comunes.length) {
    bloques.push(titulo("🐛 Plagas comunes"), ...f.plagas_comunes.map(vineta));
  }
  if (f.consejos.length) {
    bloques.push(titulo("💡 Consejos"), ...f.consejos.map(vineta));
  }
  return bloques;
}

function propiedades(f: FichaPlanta, foto: FileUploadRef, nombreArchivo: string, nota?: string) {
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
    Nota: { rich_text: texto(nota?.trim() ?? "") },
  };
}

/** Crea la página de la planta en la base de datos y devuelve su URL. */
export async function guardarEnNotion(
  token: string,
  databaseId: string,
  ficha: FichaPlanta,
  foto: Blob,
  nota?: string,
): Promise<string> {
  const nombreArchivo = `${ficha.nombre_comun.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "planta"}.jpg`;

  // La misma foto se usa como portada (lo que ves en la vista Galería),
  // en la columna "Foto" y al inicio de la página.
  const crear = (portada: string, columna: string, bloque: string) => {
    const ref = (id: string): FileUploadRef => ({ type: "file_upload", file_upload: { id } });
    return notion(token, "/pages", {
      method: "POST",
      body: JSON.stringify({
        parent: { database_id: databaseId },
        icon: { type: "emoji", emoji: "🌿" },
        cover: ref(portada),
        properties: propiedades(ficha, ref(columna), nombreArchivo, nota),
        children: bloquesDeFicha(ficha, ref(bloque), nota),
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
  return pagina.url;
}
