# N3 · Portal administrativo de ETNARA Network — plan de implementación (para aprobación)

- **Fecha:** 14-dic-2026.
- **Autorizado (18:08):** preparar el plan. No implementar hasta que se apruebe.
- **Rama:** `claude/n3-network-admin`, apilada sobre N2 (`89d7105`) sin modificarla. Solo contiene este plan.
- **Contratos:** backend N1 en `84aeac1` (migración 198), leído en solo lectura.
- **Datos:** exclusivamente ficticios.
- **Sin tocar:** N1, N2, producción, staging, respaldos e interruptores. Sin fusionar ni desplegar, y sin N4.

## 1. Alcance

Lo que una administradora de organización (rol `ORGANIZATION_ADMIN`, el único que admite el backend: `app_network_org_admin_users`) puede hacer con las rutas de 198:

| Área | Qué hace | Qué NO hace (fuera de N3 o no existe en N1) |
|---|---|---|
| Ofertas | Crear y editar borradores (N1 no tiene ruta para borrarlos; quedan como borradores, con un máximo de 100); vista previa; publicar con vencimiento opcional; reanudar una pausa de identidad, Network o suspensión; cerrar | Editar una oferta publicada (N1 solo deja editar borradores: `NETWORK_OFFER_NOT_EDITABLE`). Pausar desde la organización (no hay ruta: pausan Central o los reportes) |
| Plazas, horarios y paga | 1–20 plazas; inicio ≥ 1 h y ≤ 180 días; duración ≤ 24 h; por hora o por turno (de $1.00 a $100,000.00); total estimado | El total lo calcula el servidor; la pantalla solo lo anticipa |
| Solicitudes | Lista por oferta; perfil profesional; credenciales incluidas y autorizadas; preseleccionar, seleccionar (48 h) y rechazar | Ver solicitudes terminadas con perfil (el servidor lo oculta, regla B4) |
| Contratación | Confirmar: con Care se une al equipo; sin Care, «confirmada fuera de ETNARA», con el contacto compartido | Crear la membresía sin el consentimiento de unión (el servidor no lo permite) |
| Estados | Pausadas (con motivo), vencidas, cubiertas y cerradas | Distinguir «cerrada por Central» en la lista: `app_network_org_offers` no devuelve `closed_reason`; se sabe por el aviso NETWORK_OFFER_CLOSED_BY_CENTRAL (ver §7) |
| Care + Network frente a solo Network | Ver §3 | — |
| NETWORK_HIRE_MODE_CHANGED | Salida clara sin tocar consentimientos (§5) | Convertir la contratación en externa o incorporar a la cuidadora de forma automática |

## 2. Contratos de API (N1 · 84aeac1)

Todas las rutas son `/organizations/:organizationId/network/...`, con `requireAuth`. Con SHIFT_BOARD apagado responden `404 {error:"NOT_AVAILABLE"}` y la pantalla muestra «Muy pronto». La caché está desactivada (`no-store`).

| Método y ruta | Cuerpo | Respuesta |
|---|---|---|
| GET `/identity` | — | `{identityVerified}` |
| GET `/offers` | — | `{items: OrgOffer[]}` (máx. 200) |
| POST `/offers` | `offerSchema` | 201 `{id}` (borrador) |
| GET `/offers/:offerId` | — | `{offer: OrgOffer}` |
| PUT `/offers/:offerId` | `offerSchema` | `{id}` (solo borrador) |
| POST `/offers/:offerId/publish` | `{expiresAt?}` | `{status:"PUBLISHED", expiresAt}` (el servidor lo limita al inicio y a 30 días) |
| POST `/offers/:offerId/resume` | — | `{status:"PUBLISHED"}` |
| POST `/offers/:offerId/close` | — | `{status:"CLOSED"}` |
| GET `/offers/:offerId/applications` | — | `{items: OrgApplication[]}` |
| GET `/applications/:id/credentials` | — | `{items: OrgCredential[]}` |
| POST `/applications/:id/decision` | `{action: "SHORTLIST" \| "SELECT" \| "REJECT"}` | `{status}` |
| POST `/applications/:id/hire` | — | `{status:"HIRED", hireMode: "IN_ETNARA" \| "EXTERNAL"}` |
| GET `/applications/:id/contact` | — | `{contact:{phone, email}}`, o 404 `NETWORK_CONTACT_NOT_SHARED` |

