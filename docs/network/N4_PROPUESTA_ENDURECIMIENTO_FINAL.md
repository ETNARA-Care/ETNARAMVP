# ETNARA Network · propuesta de endurecimiento final (para aprobación separada)

- **Fecha:** 14-dic-2026. Preparada al terminar N4.
- **Estado:** solo propuesta. **Nada de esto está implementado.** Cada bloque necesita autorización expresa; las ampliaciones de backend no se tocan en N1 (congelado en `84aeac1`), irían en una migración posterior.
- **Prioridades fijadas por Rafa (14-dic, 20:16):**
  - obligatorias antes de la apertura comercial: A1, A2, A3 y A8;
  - prioridad alta: A5 y A6;
  - prioridad media: A4 y A7.
- **Estimaciones:** en jornadas (BE = backend, FE = frontend), incluidas pruebas. No incluyen la revisión de la Auditoría Maestra ni la ventana de despliegue.

## 1. Ampliaciones del backend de Network

| # | Prioridad | Qué | Propuesta concreta | BE | FE |
|---|---|---|---|---|---|
| **A1** | Obligatoria | Guardar el motivo de las acciones de Central sobre ofertas | Columna `reason` (10–300) en un registro de decisiones de Central (o en `network_events`, solo para eventos `CENTRAL_*`), escrita por `app_platform_network_offer_action`. Se lee con A3. | 0.5 | 0.25 |
| **A2** | Obligatoria | Motivo en la moderación de reportes | **Propuesta: motivo obligatorio (10–300) para mantener y para descartar.** Se guarda en `network_offer_reports.review_reason`, con `reviewed_at` y quién decidió. Cuando mantener un reporte cierra los demás pendientes de la oferta, esos quedan con el mismo motivo y la marca «decidido en bloque con el reporte X». La lista de reportes de Central devuelve fecha, persona y motivo de la decisión (nunca quién reportó). El cuerpo de `/review` pasa a `{decision, reason}`. | 0.5 | 0.25 |
| **A3** | Obligatoria | Leer la auditoría `network_events` | `GET /platform/network/events` solo para Central, con filtros (organización, oferta, tipo de evento, fechas) y paginación. Devuelve el evento, la fecha y el correo del actor; los eventos de reportes ya se guardan sin actor y siguen así. Incluye los motivos de A1, A2 y A8. | 1 | 0.75 |
| **A8** | Obligatoria | Historial de límites operativos | Tabla de solo añadir con valor anterior, valor nuevo, actor, fecha y **motivo obligatorio** (10–300). `PUT /settings` pasa a pedir `reason`. | 0.5 | 0.25 |
| **A5** | Alta | Aviso a Central de identidades por vencer | La tarea periódica ya avisa a la organización a 30 días; añadir el mismo aviso a los administradores de plataforma (`NETWORK_IDENTITY_EXPIRING_CENTRAL`, entidad organización), una sola vez por verificación. | 0.5 | 0.25 |
| **A6** | Alta | Paginación de ofertas y reportes | Cursor (`publishedAt`/`createdAt` + id) en `/platform/network/offers` y `/flags`, manteniendo 200 por página. La interfaz quita los avisos de lista truncada al poder cargar más. | 0.75 | 0.5 |
| **A4** | Media | Organizaciones con productos e identidad | Añadir a `GET /platform/organizations` (o a una ruta nueva) `care`, `network` e identidad vigente / vence el. Permite el indicador «identidades por vencer» sin una llamada por organización. | 0.5 | 0.5 |
| **A7** | Media | Indicadores agregados | `GET /platform/network/metrics` con conteos por estado, motivo de pausa, motivo de reporte, municipio y periodo, calculados en la base (sin el tope de 200). | 1 | 0.5 |
| **A9** | Nueva (propuesta media) | Datos que faltan en la lista de ofertas de Central | Devolver `closedReason` y el número de solicitudes ACCEPTED. Hoy la pantalla avisa de que el servidor puede rechazar «cerrar por ETNARA» una oferta ya cerrada por ETNARA, y «retener» una vencida sin aceptaciones, porque la lista no trae esos datos. | 0.25 | 0.25 |
| **A10** | Nueva (propuesta media) | Ficha de una oferta por id para Central | `GET /platform/network/offers/:id`. Hoy el detalle se busca en la lista (200 más recientes, filtrada por organización). | 0.25 | 0.25 |

