# N4 · ETNARA Network en ETNARA Central — plan de implementación (para aprobación)

- **Fecha:** 14-dic-2026.
- **Autorizado (19:40):** solo preparar el plan. No se escribe código hasta que se apruebe.
- **Aprobado (20:16)** con condiciones: productos en solo lectura **sin** variable de compilación (sustituye la propuesta de §10.1); A1, A2, A3 y A8 obligatorias antes de la apertura comercial, A5 y A6 de prioridad alta, y A4 y A7 de prioridad media. Implementado en la rama `claude/n4-network-central`.
- **Rama:** `claude/n4-network-central-plan`, apilada sobre N3 (`b1c8c1a`) sin modificarlo. Solo contiene este plan.
- **Contratos:** backend N1 en `84aeac1` (migración 198) y migración 197 (productos), leídos en solo lectura.
- **Sin tocar:** N1, N2, N3, producción, staging, respaldos e interruptores.

## 0. Principio

N4 solo usa lo que el backend ya permite. Todo lo que haría falta y no existe está en §8, como **ampliación propuesta para aprobación posterior**: no se implementa ni se simula en la interfaz.

## 1. Quién y dónde

- **Permiso:** solo ETNARA Central (`app_network_require_central` → `app_is_superadmin`; en las rutas, 403 `PLATFORM_ADMIN_REQUIRED`). La interfaz usa el `PlatformGuard` existente. Ninguna organización ve estas pantallas.
- **Dónde:**
  - Nueva sección **«Network»** en el portal de Central (`PlatformLayout`, `/platform/network`), con pestañas.
  - Una tarjeta **«Productos»** y otra **«Identidad Network»** en la ficha de organización de `/platform/organizations`, junto a la tarjeta de funciones que ya existe.
- **Interruptor:** las rutas de Central **no** dependen de SHIFT_BOARD («funcionan para preparar»). Con N1 desplegado, Central podría verificar identidades y fijar límites antes de encender Network.
- **Ojo:** la ruta de productos (`/platform/organizations/:id/products`, migración 197) **ya está en producción**. Fusionar N4 daría a Central una pantalla para cambiar productos reales. Ver la condición 1 de §10.

## 2. Contratos que se usarán (existentes)

| Necesidad | Ruta (método) | Cuerpo / consulta | Respuesta y reglas del servidor |
|---|---|---|---|
| Límites operativos | GET / PUT `/platform/network/settings` | `{maxActiveOffersPerOrg 1–500, maxActiveApplicationsPerCaregiver 1–200, reportPauseThreshold 1–20}` (estricto) | `{settings: {…, updatedAt}}`. Registra el evento SETTINGS_UPDATED y quién lo cambió (`updated_by_user_id`) |
| Supervisión de ofertas | GET `/platform/network/offers?organizationId&status` | `status` ∈ PUBLISHED, PAUSED, FILLED, CLOSED, EXPIRED (nunca DRAFT) | Hasta **200**: organización, estado, título, municipio, inicio, paga, plazas, nº de solicitudes, **reportes pendientes**, motivo de pausa, publicada y vence |
| Pausar, reanudar o cerrar | POST `/platform/network/offers/:id/action` | `{action: PAUSE \| RESUME \| CLOSE, reason 10–300}` | Las reglas de `app_platform_network_offer_action` están en §4. Error: 409 `NETWORK_ACTION_INVALID` |
| Reportes | GET `/platform/network/flags?status` | `status` ∈ PENDING, UPHELD, DISMISSED | Hasta **200**: oferta, organización, motivo, nota, estado, fecha, pendientes de la oferta, si cuenta para la pausa. **Nunca quién reportó** |
| Moderar un reporte | POST `/platform/network/flags/:id/review` | `{decision: UPHELD \| DISMISSED}` | Con UPHELD se cierran **todos** los pendientes de la oferta y se cierra la oferta (avisa a la organización). Con DISMISSED, ver §4. Error: 409 `NETWORK_REPORT_ALREADY_REVIEWED` |
| Identidad de una organización | GET `/platform/organizations/:id/network-identity` | — | Historial de hasta 20 verificaciones: evidencia (tipo, emisor, **últimos 4**, vence), vence, verificada por (correo), revocada por, motivo y si está vigente |
| Verificar identidad | POST `…/network-identity` | `evidence[1–6]` de tipo MERCHANT_REGISTRY, LEGAL_ENTITY_REGISTRY, LICENSE o REPRESENTATIVE_ID, con `issuer` y `refLast4` / `expiresOn` opcionales; `expiresOn` opcional | **Obligatorias:** Registro de Comerciante e identificación del representante. Vencimiento obligatorio, como máximo a 5 años (`NETWORK_IDENTITY_EXPIRY_REQUIRED`), y no vencido (`NETWORK_IDENTITY_EXPIRED`). La verificación anterior queda revocada («Reemplazada…»). Proveedor independiente: `PRODUCT_NOT_AVAILABLE_FOR_MODALITY`. **Nunca se suben copias** |
| Revocar identidad | POST `…/network-identity/revoke` | `{reason 10–300}` | `{offersPaused: n}`: pausa sus ofertas por motivo IDENTITY |
| Productos | GET / PUT `/platform/organizations/:id/products` | `{care, network, reason 10–300}` (estricto; al menos uno) | GET devuelve `{care, network, networkAvailable, carePendingOperations, history[50]}`, con actor, motivo y fecha. Apagar Care con operaciones vivas da 409 `CARE_HAS_ACTIVE_OPERATIONS` con **conteos** (nunca datos). Proveedor independiente: solo Care |
| Organizaciones | GET `/platform/organizations` | — | id, nombre, tipo, estado, creada y archivada. **No** incluye productos ni identidad |
| Aviso a Central | Notificación `NETWORK_REPORT_PENDING` (entidad `network_offer`) | — | Llega a cada administrador de plataforma con cada reporte nuevo. El servidor responde «Notificación»; N4 le pone texto y destino |

