/**
 * Arma los datos de ejemplo. Todo es inventado (los apellidos son árboles y pájaros) y la
 * semilla es fija: correrlo de nuevo da exactamente el mismo archivo.
 */
import { type Datos, esquemaDatos, type Serie, type Turno } from "../src/datos/esquema.ts";
import { seSolapan } from "../src/dominio/disponibilidad.ts";
import { leerMarcador } from "../src/dominio/marcador.ts";
import { aHora, aMinutos, diaSemana, sumarDias } from "../src/dominio/tiempo.ts";

const SEMILLA = 2027;
const DESDE = "2027-03-01";
const HASTA = "2027-04-04";
const ACTUALIZADO = "2027-03-22";
const CANCHAS = [1, 2, 3, 4];

const CABALLEROS = [
  "Adrián Lapacho, Bruno Ceibo, Ciro Ombú, Dante Hornero, Elías Quebracho, Fausto Zorzal",
  "Gael Aromo, Hugo Calandria, Ismael Sauce, Joel Benteveo, Kevin Timbó, Lautaro Algarrobo",
  "Manuel Chingolo, Nahuel Tala, Oliverio Jilguero, Patricio Molle, Ramiro Tero, Simón Espinillo",
  "Teo Cardenal, Uriel Guayacán, Valentín Tacuara, Walter Lapacho, Yago Ceibo, Zenón Ombú",
  "Axel Hornero, Benicio Quebracho, Camilo Zorzal, Darío Aromo, Emir Calandria, Franco Sauce",
];
const DAMAS = [
  "Abril Benteveo, Bianca Timbó, Carla Algarrobo, Delfina Chingolo, Emma Tala, Fiona Jilguero",
  "Greta Molle, Helena Tero, Inés Espinillo, Jazmín Cardenal, Kiara Guayacán, Lola Tacuara",
  "Mora Lapacho, Nina Ceibo, Olivia Ombú, Pilar Hornero, Renata Quebracho, Sol Zorzal",
  "Tania Aromo, Uma Calandria, Violeta Sauce, Wanda Benteveo, Xiomara Timbó, Zoe Algarrobo",
  "Ambar Chingolo, Brisa Tala, Celeste Jilguero, Dafne Molle, Elisa Tero, Flora Espinillo",
];
const EQUIPOS = ["Drop", "Volea", "Slice", "Globo", "Passing", "Revés"];
const PROFES = ["Profe Araucaria", "Profe Pehuén"];

/** Generador pseudoaleatorio mulberry32: chico y con semilla, a diferencia de Math.random. */
function crearAzar(semilla: number) {
  let a = semilla;
  const numero = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const elegir = <T>(opciones: readonly T[]): T => {
    const opcion = opciones[Math.floor(numero() * opciones.length)];
    if (opcion === undefined) throw new Error("No hay opciones para elegir");
    return opcion;
  };
  const mezclar = <T>(lista: readonly T[]): T[] =>
    lista
      .map((valor) => ({ valor, orden: numero() }))
      .sort((x, y) => x.orden - y.orden)
      .map((x) => x.valor);
  return { numero, elegir, mezclar };
}

/** Todos contra todos por el método del círculo: una lista de cruces por fecha. */
function todosContraTodos(ids: string[]): [string, string][][] {
  const [fijo = "", ...resto] = ids;
  return resto.map((_, fecha) => {
    const giro = [fijo, ...resto.slice(fecha), ...resto.slice(0, fecha)];
    return giro.slice(0, giro.length / 2).map((id, i): [string, string] => {
      const rival = giro[giro.length - 1 - i] ?? "";
      return (fecha + i) % 2 === 0 ? [id, rival] : [rival, id];
    });
  });
}

