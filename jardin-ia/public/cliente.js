// App pública para clientes: menú con Identificar, Catálogo, Mis plantas y Temporada.
// Todo el texto se inserta con textContent (nunca innerHTML).
import { TEMPORADAS } from "/temporadas.js";
import { vistaSugerida, claveDe, hayFicha } from "/sugeridas.js";

const $ = (sel) => document.querySelector(sel);
const CLAVES = { casa: "plantas.casa", mis: "plantas.mis", cupo: "plantas.cupo", viejas: "plantas.consultas" };
const MAX_LADO = 1568;
const MAX_MIS = 24;
const DIA = 24 * 60 * 60 * 1000;

let config = { negocio: "", whatsapp: "", limiteCliente: 5 };
let casa = leer(CLAVES.casa, {});
let mis = leer(CLAVES.mis, null) ?? migrarConsultas();
let catalogo = null;
let cargaCatalogo = null;
let filtro = "todas";
let analizando = false;
let navegoDentro = false;
let pantallaActual = null;
const fichasCatalogo = new Map();
const fotosSesion = new Map();
const fotosSugeridas = new Map();
const posiciones = {};

// ---------- Utilidades ----------

function leer(clave, porDefecto) {
  try { return JSON.parse(localStorage.getItem(clave)) ?? porDefecto; } catch { return porDefecto; }
}
function guardar(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); return true; } catch { return false; }
}
function guardarMis() {
  mis = mis.slice(0, MAX_MIS);
  while (!guardar(CLAVES.mis, mis) && mis.length > 1) mis = mis.slice(0, -1);
}
function migrarConsultas() {
  const viejas = leer(CLAVES.viejas, []);
  const nuevas = viejas.filter((c) => c?.vista).map((c) => ({
    id: c.id, catalogoId: null, vista: { ...c.vista, foto: null }, miniatura: c.miniatura, guardada: c.fecha, regada: c.fecha,
  }));
  localStorage.removeItem(CLAVES.viejas);
  guardar(CLAVES.mis, nuevas);
  return nuevas;
}
const normal = (t) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const hoy = () => new Date().toLocaleDateString("en-CA");
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Crea un elemento. attrs: class, texto, on<evento>, y atributos normales. */
function el(etiqueta, attrs = {}, ...hijos) {
  const n = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "texto") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : String(v));
  }
  for (const h of hijos.flat()) if (h != null && h !== false) n.append(h);
  return n;
}

let temporizadorAviso;
function aviso(texto) {
  const a = $("#aviso");
  a.textContent = texto;
  a.hidden = false;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => (a.hidden = true), 2800);
}

// ---------- Íconos e ilustraciones ----------