## 3. Pantallas propuestas (identidad visual del portal de Central; móvil, tablet y escritorio)

| # | Pantalla | Contenido |
|---|---|---|
| C1 | **Network · Resumen** | Indicadores calculados en el cliente con las listas existentes (ver §6), con aviso de límite si alguna lista llega a 200. Enlaces a reportes pendientes y ofertas en pausa |
| C2 | **Ofertas publicadas** | Filtros por estado y organización; tabla en escritorio y tarjetas en móvil; reportes pendientes destacados. Al abrir: datos de la oferta y acciones **solo si la regla de §4 lo permite**, cada una con motivo obligatorio (10–300) y una confirmación que dice su efecto exacto |
| C3 | **Reportes** | Pestañas Pendientes, Mantenidos y Descartados, agrupados por oferta, con el motivo, la nota (aviso: «texto escrito por quien reportó; puede contener opiniones») y cuántos cuentan para la pausa. Acciones «Mantener (cierra la oferta)» y «Descartar» con su efecto. **Quien reporta nunca aparece**: la API no lo da y la pantalla no lo pide |
| C4 | **Identidad Network** (ficha de organización) | Estado vigente, vencimiento e historial (quién verificó y quién revocó, con motivo). Formulario de verificación: tipos de evidencia, emisor, últimos 4 caracteres y vencimiento. Explica que no se guardan copias y que el Registro de Comerciante y la identificación del representante son obligatorios. Revocar, con motivo y aviso: «pausará N ofertas» (el número lo devuelve el servidor después) |
| C5 | **Productos** (ficha de organización) | Care y Network, con motivo obligatorio. Si apagar Care da 409, muestra los conteos de operaciones vivas que hay que cerrar antes. Avisa de los efectos según 197 y 198: sin Network, las ofertas se pausan como NETWORK_OFF; sin Care, las contrataciones IN_ETNARA pendientes no se pueden confirmar. Historial con actor y motivo. Proveedor independiente: Network no disponible |
| C6 | **Límites operativos** | Los tres límites, con sus rangos, la fecha del último cambio y una confirmación que explica el efecto. Ejemplo: bajar el umbral de reportes no pausa ofertas por sí solo; se aplica en el próximo reporte |
| C7 | **Auditoría disponible** | Solo lo que hoy se puede leer: historial de identidad (actor y motivo), historial de productos (actor y motivo), estado de los reportes y último cambio de límites. Avisa con claridad de que las acciones sobre ofertas y la moderación **no tienen motivo consultable** (ver §8, A1–A2) |
| C8 | **Estados** | Cargando, sin permiso (403), N1 no desplegado (las rutas de Network responden 404), sin conexión, vacío, error con reintento y listas truncadas a 200 |