**offerSchema (estricto):**
- `title` (5–80 caracteres) y `description` (≤ 1000, o null).
- `role`: uno de 5 valores.
- `careSetting`: DOMICILIO, HOGAR_ENVEJECIENTES o CENTRO_DIURNO.
- `municipality`.
- `startsAt` y `endsAt` (ISO con zona horaria).
- `payType` (HOURLY o PER_SHIFT) y `payAmountCents` (100–10,000,000).
- `seats` (1–20) y `requiredCredentialCodes` (≤ 10, códigos de `credential_types` con `wallet_enabled`).

**OrgOffer:** id, status (DRAFT, PUBLISHED, PAUSED, FILLED, CLOSED o EXPIRED), title, description, role, careSetting, municipality, startsAt, endsAt, payType, payAmountCents, estimatedTotalCents, seats, seatsTaken, hired, applicationsOpen, requiredCredentialCodes, publishedAt, expiresAt, pausedReason (REPORTS, CENTRAL, IDENTITY, NETWORK_OFF o SUSPENDED), closedAt y createdAt.

**OrgApplication:**
- id y status.
- createdAt, selectedAt, acceptanceDeadline, acceptedAt, hiredAt, hireMode y joinConsent.
- Perfil: displayName, residenceMunicipality, headlineRole, experienceBand, languages y bio. Valen null cuando la solicitud terminó.
- credentialsIncluded y contactShared.

**OrgCredential:** credentialTypeCode, credentialTypeName, issuingEntityName, issuedAt, expiresAt, status y verifiedByOrganization. Nunca incluye Ley 300 ni antecedentes. Con la Wallet apagada responde 409 `NETWORK_CREDENTIALS_UNAVAILABLE`.

**Errores que la interfaz traduce:**
- 400: `INVALID_PAYLOAD`, `INVALID_ID`, `NETWORK_OFFER_SCHEDULE_INVALID`, `NETWORK_OFFER_PAY_REQUIRED` y `NETWORK_OFFER_CREDENTIAL_INVALID`.
- 403: `PRODUCT_NOT_AVAILABLE`, `NETWORK_ADMIN_REQUIRED`, `NETWORK_FORBIDDEN` y `TENANT_ACCESS_DENIED`.
- 404: `NETWORK_OFFER_NOT_FOUND`, `NETWORK_APPLICATION_NOT_FOUND` y `NETWORK_CONTACT_NOT_SHARED`.
- 409: `NETWORK_OFFER_NOT_EDITABLE`, `NETWORK_OFFER_LIMIT`, `NETWORK_DRAFT_LIMIT`, `NETWORK_IDENTITY_REQUIRED`, `NETWORK_OFFER_NOT_RESUMABLE`, `NETWORK_OFFER_NOT_CLOSABLE`, `NETWORK_APPLICATION_STATE`, `NETWORK_OFFER_NOT_OPEN`, `NETWORK_OFFER_FULL`, `NETWORK_OFFER_PAUSED`, `NETWORK_ORGANIZATION_UNAVAILABLE`, `NETWORK_JOIN_CONSENT_REQUIRED`, `NETWORK_HIRE_MODE_CHANGED`, `NETWORK_CREDENTIALS_UNAVAILABLE` y `PRODUCT_NOT_AVAILABLE_FOR_MODALITY`.
- 422: `NETWORK_TEXT_NOT_ALLOWED`, con `category` (EMAIL, PHONE, HANDLE, HEALTH…) para decir qué quitar.
- 429: el límite de escritura.

**Avisos para la administración (198):** NETWORK_APPLICATION_RECEIVED, ACCEPTED, DECLINED y WITHDRAWN; NETWORK_CONSENT_REVOKED; NETWORK_SELECTION_EXPIRED; NETWORK_OFFERS_PAUSED; NETWORK_OFFER_CLOSED_BY_CENTRAL; NETWORK_IDENTITY_EXPIRING. Hoy el servidor responde «Notificación» para todos: N3 les pone texto y destino, como hizo N2.

