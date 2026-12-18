# 🌿 Jardín

Tomas una foto de una planta con el celular, Claude la identifica y se guarda en Notion
con su foto y su ficha de cuidados: luz, riego, dónde y cuándo plantarla, suelo, poda,
toxicidad, plagas y cómo se ve su salud en la foto.

Tiene dos caras:

- **`/` — App pública para clientes.** Sin PIN. Suben una foto y reciben la ficha.
  Si la especie ya está en tu catálogo de Notion, se les muestra esa ficha (y solo se paga
  una identificación rápida). Si es nueva, Claude crea la ficha, el cliente la ve al momento
  y en Notion queda con **Aprobada** sin marcar y **Origen = Cliente** hasta que la revises.
  Tiene menú con 4 pestañas: **Identificar** (cámara), **Catálogo** (tus plantas aprobadas,
  con buscador y filtros; no usa a Claude, así que es gratis), **Mis plantas** (lo que el cliente
  fotografía o guarda con ❤️, con recordatorio de cuándo regar; vive solo en su teléfono) y
  **Temporada** (qué plantar y cuidados de cada mes; los textos están en `public/temporadas.js`).
  Al tocar una planta sugerida se abre su ficha: la de tu catálogo si ya la tienes aprobada, o una ficha
  general (`public/sugeridas.js`) con una foto de referencia de Wikipedia.
  Incluye “¿Es para tu casa?” (adentro/afuera, luz, mascotas) y un botón de WhatsApp.
  Límites: 5 análisis por persona al día y 100 en total (`LIMITE_DIARIO_*` en `wrangler.jsonc`).
- **`/admin` — Tu app.** Con PIN (5 intentos fallidos = 15 min bloqueado). Varias fotos a la vez,
  nota opcional, liga directa a Notion. Lo que subes entra ya aprobado.

**Sin Telegram:** es una app web que instalas en la pantalla de inicio del teléfono
(iPhone o Android). Abre directo a la cámara.

```
📱 App en el teléfono ──foto reducida──▶ ☁️ Cloudflare Worker ──▶ 🤖 Claude (identifica + ficha)
                                                    └────────▶ 📒 Notion (sube foto + crea página)
```

## Qué mejora respecto a la versión con Telegram + Gemini

- **Un paso menos:** sin bot de por medio. Abres la app, tomas la foto y listo.
- **Varias fotos seguidas:** puedes tomar una tras otra o elegir 10 de la galería; se analizan en cola, 2 a la vez.
- **Sube rápido:** el teléfono reduce la foto (≈300 KB) antes de mandarla.
- **Ficha consistente:** Claude responde con un formato fijo (*structured outputs*), así cada planta trae siempre las mismas columnas y Notion puede filtrar por Luz, Riego, Dificultad, Toxicidad…
- **Salud de tu planta:** evalúa la planta de *tu* foto (hojas amarillas, plagas) y no solo la especie.
- **Notas:** puedes escribir “está en la sombra del patio” o “tiene manchas” y Claude lo toma en cuenta.
- **Android:** desde la galería, *Compartir → Jardín*.
- **Gratis de hospedar:** Cloudflare Workers tiene plan gratuito de sobra para esto.

## Instalación (una sola vez, ~20 minutos)

Necesitas Node.js 20+ en tu computadora.

```bash
cd jardin-ia
npm install
```

### 1. Notion

1. Entra a <https://www.notion.so/profile/integrations> → **Nueva integración** (tipo *Interna*).
   Ponle de nombre “Jardín”. Copia el **token** (empieza con `ntn_`).
2. En Notion crea una página vacía, por ejemplo “🌿 Jardín”.
   En esa página: **•••** (arriba a la derecha) → **Conexiones** → agrega “Jardín”.
3. Copia el link de la página (**•••** → Copiar enlace) y crea la base de datos:

   ```bash
   NOTION_TOKEN=ntn_tu_token npm run crear-base-notion -- "https://www.notion.so/Jardin-abc123..."
   ```

   Te imprime el `NOTION_DATABASE_ID`: ponlo en `vars` dentro de `wrangler.jsonc`.
