# N5 · Endurecimiento final de ETNARA Network: plan (para aprobación)

- **Fecha:** 14-dic-2026.
- **Autorización (21:14):** solo preparar el plan. **No se escribe código hasta que Rafa apruebe el plan detallado de N5A.**
- **Rama:** `claude/n5-network-endurecimiento-plan`, solo con documentación. Parte de N4 en `284df03` sin modificarlo.
- **Sin tocar:** N1 (`84aeac1`, migración 198, PR #339 del backend), N2, N3, N4, producción, staging, respaldos e interruptores.
- **Auditoría Maestra:** no se interfiere con ella. El Issue #349 del backend sigue siendo la dependencia del despliegue de N1, y por tanto de todo N5 con backend.

## Parte 1 · Visión general de N5 (cinco bloques)

### 1.1 Numeración de migraciones (corrección 1: no usar la 199)

Revisé las 347 ramas remotas del backend y sus PR abiertos (14-dic, 21:20):

| Número | Dónde está | Estado |
|---|---|---|
| 197 | main | Productos Care y Network (en producción) |
| 198 | `claude/198-network-ofertas` (PR #339) | N1, congelado, sin fusionar |
| **199** | **main** (#345, MFA) | **Ocupada**: por eso N5 no puede usarla |
| 200–209 | ninguna rama | Libres, pero quedan por debajo de 210 y 211, que ya se aplican. Se dejan sin usar para no desordenar el historial |
| 210 | `claude/duet-b008-revocacion` (PR #346) | Ocupada (trabajo paralelo) |
| 211 | main (#347, Web Push) | Ocupada |
| **212–214** | ninguna rama | **Reserva propuesta para N5:** 212 N5A, 213 N5B, 214 N5C |
| 300–302 | `integracion-connect` (PR #301) | Ocupadas |

Notas:
- El aplicador (`scripts/lib/runMigrations.ts`) ordena por nombre y aplica las pendientes que faltan en `schema_migrations`.
- La guarda `check_migration_prefixes.py` impide repetir un prefijo de main.
- **212 depende de 198**, así que el PR de N5A se apila sobre #339 y no puede fusionarse antes que N1.
- **Reserva:** propongo dejarla escrita en el backlog del backend con un commit de solo documentación. Necesita tu autorización, porque es una escritura en el repositorio del backend. Mientras tanto, queda registrada en este plan y en el backlog del frontend.

### 1.2 Bloques, dependencias y estimación (corrección 7: aritmética revisada)

Las cifras son jornadas e incluyen pruebas. «R2» es la revisión independiente más sus correcciones.

| Bloque | Contenido | BE | FE | R2 | **Total** | Depende de |
|---|---|---|---|---|---|---|
| **N5A** | A1, A2, A3 y A8: auditoría administrativa (detalle en la Parte 2) | 3.0 | 2.0 | 0.75 | **5.75** | N1 fusionado (#349 y #339); reserva de la 212 |
| N5A+ (opción) | A9 y A10 dentro de N5A (ver 1.3) | 0.5 | 0.5 | — | **1.0** | N5A |
| **N5B** | A5 (aviso a Central de identidades a 30 días de vencer) y A6 (paginación de ofertas y reportes) | 1.25 | 0.75 | 0.5 | **2.5** | N5A (migración 213) |
| **N5C** | Liberar una sola solicitud aceptada y pausa voluntaria de la organización (motivo ORGANIZATION) | 1.25 | 1.0 | 0.5 | **2.75** | N5A, porque ambas son decisiones auditadas (migración 214) |
| **N5D** | Los siete puntos de accesibilidad del Issue #347, con comparación visual de todos los portales | 0 | 1.25 | 0.25 | **1.5** | Ninguna. Es frontend, en un PR aparte sobre main |
| **N5E** | Integración real, CI oficial, apertura privada y preparación operativa (ver 1.4) | 1.5 | 1.5 | 1.25 | **4.25** | N5A–N5D; N1 en staging (autorización) |

**Suma:** 5.75 + 2.5 + 2.75 + 1.5 + 4.25 = **16.75 jornadas**. Si A9 y A10 entran en N5A: 16.75 + 1.0 = **17.75 jornadas**.

Comprobación por columnas:
- BE: 3.0 + 1.25 + 1.25 + 0 + 1.5 = 7.0
- FE: 2.0 + 0.75 + 1.0 + 1.25 + 1.5 = 6.5
- R2: 0.75 + 0.5 + 0.5 + 0.25 + 1.25 = 3.25
- Total: 7.0 + 6.5 + 3.25 = 16.75 ✓

No incluye las esperas de terceros: la Auditoría Maestra, la revisión legal ni las ventanas de despliegue.

> **Corrección de la propuesta anterior.** La cifra de 11.25 jornadas de N4 no contaba la revisión independiente de cada bloque, la apertura privada, la preparación operativa ni los requisitos legales. Estas 16.75 sustituyen a aquellas 11.25.

### 1.3 ¿Adelantar A9 y A10? Recomendación: sí, dentro de N5A

**Problema de las ofertas antiguas:**
- La lista de Central trae las 200 ofertas más recientes por fecha de publicación.
- Una oferta antigua con un reporte nuevo aparece en Reportes, pero su detalle se busca en la lista. Si la organización tiene más de 200 ofertas, Central **no puede abrirla ni actuar sobre ella**.
- Sin `closedReason` ni el número de aceptadas, la pantalla ofrece «Cerrar por ETNARA» o «Retener» con un aviso de que el servidor puede rechazarlo.

**Recomendación:**
- **A10 (oferta por id):** permite moderar cualquier oferta reportada, sin importar su antigüedad.
- **A9 (closedReason y aceptadas):** elimina las acciones condicionales.
- Encajan en N5A porque la auditoría de decisiones también necesita mostrar «cerrada por ETNARA o por la organización».

**Contratos (solo se añade):**
- `GET /platform/network/offers/:id`: la misma forma que una fila de la lista, más `closedReason` y `acceptedApplications`.
- Los dos campos también se añaden a la lista.

**Costo:** +1.0 jornada.

### 1.4 N5E · integración real, apertura privada y preparación operativa (correcciones 6, 8 y 9)

**Integración real (corrección 6).** En staging, con autorización, con N1 y N5 desplegados allí y datos ficticios. Cubre:
- los flujos de N2;
- los 14 de N3;
- **los 15 de N4**;
- **todos los flujos nuevos de N5**:
  - N5A: F16–F19;
  - N5B: aviso de vencimiento y paginación;
  - N5C: liberar una solicitud aceptada; pausar y reanudar por la organización;
  - N5D: comprobación visual y de accesibilidad.

Se usan usuarios de prueba de cada rol (cuidadora, administración, Central) y permisos reales (RLS y roles). La tarea periódica se ejecuta de verdad, con SHIFT_BOARD encendido **solo en staging**, con autorización. Se mide si cumple cada flujo.

**CI oficial.**
- Fusión en orden N2 → N3 → N4 hacia main, cambiando la base de cada PR para que corra la CI de GitHub; o bien autorización para el PR #333 del backend y una ampliación equivalente en el frontend (CI para PR apilados).
- Los verificadores de backend de N5 entran en la CI.

**Apertura privada antes de la comercial (corrección 8).**
- Las reglas de N2 prohíben datos ficticios en producción, así que la apertura privada se hace **en staging**.
- Participan Rafa y un grupo interno pequeño, con organizaciones y cuidadoras ficticias, durante unos días.
- Se recorre un guion de uso real: publicar, solicitar, reportar, moderar, revocar identidad, cerrar y contratar.
- Lo que se encuentre se corrige antes de la comercial.
- **Criterio de salida:** sin hallazgos bloqueantes ni importantes, con la auditoría completa y legible.
- Si después quieres un piloto en producción con organizaciones reales y verificadas, es una decisión aparte, con su propia autorización de activación.

**Requisitos legales, consentimientos y verificación (corrección 9).** Son una lista de comprobación previa a la activación. No soy abogado: cada punto necesita revisión legal profesional.

1. **Términos de Network para organizaciones y para cuidadoras:**
   - ETNARA no es empleador ni garantiza la paga ni las condiciones;
   - responsabilidades de la organización al publicar;
   - prohibición de cobrar a la cuidadora.
2. **Consentimiento NETWORK_APPLICATIONS** (versión publicada en `caregiver_legal_document_versions`): qué se comparte, con quién, por cuánto tiempo y cómo se retira.
3. **Aviso de privacidad actualizado:** reportes, auditoría, conservación de datos y derechos de acceso y rectificación.
4. **Política de reportes y moderación:** motivos, plazos de revisión, protección de quien reporta y vías de apelación de la organización.
5. **Procedimiento de verificación de organizaciones:**
   - quién verifica;
   - qué documentos originales se revisan: Registro de Comerciante e identificación del representante como obligatorios, más el registro de la entidad o la licencia cuando aplique;
   - el registro de la decisión;
   - la renovación antes del vencimiento;
   - la revocación.
6. **Conservación de la auditoría:** plazo y base legal. Mientras no haya decisión, no se borra nada.
7. **Autorizaciones de activación, por escrito y separadas:**
   - despliegue de N1 (#349);
   - fusión de cada bloque;
   - encender SHIFT_BOARD en staging;
   - apertura privada;
   - encender SHIFT_BOARD en producción para la apertura comercial;
   - y, aparte, **cualquier edición de productos desde Central** (corrección 10).

**Preparación operativa:**
- Guía de operación de Central: cómo moderar, cuándo retener y cómo revocar.
- Plan de respaldo antes de cada migración: copia del volumen y respaldo lógico cifrado.
- Simulacro de vuelta atrás en staging.
- Alertas de errores de las rutas de Network.
- Lista de activación y de reversa del interruptor.

### 1.5 Reglas que se mantienen en todos los bloques

- **N1 congelado (corrección 2).** Nada de N5 modifica `198_network_job_offers.sql` ni el PR #339:
  - todo va en migraciones nuevas, que solo **añaden**;
  - las funciones de 198 no se redefinen: se envuelven con funciones nuevas (sección 2.3).
- **Productos en solo lectura (corrección 10)** hasta una autorización separada. Ningún bloque de N5 añade la edición.
- **Compatibilidad entre versiones (corrección 5).**
  - Cada cambio de contrato solo añade.
  - El frontend comprueba qué admite el backend antes de usarlo (sección 2.4).
  - Un cambio de los obligatorios a «exigidos» se hace en un segundo paso, cuando ya no quede ningún frontend antiguo en uso.

---

## Parte 2 · Plan detallado de N5A: auditoría administrativa (A1, A2, A3 y A8)

### 2.1 Objetivo

Que **cada decisión administrativa de ETNARA Central sobre Network quede registrada y se pueda consultar**: quién, cuándo, qué, sobre qué, con qué resultado y por qué. Eso incluye:
- pausar, reanudar y cerrar ofertas;
- mantener y descartar reportes;
- cambiar los límites.

Condiciones:
- un registro **de solo adición**;
- **sin permitir identificar a quien reporta**;
- con **motivos obligatorios** al mantener y al descartar reportes (corrección 4).

### 2.2 Migración 212 · `212_network_admin_audit.sql` (solo añade; 198 no se toca)

**1. Tabla nueva `network_admin_decisions`.** Registro de decisiones de Central.

| Columna | Tipo | Regla |
|---|---|---|
| `id` | bigserial PK | |
| `occurred_at` | timestamptz | `DEFAULT now()` |
| `actor_user_id` | uuid NOT NULL | Siempre una persona de Central (`app_network_require_central()`) |
| `kind` | text | `OFFER_ACTION`, `REPORT_REVIEW` o `SETTINGS_CHANGE` |
| `organization_id`, `offer_id`, `report_id` | uuid NULL | **Sin claves foráneas**, como `network_events`: así borrar una oferta nunca arrastra ni bloquea la auditoría |
| `action` | text | `PAUSE`, `RESUME`, `CLOSE`, `UPHELD`, `DISMISSED` o `SET` |
| `result` | text NULL | Estado de la oferta **después** de la acción, según el servidor (`PUBLISHED`, `EXPIRED`, `PAUSED`, `CLOSED`). Así queda constancia de «liberar» que terminó en «vencida» |
| `reason` | text NOT NULL | 10–300 caracteres tras `btrim` (CHECK). Obligatorio en todas las decisiones de N5A |
| `batch_of_report_id` | uuid NULL | Al mantener un reporte, los demás pendientes de la misma oferta se marcan «en bloque con» ese reporte |
| `before_values`, `after_values` | jsonb NULL | Solo para `SETTINGS_CHANGE`: los tres números. CHECK: objeto con esas tres claves enteras y nada más |

**2. Columnas nuevas en `network_offer_reports`** (solo se añaden):
- `review_reason text NULL CHECK (review_reason IS NULL OR char_length(btrim(review_reason)) BETWEEN 10 AND 300)`;
- `review_batch_of uuid NULL`.

Los reportes ya revisados con 198 se quedan con `review_reason` en NULL, que se muestra como «sin motivo (decidido antes de N5A)».

**3. Solo adición (corrección 3).**
- `network_admin_decisions`:
  - trigger `BEFORE UPDATE OR DELETE` por fila y trigger **`BEFORE TRUNCATE`** por sentencia. Ambos lanzan `NETWORK_AUDIT_APPEND_ONLY`;
  - `ENABLE` y `FORCE ROW LEVEL SECURITY`;
  - `REVOKE ALL` de `PUBLIC` y de `app_runtime`, también de la secuencia;
  - solo se escribe y se lee mediante funciones `SECURITY DEFINER`.
- **También se cierra un hueco de 198 sin tocar su archivo:** se añade el trigger `BEFORE TRUNCATE` a `network_events`. Hoy `TRUNCATE` se salta el trigger por fila.
- **Límite que se documenta:** el dueño de las tablas (el usuario de migraciones) podría desactivar un trigger. No es un rol operativo. Las pruebas lo dejan registrado, y conviene una alerta de base de datos en N5E.

**4. Funciones nuevas.** Las de 198 **no se redefinen**: las nuevas **envuelven** a las de 198, así que no se duplica lógica.

- **`app_platform_network_offer_action_v2(offer, action, reason)`**
  1. Exige Central y un motivo de 10–300.
  2. Llama a `app_platform_network_offer_action` (198).
  3. Lee el estado resultante.
  4. Inserta la decisión con `result`.

  Todo en la misma transacción: si la acción falla, no queda registro.
- **`app_platform_network_review_report_v2(report, decision, reason)`**
  1. Exige un motivo de 10–300 para **mantener y para descartar**.
  2. Si es UPHELD, toma antes la lista de pendientes de la oferta.
  3. Llama a la función de 198.
  4. Escribe `review_reason` en el reporte decidido y `review_batch_of` en los que se cerraron en bloque.
  5. Inserta una decisión por cada reporte afectado.
- **`app_platform_network_set_settings_v2(offers, applications, threshold, reason)`**
  1. Lee los valores anteriores.
  2. Llama a la función de 198.
  3. Inserta una decisión con los valores de antes y de después y el motivo.
- **`app_platform_network_audit(p_org, p_offer, p_kinds text[], p_from, p_to, p_before_id, p_limit)`** (lectura, solo Central)
  - Hasta 100 filas por página, con paginación por `id` descendente.
  - Une cuatro fuentes:
    - (a) `network_admin_decisions`, con el correo del actor y el motivo;
    - (b) los eventos **administrativos y de sistema** de `network_events`;
    - (c) las verificaciones y revocaciones de identidad (`organization_identity_verifications`);
    - (d) los cambios de productos (`organization_product_events`, solo lectura).
  - **Protección de quien reporta y de las cuidadoras:**
    - Los eventos que origina una cuidadora **no se devuelven**: `APPLICATION_SUBMITTED`, `APPLICATION_ACCEPTED*`, `APPLICATION_CONSENT_REVOKED*`, las retiradas y `OFFER_REPORTED`. No son decisiones administrativas, y sus horas permitirían cruzar quién reportó.
    - `OFFER_PAUSED_REPORTS` sale **sin actor y solo con el día**.
    - Las decisiones de moderación nunca contienen ni enlazan la identidad de quien reportó. Solo llevan el id del reporte, que no da acceso a quien lo hizo.
    - La nota del reporte **no** entra en la auditoría.
    - `reporter_user_id` no aparece en ninguna salida. Una prueba lo comprueba por columnas y por valores.
- **`GRANT EXECUTE`** a `app_runtime`, solo para las funciones nuevas que usan las rutas de Central. Las funciones de 198 conservan sus permisos.

**5. Índices:** `network_admin_decisions (organization_id, id DESC)`, `(offer_id, id DESC)` y `(kind, id DESC)`.

### 2.3 Contratos de las rutas (corrección 5: compatibles en ambos sentidos)

| Ruta | Hoy (198) | Con N5A | Compatibilidad |
|---|---|---|---|
| `GET /platform/network/settings` | `{settings}` | `{settings, capabilities: {auditV2: true}}` | Solo añade: N4 lo ignora |
| `POST /platform/network/offers/:id/action` | `{action, reason}`; el motivo se valida y **no se guarda** | El mismo cuerpo; ahora llama a `_v2` y **guarda el motivo** | Contrato idéntico. N4 queda auditado sin cambiar nada |
| `POST /platform/network/flags/:id/review` | `{decision}` estricto | **Fase 1:** `{decision, reason?}`. Con `reason` (10–300) llama a `_v2`; sin él, a la de 198, sin motivo. **Fase 2:** `reason` obligatorio, o 400 `REASON_REQUIRED` | La fase 1 acepta los dos frontends. La 2 llega en un PR pequeño cuando N4 ya no se sirva en ningún lado (comprobado por versión publicada) |
| `PUT /platform/network/settings` | Tres números, estricto | **Fase 1:** `reason?` opcional; con motivo llama a `_v2`. **Fase 2:** obligatorio | Igual |
| `GET /platform/network/flags` | Sin datos de revisión | Añade `reviewedAt`, `reviewerEmail`, `reviewReason` y `reviewBatchOf`. **Nunca** quién reportó | Solo añade |
| `GET /platform/network/audit` | — | Nueva, con filtros `organizationId`, `offerId`, `kind`, `from`, `to`, `before` y `limit` ≤ 100. Devuelve `{items, nextBefore}` | Nueva. Un 404 indica al frontend que el backend es anterior |
| (opción N5A+) `GET /platform/network/offers/:id` y campos `closedReason` y `acceptedApplications` | — | Nueva, más campos que solo se añaden | Ídem |

**Frontend N5A.** Detecta `capabilities.auditV2`:

- **Si está:**
  - pide el motivo en la moderación, con un campo de 10–300 obligatorio para mantener y para descartar;
  - pide el motivo al cambiar los límites;
  - la pantalla de Auditoría muestra el registro con filtros y paginación;
  - el detalle de la oferta muestra su «historial de decisiones»;
  - los textos dicen «el motivo queda registrado».
- **Si no está** (backend 198 sin N5A): se comporta exactamente como N4, con los avisos A1, A2, A3 y A8.

Así ninguna combinación de versiones rompe nada ni afirma algo que no es cierto.

### 2.4 Orden de despliegue (cuando haya autorización; nada de esto se ejecuta ahora)

1. N1 (198) desplegado, tras el Issue #349 y su autorización.
2. Backend N5A, fase 1 (212 y rutas que aceptan los dos cuerpos). Antes: copia del volumen y respaldo lógico cifrado.
3. Frontend N5A, que detecta `auditV2`.
4. Backend N5A, fase 2 (motivos exigidos), cuando ya no quede ningún frontend antiguo en uso.

### 2.5 Riesgos

| Riesgo | Mitigación |
|---|---|
| Deducir quién reportó cruzando horas | Los eventos de cuidadoras se excluyen; los de reportes salen solo con el día; la nota no entra. Pruebas específicas de no exposición |
| Un rol con privilegios altera la auditoría | Triggers para UPDATE, DELETE y TRUNCATE; sin permisos para `app_runtime`; RLS forzada. El dueño de las tablas queda como riesgo documentado, con alerta propuesta para N5E |
| La lógica de 198 y la de la v2 se separan | La v2 llama a la de 198 y no copia reglas. Las pruebas de 198 se repiten con 212 aplicada |
| Ventana de la fase 1 (motivo opcional) | Corta, y documentada; el frontend N5A siempre envía el motivo. La fase 2 la cierra |
| 212 aplicada sin 198 | No puede pasar en orden normal (198 < 212). La 212 comprueba al inicio que existen los objetos de 198 y aborta con un mensaje claro |
| Crecimiento del registro | Índices y paginación. La conservación depende de la decisión legal (1.4, punto 6); mientras tanto no se borra |
| Conflicto con trabajos paralelos | Reserva de 212–214, comprobada con `check_migration_prefixes.py` en la CI |
| Interferir con la Auditoría Maestra | Nada de N5A se despliega antes de #349; el PR queda en borrador |

### 2.6 Vuelta atrás

- **Código:** volver a la versión anterior del backend; las rutas regresan a las funciones de 198. El frontend N5A detecta que falta `auditV2` y se comporta como N4.
- **Base de datos:** `ops/212_network_admin_audit.rollback.sql`, siguiendo el patrón de 197, 198 y 211.
  - Retira las funciones nuevas y el trigger de TRUNCATE de `network_events`, y quita los permisos.
  - **No borra datos:** la tabla `network_admin_decisions` y las columnas nuevas de reportes se quedan, sin uso, para no destruir evidencia.
  - Borrarlas exige una autorización expresa y un respaldo previo.
- **Simulacro:** aplicar 212, revertir y volver a aplicar en una base PostgreSQL 18 local desechable. Se verifica que los datos sobreviven y que 198 sigue funcionando.

### 2.7 Pruebas

**Backend.** Nuevo `scripts/verifyNetworkAudit212.ts`, sobre PostgreSQL 18 local desechable, con datos ficticios, como `app_runtime` y con RLS real. Unas 45 comprobaciones:
1. **Solo adición:**
   - UPDATE, DELETE y TRUNCATE fallan en `network_admin_decisions` y en `network_events`, con `app_runtime` y con el dueño mientras el trigger esté activo;
   - el acceso directo a las tablas está denegado;
   - las funciones exigen ser Central: una organización o una cuidadora reciben `PLATFORM_ADMIN_REQUIRED`.
2. **A1:** cada acción (PAUSE, RESUME publicada, RESUME vencida → `result` EXPIRED, CLOSE) guarda el motivo y el resultado. Una acción rechazada (`NETWORK_ACTION_INVALID`) no deja registro.
3. **A2:**
   - motivo obligatorio para mantener y para descartar;
   - al mantener, una fila por reporte afectado, con `batch_of`;
   - `review_reason` en el reporte;
   - los reportes ya revisados con 198 se muestran sin motivo.
4. **A8:** valores anteriores y nuevos más el motivo; fuera de rango falla sin dejar registro.
5. **A3:**
   - filtros, paginación y orden;
   - las cuatro fuentes;
   - **ninguna salida contiene `reporter_user_id`, su correo ni la nota**, comprobado por columnas y por valores conocidos de la prueba;
   - los eventos de cuidadoras no aparecen;
   - los de reportes salen solo con el día.
6. **Compatibilidad:**
   - los cuerpos de N4 siguen funcionando en la fase 1;
   - la fase 2 rechaza la falta de motivo con `REASON_REQUIRED`;
   - las respuestas solo añaden campos.
7. **198 intacto:** su verificador completo pasa igual con 212 aplicada.
8. **Vuelta atrás:** aplicar, revertir y volver a aplicar; los datos se conservan.

**Frontend.**
- Pruebas unitarias y de código:
  - detección de `auditV2`;
  - motivos 10–300;
  - textos honestos según la versión;
  - ningún dato de quien reporta.
- Navegador, con el backend ficticio en las dos versiones (con y sin `auditV2`):
  - **los 15 flujos de N4 se repiten**;
  - flujos nuevos:
    - F16: moderar con motivo, incluido mantener en bloque;
    - F17: auditoría con filtros, paginación e historial de una oferta;
    - F18: límites con motivo, sus valores anteriores y nuevos, y el conflicto;
    - F19: compatibilidad con un backend sin N5A.
- Capturas, accesibilidad con axe en 5 tamaños, regresión contra N4 y CI equivalente en un clon limpio.

**Integración real:** entra en N5E (los 15 de N4 más F16–F19).

### 2.8 Revisión independiente

- **R2 de backend**, centrada en seguridad SQL:
  - solo adición;
  - RLS y permisos;
  - no exposición de quien reporta;
  - compatibilidad;
  - vuelta atrás.
- **R2 de frontend:** las condiciones de N4, más la honestidad de los textos según la versión.
- Después, revisión **solo de las correcciones**, sin revisiones generales nuevas.

### 2.9 Costos

- **Desarrollo y pruebas:** US$0. Todo es local (PostgreSQL 18 desechable y navegador), sin recursos nuevos en Railway.
- **N5E (staging):** los recursos temporales que haga falta crear necesitan tu autorización previa, con un presupuesto que se informará antes; los de N1 costaron menos de US$0.05.
- **Producción:** el almacenamiento de la auditoría es despreciable (filas cortas).

### 2.10 Entregables de N5A (cuando se apruebe)

- PR del backend en borrador, apilado sobre #339: migración 212, su vuelta atrás, las rutas y el verificador.
- PR del frontend en borrador, apilado sobre N4.
- Evidencia de pruebas, capturas, accesibilidad y regresión.
- Revisiones independientes.
- Riesgos residuales y costos.

## Decisiones que necesito para N5A

1. ¿Reservar 212, 213 y 214 para N5? ¿Autorizas el commit de solo documentación en el backlog del backend que deja escrita la reserva?
2. ¿Incluir A9 y A10 en N5A (+1.0 jornada)? Lo recomiendo.
3. ¿Despliegue en dos fases para los motivos obligatorios (primero opcionales, después exigidos)? Lo recomiendo por la compatibilidad.
4. ¿Excluir de la auditoría los eventos que origina la cuidadora (solicitar, aceptar, retirar, reportar)? Lo recomiendo para proteger a quien reporta. La alternativa es mostrarlos sin actor y solo con el día.
