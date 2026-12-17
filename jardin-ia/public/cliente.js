// App pública para clientes: una foto → ficha de cuidados.
// Si la planta ya está en el catálogo del vivero se muestra esa ficha;
// si es nueva, Claude la crea y queda pendiente de revisión.

const $ = (sel) => document.querySelector(sel);
const CLAVE_CONSULTAS = "plantas.consultas";
const CLAVE_CASA = "plantas.casa";
const MAX_LADO = 1568;
const MAX_CONSULTAS = 10;

let config = { negocio: "", whatsapp: "", limiteCliente: 5 };
let consultas = leerJSON(CLAVE_CONSULTAS, []);
let casa = leerJSON(CLAVE_CASA, {});
let ocupado = false;

function leerJSON(clave, porDefecto) {
  try { return JSON.parse(localStorage.getItem(clave)) ?? porDefecto; } catch { return porDefecto; }
}

// ---------- Arranque ----------

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");

fetch("/api/config")
  .then((r) => r.json())
  .then((c) => {
    config = { ...config, ...c };
    if (config.negocio) {
      $("#negocio").textContent = config.negocio;
      document.title = `${config.negocio} · ¿Qué planta es?`;
    }
  })
  .catch(() => {});

renderConsultas();

for (const input of [$("#input-camara"), $("#input-galeria")]) {
  input.addEventListener("change", () => {
    const archivo = input.files[0];
    input.value = "";
    if (archivo) analizar(archivo);
  });
}

// ---------- Análisis ----------

async function analizar(archivo) {
  if (ocupado) return;
  ocupado = true;
  $("#error").hidden = true;
  $("#resultado").hidden = true;
  $("#captura").hidden = true;

  try {
    let reducida;
    try {
      reducida = await reducir(archivo);
    } catch {
      throw new Error("No pude leer esa imagen. Prueba con otra.");
    }
    $("#analizando-foto").src = reducida.vistaPrevia;
    $("#analizando").hidden = false;

    const form = new FormData();
    form.append("foto", reducida.blob, "planta.jpg");
    let res;
    try {
      res = await fetch("/api/identificar", { method: "POST", body: form });
    } catch {
      throw new Error("No hay conexión. Revisa tu internet e intenta de nuevo.");
    }
    const data = await res.json().catch(() => ({}));
    if (typeof data.restantes === "number") mostrarRestantes(data.restantes);
    if (!res.ok) throw new Error(data.error || "Algo falló. Intenta de nuevo en un momento.");

    const consulta = {
      id: crypto.randomUUID(),
      fecha: Date.now(),
      miniatura: reducida.miniatura,
      vista: data.vista,
      yaEnCatalogo: data.yaEnCatalogo,
    };
    consultas = [consulta, ...consultas].slice(0, MAX_CONSULTAS);
    guardarConsultas();
    mostrarFicha(consulta, reducida.vistaPrevia);
  } catch (error) {
    $("#error").textContent = error.message;
    $("#error").hidden = false;
  } finally {
    $("#analizando").hidden = true;
    $("#captura").hidden = false;
    ocupado = false;
    renderConsultas();
  }
}

function mostrarRestantes(n) {
  const p = $("#restantes");
  p.textContent = n === 0
    ? "Ya usaste tus análisis de hoy. Mañana tienes más 🌱"
    : `Te ${n === 1 ? "queda 1 análisis" : `quedan ${n} análisis`} hoy.`;
  p.hidden = false;
}

// Reduce la foto a ≤1568 px en JPEG. Al redibujarla se pierden los datos EXIF (GPS incluido).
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
  return { blob, vistaPrevia: URL.createObjectURL(blob), miniatura: mini.toDataURL("image/jpeg", 0.7) };
}

// ---------- Ficha ----------

const el = (etiqueta, clase, texto) => {
  const n = document.createElement(etiqueta);
  if (clase) n.className = clase;
  if (texto != null) n.textContent = texto;
  return n;
};