4. En la base “Mis plantas”: **+ Agregar vista → Galería**, luego
   **Diseño → Vista previa de la tarjeta → Portada de la página**.
   Así ves todas tus plantas como mosaico de fotos; al tocar una se abre su ficha.

### 2. Clave de Claude

Crea una API key en <https://console.anthropic.com/settings/keys> (necesitas cargar saldo;
cada planta cuesta aprox. **5–10 centavos de dólar**).

### 3. Publicar el servidor en Cloudflare (gratis)

```bash
npx wrangler login                          # abre el navegador; crea tu cuenta si no tienes
npx wrangler secret put ANTHROPIC_API_KEY   # pega tu clave de Claude
npx wrangler secret put NOTION_TOKEN        # pega el token ntn_...
npx wrangler secret put APP_PIN             # inventa una clave; la pedirá la app
npm run deploy
```

Al final te da una dirección como `https://jardin-ia.TU-USUARIO.workers.dev`.

> Si no vives en el centro de México, cambia `REGION` en `wrangler.jsonc` y vuelve a hacer
> `npm run deploy`: se usa para los consejos de riego y época de siembra.

### 4. En el teléfono

1. Abre esa dirección en **Safari** (iPhone) o **Chrome** (Android).
2. **iPhone:** botón Compartir → *Agregar a pantalla de inicio*.
   **Android:** menú ⋮ → *Instalar app*.
3. Para tu app de administración abre **`/admin`** (por ejemplo
   `https://jardin-ia.<tu-cuenta>.workers.dev/admin`), instálala igual y escribe tu PIN.
4. La dirección sin `/admin` es la que compartes con tus clientes (QR en el mostrador, redes, etc.).

**Datos del negocio:** en `wrangler.jsonc` llena `NEGOCIO` (nombre que ven los clientes) y
`WHATSAPP` (con lada de país, p. ej. `5215512345678`) y vuelve a publicar.

**Revisar plantas nuevas:** en Notion filtra la base por *Aprobada* sin marcar, corrige lo
que haga falta en la página y marca *Aprobada*. Lo que corrijas es lo que verán los clientes
la próxima vez que alguien fotografíe esa especie.

## Uso (admin)

- **📷 Tomar foto** abre la cámara. Mientras se analiza, puedes tomar la siguiente.
- **🖼️ Galería** permite elegir varias fotos a la vez.
- Toca una planta en “Recientes” para ver el resumen y abrir la ficha completa en Notion.
- Tarda unos 20–40 segundos por planta. No cierres la app mientras dice “Identificando…”.

## Probar en tu computadora

```bash
cp .dev.vars.example .dev.vars   # y llena los valores
npm run dev                      # abre http://localhost:8787
```

## Archivos

| Archivo | Qué hace |
|---|---|
| `public/index.html`, `cliente.js`, `cliente.css` | App pública para clientes |
| `public/temporadas.js` | Textos de la pestaña Temporada y la planta del mes (edítalos libremente) |
| `public/sugeridas.js` | Fichas generales de las plantas sugeridas; si sugieres una planta nueva, agrégala aquí y en `src/sugeridas.ts` |
| `src/sugeridas.ts` | Busca la foto de referencia de cada planta sugerida en Wikipedia |
| `public/fuente-*.woff2` | Letras Fraunces e Inter (licencia SIL OFL), servidas desde tu servidor |
| `public/admin.html`, `admin.js` | Tu app de administración (con PIN) |
| `public/` | HTML/CSS/JS sin frameworks. Se empaqueta dentro del Worker al publicar (`scripts/empaquetar.mjs`) |
| `src/index.ts` | Servidor: rutas públicas y de admin, cupos, mensajes de error |
| `src/cerrojo.ts` | Bloqueo por intentos de PIN y contador de análisis por día |
| `src/planta.ts` | Pregunta a Claude: identificación rápida y ficha de cuidados |
| `src/notion.ts` | Busca la especie en el catálogo, sube la foto y arma/lee la página |
| `scripts/crear-base-notion.mjs` | Crea la base de datos con sus columnas |

¿Quieres más columnas (por ejemplo “Comestible” o “Atrae colibríes”)? Agrégalas en
`FichaPlanta` (`src/planta.ts`), en `propiedades()` (`src/notion.ts`) y en el script de la base.
