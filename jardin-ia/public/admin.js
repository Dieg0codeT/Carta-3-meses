// Jardín — app del teléfono. Toma/elige fotos, las reduce, las manda al servidor
// y muestra la ficha. Puedes tomar varias seguidas: se procesan en cola.

const $ = (sel) => document.querySelector(sel);
const CLAVE_PIN = "jardin.pin";
const CLAVE_HISTORIAL = "jardin.historial";
const MAX_LADO = 1568;      // tamaño recomendado para visión de Claude
const EN_PARALELO = 2;      // fotos analizándose a la vez
const MAX_HISTORIAL = 40;

let pin = localStorage.getItem(CLAVE_PIN);
// Si cerraste la app a medio análisis, ese envío se perdió.
let historial = JSON.parse(localStorage.getItem(CLAVE_HISTORIAL) || "[]").map((i) =>
  i.estado === "procesando" ? { ...i, estado: "fallo", error: "Interrumpido. Vuelve a tomar la foto." } : i,
);
const cola = [];
let activos = 0;

// ---------- Arranque ----------

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");

mostrarPantalla();
renderLista();
recogerCompartidas();

function mostrarPantalla() {
  $("#config").hidden = !!pin;
  $("#captura").hidden = !pin;
  $("#lista-seccion").hidden = !pin;
  $("#btn-ajustes").hidden = !pin;
}

$("#form-pin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const valor = $("#pin").value.trim();
  const err = $("#pin-error");
  err.hidden = true;
  try {
    const res = await fetch("/api/admin/ping", { headers: { "X-App-Pin": valor } });
    if (res.status === 429) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Demasiados intentos. Espera unos minutos.");
    }
    if (!res.ok) throw new Error("PIN incorrecto");
    pin = valor;
    localStorage.setItem(CLAVE_PIN, pin);
    mostrarPantalla();
    recogerCompartidas();
  } catch (error) {
    err.textContent =
      error.message === "PIN incorrecto" ? "Ese PIN no es correcto."
      : error instanceof TypeError ? "No hay conexión con el servidor."
      : error.message;
    err.hidden = false;
  }
});

$("#btn-ajustes").addEventListener("click", () => {
  if (confirm("¿Cambiar el PIN de este teléfono?")) {
    localStorage.removeItem(CLAVE_PIN);
    pin = null;
    mostrarPantalla();
  }
});

$("#btn-limpiar").addEventListener("click", () => {
  if (!confirm("¿Borrar la lista de recientes? (Tus plantas siguen en Notion)")) return;
  historial = historial.filter((i) => i.estado === "procesando");
  guardarHistorial();
  renderLista();
});

for (const input of [$("#input-camara"), $("#input-galeria")]) {
  input.addEventListener("change", () => {
    const nota = $("#nota").value.trim();
    for (const archivo of input.files) agregar(archivo, nota);
    input.value = "";
    $("#nota").value = "";
  });
}

// ---------- Cola de fotos ----------

async function agregar(archivo, nota) {
  const item = { id: crypto.randomUUID(), estado: "procesando", nota, creado: Date.now() };
  try {
    const { blob, miniatura } = await reducir(archivo);
    item.miniatura = miniatura;
    historial.unshift(item);
    guardarHistorial();
    renderLista();
    cola.push({ item, blob });
    siguiente();
  } catch {
    alert("No pude leer esa imagen. Prueba con otra.");
  }
}

function siguiente() {
  while (activos < EN_PARALELO && cola.length) {
    const tarea = cola.shift();
    activos++;
    enviar(tarea).finally(() => { activos--; siguiente(); });
  }
}

async function enviar({ item, blob }) {
  const form = new FormData();
  form.append("foto", blob, "planta.jpg");
  if (item.nota) form.append("nota", item.nota);
  try {
    const res = await fetch("/api/admin/plantas", { method: "POST", headers: { "X-App-Pin": pin }, body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.error || `Error ${res.status}`);
      error.reintentable = res.status === 429 || res.status >= 500;
      throw error;
    }
    Object.assign(item, {
      estado: "listo", vista: data.vista, yaEnCatalogo: data.yaEnCatalogo, notionUrl: data.notionUrl, error: undefined,
    });
  } catch (error) {
    item.estado = "fallo";
    item.error = error instanceof TypeError ? "Sin conexión" : error.message;
    // Reintentar sirve si falló la red o el servidor, no si la foto no tiene planta.
    if (error instanceof TypeError || error.reintentable) item.reintentar = () => {
      item.estado = "procesando";
      renderLista();
      cola.push({ item, blob });
      siguiente();
    };
  }
  guardarHistorial();
  renderLista();
}