**Productos de la organización:** `GET /me` ya devuelve `products: ["CARE" | "NETWORK"]` en el backend actual (197). El frontend todavía no lo lee; N3 empezará a leerlo. Si el campo no está, se trata como solo Care (cerrado por defecto).

## 3. Care + Network frente a solo Network

| | Care + Network | Solo Network |
|---|---|---|
| Dónde | Nueva sección «Network» en el portal de agencias (`/agency/network`), visible solo para la administración y solo si `products` incluye NETWORK | Portal propio y mínimo (`/organizacion/network`): cabecera, «Ofertas», avisos y cerrar sesión. **Ninguna** pantalla de Care, que respondería 403 PRODUCT_NOT_AVAILABLE |
| Entrada | `resolveExperienceRoute` no cambia | Si la organización activa no tiene CARE, la administración entra a `/organizacion/network` |
| Aceptación de la cuidadora | Consiente unirse (`joinConsent`) | Comparte teléfono o correo si quiere (`contactShared`) |
| Confirmar contratación | «Se unirá a tu equipo en ETNARA Care»; después, enlace a su ficha en Cuidadores | «Contratación confirmada fuera de ETNARA»; contacto visible 30 días |
| Proveedor independiente | Network no se ofrece (`PRODUCT_NOT_AVAILABLE_FOR_MODALITY`) | — |

El modo de cada solicitud lo decide el servidor, no la pantalla:
- **Aceptada:** `joinConsent` (true = IN_ETNARA).
- **Contratada:** `hireMode`.

Es el mismo criterio que N2 (`docs/network/N2_INVESTIGACION_CARE_NETWORK.md`).

## 4. Pantallas propuestas (móvil primero, 390 px; identidad ETNARA actual)

| # | Pantalla | Contenido |
|---|---|---|
| A1 | **Ofertas de trabajo** (inicio Network) | Pestañas: Borradores, Publicadas, En pausa, Cubiertas y Cerradas o vencidas. Cada tarjeta muestra título, municipio, turno, paga «por hora» o «por turno», «2 de 3 plazas» y solicitudes abiertas. Si la identidad no está verificada, aparece un aviso «Publicar requiere identidad verificada por ETNARA» y no se puede publicar. Hay botón «Nueva oferta» |
| A2 | **Nueva o editar borrador** | Título, rol, lugar, municipio (selector, **sin campo de dirección**, con la nota «La cuidadora solo verá el municipio»), inicio y fin (hora de Puerto Rico, validación de 1 h / 180 días / 24 h), paga con tipo y monto y el total estimado en vivo, plazas, credenciales requeridas (con nombre y código conservado) y descripción con el aviso «sin teléfonos, correos, redes ni datos de salud» |
| A3 | **Vista previa y publicar** | La oferta tal como la verá la cuidadora (mismos componentes que N2), con vencimiento opcional. La confirmación aclara: «Al publicar no podrás editarla; para cambiarla, ciérrala y crea otra» |
| A4 | **Detalle de oferta** | Estado y motivo de la pausa: con IDENTITY, NETWORK_OFF o SUSPENDED se puede reanudar; con REPORTS o CENTRAL, «ETNARA la está revisando». Plazas, contratadas y vencimiento. Botones: «Cerrar oferta» (confirmación con el efecto: termina las solicitudes abiertas, también las aceptadas, y avisa a cada cuidadora) y «Duplicar como borrador» (crea un borrador nuevo con los mismos datos) |
| A5 | **Solicitudes de la oferta** | Grupos: Nuevas, Preseleccionadas, Seleccionadas (con el plazo del servidor), Aceptadas, Contratadas y Terminadas (sin perfil: «Perfil no disponible»). Cada tarjeta muestra nombre, municipio de residencia, rol, experiencia y credenciales incluidas |
| A6 | **Solicitud** | Perfil profesional y bio. Credenciales autorizadas: tipo, emisor, vigencia y «Verificada por tu organización» solo si lo es. Con la Wallet apagada: «Las credenciales no están disponibles». Acciones según el estado: Preseleccionar, Seleccionar («tendrá 48 h para responder»; se bloquea sin plazas con OFFER_FULL) y Rechazar (con confirmación) |
| A7 | **Confirmar contratación** | Con IN_ETNARA: «Se unirá a tu equipo en ETNARA Care; podrás asignarle turnos». Con EXTERNAL: contacto compartido (solo lo que ella marcó) y «ETNARA no gestiona esta relación laboral» |
| A8 | **Cambió el modo** (NETWORK_HIRE_MODE_CHANGED) | Ver §5 |
| A9 | **Contratadas** | Con IN_ETNARA, enlace a su ficha en Cuidadores (solo con Care). Con EXTERNAL, contacto durante 30 días; después, «El contacto ya no está disponible» |
| A10 | **Avisos** | Los 9 avisos de administración con texto propio; abren la oferta o la solicitud |
| A11 | **Estados** | Cargando, «Muy pronto», sin Network (403), sin permiso (solo la administración), sin conexión, sin ofertas, oferta no encontrada y error con reintento |

