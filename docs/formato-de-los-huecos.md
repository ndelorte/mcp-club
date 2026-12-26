# Cómo devolver un hueco para que el modelo no se equivoque

`canchas_libres` pasó por tres formatos. Los dos últimos se compararon con la misma pregunta, ocho veces cada uno, con Claude Code 2.1.322 (modelo Sonnet) el 26/12/2026:

> ¿Hay canchas libres el miércoles 24 de marzo de 2027 entre las 18 y las 22 para jugar una hora y media? Decime a qué horas puedo empezar en cada una.

La cancha 2 está libre de 20:00 a 22:00. Los inicios correctos son 20:00 y 20:30.

| Formato del hueco                                               | Respuestas que nombran un inicio a las 21:00             |
| --------------------------------------------------------------- | -------------------------------------------------------- |
| `{ desde, hasta }`                                              | no se midió; pasó en la primera prueba, que no se guardó |
| `{ desde, hasta, ultimoInicio: "20:30" }`                       | 5 de 8                                                   |
| `{ desde, hasta, inicios: ["20:00", "20:30"] }` (el que se usa) | 0 de 8                                                   |

En las cinco respuestas con error, el modelo se corrigió más adelante en el mismo texto. Igual queda una respuesta confusa para quien pregunta.

Son pocas corridas, una sola pregunta y un solo modelo: alcanza para elegir entre dos formatos, no para afirmar una tasa de error.