// Reduce la foto a ≤1568 px en JPEG: sube rápido aunque tengas mala señal.
async function reducir(archivo) {
  const bitmap = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, MAX_LADO / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));

  const mini = document.createElement("canvas");
  const lado = 160;
  const s = lado / Math.min(bitmap.width, bitmap.height);
  mini.width = mini.height = lado;
  mini.getContext("2d").drawImage(
    bitmap,
    (lado - bitmap.width * s) / 2, (lado - bitmap.height * s) / 2,
    bitmap.width * s, bitmap.height * s,
  );
  bitmap.close();
  return { blob, miniatura: mini.toDataURL("image/jpeg", 0.7) };
}

// ---------- Fotos compartidas desde otra app (Android) ----------

async function recogerCompartidas() {
  if (!pin || !("caches" in window)) return;
  const cache = await caches.open("compartidas");
  const peticiones = await cache.keys();
  for (const req of peticiones) {
    const res = await cache.match(req);
    const blob = await res.blob();
    await cache.delete(req);
    agregar(new File([blob], "compartida", { type: blob.type }), "");
  }
  if (location.search) history.replaceState(null, "", "/admin");
}

// ---------- Historial y vista ----------

function guardarHistorial() {
  historial = historial.slice(0, MAX_HISTORIAL);
  const serializable = historial.map(({ reintentar, ...resto }) => resto);
  localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(serializable));
}

function chip(texto, alerta = false) {
  const el = document.createElement("span");
  el.className = "chip" + (alerta ? " alerta" : "");
  el.textContent = texto;
  return el;
}

function renderLista() {
  const lista = $("#lista");
  lista.replaceChildren();
  $("#vacio").hidden = historial.length > 0;

  for (const item of historial) {
    const nodo = $("#tpl-item").content.firstElementChild.cloneNode(true);
    nodo.classList.add(item.estado);
    nodo.querySelector(".miniatura").src = item.miniatura || "/icono.svg";
    const nombre = nodo.querySelector(".item-nombre");
    const cientifico = nodo.querySelector(".item-cientifico");
    const chips = nodo.querySelector(".chips");
    const detalle = nodo.querySelector(".item-detalle");

    if (item.estado === "procesando") {
      nombre.textContent = "Identificando…";
      cientifico.textContent = item.nota || "Esto tarda unos 20–40 segundos";
    } else if (item.estado === "fallo") {
      nombre.textContent = "No se pudo guardar";
      cientifico.textContent = item.error || "";
      if (item.reintentar) {
        const btn = document.createElement("button");
        btn.className = "btn secundario";
        btn.textContent = "Reintentar";
        btn.addEventListener("click", item.reintentar);
        detalle.append(btn);
        detalle.hidden = false;
      }
    } else {
      const f = item.vista ?? item.ficha; // "ficha" = recientes guardados por la versión anterior
      nombre.textContent = f.nombre_comun;
      cientifico.textContent = f.nombre_cientifico;
      if (item.yaEnCatalogo) chips.append(chip(f.aprobada ? "📚 Ya estaba en el catálogo" : "📚 Ya estaba (pendiente)"));
      chips.append(chip(`☀️ ${f.luz}`), chip(`💧 ${f.riego}`), chip(f.dificultad));
      if (f.toxicidad?.startsWith("Tóxica")) chips.append(chip(`⚠️ ${f.toxicidad}`, true));
      if (f.salud?.startsWith("Problemas")) chips.append(chip(`🩺 ${f.salud}`, true));
      if (f.confianza === "Baja") chips.append(chip("¿Seguro? Confianza baja", true));
      llenarDetalle(detalle, item);
      nodo.querySelector(".item-resumen").addEventListener("click", () => {
        detalle.hidden = !detalle.hidden;
      });
    }
    lista.append(nodo);
  }
}

function llenarDetalle(detalle, { vista, ficha, notionUrl }) {
  const f = vista ?? ficha;
  const p = document.createElement("p");
  p.textContent = f.descripcion;
  detalle.append(p);
  for (const sec of (f.secciones ?? []).slice(0, 3)) {
    const h = document.createElement("h3");
    h.textContent = sec.titulo;
    detalle.append(h);
    for (const texto of sec.parrafos) {
      const q = document.createElement("p");
      q.textContent = texto;
      detalle.append(q);
    }
  }
  if (!notionUrl) return;
  const acciones = document.createElement("div");
  acciones.className = "acciones";
  const a = document.createElement("a");
  a.className = "btn primario";
  a.href = notionUrl;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = "Ver ficha completa en Notion";
  acciones.append(a);
  detalle.append(acciones);
}