## 5. NETWORK_HIRE_MODE_CHANGED: salida clara

**Cuándo ocurre:** la cuidadora aceptó **uniéndose** (IN_ETNARA) y después ETNARA Central apagó Care en la organización. N1 entonces no deja confirmar (198:739-740) y no adivina.

**La pantalla A8 explica qué pasó y ofrece tres salidas. Ninguna cambia consentimientos ni incorpora a nadie:**
1. **Pedir a ETNARA que revise los productos de la organización.** Se muestra cómo contactar a ETNARA; no hay ruta en N1. Si Central reactiva Care, «Confirmar» vuelve a funcionar, siempre que la oferta no esté bloqueada.
2. **Cerrar la oferta.** Antes se confirma el efecto: termina **todas** las solicitudes abiertas de la oferta y cada cuidadora recibe aviso.
3. **No hacer nada.** La solicitud se cierra sola 7 días después del fin del turno; la cuidadora puede retirarla antes.

**Lo que N3 nunca hace:** convertirla en contratación externa, mostrar un contacto que ella no compartió (en IN_ETNARA no hay contacto) ni crear una membresía.

**Límite de N1, propuesto para después del despliegue y solo con autorización:** N1 no tiene una acción para **liberar una sola solicitud aceptada**. La organización solo puede rechazar hasta SELECTED. Una ruta «liberar esta solicitud» evitaría cerrar toda la oferta. Va al backlog; no se toca N1.

## 6. Protección de datos y consentimientos

- **Sin dirección:** ni en el formulario ni en la vista previa. El texto lo revisa el servidor (`NETWORK_TEXT_NOT_ALLOWED`) y la pantalla dice qué categoría quitar sin repetir el texto.
- **Perfil:** solo datos profesionales. Nunca el teléfono ni el correo de la cuenta. El perfil desaparece cuando la solicitud termina (lo hace el servidor; la pantalla no guarda copias).
- **Contacto:** solo el que la cuidadora compartió, solo en ACCEPTED o en los 30 días tras la contratación. Se pide al abrir la pantalla y no se guarda; no está en la lista de lecturas que se recuerdan sin conexión (`OFFLINE_READABLE`).
- **Credenciales:** solo las incluidas con consentimiento, con la Wallet encendida y nunca Ley 300 ni antecedentes. Sin descarga de documentos en N3: es metadato y verificación propia.
- **Autorización:** la decide siempre el servidor (`require_org_admin`, `offer_block`). La interfaz oculta acciones por comodidad, no como barrera. Ninguna acción depende del reloj del teléfono.
- **Datos ficticios:** solo en `scripts/` (marca N3_FICTICIO), con una prueba que impide que lleguen a `src/` o `dist/`, como en N2.

## 7. Dependencias y límites conocidos