## 4. Reglas de N1 que la interfaz respeta (no se ofrece lo que el servidor rechaza)

- **PAUSE** (Central): en una oferta PUBLISHED, en una PAUSED por IDENTITY, NETWORK_OFF o SUSPENDED (pasa a «retenida por Central»), o en una EXPIRED con alguna solicitud ACCEPTED viva. El resto da `NETWORK_ACTION_INVALID`.
- **RESUME** (Central): solo en una PAUSED por CENTRAL o REPORTS.
  - Con la oferta vigente, identidad verificada, Network activo y la organización activa, vuelve a PUBLISHED.
  - Si ya venció, **vence** (no se reabre). La interfaz lo dice antes de confirmar.
  - Una pausa por IDENTITY, NETWORK_OFF o SUSPENDED la reanuda la organización (N3), no Central.
- **CLOSE** (Central): DRAFT, PUBLISHED, PAUSED, FILLED o EXPIRED, o CLOSED por la organización, que pasa a «cerrada por ETNARA» y bloquea los contactos. Termina las solicitudes abiertas y avisa a la organización.
- **Reporte UPHELD:** cierra la oferta y todos sus reportes pendientes.
- **Reporte DISMISSED:** si la pausa era por REPORTS y el número de reportantes distintos pendientes queda por debajo del umbral, se republica si sigue vigente y en regla, o **vence** si ya pasó. Si no, no cambia nada más.
- **Reportes:** solo cuentan para la pausa los de cuentas con más de 48 h (`counts_for_pause`); hay un máximo de 5 al día por persona. La pantalla muestra esta información y no la reinterpreta.
- **Tiempo:** la interfaz no usa el reloj del dispositivo para decidir. «Vence» y «vigente» llegan del servidor (`current` en identidad; estado de la oferta).

## 5. Protección de datos y de quien reporta

- La lista de reportes no trae la identidad de quien reporta y la auditoría general la guarda sin actor (198, B3). N4 no añade ninguna vía para deducirla: no cruza horas con otras listas y no muestra el detalle de la cuenta.
- La nota del reporte se muestra solo en Central, sin copiarla a ningún otro lugar.
- Las evidencias de identidad son solo metadatos (los últimos 4 caracteres). El formulario no admite archivos.
- Nada se guarda para uso sin conexión: las rutas `/platform/*` no están en `OFFLINE_READABLE`.
- **Datos ficticios:** solo en `scripts/n4-capturas`, con la marca N4_FICTICIO comprobada en `src/` y `dist/`, como en N2 y N3.

## 6. Indicadores operativos con los contratos existentes

Se calculan en el cliente, sin endpoint nuevo:
- ofertas por estado (PUBLISHED, PAUSED con su motivo, FILLED, CLOSED y EXPIRED);
- ofertas con reportes pendientes;
- reportes pendientes por motivo, y cuántos cuentan para la pausa;
- solicitudes por oferta (total, no por estado);
- organizaciones con Network.

**Límite:** cada lista trae como máximo 200 filas. Si llega a 200, el indicador se marca «200 o más» y no se extrapola.

Saber qué organizaciones tienen la identidad vigente o a punto de vencer exige una llamada por organización (`/network-identity`). Solo se hará bajo demanda en la ficha, no en el resumen; ver la ampliación A3.

## 7. Dependencias

