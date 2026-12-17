# 🌿 Jardín

Tomas una foto de una planta con el celular, Claude la identifica y se guarda en Notion
con su foto y su ficha de cuidados: luz, riego, dónde y cuándo plantarla, suelo, poda,
toxicidad, plagas y cómo se ve su salud en la foto.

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
3. Abre “Jardín” desde la pantalla de inicio y escribe tu PIN. ¡Listo!

## Uso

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
| `public/` | La app del teléfono (HTML/CSS/JS, sin frameworks). Se empaqueta dentro del Worker al publicar (`scripts/empaquetar.mjs`) |
| `src/index.ts` | Servidor: valida el PIN, recibe la foto y responde |
| `src/planta.ts` | Pregunta a Claude y define la ficha de cuidados |
| `src/notion.ts` | Sube la foto a Notion y arma la página |
| `scripts/crear-base-notion.mjs` | Crea la base de datos con sus columnas |

¿Quieres más columnas (por ejemplo “Comestible” o “Atrae colibríes”)? Agrégalas en
`FichaPlanta` (`src/planta.ts`), en `propiedades()` (`src/notion.ts`) y en el script de la base.