const NS = "http://www.w3.org/2000/svg";
const ICONOS = {
  atras: [["path", { d: "M15 6l-6 6 6 6" }]],
  adelante: [["path", { d: "M9 6l6 6-6 6" }]],
  corazon: [["path", { d: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" }]],
  compartir: [["path", { d: "M12 3v12M7 8l5-5 5 5M5 14v6h14v-6" }]],
  chat: [["path", { d: "M4 20l1.4-4A8 8 0 1 1 8 18.6z" }]],
  gota: [["path", { d: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" }]],
  abajo: [["path", { d: "M6 9l6 6 6-6" }]],
  derecha: [["path", { d: "M9 6l6 6-6 6" }]],
  copo: [["path", { d: "M12 2v20M4 6l16 12M20 6L4 18" }]],
  viento: [["path", { d: "M3 8h12a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8" }]],
  tijeras: [["circle", { cx: 6, cy: 6, r: 3 }], ["circle", { cx: 6, cy: 18, r: 3 }], ["path", { d: "M8.5 7.5L20 18M8.5 16.5L20 6" }]],
  abono: [["path", { d: "M6 9h12l-1 12H7z" }], ["path", { d: "M9 9V6a3 3 0 0 1 6 0v3" }]],
  maceta: [["path", { d: "M5 10h14l-2 10H7z" }], ["path", { d: "M4 7h16v3H4z" }]],
  sol: [["circle", { cx: 12, cy: 12, r: 4 }], ["path", { d: "M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" }]],
  hoja: [["path", { d: "M5 19C5 10 11 4 20 4c0 9-6 15-15 15z" }], ["path", { d: "M5 19l8-8" }]],
  bicho: [["ellipse", { cx: 12, cy: 14, rx: 5, ry: 6 }], ["path", { d: "M12 8V5M9 4l1.5 2M15 4l-1.5 2M7 12H4M20 12h-3M7 17H4M20 17h-3" }]],
  alerta: [["path", { d: "M12 3l10 18H2z" }], ["path", { d: "M12 10v5M12 18v.01" }]],
};
function icono(nombre, tam = 20) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", tam);
  svg.setAttribute("height", tam);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const [tag, attrs] of ICONOS[nombre] ?? []) {
    const parte = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) parte.setAttribute(k, v);
    svg.append(parte);
  }
  return svg;
}

const PALETA = [
  ["#E6EFE3", "#4F7A55"], ["#E3ECDF", "#2F6B45"], ["#EAF0EE", "#6E9A8C"], ["#E2EEE6", "#3E7D5A"],
  ["#F6E3DC", "#B23A2A"], ["#E9EEE2", "#5E7F4E"], ["#F4E1EA", "#A3346E"], ["#F3ECD8", "#8C7A2B"],
];
function colores(nombre) {
  let h = 0;
  for (const c of normal(nombre)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETA[h % PALETA.length];
}
/** Dibujo de una planta en maceta (cuando no hay foto). */
function ilustracion(nombre, tam) {
  const [, hoja] = colores(nombre);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "ilus");
  svg.setAttribute("width", tam);
  svg.setAttribute("height", tam);
  svg.setAttribute("viewBox", "0 0 64 64");
  svg.setAttribute("aria-hidden", "true");
  const partes = [
    ["path", { d: "M32 46V24", stroke: hoja, "stroke-width": 2.5, "stroke-linecap": "round", fill: "none" }],
    ["ellipse", { cx: 22, cy: 24, rx: 11, ry: 7, transform: "rotate(-30 22 24)", fill: hoja }],
    ["ellipse", { cx: 42, cy: 20, rx: 12, ry: 7.5, transform: "rotate(25 42 20)", fill: hoja, opacity: 0.75 }],
    ["ellipse", { cx: 31, cy: 13, rx: 6, ry: 9, fill: hoja, opacity: 0.9 }],
    ["path", { d: "M20 46h24l-3 12H23z", fill: "#B0522E" }],
  ];
  for (const [tag, attrs] of partes) {
    const p = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    svg.append(p);
  }
  return svg;
}
/** Llena una caja con la foto (o el dibujo si no hay foto o no carga). */
function llenarImagen(caja, fuentes, nombre, tamIlus) {
  caja.style.background = colores(nombre)[0];
  const lista = fuentes.filter(Boolean);
  const siguiente = () => {
    const src = lista.shift();
    if (!src) return caja.replaceChildren(ilustracion(nombre, tamIlus));
    const img = el("img", { src, alt: "", decoding: "async", loading: "lazy" });
    img.addEventListener("error", siguiente, { once: true });
    caja.replaceChildren(img);
  };
  siguiente();
}

// ---------- ¿Es para tu casa? ----------

const PREGUNTAS = [
  { clave: "lugar", texto: "¿Dónde la pondrías?", opciones: [["interior", "Adentro"], ["exterior", "Afuera"]] },
  { clave: "luz", texto: "¿Cuánta luz hay ahí?", opciones: [["sol", "Sol directo"], ["brillante", "Luz sin sol directo"], ["poca", "Poca luz"]] },
  { clave: "mascotas", texto: "¿Hay mascotas o niños pequeños?", opciones: [["si", "Sí"], ["no", "No"]] },
];
const casaCompleta = () => Boolean(casa.lugar && casa.luz && casa.mascotas);
function resumenCasa() {
  const lugar = casa.lugar === "interior" ? "Interior" : "Exterior";
  const luz = { sol: "Sol directo", brillante: "Luz media", poca: "Poca luz" }[casa.luz];
  return `${lugar} · ${luz} · ${casa.mascotas === "si" ? "Con mascotas" : "Sin mascotas"}`;
}

const VEREDICTOS = [
  ["Va muy bien con tu casa", "Va con tu casa"],
  ["Se puede, con algunos cuidados", "Con cuidados"],
  ["No es la mejor para tu casa", "Mejor no"],
];
function evaluar(v) {
  const razones = [];
  let nivel = 0;
  const sube = (n, razon) => { nivel = Math.max(nivel, n); razones.push(razon); };
  const ubic = v.ubicacion || "";
  if (ubic === "Interior" && casa.lugar === "exterior") sube(1, "Es de interior: afuera protégela del sol fuerte, la lluvia intensa y las heladas.");
  if (ubic === "Exterior" && casa.lugar === "interior") sube(2, "Es de exterior: dentro de casa suele debilitarse.");
  const luz = { "Pleno sol": 0, Semisombra: 1, Sombra: 2 }[v.luz];
  const lugar = { sol: 0, brillante: 1, poca: 2 }[casa.luz];
  if (luz != null && lugar != null) {
    const d = lugar - luz;
    if (d >= 2) sube(2, "Necesita sol directo y ahí tendría muy poca luz.");
    else if (d === 1) sube(1, `Prefiere ${v.luz.toLowerCase()}: ahí podría crecer lenta o perder color.`);
    else if (d <= -2) sube(2, "Es de sombra: el sol directo le quemaría las hojas.");
    else if (d === -1 && luz === 1) sube(1, "Ahí tendría más sol del que le gusta: vigila que no se quemen las hojas.");
  }
  if (casa.mascotas === "si") {
    if (v.toxicidad?.startsWith("Tóxica")) sube(1, `${v.toxicidad}: ponla fuera de su alcance.`);
    else if (v.toxicidad !== "No tóxica") sube(1, "No sabemos si es tóxica: mejor fuera del alcance de tus mascotas.");
  }
  if (!razones.length) {
    razones.push(casa.mascotas === "si" ? "La luz y el lugar le quedan bien, y es segura con mascotas." : "La luz y el lugar le quedan bien.");
  }
  return { nivel, titulo: VEREDICTOS[nivel][0], corto: VEREDICTOS[nivel][1], razones };
}

function abrirCasa() {
  const caja = $("#casa-preguntas");
  caja.replaceChildren();
  for (const p of PREGUNTAS) {
    const grupo = el("fieldset", { class: "pregunta" }, el("legend", { texto: p.texto }));
    for (const [valor, etiqueta] of p.opciones) {
      grupo.append(el("button", {
        type: "button", class: "opcion", texto: etiqueta, "aria-pressed": String(casa[p.clave] === valor),
        onclick: (e) => {
          casa[p.clave] = valor;
          guardar(CLAVES.casa, casa);
          for (const b of grupo.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === e.currentTarget));
        },
      }));
    }
    caja.append(grupo);
  }
  bloquearFondo(true);
  $("#dialogo-casa").showModal();
}
// Mientras la ventana está abierta, la página de atrás no se mueve.
function bloquearFondo(bloquear) {
  const b = document.body;
  if (bloquear) {
    b.dataset.y = String(scrollY);
    b.style.top = `-${scrollY}px`;
    b.classList.add("bloqueado");
  } else if (b.classList.contains("bloqueado")) {
    b.classList.remove("bloqueado");
    b.style.top = "";
    scrollTo(0, Number(b.dataset.y || 0));
  }
}
$("#dialogo-casa").addEventListener("close", () => { bloquearFondo(false); navegar(); });
// Tocar fuera de la ventana (la parte oscura) también la cierra.
$("#dialogo-casa").addEventListener("click", (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  const fuera = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  if (fuera) e.currentTarget.close();
});
$("#btn-casa").addEventListener("click", abrirCasa);

// ---------- Navegación ----------

const PESTANA = { inicio: "inicio", analizando: "inicio", catalogo: "catalogo", ficha: "catalogo", mis: "mis", temporada: "temporada" };

function mostrar(nombre, pestana = PESTANA[nombre]) {
  if (pantallaActual === "catalogo") posiciones.catalogo = scrollY;
  for (const s of document.querySelectorAll("main > .pantalla")) s.hidden = s.id !== `p-${nombre}`;
  for (const a of document.querySelectorAll(".menu a")) {
    if (a.dataset.tab === pestana) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  const vuelveAlCatalogo = nombre === "catalogo" && pantallaActual === "ficha";
  const misma = nombre === pantallaActual;
  pantallaActual = nombre;
  if (!misma) scrollTo(0, vuelveAlCatalogo ? posiciones.catalogo ?? 0 : 0);
}

function navegar() {
  const [pantalla, id] = location.hash.replace(/^#\/?/, "").split("/");
  switch (pantalla || "inicio") {
    case "catalogo": mostrar("catalogo"); return pintarCatalogo();
    case "planta": return abrirFichaCatalogo(decodeURIComponent(id || ""));
    case "consulta": return abrirConsulta(decodeURIComponent(id || ""));
    case "sugerida": return abrirSugerida(decodeURIComponent(id || ""));
    case "mis": mostrar("mis"); return pintarMis();
    case "temporada": mostrar("temporada"); return pintarTemporada();
    default:
      pintarInicio();
      return mostrar(analizando ? "analizando" : "inicio");
  }
}
addEventListener("hashchange", () => { navegoDentro = true; navegar(); });

function volver(destino) {
  if (navegoDentro && history.length > 1) history.back();
  else location.hash = destino;
}

// ---------- Inicio ----------

function cupoDeHoy() {
  const c = leer(CLAVES.cupo, null);
  return c?.dia === hoy() ? c.restantes : config.limiteCliente;
}
function pintarInicio() {
  if (config.negocio) {
    $("#negocio").textContent = config.negocio;
    $("#negocio").hidden = false;
  }
  const n = cupoDeHoy();
  const cupo = $("#cupo");
  cupo.textContent = n === 0 ? "Sin fotos hoy" : n === 1 ? "1 foto hoy" : `${n} fotos hoy`;
  cupo.hidden = false;

  $("#casa-resumen").textContent = casaCompleta() ? resumenCasa() : "Cuéntanos cómo es y te decimos qué plantas le van";
  $("#btn-casa").textContent = casaCompleta() ? "Editar" : "Contestar";

  const d = TEMPORADAS[new Date().getMonth()].destacada;
  $("#destacada-nombre").textContent = d.nombre;
  $("#destacada-texto").textContent = d.texto;
  const ilus = $("#destacada-ilus");
  if (!ilus.firstChild) ilus.append(ilustracion(d.nombre, 52));
}
$("#destacada").addEventListener("click", () => abrirPlantaDelMes(TEMPORADAS[new Date().getMonth()].destacada.nombre));

/** Una planta sugerida: si la tienes en el catálogo abre esa ficha (con tu foto); si no, la ficha general. */
async function abrirPlantaDelMes(nombre) {
  const sugerida = vistaSugerida(claveDe(nombre));
  const espera = new Promise((listo) => setTimeout(() => listo([]), 1500));
  const plantas = await Promise.race([cargarCatalogo().catch(() => []), espera]);
  const especie = sugerida && normal(sugerida.nombre_cientifico).split(/\s+/).slice(0, 2).join(" ");
  const encontrada = plantas.find((p) =>
    normal(p.nombre_comun) === normal(nombre) || (especie && normal(p.nombre_cientifico).startsWith(especie)));
  if (encontrada) location.hash = `#/planta/${encontrada.id}`;
  else if (hayFicha(nombre)) location.hash = `#/sugerida/${claveDe(nombre)}`;
  else location.hash = "#/temporada";
}

function mostrarError(texto) {
  const e = $("#error");
  e.textContent = texto;
  e.hidden = false;
}

// ---------- Identificar ----------

for (const input of [$("#input-camara"), $("#input-galeria")]) {
  input.addEventListener("change", () => {
    const archivo = input.files[0];
    input.value = "";
    if (archivo) analizar(archivo);
  });
}

function marcarPasos(n) {
  [...document.querySelectorAll("#pasos li")].forEach((li, i) => {
    li.className = i < n ? "hecho" : i === n ? "activo" : "";
  });
}

async function analizar(archivo) {
  if (analizando) return;
  $("#error").hidden = true;
  if (cupoDeHoy() === 0) return mostrarError("Ya usaste tus fotos de hoy. Mañana tienes más 🌱");

  let reducida;
  try {
    reducida = await reducir(archivo);
  } catch {
    return mostrarError("No pude leer esa imagen. Prueba con otra.");
  }
  analizando = true;
  $("#analizando-foto").src = reducida.vistaPrevia;
  marcarPasos(0);
  if (location.hash && location.hash !== "#/") location.hash = "#/";
  else mostrar("analizando");
  const tiempos = [setTimeout(() => marcarPasos(1), 4000), setTimeout(() => marcarPasos(2), 10000)];

  try {
    const form = new FormData();
    form.append("foto", reducida.blob, "planta.jpg");
    let res;
    try {
      res = await fetch("/api/identificar", { method: "POST", body: form });
    } catch {
      throw new Error("No hay conexión. Revisa tu internet e intenta de nuevo.");
    }
    const data = await res.json().catch(() => ({}));
    if (typeof data.restantes === "number") guardar(CLAVES.cupo, { dia: hoy(), restantes: data.restantes });
    if (!res.ok) throw new Error(data.error || "Algo falló. Intenta de nuevo en un momento.");

    const item = agregarConsulta(data, reducida);
    marcarPasos(3);
    await espera(500);
    analizando = false;
    if (pantallaActual === "analizando") location.hash = `#/consulta/${item.id}`;
    else aviso(`Listo: ${item.vista.nombre_comun} está en Mis plantas`);
  } catch (error) {
    analizando = false;
    mostrarError(error.message);
    if (pantallaActual === "analizando") navegar();
  } finally {
    tiempos.forEach(clearTimeout);
  }
}

function agregarConsulta(data, reducida) {
  const vista = { ...data.vista, foto: null };
  const clave = normal(vista.nombre_cientifico).split(" ").slice(0, 2).join(" ");
  const ahora = Date.now();
  const previa = mis.find((m) => (data.catalogoId && m.catalogoId === data.catalogoId) || (clave && normal(m.vista.nombre_cientifico).startsWith(clave)));
  const item = {
    id: previa?.id ?? crypto.randomUUID(),
    catalogoId: data.catalogoId ?? previa?.catalogoId ?? null,
    vista,
    miniatura: reducida.miniatura,
    foto: reducida.foto,
    guardada: previa?.guardada ?? ahora,
    regada: previa?.regada ?? ahora,
  };
  mis = [item, ...mis.filter((m) => m !== previa)];
  guardarMis();
  fotosSesion.set(item.id, reducida.vistaPrevia);
  return item;
}

// Reduce la foto (sube rápido) y al redibujarla se pierden los datos EXIF, GPS incluido.
async function reducir(archivo) {
  const bitmap = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const lienzo = (lado, cuadrado) => {
    const c = document.createElement("canvas");
    if (cuadrado) {
      const s = lado / Math.min(bitmap.width, bitmap.height);
      c.width = c.height = lado;
      c.getContext("2d").drawImage(bitmap, (lado - bitmap.width * s) / 2, (lado - bitmap.height * s) / 2, bitmap.width * s, bitmap.height * s);
    } else {
      const e = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
      c.width = Math.round(bitmap.width * e);
      c.height = Math.round(bitmap.height * e);
      c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
    }
    return c;
  };
  const blob = await new Promise((ok) => lienzo(MAX_LADO).toBlob(ok, "image/jpeg", 0.85));
  const resultado = {
    blob,
    vistaPrevia: URL.createObjectURL(blob),
    foto: lienzo(480).toDataURL("image/jpeg", 0.7),
    miniatura: lienzo(160, true).toDataURL("image/jpeg", 0.7),
  };
  bitmap.close();
  return resultado;
}

// ---------- Catálogo ----------

function cargarCatalogo() {
  cargaCatalogo ??= fetch("/api/catalogo")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error("catálogo"))))
    .then((d) => (catalogo = d.plantas ?? []))
    .catch((e) => { cargaCatalogo = null; throw e; });
  return cargaCatalogo;
}

const FILTROS = [
  ["todas", "Todas", () => true],
  ["casa", "Va con tu casa", (p) => evaluar(p).nivel === 0],
  ["interior", "Interior", (p) => p.ubicacion.includes("Interior")],
  ["exterior", "Exterior", (p) => /exterior/i.test(p.ubicacion)],
  ["facil", "Fácil de cuidar", (p) => p.dificultad === "Fácil"],
  ["sol", "Pleno sol", (p) => p.luz === "Pleno sol"],
  ["sombra", "Poca luz", (p) => p.luz === "Sombra" || p.luz === "Semisombra"],
  ["mascotas", "Segura con mascotas", (p) => p.toxicidad === "No tóxica"],
];

function pintarFiltros() {
  const caja = $("#filtros");
  caja.replaceChildren();
  for (const [id, etiqueta] of FILTROS) {
    if (id === "casa" && !casaCompleta()) continue;
    caja.append(el("button", {
      type: "button", class: "chip-filtro", texto: etiqueta, "aria-pressed": String(filtro === id),
      onclick: () => { filtro = id; pintarCatalogo(); },
    }));
  }
}
$("#buscar").addEventListener("input", () => pintarLista());

async function pintarCatalogo() {
  if (filtro === "casa" && !casaCompleta()) filtro = "todas";
  pintarFiltros();
  if (!catalogo) {
    $("#catalogo-cuenta").textContent = "Cargando…";
    $("#catalogo-lista").replaceChildren(...Array.from({ length: 4 }, () => el("div", { class: "esqueleto", "aria-hidden": "true" })));
    try {
      await cargarCatalogo();
    } catch {
      $("#catalogo-cuenta").textContent = "";
      $("#catalogo-lista").replaceChildren(el("div", { class: "vacio" },
        el("p", { texto: "No pudimos cargar el catálogo." }),
        el("button", { type: "button", class: "boton-secundario", texto: "Reintentar", onclick: pintarCatalogo })));
      return;
    }
    if (pantallaActual !== "catalogo") return;
  }
  pintarLista();
}

function pintarLista() {
  if (!catalogo) return;
  const q = normal($("#buscar").value);
  const prueba = FILTROS.find(([id]) => id === filtro)?.[2] ?? (() => true);
  const lista = catalogo.filter((p) => prueba(p) && (!q || normal(`${p.nombre_comun} ${p.nombre_cientifico}`).includes(q)));
  $("#catalogo-cuenta").textContent = lista.length === 1 ? "1 planta" : `${lista.length} plantas`;
  const caja = $("#catalogo-lista");
  if (!catalogo.length) {
    caja.replaceChildren(el("div", { class: "vacio" }, el("p", { texto: "Muy pronto verás aquí nuestras plantas 🌱" })));
    return;
  }
  if (!lista.length) {
    caja.replaceChildren(el("div", { class: "vacio" }, el("p", { texto: "Ninguna planta coincide. Prueba con otro filtro." })));
    return;
  }
  caja.replaceChildren(...lista.map((p) => {
    const imagen = el("div", { class: "imagen" });
    llenarImagen(imagen, [p.foto], p.nombre_comun, 92);
    const fit = casaCompleta() ? evaluar(p) : null;
    return el("button", { type: "button", class: "tarjeta-planta", onclick: () => (location.hash = `#/planta/${p.id}`) },
      imagen,
      el("span", { class: "datos" },
        el("strong", { texto: p.nombre_comun }),
        el("span", { class: "texto-chico gris", texto: [p.ubicacion, p.dificultad].filter(Boolean).join(" · ") }),
        fit && el("span", { class: `etiqueta nivel-${fit.nivel}`, texto: fit.corto })));
  }));
}

// ---------- Ficha ----------

async function abrirFichaCatalogo(id) {
  mostrar("ficha", "catalogo");
  const caja = $("#p-ficha");
  let vista = fichasCatalogo.get(id);
  if (!vista) {
    caja.replaceChildren(el("div", { class: "relleno" }, el("div", { class: "esqueleto", "aria-hidden": "true" }), el("p", { class: "gris centro", texto: "Cargando ficha…" })));
    try {
      const r = await fetch(`/api/catalogo/${encodeURIComponent(id)}`);
      if (!r.ok) throw new Error();
      vista = (await r.json()).vista;
      fichasCatalogo.set(id, vista);
    } catch {
      caja.replaceChildren(el("div", { class: "relleno vacio" },
        el("p", { texto: "No encontramos esta planta." }),
        el("a", { class: "boton-primario", href: "#/catalogo", texto: "Ir al catálogo" })));
      return;
    }
    if (location.hash !== `#/planta/${id}`) return;
  }
  pintarFicha(vista, { catalogoId: id, volverA: "#/catalogo" });
}

function abrirConsulta(id) {
  const item = mis.find((m) => m.id === id);
  if (!item) { location.hash = "#/mis"; return; }
  mostrar("ficha", "mis");
  pintarFicha(item.vista, { item, catalogoId: item.catalogoId, volverA: "#/mis" });
}

async function abrirSugerida(clave) {
  const v = vistaSugerida(clave);
  if (!v) { location.hash = "#/temporada"; return; }
  mostrar("ficha", "temporada");
  const conocida = fotosSugeridas.get(clave);
  if (conocida?.foto) v.foto = conocida.foto;
  pintarFicha(v, { sugerida: clave, creditos: conocida?.creditos, volverA: "#/temporada" });
  if (conocida) return;
  try {
    const r = await fetch(`/api/sugerida/foto/${encodeURIComponent(clave)}`);
    const d = r.ok ? await r.json() : { foto: null };
    fotosSugeridas.set(clave, d);
    if (!d.foto || location.hash !== `#/sugerida/${clave}`) return;
    v.foto = d.foto;
    ponerFoto(d.foto, d.creditos);
  } catch { /* se queda el dibujo */ }
}
/** Cambia el dibujo de la portada por la foto, cuando ya cargó. */
function ponerFoto(src, creditos) {
  const portada = $("#p-ficha .ficha-portada");
  const actual = portada?.querySelector(":scope > svg.ilus, :scope > img");
  if (!actual) return;
  const img = el("img", { src, alt: "", decoding: "async" });
  img.addEventListener("load", () => {
    actual.replaceWith(img);
    if (creditos) portada.append(credito(creditos));
  }, { once: true });
}
const credito = (url) => el("a", { class: "credito", href: url, target: "_blank", rel: "noopener", texto: "Foto: Wikipedia" });

const NIVEL = {
  luz: { Sombra: 1, Semisombra: 2, "Pleno sol": 3 },
  riego: { Escaso: 1, Moderado: 2, Abundante: 3 },
  dificultad: { Fácil: 1, Media: 2, Difícil: 3 },
};
function medidor(titulo, valor, nivel, color) {
  const puntos = el("span", { class: "puntos", "aria-hidden": "true" });
  for (let i = 1; i <= 3; i++) {
    const p = el("i");
    if (i <= nivel) p.style.background = color;
    puntos.append(p);
  }
  return el("div", { class: "medidor" }, el("span", { texto: titulo }), puntos, el("strong", { texto: valor || "—" }));
}

function enMis(opciones) {
  if (opciones.item) return mis.includes(opciones.item);
  if (opciones.sugerida) return mis.some((m) => m.sugerida === opciones.sugerida);
  return mis.some((m) => m.catalogoId && m.catalogoId === opciones.catalogoId);
}

function pintarFicha(v, opciones) {
  const caja = $("#p-ficha");
  const portada = el("div", { class: "ficha-portada" });
  const fotoLocal = opciones.item && (fotosSesion.get(opciones.item.id) ?? opciones.item.foto ?? opciones.item.miniatura);
  llenarImagen(portada, [fotoLocal, v.foto], v.nombre_comun, 190);

  const corazon = el("button", {
    type: "button", class: "boton-redondo der", "aria-label": "Guardar en Mis plantas", "aria-pressed": String(enMis(opciones)),
    onclick: () => {
      if (enMis(opciones)) {
        mis = mis.filter((m) => (opciones.item ? m !== opciones.item : opciones.sugerida ? m.sugerida !== opciones.sugerida : m.catalogoId !== opciones.catalogoId));
        aviso("La quitamos de Mis plantas");
      } else {
        const ahora = Date.now();
        const nuevo = opciones.item ?? {
          id: crypto.randomUUID(), catalogoId: opciones.catalogoId, sugerida: opciones.sugerida,
          vista: { ...v, foto: opciones.sugerida ? v.foto : null }, guardada: ahora, regada: ahora,
        };
        mis = [nuevo, ...mis];
        aviso("Guardada en Mis plantas");
      }
      guardarMis();
      corazon.setAttribute("aria-pressed", String(enMis(opciones)));
    },
  }, icono("corazon", 22));
  if (opciones.creditos && v.foto) portada.append(credito(opciones.creditos));
  portada.append(
    el("button", { type: "button", class: "boton-redondo izq", "aria-label": "Volver", onclick: () => volver(opciones.volverA) }, icono("atras")),
    corazon,
  );

  const cuerpo = el("div", { class: "ficha-cuerpo" });
  cuerpo.append(
    el("div", { class: "pila" },
      opciones.sugerida
        ? el("span", { class: "insignia", texto: "Sugerencia de temporada" })
        : el("span", { class: v.aprobada ? "insignia" : "insignia nueva", texto: v.aprobada ? "En nuestro catálogo" : "Nueva · pendiente de revisión" }),
      el("h1", { class: "titulo", texto: v.nombre_comun }),
      el("span", { class: "cientifico", texto: [v.nombre_cientifico, v.familia].filter(Boolean).join(" · ") })),
    el("div", { class: "medidores" },
      medidor("Luz", v.luz, NIVEL.luz[v.luz] ?? 0, "#D9A21B"),
      medidor("Riego", v.riego, NIVEL.riego[v.riego] ?? 0, "#1F6FA8"),
      medidor("Cuidado", v.dificultad, NIVEL.dificultad[v.dificultad] ?? 0, "#1F3D2B")),
  );
  if (v.toxicidad?.startsWith("Tóxica")) cuerpo.append(el("div", { class: "alerta fila" }, icono("alerta"), el("span", { texto: v.toxicidad })));
  if (v.salud?.startsWith("Problemas")) cuerpo.append(el("div", { class: "alerta fila" }, icono("hoja"), el("span", { texto: `Tu planta: ${v.salud.toLowerCase()}. Revisa “Salud en la foto”.` })));

  if (casaCompleta()) {
    const f = evaluar(v);
    cuerpo.append(el("div", { class: `veredicto nivel-${f.nivel}` },
      el("strong", { texto: f.titulo }),
      el("ul", {}, f.razones.map((r) => el("li", { texto: r }))),
      el("div", { class: "pie" }, el("span", { texto: `Tu casa: ${resumenCasa().toLowerCase()}` }), el("button", { type: "button", texto: "Cambiar", onclick: abrirCasa }))));
  } else {
    cuerpo.append(el("div", { class: "tarjeta fila" },
      el("div", { class: "pila crece" }, el("strong", { texto: "¿Le va a tu casa?" }), el("span", { class: "texto-chico gris", texto: "Contesta 3 preguntas y te decimos." })),
      el("button", { type: "button", class: "pildora-boton", texto: "Contestar", onclick: abrirCasa })));
  }

  if (v.descripcion) cuerpo.append(el("p", { class: "sin-margen", texto: v.descripcion }));

  if (v.secciones?.length) {
    cuerpo.append(el("div", { class: "secciones" }, v.secciones.map((s, i) => el("details", { open: i === 0 },
      el("summary", {}, el("span", { texto: s.titulo }), icono("abajo", 18)),
      s.parrafos.map((p) => el("p", { texto: p })),
      s.vinetas.length ? el("ul", {}, s.vinetas.map((t) => el("li", { texto: t }))) : null))));
  }
  if (opciones.sugerida) cuerpo.append(el("p", { class: "nota-ia", texto: "Ficha general de la especie: cada planta puede variar un poco. La foto es de referencia." }));
  if (!v.aprobada) cuerpo.append(el("p", { class: "nota-ia", texto: "Esta ficha la generó una inteligencia artificial y nuestro equipo aún no la revisa." }));

  const acciones = el("div", { class: "acciones" });
  if (config.whatsapp) {
    const texto = `Hola${config.negocio ? ` ${config.negocio}` : ""}, me interesa la planta ${v.nombre_comun} (${v.nombre_cientifico}). ¿La tienen disponible?`;
    acciones.append(el("a", { class: "boton-primario", href: `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(texto)}`, target: "_blank", rel: "noopener" }, icono("chat"), "Me interesa"));
  }
  acciones.append(el("button", {
    type: "button", class: config.whatsapp ? "boton-secundario" : "boton-secundario crece", "aria-label": "Compartir ficha",
    onclick: () => compartir(v, opciones),
  }, icono("compartir"), config.whatsapp ? null : "Compartir"));
  cuerpo.append(acciones);

  caja.replaceChildren(portada, cuerpo);
}

async function compartir(v, { catalogoId, sugerida } = {}) {
  const url = catalogoId ? `${location.origin}/#/planta/${catalogoId}`
    : sugerida ? `${location.origin}/#/sugerida/${sugerida}` : `${location.origin}/`;
  const text = `${v.nombre_comun} (${v.nombre_cientifico}): mira su ficha de cuidados`;
  if (navigator.share) {
    try { await navigator.share({ title: v.nombre_comun, text, url }); } catch { /* canceló */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    aviso("Liga copiada");
  } catch {
    aviso("No se pudo copiar la liga");
  }
}

// ---------- Mis plantas ----------

const CADA = { Abundante: 3, Moderado: 7, Escaso: 12 };
function diasParaRegar(m) {
  const cada = CADA[m.vista.riego] ?? 7;
  return Math.ceil((m.regada + cada * DIA - Date.now()) / DIA);
}
function textoRiego(n) {
  return n <= 0 ? "Hoy toca regar" : n === 1 ? "Riego mañana" : `Riego en ${n} días`;
}

function pintarMis() {
  const lista = $("#mis-lista");
  $("#mis-vacio").hidden = mis.length > 0;
  const fotoCatalogo = (id) => catalogo?.find((p) => p.id === id)?.foto;
  const ordenadas = [...mis].sort((a, b) => diasParaRegar(a) - diasParaRegar(b));
  lista.replaceChildren(...ordenadas.map((m) => {
    const mini = el("span", { class: "miniatura" });
    llenarImagen(mini, [m.miniatura, fotoCatalogo(m.catalogoId), m.sugerida && m.vista.foto], m.vista.nombre_comun, 56);
    const n = diasParaRegar(m);
    const destino = m.sugerida ? `#/sugerida/${m.sugerida}` : m.miniatura || !m.catalogoId ? `#/consulta/${m.id}` : `#/planta/${m.catalogoId}`;
    return el("li", { class: "fila-planta" },
      el("button", { type: "button", class: "abrir", onclick: () => (location.hash = destino) },
        mini,
        el("span", { class: "pila crece" },
          el("strong", { texto: m.vista.nombre_comun }),
          el("span", { class: n <= 0 ? "riego hoy" : "riego" }, icono("gota", 14), textoRiego(n)))),
      el("button", {
        type: "button", class: "regar", "aria-label": `Ya regué ${m.vista.nombre_comun}`,
        onclick: () => {
          m.regada = Date.now();
          guardarMis();
          aviso(`Anotado. ${textoRiego(diasParaRegar(m))}.`);
          pintarMis();
        },
      }, icono("gota", 22)));
  }));
  if (!catalogo && mis.some((m) => m.catalogoId && !m.miniatura)) cargarCatalogo().then(() => pantallaActual === "mis" && pintarMis()).catch(() => {});
}

// ---------- Temporada ----------

function pintarTemporada() {
  const t = TEMPORADAS[new Date().getMonth()];
  $("#temp-mes").textContent = t.mes;
  $("#temp-titulo").textContent = t.titulo;
  $("#temp-resumen").textContent = t.resumen;
  $("#temp-plantar").replaceChildren(...t.plantar.map(([nombre, texto]) => hayFicha(nombre)
    ? el("button", { type: "button", class: "planta-mes", onclick: () => abrirPlantaDelMes(nombre) },
      el("strong", { texto: nombre }), el("span", { texto: texto }), el("span", { class: "ver-ficha" }, "Ver ficha y foto", icono("adelante", 16)))
    : el("div", { class: "planta-mes" }, el("strong", { texto: nombre }), el("span", { texto: texto }))));
  $("#temp-cuidados").replaceChildren(...t.cuidados.map(([ico, texto]) => el("li", {}, icono(ico, 22), el("span", { texto: texto }))));
}

// ---------- Arranque ----------

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");

navegar();
fetch("/api/config")
  .then((r) => r.json())
  .then((c) => {
    config = { ...config, ...c };
    if (config.negocio) document.title = `${config.negocio} · ¿Qué planta es?`;
    if (pantallaActual === "inicio") pintarInicio();
    if (pantallaActual === "ficha") navegar();
  })
  .catch(() => {});
// El catálogo se pide en segundo plano para que la pestaña abra al instante.
setTimeout(() => cargarCatalogo().catch(() => {}), 1500);
