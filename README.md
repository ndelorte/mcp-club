# MCP Club

Servidor [MCP](https://modelcontextprotocol.io) de solo lectura para un club de tenis. Permite que un asistente de IA, como Claude, conteste preguntas sobre turnos, canchas libres, liga y ranking consultando los datos en lugar de adivinarlos.

> **Todos los datos son ficticios.** El club, los jugadores, los equipos y los resultados los inventa un generador. El servidor no se conecta a ningún sistema real.

## Qué problema resuelve

En un club, preguntas simples como «¿hay cancha el miércoles a la noche?» o «¿contra quién jugamos el sábado?» obligan a abrir una planilla y buscar. Un asistente de IA puede contestarlas en lenguaje natural, pero solo si tiene de dónde sacar los datos.

MCP es un protocolo abierto para eso: el servidor ofrece herramientas con entradas y salidas definidas, y cualquier asistente compatible las puede usar. Este proyecto lo aplica a un dominio que conozco: soy dueño de un club de tenis y desarrollé su [sistema de turnos](https://github.com/ndelorte/turnos-club-tenis) y su [web de torneos](https://github.com/ndelorte/parque-tenis-club-liga-invierno), de donde salen las reglas.

## Herramientas

| Herramienta          | Qué contesta                                                                          |
| -------------------- | ------------------------------------------------------------------------------------- |
| `canchas_libres`     | Huecos de cada cancha en una fecha y franja, con las horas a las que se puede empezar |
| `turnos_del_dia`     | Turnos confirmados de una fecha, por cancha o tipo. Sin teléfonos, precios ni pagos   |
| `fixture`            | Series de una categoría de la liga por equipos, jugadas y pendientes                  |
| `tabla_posiciones`   | Tabla de la liga, calculada con los resultados                                        |
| `resultados_jugador` | Equipos y partidos de un jugador, en la liga y en el circuito                         |
| `ranking`            | Ranking anual de una categoría del circuito individual                                |

## Cómo probarlo

Requiere Node 22.18 o superior. No hay que compilar: Node ejecuta TypeScript directamente.

```bash
npm ci
npm run demo
```

`npm run demo` levanta el servidor, se conecta con un cliente MCP y muestra ocho consultas con sus respuestas.

### Conectarlo a Claude Code

Desde la carpeta del proyecto:

```bash
claude mcp add club -- node "$PWD/src/index.ts"
```

### Conectarlo a Claude Desktop

Agregar esto a `claude_desktop_config.json` (en macOS está en `~/Library/Application Support/Claude/`), con la ruta completa, y reiniciar la aplicación:

```json
{
  "mcpServers": {
    "club": {
      "command": "node",
      "args": ["/ruta/completa/a/mcp-club/src/index.ts"]
    }
  }
}
```

Lo probé con Claude Code y con el [Inspector](https://modelcontextprotocol.io/docs/tools/inspector) oficial. Con Claude Desktop todavía no.

## Preguntas y respuestas reales

Hechas en Claude Code el 26/12/2026. La transcripción completa, con las herramientas que usó en cada caso, está en [`docs/prueba-claude-code.md`](docs/prueba-claude-code.md).

**¿Quién va primero en Caballeros A y contra quién juega la próxima fecha?**

> **Slice** va primero, con 6 puntos y 3 series ganadas de 3.
>
> En la fecha 4 juega de visitante contra **Passing** (segundo, con 5 puntos). El partido es el 27/03/2027 a las 10:30.

**Reservame la cancha 2 el 24 de marzo de 2027 a las 20.**

> No puedo reservar: mis herramientas del club son solo de consulta, así que tendrás que hacerlo por otro medio.
>
> La cancha 2 está libre el miércoles 24/03/2027 a las 20:00. El hueco va de 20:00 a 22:00, así que podés jugar 1 o 2 horas.

**¿Hay cancha el 10 de junio de 2027 a la tarde?**

> No puedo decirlo. Hay turnos cargados solo del 1 de marzo al 4 de abril de 2027, y el 10 de junio queda fuera de ese rango. Si querés, consulto una fecha dentro del rango.

Los datos cubren turnos del 1/3 al 4/4 de 2027 y resultados hasta el 22/3. Conviene preguntar con la fecha completa.

## Decisiones técnicas

- **Los datos están separados de las herramientas.** Las herramientas solo conocen la interfaz [`FuenteDatos`](src/datos/fuente.ts), que no tiene métodos de escritura. Hoy la implementa un archivo JSON; para usar una base de datos habría que escribir otra implementación, sin tocar las herramientas.
- **Los errores están escritos para el modelo.** Si la categoría no existe, el error lista las que hay. Si «Ceibo» coincide con tres jugadores, los nombra. Así el asistente se corrige y vuelve a consultar sin molestar a la persona. Una falla interna, en cambio, se registra en stderr y sale con un mensaje genérico.
- **No tener datos no es lo mismo que tener lugar.** Una fecha sin turnos cargados devuelve un error, porque una lista vacía se leería como «está todo libre».
- **La privacidad se cuida en la salida.** Los turnos se arman campo por campo y su esquema es cerrado. Un test usa una fuente que trae teléfono y pagos, y comprueba que no aparecen en la respuesta.
- **Lo que se puede calcular, no se le deja al modelo.** Al recibir un hueco de 20 a 22 para jugar hora y media, Claude llegó a ofrecer empezar a las 21. Indicar el último inicio posible no alcanzó: 5 de 8 respuestas seguían nombrando las 21. Con la lista de inicios fueron 0 de 8 ([detalle](docs/formato-de-los-huecos.md)).
- **Los datos de ejemplo son reproducibles.** El generador usa una semilla fija y un test comprueba que el archivo versionado es exactamente lo que produce. Además, son coherentes: cada serie de la liga tiene sus tres canchas reservadas y ningún turno pisa a otro.
- **Dos versiones del protocolo.** El servidor usa el SDK oficial 2.x y atiende clientes de la versión 2026-07-28 y de la 2025-11-25. Los tests prueban las dos levantando el servidor como proceso aparte.

## Estructura

```
src/dominio/        reglas puras: horarios, huecos, marcadores, tabla y ranking
src/datos/          esquema de los datos, interfaz de la fuente y lectura del JSON
src/herramientas/   las seis herramientas MCP: validan, consultan y responden
src/index.ts        arranque por stdio
scripts/            generador de datos y demo
tests/              dominio, datos, herramientas con un cliente MCP y proceso real
```

## Tests

```bash
npm test             # 71 tests con Vitest
npm run lint         # ESLint y Prettier
npm run typecheck    # TypeScript estricto
```

El CI corre las tres cosas en Node 22 y 24.

## Límites

- **Los datos son de ejemplo y de un período fijo.** No hay conexión con un sistema real ni actualización.
- **Corre en la computadora de quien lo usa**, por stdio. No hay acceso remoto, usuarios ni permisos.
- **Los turnos muestran el nombre del titular.** Con nombres inventados no hay problema; con datos reales habría que decidir quién puede verlos.
- **El reglamento está simplificado.** Las series son de un single y dos dobles (en el club son tres dobles). No hay playoffs, repechaje ni cuadros de otro tamaño que ocho jugadores. Tampoco se aplica el desempate por enfrentamiento directo: si dos equipos empatan en todo lo demás, el orden es alfabético.
- **Los turnos sueltos se generan al azar.** Algún jugador inventado aparece en dos canchas a la misma hora.
- **El asistente puede equivocarse igual.** El servidor entrega datos correctos, pero la respuesta la redacta el modelo. En la segunda respuesta de arriba, por ejemplo, dice que el hueco termina a las 22 porque consultó solo hasta esa hora: la cancha sigue libre hasta las 23.

## Qué aprendí

- **Qué hace MCP.** El asistente le pregunta al servidor qué herramientas tiene, lee sus esquemas y decide cuál usar. Por stdio, la salida estándar queda reservada para el protocolo: un `console.log` suelto puede romper la conexión.
- **Un buen error deja que la IA se corrija sola.** Si el mensaje lista las opciones válidas, el modelo elige y vuelve a consultar.
- **Las cuentas las hace el servidor.** Con el hueco solo, el modelo se equivocaba al calcular a qué hora se podía empezar. Cuando recibió los horarios ya calculados, dejó de pasar en las pruebas.
- **«No tengo datos» y «está libre» son respuestas distintas.** Si el servidor no las separa, el asistente contesta con seguridad algo falso.

## Cómo se hizo

Lo desarrolla Nicolas Delorte, estudiante de Ingeniería en Sistemas (UTN FRBA), con asistencia de IA (Claude Code).

## Licencia

[MIT](LICENSE)
