// Foto de referencia para las plantas que sugiere la pestaña "Temporada".
// La busca en Wikipedia (español y, si no hay, inglés) y devuelve la liga de la imagen
// en Wikimedia Commons, con su página de créditos. Solo acepta las claves de esta lista,
// para que nadie pueda usar el servidor como buscador libre.
// Las claves son las mismas que arma public/sugeridas.js con claveDe(nombre).

const TITULOS: Record<string, string[]> = {
  pensamiento: ["es:Viola × wittrockiana", "en:Pansy"],
  alheli: ["es:Matthiola incana", "en:Matthiola incana"],
  calendula: ["es:Calendula officinalis", "en:Calendula officinalis"],
  cilantro: ["es:Coriandrum sativum", "en:Coriander"],
  rosal: ["en:Garden roses", "es:Rosa (planta)", "en:Rose"],
  limonero: ["es:Citrus × limon", "en:Lemon"],
  lavanda: ["es:Lavandula angustifolia", "en:Lavandula angustifolia"],
  albahaca: ["es:Ocimum basilicum", "en:Basil"],
  petunia: ["es:Petunia", "en:Petunia"],
  jitomate: ["es:Solanum lycopersicum", "en:Tomato"],
  echeveria: ["es:Echeveria elegans", "en:Echeveria elegans", "en:Echeveria"],
  bugambilia: ["es:Bougainvillea spectabilis", "en:Bougainvillea spectabilis", "en:Bougainvillea"],
  nopal: ["es:Opuntia ficus-indica", "en:Opuntia ficus-indica"],
  vinca: ["es:Catharanthus roseus", "en:Catharanthus roseus"],
  dalia: ["es:Dahlia pinnata", "en:Dahlia pinnata", "en:Dahlia"],
  girasol: ["es:Helianthus annuus", "en:Common sunflower"],
  calabaza: ["es:Cucurbita pepo", "en:Cucurbita pepo"],
  "pasto-san-agustin": ["es:Stenotaphrum secundatum", "en:Stenotaphrum secundatum"],
  frijol: ["es:Phaseolus vulgaris", "en:Phaseolus vulgaris"],
  helecho: ["es:Nephrolepis exaltata", "en:Nephrolepis exaltata"],
  jacaranda: ["es:Jacaranda mimosifolia", "en:Jacaranda mimosifolia"],
  cempasuchil: ["es:Tagetes erecta", "en:Tagetes erecta"],
  geranio: ["es:Pelargonium × hortorum", "en:Pelargonium × hortorum", "en:Pelargonium"],
  hortensia: ["es:Hydrangea macrophylla", "en:Hydrangea macrophylla"],
  begonia: ["es:Begonia semperflorens", "en:Begonia semperflorens", "en:Begonia"],
  malamadre: ["es:Chlorophytum comosum", "en:Chlorophytum comosum"],
  terciopelo: ["es:Celosia argentea", "en:Celosia argentea"],
  guayabo: ["es:Psidium guajava", "en:Psidium guajava"],
  romero: ["es:Salvia rosmarinus", "en:Rosemary"],
  lechuga: ["es:Lactuca sativa", "en:Lettuce"],
  ajo: ["es:Allium sativum", "en:Garlic"],
  cebolla: ["es:Allium cepa", "en:Onion"],
  rabano: ["es:Raphanus sativus", "en:Radish"],
  nochebuena: ["es:Euphorbia pulcherrima", "en:Poinsettia"],
};

export type FotoSugerida = { foto: string | null; creditos: string | null };

export const esClaveSugerida = (clave: string) => Object.hasOwn(TITULOS, clave);

const SOLO_IMAGENES = /\.(jpe?g|png|webp)$/i;
const DE_WIKIMEDIA = /^https:\/\/upload\.wikimedia\.org\//;

async function buscarEn(idioma: string, titulo: string): Promise<FotoSugerida | null> {
  const url = new URL(`https://${idioma}.wikipedia.org/w/api.php`);
  url.search = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", redirects: "1",
    prop: "pageimages", piprop: "thumbnail|name", pithumbsize: "900", titles: titulo,
  }).toString();
  const r = await fetch(url, { headers: { "User-Agent": "JardinIA/1.0 (app de cuidado de plantas)", Accept: "application/json" } });
  if (!r.ok) return null;
  const datos = (await r.json()) as { query?: { pages?: { thumbnail?: { source?: string }; pageimage?: string }[] } };
  const pagina = datos.query?.pages?.[0];
  const foto = pagina?.thumbnail?.source;
  const archivo = pagina?.pageimage;
  if (!foto || !archivo || !DE_WIKIMEDIA.test(foto) || !SOLO_IMAGENES.test(archivo)) return null;
  return { foto, creditos: `https://${idioma}.wikipedia.org/wiki/File:${encodeURIComponent(archivo)}` };
}

export async function fotoSugerida(clave: string): Promise<FotoSugerida> {
  for (const candidato of TITULOS[clave] ?? []) {
    const [idioma, titulo] = [candidato.slice(0, 2), candidato.slice(3)];
    try {
      const hallada = await buscarEn(idioma, titulo);
      if (hallada) return hallada;
    } catch {
      /* probamos el siguiente */
    }
  }
  return { foto: null, creditos: null };
}