function mostrarFicha(consulta, fotoLocal) {
  const { vista: v, yaEnCatalogo } = consulta;
  const art = $("#resultado");
  art.replaceChildren();

  const img = el("img", "foto-grande");
  img.alt = v.nombre_comun;
  img.src = v.foto || fotoLocal || consulta.miniatura;
  // Las fotos del catálogo caducan a la hora; si falla, se usa la tuya.
  img.addEventListener("error", () => { if (img.src !== consulta.miniatura) img.src = consulta.miniatura; }, { once: true });

  const insignia = v.aprobada
    ? el("span", "insignia catalogo", "✅ Está en nuestro catálogo")
    : el("span", "insignia nueva", yaEnCatalogo ? "🕓 Pendiente de revisión" : "🆕 Planta nueva · pendiente de revisión");

  const chips = el("div", "chips");
  const chip = (t, alerta) => chips.append(el("span", "chip" + (alerta ? " alerta" : ""), t));
  chip(`☀️ ${v.luz}`);
  chip(`💧 ${v.riego}`);
  chip(`🏠 ${v.ubicacion}`);
  chip(`Cuidado: ${v.dificultad}`);
  if (v.toxicidad.startsWith("Tóxica")) chip(`⚠️ ${v.toxicidad}`, true);
  if (v.salud?.startsWith("Problemas")) chip(`🩺 ${v.salud}`, true);
  if (v.confianza === "Baja") chip("No estamos 100% seguros de la especie", true);

  art.append(
    img,
    insignia,
    el("h2", "ficha-nombre", v.nombre_comun),
    el("p", "ficha-cientifico", [v.nombre_cientifico, v.familia].filter(Boolean).join(" · ")),
    chips,
    el("p", "ficha-descripcion", v.descripcion),
    evaluadorCasa(v),
  );

  for (const [i, sec] of v.secciones.entries()) {
    const det = el("details", "seccion");
    if (i === 0) det.open = true;
    det.append(el("summary", null, sec.titulo));
    for (const p of sec.parrafos) det.append(el("p", null, p));
    if (sec.vinetas.length) {
      const ul = el("ul");
      for (const t of sec.vinetas) ul.append(el("li", null, t));
      det.append(ul);
    }
    art.append(det);
  }

  if (!v.aprobada) {
    art.append(el("p", "tenue", "Esta ficha la generó una inteligencia artificial y nuestro equipo aún no la revisa."));
  }

  if (config.whatsapp) {
    const a = el("a", "btn primario ancho", "💬 Me interesa esta planta");
    const texto = `Hola${config.negocio ? ` ${config.negocio}` : ""}, me interesa la planta ${v.nombre_comun} (${v.nombre_cientifico}). ¿La tienen disponible?`;
    a.href = `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(texto)}`;
    a.target = "_blank";
    a.rel = "noopener";
    art.append(a);
  }

  art.hidden = false;
  art.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- ¿Es para tu casa? (reglas simples, sin gastar análisis) ----------

const PREGUNTAS = [
  { clave: "lugar", texto: "¿Dónde la pondrías?", opciones: [["interior", "Adentro"], ["exterior", "Afuera"]] },
  {
    clave: "luz", texto: "¿Cuánta luz hay ahí?",
    opciones: [["sol", "Sol directo"], ["brillante", "Luz sin sol directo"], ["poca", "Poca luz"]],
  },
  { clave: "mascotas", texto: "¿Hay mascotas o niños pequeños?", opciones: [["si", "Sí"], ["no", "No"]] },
];

function evaluadorCasa(v) {
  const caja = el("section", "casa");
  caja.append(el("h3", null, "🏡 ¿Es para tu casa?"));
  const veredicto = el("div", "veredicto");

  for (const pregunta of PREGUNTAS) {
    const grupo = el("fieldset", "opciones");
    grupo.append(el("legend", null, pregunta.texto));
    for (const [valor, etiqueta] of pregunta.opciones) {
      const b = el("button", "opcion", etiqueta);
      b.type = "button";
      b.setAttribute("aria-pressed", String(casa[pregunta.clave] === valor));
      b.addEventListener("click", () => {
        casa[pregunta.clave] = valor;
        localStorage.setItem(CLAVE_CASA, JSON.stringify(casa));
        for (const otro of grupo.querySelectorAll("button")) otro.setAttribute("aria-pressed", String(otro === b));
        pintarVeredicto(veredicto, v);
      });
      grupo.append(b);
    }
    caja.append(grupo);
  }
  caja.append(veredicto);
  pintarVeredicto(veredicto, v);
  return caja;
}

function pintarVeredicto(caja, v) {
  caja.replaceChildren();
  if (!casa.lugar || !casa.luz || !casa.mascotas) {
    caja.append(el("p", "tenue", "Contesta las tres preguntas y te decimos si le va a ir bien."));
    return;
  }
  const { nivel, razones } = evaluar(v, casa);
  const titulos = {
    0: "✅ Buena opción para ese lugar",
    1: "🟡 Se puede, con algunos cuidados",
    2: "❌ No es la mejor opción para ese lugar",
  };
  caja.className = `veredicto nivel-${nivel}`;
  caja.append(el("strong", null, titulos[nivel]));
  if (razones.length) {
    const ul = el("ul");
    for (const r of razones) ul.append(el("li", null, r));
    caja.append(ul);
  }
}

// nivel: 0 = bien, 1 = con cuidados, 2 = no recomendable
function evaluar(v, c) {
  const razones = [];
  let nivel = 0;
  const sube = (n, razon) => { nivel = Math.max(nivel, n); razones.push(razon); };

  if (v.ubicacion === "Interior" && c.lugar === "exterior") {
    sube(1, "Es planta de interior: afuera protégela del sol fuerte, la lluvia intensa y las heladas.");
  }
  if (v.ubicacion === "Exterior" && c.lugar === "interior") {
    sube(2, "Es planta de exterior: dentro de casa suele debilitarse.");
  }

  const luz = { "Pleno sol": 0, Semisombra: 1, Sombra: 2 }[v.luz];
  const lugar = { sol: 0, brillante: 1, poca: 2 }[c.luz];
  if (luz != null && lugar != null) {
    const diferencia = lugar - luz; // positivo: el lugar tiene menos luz de la que pide
    if (diferencia >= 2) sube(2, "Necesita sol directo y ahí tendría muy poca luz.");
    else if (diferencia === 1) sube(1, `Prefiere ${v.luz.toLowerCase()}: ahí podría crecer lenta o perder color.`);
    else if (diferencia <= -2) sube(2, "Es de sombra: el sol directo le quemaría las hojas.");
    else if (diferencia === -1 && luz === 1) sube(1, "Ahí tendría más luz de la que le gusta: vigila que no se quemen las hojas.");
  }

  if (c.mascotas === "si" && v.toxicidad.startsWith("Tóxica")) {
    sube(1, `${v.toxicidad}: ponla fuera de su alcance.`);
  }
  if (!razones.length) razones.push("La luz y el lugar le quedan bien.");
  return { nivel, razones };
}

// ---------- Historial local ----------

function guardarConsultas() {
  try {
    localStorage.setItem(CLAVE_CONSULTAS, JSON.stringify(consultas));
  } catch {
    // Si el almacenamiento está lleno, guarda menos.
    consultas = consultas.slice(0, 3);
    localStorage.setItem(CLAVE_CONSULTAS, JSON.stringify(consultas));
  }
}

function renderConsultas() {
  const lista = $("#lista-consultas");
  lista.replaceChildren();
  $("#mis-consultas").hidden = consultas.length === 0;
  for (const c of consultas) {
    const li = el("li", "item");
    const b = el("button", "item-resumen");
    const img = el("img", "miniatura");
    img.src = c.miniatura;
    img.alt = "";
    const texto = el("div", "item-texto");
    texto.append(
      el("strong", "item-nombre", c.vista.nombre_comun),
      el("em", "item-cientifico", c.vista.nombre_cientifico),
    );
    b.append(img, texto);
    b.addEventListener("click", () => {
      $("#error").hidden = true;
      mostrarFicha(c);
    });
    li.append(b);
    lista.append(li);
  }
}