| Dependencia | Estado | Efecto en N3 |
|---|---|---|
| N1 (backend #339, migración 198) | Congelado, sin desplegar; despliegue sujeto al Issue #349 | Se desarrolla y prueba con respuestas simuladas en el navegador; uso real solo tras desplegar N1 |
| N2 (PR #346) | Cierre funcional aprobado, congelado | N3 se apila sobre N2 para reutilizar `networkRules` (paga, lugares, nombres de credenciales, errores) sin duplicarlo. Su PR apunta a la rama de N2 y **no modifica** archivos de N2, salvo añadir los textos de avisos de administración a la campana (si lo apruebas) |
| `/me` con `products` | Presente en el backend main (197) | Hace falta para distinguir solo Network; si falta, se trata como solo Care |
| CAREGIVER_WALLET | Apagado | Las credenciales muestran «no disponibles» hasta que se encienda |
| Identidad verificada (Central) | Sin pantalla de Central en N3 | Sin identidad no se publica; el aviso lo explica |
| `closed_reason` | No sale en la lista de la organización (N1) | «Cerrada por ETNARA» solo se muestra desde el aviso; sugerencia para después de N1 |
| Liberar una solicitud aceptada | No existe en N1 | Ver §5; al backlog |

## 8. Pruebas y regresión

- **Reglas puras ejecutadas:**
  - Acciones por estado de la oferta y de la solicitud.
  - Validación del formulario, que replica los límites de 198 solo como ayuda.
  - Total estimado.
  - Modo por `joinConsent` o `hireMode`.
  - Productos de `/me`.
  - Textos de avisos.
- **Pruebas de código fuente:** ningún campo de dirección; consentimientos sin tocar; rutas; sin datos ficticios.
- **Navegador (Playwright, 390 px):**
  - Capturas reales de A1–A11, arriba y al final del desplazamiento.
  - `accesibilidad.py` en 5 tamaños con axe-core.
  - Simulaciones de Care + Network, solo Network, NETWORK_HIRE_MODE_CHANGED, Wallet apagada, identidad sin verificar, pausada (cada motivo), vencida, cubierta y cerrada.
- **Regresión del portal administrativo existente:**
  - Captura píxel a píxel contra main de las pantallas de una organización solo Care (debe ser idéntica).
  - Las mismas pantallas de una organización Care + Network: la única diferencia admitida es la entrada «Network».
  - Supervisión y proveedor independiente: sin entrada «Network».
  - Suite completa (656 pruebas o más), typecheck, lint y build.
- Revisión independiente R2 en una sesión aparte, y otra revisión independiente de lo que se corrija después.

## 9. Pendientes obligatorios antes de la apertura comercial

Son de accesibilidad, en componentes compartidos con el portal de agencias; vienen de N2:
1. El botón «Marcar todas» del panel de avisos mide 32 px de alto (mínimo 44).
2. Las etiquetas inactivas de la barra inferior (`--color-text-muted`, slate-400) no llegan al contraste 4.5:1 (axe: color-contrast, grave).

Están registrados en `docs/ETNARA_BACKLOG.md` y en el Issue #347. Propuesta: corregirlos en un PR pequeño y separado, con comparación visual de todos los portales. No forman parte de N3 salvo que lo indiques.

## 10. Estimación

| Bloque | Jornadas |
|---|---|
| Tipos, cliente y reglas de la administración; lectura de `products` | 0.5 |
| Entrada «Network» en agencias y portal mínimo solo Network (rutas y guardas) | 0.5 |
| Ofertas: lista, formulario, vista previa, publicar, detalle, reanudar, cerrar y duplicar | 1.0 |
| Solicitudes: lista, ficha, credenciales, decisiones, contratación, contacto y HIRE_MODE_CHANGED | 1.0 |
| Avisos y estados | 0.25 |
| Pruebas, capturas, accesibilidad y regresión píxel a píxel | 0.75 |
| Revisión R2 y correcciones | 0.5 |
| **Total** | **≈ 4.5 jornadas** |

## 11. Decisiones que necesito antes de implementar

1. Apilar N3 sobre N2 (recomendado) o partir de main, duplicando las reglas compartidas.
2. Portal mínimo `/organizacion/network` para organizaciones solo Network (recomendado) o usar el de agencias con secciones ocultas.
3. Que «Duplicar como borrador» entre en N3.
4. Que los dos pendientes de accesibilidad se corrijan en un PR aparte (recomendado) o dentro de N3.
