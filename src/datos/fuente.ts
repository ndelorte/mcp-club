import type { Circuito, Club, Jugador, Liga, Turno } from "./esquema.ts";

/**
 * De dónde salen los datos. Las herramientas solo conocen esta interfaz: para usar otra fuente
 * (por ejemplo, una base de datos) alcanza con implementarla. Es asíncrona por eso, y no tiene
 * ningún método que escriba.
 */
export interface FuenteDatos {
  club(): Promise<Club>;
  jugadores(): Promise<Jugador[]>;
  turnosDel(fecha: string): Promise<Turno[]>;
  liga(): Promise<Liga>;
  circuito(): Promise<Circuito>;
}