export function generar(): Datos {
  const { numero, elegir, mezclar } = crearAzar(SEMILLA);

  const nombres = [...CABALLEROS, ...DAMAS].flatMap((linea) => linea.split(", "));
  const jugadores = nombres.map((nombre, i) => ({
    id: `J${String(i + 1).padStart(2, "0")}`,
    nombre,
  }));
  const ids = jugadores.map((j) => j.id);
  const nombreDe = new Map(jugadores.map((j) => [j.id, j.nombre]));
  const nivel = new Map(ids.map((id) => [id, numero()]));

  /** Al mejor de tres. El tercer set es un super tie-break anotado 7-6, salvo en las finales. */
  function jugar(local: string[], visitante: string[], esFinal = false): string {
    const promedio = (lado: string[]) =>
      lado.reduce((suma, id) => suma + (nivel.get(id) ?? 0), 0) / lado.length;
    const ganaLocal = numero() < 1 / (1 + Math.exp(-5 * (promedio(local) - promedio(visitante))));
    const set = () => elegir(["6-1", "6-2", "6-3", "6-3", "6-4", "6-4", "7-5", "7-6"]);
    const alReves = (s: string) => s.split("-").reverse().join("-");
    const sets = [set(), set()];
    if (numero() < 0.3) {
      sets.splice(numero() < 0.5 ? 0 : 1, 0, alReves(set()));
      sets[2] = esFinal ? set() : "7-6";
    }
    return (ganaLocal ? sets : sets.map(alReves)).join(" ");
  }

  // --- Turnos: se agregan por prioridad y nunca se pisan ---
  const turnos: Omit<Turno, "id">[] = [];
  const horarios = [0, 1, 2, 3, 4, 5, 6].map((dia) => ({
    dia,
    abre: "08:00",
    cierra: dia === 0 || dia === 6 ? "20:00" : "23:00",
  }));

  function ocupar(
    fecha: string,
    cancha: number,
    desde: number,
    minutos: number,
    datos: Pick<Turno, "tipo" | "titular"> & { estado?: Turno["estado"] },
  ): boolean {
    const cierre = aMinutos(horarios[diaSemana(fecha)]?.cierra ?? "00:00");
    const nuevo = { desde, hasta: desde + minutos };
    const choca = turnos.some(
      (t) =>
        t.fecha === fecha &&
        t.cancha === cancha &&
        t.estado === "confirmado" &&
        seSolapan(nuevo, { desde: aMinutos(t.desde), hasta: aMinutos(t.hasta) }),
    );
    if (choca || nuevo.hasta > cierre) return false;
    turnos.push({
      fecha,
      cancha,
      desde: aHora(desde),
      hasta: aHora(nuevo.hasta),
      tipo: datos.tipo,
      estado: datos.estado ?? "confirmado",
      titular: datos.titular,
    });
    return true;
  }

  // --- Liga: dos categorías de seis equipos, los sábados ---
  const planteles = { "Caballeros A": ids.slice(0, 30), "Damas A": ids.slice(30) };
  const categorias = Object.entries(planteles).map(([nombre, plantel], nroCategoria) => {
    const letra = nroCategoria === 0 ? "C" : "D";
    const equipos = EQUIPOS.map((equipo, i) => ({
      id: `${letra}${i + 1}`,
      nombre: equipo,
      jugadores: plantel.filter((_, j) => j % EQUIPOS.length === i),
    }));
    const jugadoresDe = (id: string) => equipos.find((e) => e.id === id)?.jugadores ?? [];
    const nombreEquipo = (id: string) => equipos.find((e) => e.id === id)?.nombre ?? id;

    const series = todosContraTodos(equipos.map((e) => e.id)).flatMap((cruces, i) =>
      cruces.map(([local, visitante], j): Serie => {
        const fecha = sumarDias("2027-03-06", i * 7);
        const inicio = aMinutos("09:00") + (nroCategoria * cruces.length + j) * 90;
        for (const cancha of [1, 2, 3]) {
          ocupar(fecha, cancha, inicio, 90, {
            tipo: "liga",
            titular: `${nombre}: ${nombreEquipo(local)} vs ${nombreEquipo(visitante)}`,
          });
        }
        const serie = {
          id: `${letra}-F${i + 1}-${j + 1}`,
          numeroFecha: i + 1,
          fecha,
          hora: aHora(inicio),
          local,
          visitante,
        };
        if (fecha > ACTUALIZADO) return { ...serie, estado: "programada" };
        if (serie.id === "C-F2-3") return { ...serie, estado: "walkover", ganador: "local" };
        const l = mezclar(jugadoresDe(local));
        const v = mezclar(jugadoresDe(visitante));
        const partidos = [
          { modalidad: "single" as const, local: l.slice(0, 1), visitante: v.slice(0, 1) },
          { modalidad: "dobles" as const, local: l.slice(1, 3), visitante: v.slice(1, 3) },
          { modalidad: "dobles" as const, local: l.slice(3, 5), visitante: v.slice(3, 5) },
        ].map((p) => ({ ...p, marcador: jugar(p.local, p.visitante) }));
        return { ...serie, estado: "jugada", partidos };
      }),
    );
    return { id: letra === "C" ? "caballeros-a" : "damas-a", nombre, equipos, series };
  });

  // --- Circuito: un torneo por mes con cuadro de ocho, los domingos ---
  const categoriasCircuito = [
    { id: "caballeros-primera", nombre: "Caballeros Primera", inscriptos: ids.slice(0, 12) },
    { id: "damas-primera", nombre: "Damas Primera", inscriptos: ids.slice(30, 42) },
  ];
  const torneos = [
    { id: "enero", nombre: "Torneo de Enero", tipo: "grand_slam" as const, inicio: "2027-01-10" },
    { id: "febrero", nombre: "Torneo de Febrero", tipo: "normal" as const, inicio: "2027-02-07" },
    { id: "marzo", nombre: "Torneo de Marzo", tipo: "normal" as const, inicio: "2027-03-07" },
  ];
  const partidos: Datos["circuito"]["partidos"] = [];
  for (const torneo of torneos) {
    for (const [nroCategoria, categoria] of categoriasCircuito.entries()) {
      let enJuego = mezclar(categoria.inscriptos).slice(0, 8);
      for (const [semana, ronda] of (["cuartos", "semifinal", "final"] as const).entries()) {
        const fecha = sumarDias(torneo.inicio, semana * 7);
        const cruces = enJuego.length / 2;
        const ganadores: string[] = [];
        for (let i = 0; i < cruces; i++) {
          const local = enJuego[i * 2] ?? "";
          const visitante = enJuego[i * 2 + 1] ?? "";
          const marcador = jugar([local], [visitante], ronda === "final");
          partidos.push({
            torneo: torneo.id,
            categoria: categoria.id,
            ronda,
            fecha,
            local,
            visitante,
            marcador,
          });
          ganadores.push(leerMarcador(marcador).ganaLocal ? local : visitante);
          if (fecha >= DESDE) {
            // Los cuartos ocupan dos tandas de cuatro canchas; después entra todo en una.
            const orden = nroCategoria * cruces + i;
            ocupar(fecha, (orden % 4) + 1, aMinutos("09:00") + Math.floor(orden / 4) * 90, 90, {
              tipo: "torneo",
              titular: `${categoria.nombre}, ${ronda}: ${nombreDe.get(local) ?? ""} vs ${nombreDe.get(visitante) ?? ""}`,
            });
          }
        }
        enJuego = ganadores;
      }
    }
  }

  // --- Lo que se repite cada semana y los turnos sueltos ---
  ocupar("2027-03-10", 4, aMinutos("08:00"), 240, {
    tipo: "fuera_de_servicio",
    titular: "Mantenimiento",
  });

  const semanales = [1, 2, 3, 4, 5].flatMap((dia) => [
    { dia, cancha: 1, desde: "18:00", minutos: 90, tipo: "clase_grupal" as const },
    { dia, cancha: 2, desde: "19:00", minutos: 60, tipo: "fijo" as const },
    { dia, cancha: 3, desde: "20:00", minutos: 90, tipo: "fijo" as const },
    { dia, cancha: 4, desde: "17:00", minutos: 60, tipo: "clase_particular" as const },
    { dia, cancha: 4, desde: "21:00", minutos: 90, tipo: "fijo" as const },
  ]);
  const titularesSemanales = semanales.map(({ tipo }) => {
    const persona = nombreDe.get(elegir(ids)) ?? "";
    if (tipo === "clase_grupal") return `${elegir(PROFES)}, grupo de adultos`;
    return tipo === "clase_particular" ? `${elegir(PROFES)} con ${persona}` : persona;
  });

  for (let fecha = DESDE; fecha <= HASTA; fecha = sumarDias(fecha, 1)) {
    const dia = diaSemana(fecha);
    for (const [i, s] of semanales.entries()) {
      if (s.dia !== dia) continue;
      const estado = s.tipo === "fijo" && numero() < 0.1 ? "liberado" : "confirmado";
      const titular = titularesSemanales[i] ?? "";
      ocupar(fecha, s.cancha, aMinutos(s.desde), s.minutos, { tipo: s.tipo, titular, estado });
    }
    const finDeSemana = dia === 0 || dia === 6;
    for (const cancha of CANCHAS) {
      let minuto = aMinutos("08:00");
      while (minuto < aMinutos("22:00")) {
        const horaPico = finDeSemana ? minuto < aMinutos("13:00") : minuto >= aMinutos("17:00");
        const minutos = elegir([60, 60, 90]);
        const estado = numero() < 0.05 ? "cancelado" : "confirmado";
        const titular = nombreDe.get(elegir(ids)) ?? "";
        const reservado =
          numero() < (horaPico ? 0.5 : 0.1) &&
          ocupar(fecha, cancha, minuto, minutos, { tipo: "del_dia", titular, estado });
        minuto += reservado ? minutos : 30;
      }
    }
  }

  turnos.sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) || a.desde.localeCompare(b.desde) || a.cancha - b.cancha,
  );

  return esquemaDatos.parse({
    club: {
      nombre: "Club Ejemplo",
      canchas: CANCHAS,
      horarios,
      turnosDesde: DESDE,
      turnosHasta: HASTA,
      actualizadoAl: ACTUALIZADO,
    },
    jugadores,
    liga: { nombre: "Liga de Otoño 2027", categorias },
    circuito: {
      nombre: "Circuito mensual",
      anio: 2027,
      categorias: categoriasCircuito.map(({ id, nombre }) => ({ id, nombre })),
      torneos: torneos.map(({ id, nombre, tipo }) => ({ id, nombre, tipo })),
      partidos,
    },
    turnos: turnos.map((t, i) => ({ id: `T${String(i + 1).padStart(4, "0")}`, ...t })),
  });
}

/** JSON con un turno, jugador o partido por línea: más corto y fácil de comparar en un diff. */
export function serializar(datos: Datos): string {
  const secciones = Object.entries(datos).map(([clave, valor]) => {
    const texto = Array.isArray(valor)
      ? `[\n${valor.map((v) => `    ${JSON.stringify(v)}`).join(",\n")}\n  ]`
      : JSON.stringify(valor, null, 2).replaceAll("\n", "\n  ");
    return `  ${JSON.stringify(clave)}: ${texto}`;
  });
  return `{\n${secciones.join(",\n")}\n}\n`;
}
