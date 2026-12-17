#!/usr/bin/env node
// Crea la base de datos "Mis plantas" en Notion con todas las columnas que usa la app.
//
// Uso:
//   NOTION_TOKEN=ntn_... node scripts/crear-base-notion.mjs <link-o-id-de-la-página>
//
// La página debe estar conectada a tu integración (en Notion: ••• → Conexiones).

const token = process.env.NOTION_TOKEN;
const destino = process.argv[2];

if (!token || !destino) {
  console.error("Uso: NOTION_TOKEN=ntn_... node scripts/crear-base-notion.mjs <link-de-la-página>");
  process.exit(1);
}

// Acepta el link completo o solo el id de 32 caracteres.
const match = destino.replace(/-/g, "").match(/[0-9a-f]{32}/i);
if (!match) {
  console.error("No encontré un id de página válido en:", destino);
  process.exit(1);
}
const pageId = match[0];

const opciones = (nombres, color = "default") =>
  ({ select: { options: nombres.map((name) => ({ name, color })) } });

const colores = (pares) =>
  ({ select: { options: Object.entries(pares).map(([name, color]) => ({ name, color })) } });

const properties = {
  Nombre: { title: {} },
  Foto: { files: {} },
  "Nombre científico": { rich_text: {} },
  "Otros nombres": { rich_text: {} },
  Familia: { rich_text: {} },
  Tipo: opciones([
    "Árbol", "Arbusto", "Suculenta o cactus", "Flor de temporada", "Herbácea perenne",
    "Trepadora", "Hortaliza", "Aromática o medicinal", "Helecho", "Palmera",
    "Pasto o cubresuelos", "Acuática", "Otra",
  ], "green"),
  Luz: colores({ "Pleno sol": "yellow", Semisombra: "orange", Sombra: "gray" }),
  Riego: colores({ Abundante: "blue", Moderado: "purple", Escaso: "brown" }),
  Ubicación: colores({ Interior: "pink", Exterior: "green", "Interior o exterior": "default" }),
  Dificultad: colores({ Fácil: "green", Media: "yellow", Difícil: "red" }),
  Toxicidad: colores({
    "No tóxica": "green",
    "Tóxica para mascotas": "orange",
    "Tóxica para personas y mascotas": "red",
    Desconocida: "gray",
  }),
  Salud: colores({
    Sana: "green",
    "Problemas leves": "yellow",
    "Problemas graves": "red",
    "No se puede evaluar": "gray",
  }),
  Confianza: colores({ Alta: "green", Media: "yellow", Baja: "red" }),
  Nota: { rich_text: {} },
  // Las fichas que crean los clientes entran sin aprobar; las marcas tú al revisarlas.
  Aprobada: { checkbox: {} },
  Origen: colores({ Admin: "blue", Cliente: "pink" }),
  Fecha: { created_time: {} },
};

const res = await fetch("https://api.notion.com/v1/databases", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Notion-Version": "2022-06-28",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    parent: { type: "page_id", page_id: pageId },
    icon: { type: "emoji", emoji: "🌿" },
    title: [{ type: "text", text: { content: "Mis plantas" } }],
    properties,
  }),
});

const data = await res.json();
if (!res.ok) {
  console.error(`Notion respondió ${res.status}: ${data.message}`);
  if (res.status === 404) {
    console.error("¿Conectaste la página a tu integración? En Notion: ••• → Conexiones → tu integración.");
  }
  process.exit(1);
}

console.log("✅ Base de datos creada:", data.url);
console.log("\nGuarda este id como secreto del Worker:");
console.log(`  NOTION_DATABASE_ID=${data.id}`);
console.log("\nÚltimo paso en Notion: agrega una vista Galería y en");
console.log("  Diseño → Vista previa de la tarjeta → Portada de la página");
