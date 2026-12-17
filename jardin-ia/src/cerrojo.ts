import { DurableObject } from "cloudflare:workers";

// Dos trabajos en un solo lugar:
//
// 1) Cuotas de la app pública: cuántas fotos puede analizar cada cliente al
//    día y cuántas en total (tope de gasto). Se reinician a medianoche,
//    hora del centro de México.
//
// 2) Cerrojo contra adivinar el PIN de administrador a fuerza de intentos.
//
// - Por IP: 5 intentos fallidos en 15 minutos bloquean esa IP 15 minutos.
// - En total (todas las IPs juntas): 30 fallos en 1 hora bloquean la
//   entrada con PIN 1 hora. Así ni con muchas computadoras a la vez se
//   pueden probar más de ~720 PINs al día.
//
// Mientras hay bloqueo se rechaza todo, incluso el PIN correcto: si no,
// un atacante sabría que acertó.

const MINUTO = 60_000;
const POR_IP = { fallos: 5, ventana: 15 * MINUTO, bloqueo: 15 * MINUTO };
const GLOBAL = { fallos: 30, ventana: 60 * MINUTO, bloqueo: 60 * MINUTO };

type Estado = {
  fallosIp: Record<string, number[]>;
  bloqueoIp: Record<string, number>;
  fallosGlobales: number[];
  bloqueoGlobal: number;
  // Cuotas del día
  dia?: string;
  usoTotal?: number;
  usoIp?: Record<string, number>;
};

export type Veredicto = { permitido: true } | { permitido: false; esperarSegundos: number };

export type Cuota =
  | { permitido: true; restantes: number }
  | { permitido: false; motivo: "cliente" | "total" };

/** Fecha de hoy en el centro de México (UTC−6, sin horario de verano). */
function hoyEnMexico(ahora = Date.now()): string {
  return new Date(ahora - 6 * 60 * MINUTO).toISOString().slice(0, 10);
}

export class Cerrojo extends DurableObject {
  private estado?: Estado;

  private async cargar(): Promise<Estado> {
    this.estado ??= (await this.ctx.storage.get<Estado>("estado")) ?? {
      fallosIp: {},
      bloqueoIp: {},
      fallosGlobales: [],
      bloqueoGlobal: 0,
    };
    return this.estado;
  }

  private async guardar(e: Estado, ahora: number) {
    // Limpia lo viejo para que el estado no crezca sin fin.
    for (const [ip, marcas] of Object.entries(e.fallosIp)) {
      const vigentes = marcas.filter((t) => ahora - t < POR_IP.ventana);
      if (vigentes.length) e.fallosIp[ip] = vigentes;
      else delete e.fallosIp[ip];
    }
    for (const [ip, hasta] of Object.entries(e.bloqueoIp)) {
      if (hasta <= ahora) delete e.bloqueoIp[ip];
    }
    e.fallosGlobales = e.fallosGlobales.filter((t) => ahora - t < GLOBAL.ventana);
    await this.ctx.storage.put("estado", e);
  }

  private async cuotasDeHoy(): Promise<Estado> {
    const e = await this.cargar();
    const hoy = hoyEnMexico();
    if (e.dia !== hoy) {
      e.dia = hoy;
      e.usoTotal = 0;
      e.usoIp = {};
    }
    return e;
  }

  /** Aparta un análisis antes de llamar a Claude. */
  async reservarAnalisis(ip: string, porCliente: number, total: number): Promise<Cuota> {
    const e = await this.cuotasDeHoy();
    const usadoIp = e.usoIp![ip] ?? 0;
    if (usadoIp >= porCliente) return { permitido: false, motivo: "cliente" };
    if (e.usoTotal! >= total) return { permitido: false, motivo: "total" };
    e.usoIp![ip] = usadoIp + 1;
    e.usoTotal! += 1;
    await this.guardar(e, Date.now());
    return { permitido: true, restantes: porCliente - usadoIp - 1 };
  }

  /** Si el análisis falló por un error nuestro, se le devuelve al cliente. */
  async devolverAnalisis(ip: string): Promise<void> {
    const e = await this.cuotasDeHoy();
    if ((e.usoIp![ip] ?? 0) > 0) e.usoIp![ip] -= 1;
    if (e.usoTotal! > 0) e.usoTotal! -= 1;
    await this.guardar(e, Date.now());
  }

  /** ¿Puede esta IP intentar un PIN ahora mismo? */
  async consultar(ip: string): Promise<Veredicto> {
    const e = await this.cargar();
    const ahora = Date.now();
    const hasta = Math.max(e.bloqueoIp[ip] ?? 0, e.bloqueoGlobal);
    if (hasta > ahora) return { permitido: false, esperarSegundos: Math.ceil((hasta - ahora) / 1000) };
    return { permitido: true };
  }

  /** Anota un PIN equivocado y bloquea si se pasó del límite. */
  async registrarFallo(ip: string): Promise<Veredicto> {
    const e = await this.cargar();
    const ahora = Date.now();

    const marcas = (e.fallosIp[ip] ?? []).filter((t) => ahora - t < POR_IP.ventana);
    marcas.push(ahora);
    e.fallosIp[ip] = marcas;
    if (marcas.length >= POR_IP.fallos) {
      e.bloqueoIp[ip] = ahora + POR_IP.bloqueo;
      delete e.fallosIp[ip];
    }

    e.fallosGlobales = e.fallosGlobales.filter((t) => ahora - t < GLOBAL.ventana);
    e.fallosGlobales.push(ahora);
    if (e.fallosGlobales.length >= GLOBAL.fallos) {
      e.bloqueoGlobal = ahora + GLOBAL.bloqueo;
      e.fallosGlobales = [];
    }

    await this.guardar(e, ahora);
    const hasta = Math.max(e.bloqueoIp[ip] ?? 0, e.bloqueoGlobal);
    return hasta > ahora
      ? { permitido: false, esperarSegundos: Math.ceil((hasta - ahora) / 1000) }
      : { permitido: true };
  }

  /** PIN correcto: borra los fallos de esa IP. */
  async registrarExito(ip: string): Promise<void> {
    const e = await this.cargar();
    if (e.fallosIp[ip]) {
      delete e.fallosIp[ip];
      await this.guardar(e, Date.now());
    }
  }
}