| Dependencia | Estado | Efecto |
|---|---|---|
| N1 desplegado (198) | Congelado, sujeto al Issue #349 | Sin 198, las rutas de Network no existen: estado C8. Productos (197) ya funciona |
| N3 (PR #348) | Cierre funcional aprobado; congelado en `b1c8c1a` | N4 se apila sobre N3 para reutilizar `networkRules` y `networkAdminRules` (etiquetas, estados, nombres de credenciales). No modifica N2 ni N3, salvo añadir el aviso `NETWORK_REPORT_PENDING` en la campana, con el mismo tipo de cambio mínimo que en N3 |
| CI oficial e integración real | Registradas como obligatorias antes de fusionar o activar | Igual para N4 |
| Accesibilidad compartida (#347) | PR aparte pendiente de autorización | El portal de Central comparte la barra y el menú |

## 8. Ampliaciones del backend necesarias (NO incluidas; para aprobación posterior)

| # | Ampliación | Por qué |
|---|---|---|
| **A1** | **Guardar el motivo** de las acciones de Central sobre ofertas (PAUSE, RESUME y CLOSE) | 198 exige el motivo (10–300) pero **no lo guarda**: solo registra el evento `CENTRAL_<acción>` con el actor. Sin esto, la auditoría de decisiones queda incompleta |
| **A2** | Motivo opcional al moderar un reporte (UPHELD o DISMISSED) | Hoy la moderación no tiene motivo |
| **A3** | Lectura de la auditoría `network_events` para Central (filtros por organización, oferta, evento y fechas), sin exponer reportantes | La tabla existe y no se puede leer |
| **A4** | Lista de organizaciones con productos e identidad (vigente o vence el …) | Evita una llamada por organización; permite el indicador «identidades por vencer» |
| **A5** | Aviso a Central de identidades a 30 días de vencer | Hoy solo se avisa a la administración de la organización |
| **A6** | Paginación de ofertas y reportes (más de 200) | Las listas se truncan |
| **A7** | Indicadores agregados (por estado, periodo y municipio) | Para no calcular en el cliente sobre listas truncadas |
| **A8** | Historial de cambios de límites (valor anterior, nuevo, actor y motivo) | Hoy solo queda el último valor y quién lo cambió |
| — | Prioridades altas ya registradas (N3): liberar una sola solicitud aceptada y pausa voluntaria de la organización | Afectan a la moderación de Central |

## 9. Pruebas y regresión

- **Reglas puras ejecutadas:** acciones por estado (§4), validación de evidencias, motivos y límites, indicadores con truncado y textos de efecto.
- **Pruebas de código fuente:** ningún dato de reportante, sin almacenamiento local y solo las rutas de §2.
- **Navegador, con interacción real** y backend ficticio que aplica las reglas de §4:
  - verificar y revocar una identidad;
  - cambiar productos, incluido el 409 con conteos;
  - pausar, reanudar (vigente y vencida) y cerrar;
  - moderar UPHELD y DISMISSED (republica o vence);
  - límites;
  - avisos `NETWORK_REPORT_PENDING`;
  - permisos (una organización que intenta entrar: 403 o redirección).
- **Capturas** en móvil, tablet y escritorio, y **accesibilidad** con axe-core en 5 tamaños.
- **Regresión píxel a píxel contra main** del portal de Central existente (resumen, organizaciones, torre y contratos). La única diferencia admitida es la entrada «Network» y las tarjetas nuevas de la ficha. Se repite la regresión de agencias y de la cuidadora.
- **CI equivalente** en un clon limpio, y **revisión independiente R2** con revisión de sus correcciones.
- **Requisito antes de fusionar:** CI oficial e integración con el backend real en staging.

## 10. Condiciones que propongo

1. **Productos:** la tarjeta de productos cambia datos reales ya en producción. Propongo que solo se muestre si una variable de entorno de compilación del frontend está activa y que, por defecto, quede solo en lectura hasta una autorización expresa. No es un interruptor del backend.
2. Ninguna acción masiva: una decisión cada vez, con motivo y confirmación.

## 11. Estimación

| Bloque | Jornadas |
|---|---|
| Cliente, tipos y reglas de Central; aviso `NETWORK_REPORT_PENDING` | 0.5 |
| C1 Resumen e indicadores | 0.5 |
| C2 Ofertas y acciones | 0.75 |
| C3 Reportes y moderación | 0.5 |
| C4 Identidad (verificar, revocar, historial) | 0.75 |
| C5 Productos, con 409 y conteos | 0.5 |
| C6 Límites y C7 Auditoría disponible | 0.5 |
| Pruebas, interacción, capturas, accesibilidad y regresión | 0.75 |
| Revisión R2 y correcciones | 0.5 |
| **Total** | **≈ 5.25 jornadas** |

## 12. Decisiones que necesito

1. ¿Apilar N4 sobre N3 (lo recomiendo)?
2. ¿Sección «Network» en Central y tarjetas en la ficha de organización (lo recomiendo)?
3. ¿Productos solo lectura por defecto, con activación por variable de compilación (§10)? ¿O edición directa?
4. ¿Qué ampliaciones de §8 pasan a backlog prioritario? Recomiendo A1 y A3 (auditoría) antes de la apertura comercial.