**Suma de las obligatorias (A1, A2, A3, A8):** BE 2.5 + FE 1.5 = **4 jornadas**.
**Alta (A5, A6):** 2 jornadas. **Media (A4, A7, A9, A10):** 3.75 jornadas.

## 2. Mejoras ya aprobadas como prioridad alta (N3, Rafa 14-dic 18:34)

| Qué | Propuesta | BE | FE |
|---|---|---|---|
| Liberar individualmente una solicitud aceptada | Ruta de la organización para terminar una sola solicitud ACCEPTED (motivo obligatorio, aviso a la cuidadora). Es la salida directa a NETWORK_HIRE_MODE_CHANGED sin cerrar la oferta. | 0.75 | 0.5 |
| Pausa voluntaria de la organización | Nuevo motivo de pausa `ORGANIZATION`, que la organización pausa y reanuda; Central lo ve en su lista y puede retenerla. | 0.5 | 0.5 |

## 3. Accesibilidad compartida (Issue #347; obligatoria antes de la apertura comercial)

Un PR aparte, con comparación visual de todos los portales:
- **(1)** «Marcar todas» de la campana: 32 px de alto. También aparece en Central.
- **(2)** Etiquetas inactivas de la barra inferior: contraste insuficiente.
- **(3)** AccountMenu: los botones miden 36 y 40 px, y aria-required-children.
- **(4)** AdminLogo: contraste de «Care».
- **(5)** Rótulos de grupo de la navegación administrativa.
- **Nuevos, vistos en la comprobación de N4 e iguales en main:**
  - **(6)** El rótulo superior del `Modal` («Resumen de la organización») y la nota de privacidad de la ficha de organización usan `--color-text-muted`, sin contraste suficiente.
  - **(7)** En el Resumen de Central, los botones de flecha de cada organización son enlaces sin nombre accesible (axe link-name).

Estimación: **1 jornada** de frontend.

## 4. Requisitos antes de fusionar y activar (ya registrados; se repiten para N4)

| Requisito | Dependencias | Estimación |
|---|---|---|
| CI oficial de GitHub en verde para #346, #348 y el PR de N4 | Fusionar en orden N2 → N3 → N4 cambiando la base a main, o autorizar ampliar la CI a PR apilados | 0.25 |
| Pruebas de integración con el backend real (staging, datos ficticios): flujos de N2, los 14 de N3 y los 14 de N4 | N1 desplegado en staging (Issue #349 y autorización); un usuario de plataforma de prueba | 1.5 |
| Respaldo del volumen «Antes de 198 (#339) N1» y respaldo lógico cifrado | `BACKUP_GPG_PASSPHRASE` sellada por Rafa; solo justo antes de una fusión autorizada | 0.25 |
| Edición de productos en Central | Autorización expresa. Hoy N4 es de solo lectura y no hay variable para habilitarla; sería un cambio de código con su revisión | 0.5 |

## 5. Orden propuesto

1. Determinación de la Auditoría Maestra (#349) y despliegue de N1 en staging con autorización.
2. Integración real en staging y CI oficial; fusión N2 → N3 → N4 (sin activar SHIFT_BOARD).
3. Migración 199 con A1, A2, A3 y A8, y su frontend. Después, A5 y A6.
4. PR de accesibilidad compartida (#347).
5. Prioridades altas de N3 (liberar una aceptada, pausa voluntaria).
6. Apertura comercial: encender SHIFT_BOARD con autorización.
7. Después: A4, A7, A9 y A10.

**Total para llegar a la apertura comercial** (bloques 1–6 sin la espera de terceros): aproximadamente **11.25 jornadas**:
- obligatorias de backend: 4;
- alta prioridad: 2;
- prioridades de N3: 2.25;
- accesibilidad: 1;
- integración, CI y respaldos: 2.
