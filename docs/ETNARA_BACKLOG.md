# ETNARA Frontend Backlog

## In Progress

### PASSKEYS-3BP-FE — Llaves de acceso: segundo paso, Seguridad y aprobaciones (PR borrador)
- Estado: implementado en claude/3bp-passkeys-frontend; compatible con el backend actual (sin cambios visibles hasta que exista #357). Sin merge ni despliegue.
- Falta: pruebas en dispositivos reales (iPhone/Android/Windows/Mac) con #357 en un entorno autorizado; pantalla de votación de arranque; revisión de textos.
### PERF-SUPERVISION-001 — El resumen de la agencia descarga todos los turnos y una petición por turno
- `useAgencySupervision` llama a `listShifts` (todos) y luego `listAssignments` por cada turno. Cada pantalla que lo usa
  filtra distinto (hoy, historial del residente…). Requiere su propio diseño; no se tocó en PR B.

### NETWORK-N5E — Integración y validación (L1–L7 en curso, 16-dic)
- PR #355 (borrador, contra main). Pendiente de autorización: entorno aislado y pruebas en dispositivos reales (docs/N5E_GUION_DISPOSITIVOS.md).
- Resueltos los 3 detalles visuales menores de N5D; las 3 incidencias de target-size se reproducen solo con la página desplazada (fila bajo el encabezado fijo).

### NETWORK-N5E — Condiciones obligatorias registradas por Rafa (16-dic 06:57; N5E sin autorizar)
1. Verificar `NETWORK_JOB=on` antes de aplicar la migración 216.
2. Verificar el orden real de ejecución de las migraciones y el despliegue del backend.
3. Establecer vigilancia de avisos pendientes, entregas fallidas y retrasos (cola de la 216).
4. Documentar los riesgos residuales de inferencia temporal y no prometer anonimato absoluto.
5. Verificar que el conteo de pruebas del backend no incluya duplicados de archivos compilados.
- Congelados: N5P backend #355 `0470a87`, frontend #353 `2f289a3` (16-dic). Rafa aceptó el bloqueo añadido a la reversión de la 215 y los ajustes de los verificadores.

### NETWORK-N5P — Textos de privacidad de las horas de reportes (backend 216)
- Rama claude/n5p-network-privacidad-horas (sobre N5C `2087776`), PR en borrador. Solo textos; compatible con cualquier backend. NO autorizado: merge ni despliegue.

### NETWORK-N5C — Frontend de liberación, pausa voluntaria y reanudación por la organización
- Rama claude/n5c-network-liberacion-pausa (sobre N5B `919adc4`), PR en borrador. Depende del backend N5C (215). NO autorizado: merge ni despliegue.
- Antes de la apertura privada (obligatorio): privacidad de las horas exactas de reportes y avisos (backend NETWORK-PRIV-HORAS).

### A11Y-COMPARTIDO — Pendientes OBLIGATORIOS antes de la apertura comercial (registrado por Rafa, 14-dic-2026)
- Issue #347. Origen: comprobación de accesibilidad de N2 (axe-core 4.10.3, 5 tamaños). Afecta a componentes compartidos por todos los portales (también agencias).
- (1) NotificationBell: el botón «Marcar todas» mide 32 px de alto (`min-h-8`); el mínimo es 44 px.
- (2) PortalBottomNav: las etiquetas inactivas usan `--color-text-muted` (slate-400) y no llegan al contraste 4.5:1 (axe color-contrast, grave).
- Propuesta: un PR pequeño y separado con comparación visual de todos los portales. Bloquea la apertura comercial; no bloquea N1, N2 ni N3.
- Encontrados además en la comprobación de N3 (14-dic), en componentes compartidos anteriores a N3, con el mismo resultado en main; se propone incluirlos en el mismo PR:
  - (3) AccountMenu: los botones de idioma miden 36 px de alto y «Cerrar sesión» 40 px; el contenedor `role="menu"` no cumple aria-required-children (axe, crítico).
  - (4) AdminLogo: «Care» en itálica `--color-success-700` no llega a 4.5:1.
  - (5) Rótulos de grupo de la navegación administrativa (`text-xs`) por debajo de 4.5:1.
- Encontrados en la comprobación de N4 (14-dic), iguales en main:
  - (6) Rótulo superior del Modal compartido («Resumen de la organización») y nota de privacidad de la ficha de organización en Central (`--color-text-muted`), por debajo de 4.5:1.
  - (7) Resumen de Central: los botones de flecha de cada organización son enlaces sin nombre accesible (axe link-name).

### NETWORK-ANTES-DE-FUSIONAR-Y-ACTIVAR — Requisitos obligatorios antes de fusionar N1/N2/N3 y encender Network (Rafa, 14-dic, 19:40)
- **CI oficial de GitHub en verde.** Hoy la CI (`etnara-frontend-ci.yml`) solo se ejecuta en PR hacia main. #346 apunta a main y está en verde; #348 apunta a la rama de N2, así que no tiene CI oficial: solo se repitieron en local los mismos pasos en un clon limpio (Node 22, npm ci). Antes de fusionar, #348 tiene que pasar la CI oficial, ya sea cambiando su base a main después de fusionar N2 o con una autorización expresa para ampliar la CI.
- **Pruebas de integración con el backend real (N1 · 198).** Las pruebas de navegador de N2 y N3 usan un backend ficticio, que no reproduce: el límite de ofertas activas, la modalidad, todos los formatos, end_application, el filtro de texto completo, los permisos reales (RLS y roles) ni los tiempos reales de la tarea periódica. Hay que hacerlas en staging, después de desplegar N1 allí con autorización, con datos ficticios, cubriendo los 14 flujos de N3 y los de N2. Son requisito para fusionar y, sobre todo, para encender SHIFT_BOARD.
- **N4 (Central):** los mismos dos requisitos. Su PR apunta a la rama de N3, sin CI oficial hasta cambiar la base. La integración real tiene que cubrir los 14 flujos de N4 con un usuario de plataforma de prueba.

### NETWORK-N5D — Accesibilidad y usabilidad (WCAG 2.2 AA) · implementado en borrador (16-dic)
- Rama claude/n5d-accesibilidad-usabilidad (sobre N5P `2f289a3`), PR en borrador. NO autorizado: merge ni despliegue.
- Resuelve el Issue #347 (7 puntos) y NETWORK-N5D-MOVIL (7 observaciones). Detalle y medición: `docs/N5D_ACCESIBILIDAD.md`.
- Pendiente recomendado antes de la apertura comercial: prueba con VoiceOver y TalkBack en teléfonos reales.
- Observaciones menores (anteriores a N5D o de bajo impacto):
  - En la barra inferior de Central, a 320 px, «Contratos» se corta.
  - En inglés, a 320 px, las pestañas de la organización caben justas.
  - En Administración, el texto secundario y el atenuado quedan muy parecidos.

### NETWORK-N5D-MOVIL — Observaciones de usabilidad móvil de ETNARA Central · Network (RESUELTAS en N5D)
Registradas al cerrar N5B (15-dic), con las capturas de 320–390 px. No se corrigen fuera de N5D.
1. Pestañas de la sección: con 6 pestañas, en 390 px «Límites», «Auditoría» e «Identidades» quedan fuera de la pantalla; solo se descubren deslizando. Evaluar un indicador de desplazamiento o un selector.
2. El aviso fijo de SHIFT_BOARD ocupa unas 5 líneas arriba de cada pestaña en móvil: el contenido real empieza bajo el primer pliegue (Identidades, Límites). Evaluar plegarlo o mostrarlo una vez.
3. Identidades: título, descripción, botón y dos avisos antes de la lista; en 390 px la primera identidad aparece tras desplazarse.
4. «Renovar en Organizaciones» abre la lista general: la página de Organizaciones no admite abrir una ficha por enlace (cambio fuera de Network).
5. Resumen: con la casilla de identidades, la fila de indicadores queda impar (5 casillas en 2 columnas).
6. Reportes agrupados: con muchas ofertas, los grupos largos alejan «Cargar más»; evaluar un resumen por grupo plegable.
7. Compartidos de #347 que siguen: «Marcar todas» de 32 px, enlaces sin nombre accesible en avisos de Central y contraste del texto atenuado en la ficha.

### NETWORK-N5B — Frontend de N5B (214): avisos de identidad, paginación, motivos por categoría, auditoría con asOf
- Rama claude/n5b-network-avisos-paginacion (sobre N5A), PR en borrador. NO autorizado: merge ni despliegue. Depende del backend N5B (214) y de N5A.
- Compatible con backends de N5A y N4 (todo depende de `capabilities`).
- Numeración real (sustituye la del plan inicial): N5A 212 y 213; N5B 214; **N5C, propuesta 215**.

### NETWORK-N5 — N5: endurecimiento final de ETNARA Network (plan para aprobación, 14-dic 21:14)
- **N5A y N5A+ implementados (14-dic, autorización de 21:21).** Backend: 212 (fase 1) y 213 (fase 2). Frontend: rama claude/n5a-network-auditoria. PR en borrador, sin fusionar ni desplegar.
- La fase 2 (213) tiene que estar aplicada antes de cualquier apertura operativa con usuarios reales.
- N5B, N5C, N5D y N5E: sin autorizar.
- Plan en docs/network/N5_PLAN_ENDURECIMIENTO.md (rama claude/n5-network-endurecimiento-plan). Sin código hasta aprobar el plan de N5A.
- Bloques:
  - N5A: A1, A2, A3 y A8 (migración 212). Motivo obligatorio al mantener y al descartar reportes; auditoría de solo adición y sin forma de identificar a quien reporta.
  - N5B: A5 y A6 (migración 213).
  - N5C: liberar una sola solicitud aceptada y pausa voluntaria (migración 214).
  - N5D: los 7 puntos de accesibilidad de #347.
  - N5E: integración real (flujos de N2, N3, los 15 de N4 y los de N5), CI oficial, apertura privada en staging con datos ficticios, requisitos legales y autorizaciones de activación.
- Estimación: 16.75 jornadas (17.75 con A9 y A10 en N5A). Sustituye la cifra de 11.25 de la propuesta de N4.
- Numeración de migraciones:
  - 199 (MFA, main), 210 (#346), 211 (main) y 300–302 (Connect) están ocupadas;
  - 212–214 se proponen como reserva para N5;
  - 200–209 se dejan sin usar.
- Productos en Central: solo lectura hasta una autorización separada.

### NETWORK-N4-FE — N4: ETNARA Network en ETNARA Central
- Status: implementado en la rama `claude/n4-network-central` (apilada sobre N3 b1c8c1a), PR en borrador. Plan aprobado por Rafa el 14-dic a las 20:16. Solo frontend; sin cambios en N1, N2 ni N3 (salvo la línea del aviso en la campana y una aserción de la prueba de N2 adaptada).
- Productos: solo lectura, sin variable de compilación para habilitar cambios (condición 2). Editar productos exige autorización expresa y un cambio de código.
- Las rutas de Central no dependen de SHIFT_BOARD: el interruptor no protege nada de N4.
- **Ampliaciones de backend — OBLIGATORIAS antes de la apertura comercial (Rafa, 14-dic 20:16):**
  - A1: guardar el motivo de pausar, reanudar o cerrar ofertas (hoy se exige y no se guarda).
  - A2: motivo en la moderación de reportes. **Propuesta: obligatorio (10–300) para mantener y descartar**, guardado con fecha y persona; los reportes cerrados en bloque llevan el mismo motivo.
  - A3: lectura de la auditoría network_events para Central (sin exponer reportantes).
  - A8: historial de límites operativos (anterior, nuevo, actor, motivo obligatorio).
- **Prioridad alta:** A5 (aviso a Central de identidades a 30 días de vencer) y A6 (paginación de ofertas y reportes).
- **Prioridad media:** A4 (organizaciones con productos e identidad) y A7 (indicadores agregados). Propuestas nuevas, media: A9 (closedReason y aceptadas en la lista de Central) y A10 (oferta por id para Central).
- Propuesta de endurecimiento final con estimaciones y dependencias: docs/network/N4_PROPUESTA_ENDURECIMIENTO_FINAL.md.

### NETWORK-N3-FE — N3: portal administrativo de ETNARA Network
- Status: implementado en la rama `claude/n3-network-admin` (apilada sobre N2 89d7105), PR en borrador. Plan aprobado por Rafa el 14-dic a las 18:34. Solo frontend; sin cambios en N1 ni N2.
- Para usarlo de verdad: N1 desplegado (depende del Issue #349 del backend), N2 fusionado antes y SHIFT_BOARD encendido. Para ver credenciales hace falta además CAREGIVER_WALLET; para publicar, la identidad verificada por ETNARA.
- Status (14-dic, 19:40): cierre funcional provisional aprobado en 3cdf301; las observaciones de R2c se cierran antes de congelar.
- Detalles de texto de R2c:
  (a) La prueba del mensaje «No hay decisiones pendientes» comprueba el código fuente, no la pantalla. Queda documentado y lo cubre el flujo F13 en navegador.
  (b) El texto de una solicitud aceptada con la oferta en pausa estaba incompleto. Corregido.
  (c) El texto de las credenciales no disponibles no mencionaba la organización inactiva. Corregido; la Wallet apagada se explica al pulsar, con el error del servidor.
- Avisos con varias organizaciones: nunca se abre nada bajo otra organización (flujo F14).
- Riesgos residuales:
  (1) Abrir un aviso de solicitud busca la solicitud recorriendo las ofertas, porque N1 no tiene una ruta por id de solicitud.
  (2) Los avisos no indican la organización: con varias organizaciones, un aviso de otra lleva a «cambiar de organización».
  (3) Al recargar con varias organizaciones se vuelve a elegir (comportamiento existente).
  (4) La lista de la organización no distingue «cerrada por ETNARA».

### NETWORK-N1-SIGUIENTE — Mejoras de backend para después de desplegar N1 (cada una requiere autorización; NO modificar N1 ahora)
- **PRIORIDAD ALTA antes de la apertura comercial** (Rafa, 14-dic, 18:34):
  - Liberar individualmente una solicitud aceptada desde la organización. Hoy solo se puede cerrar toda la oferta, y es la salida directa a NETWORK_HIRE_MODE_CHANGED.
  - Permitir que una organización pause voluntariamente sus ofertas. Hoy solo pausan ETNARA Central o los reportes.
- Para evaluar más adelante:
  - Exponer `closed_reason` en app_network_org_offers y `acceptMode` en app_network_cg_applications.
  - Textos propios de los avisos de Network en summarizeType (hoy «Notificación»; los pone el frontend).
  - Añadir `organizationId` a /me/notifications.
  - Ruta para leer una solicitud por id.
  - Borrar borradores.

### NETWORK-N2-FE — N2: portal de la cuidadora de ETNARA Network
- Status: PR en borrador (14-dic-2026), solo frontend. Depende de N1 (backend #339, migración 198) que sigue congelado y sin desplegar; su despliegue depende del Issue #349 (backend).
- Para fusionar: N1 desplegado y aprobación de Rafa. Fusionar antes que N1 es inocuo (todas las rutas responden 404 y la pestaña muestra «Muy pronto»), pero no está autorizado.
- Para activar (SHIFT_BOARD): consentimiento NETWORK_APPLICATIONS aprobado y publicado si se quieren incluir credenciales; N3 (portal de organizaciones) para que alguien revise las solicitudes.
- Riesgos residuales: (1) la pista «quedan unas X h» usa la hora del teléfono (el plazo y el botón los decide el servidor); (2) el servidor aún no tiene texto propio para los avisos de Network (lo pone el frontend); (3) los códigos de credencial requeridos se muestran tal cual (p. ej. «CPR»); (4) sin caché sin conexión para las ofertas (a propósito: nada se envía sin señal); (5) Care/Network: cerrado. Es la misma columna; la diferencia por tiempo se resuelve recargando (docs/network/N2_INVESTIGACION_CARE_NETWORK.md). Sugerencia para N3: exponer `acceptMode` a la cuidadora y dar salida a NETWORK_HIRE_MODE_CHANGED.
- Accesibilidad compartida (fuera de N2, afecta también a agencias): «Marcar todas» de la campana mide 32 px de alto; las etiquetas inactivas de PortalBottomNav (slate-400) no llegan a 4.5:1.

### CF-H15 — Una sola URL del backend en el frontend (Cloudflare Fase 0)
- Status: PR en borrador (12-dic-2026). `.env.production` y `.env.example` sin VITE_API_URL; fuente única en deploy.yml. Pendiente: aprobación de Rafa para merge (el merge publica GitHub Pages, con el mismo backend 2a3a de hoy).

### WALLET-PR5-FE — PR 5: Wallet de credenciales (cuidadora y organización)
- Status: PR en borrador (8-dic-2026), todo apagado. Backend 191–193 en producción con CAREGIVER_WALLET, CAREGIVER_WALLET_JOB, CAREGIVER_WALLET_VERIFICATION y CARTERA_VERIFICACION apagados.
- Para fusionar: PR 4 (#324) y backend #320 (consentUrl) fusionados antes.
- Para activar: consentimiento de compartir aprobado y publicado, antivirus (sin contratar), respaldo cifrado previo, al menos una persona autorizada por organización.
- Siguiente prioridad tras el PR 5: Turnos Disponibles.

### PERFIL-PRO-FOTO-FE — Fotografía de perfil opcional (mejora futura, NO priorizada)
- Documentada por pedido de Rafa (8-dic-2026); detalle de alcance y seguridad en ETNARA-Backend docs/ETNARA_BACKLOG.md (PERFIL-PRO-FOTO). No implementar hasta su aprobación.

### PERFIL-PRO-194-FE — PR 4: registro público y portal del Perfil Profesional
- Status: PR en borrador (7-dic-2026), todo apagado. Backend: ETNARA-Backend migración 194. Merge = despliegue a GitHub Pages: requiere autorización de Rafa.
- Activación pendiente de: textos legales publicados, Turnstile (variable TURNSTILE_SITE_KEY), interruptores CAREGIVER_PROFILE_SIGNUP / CAREGIVER_PROFILE_EXISTING.

### PHOTO-V2-FE — Fotos v2: V3 familia, V4 agencia, V5 cuidadora
- Branch claude/activity-photos-v2-frontend → draft PR #261. Needs backend 141–144 (#248, #249, #250 + local 144). Local commits for D1/D2 not yet pushed (needs Rafa's authorization). Not authorized: merge, deploy, turn on ACTIVITY_PHOTOS.

### BILL-F2.3 — Facturación Premium F2.3 portal (issue, PDF, void, billing details)
- Branch claude/facturacion-f2-3 (draft PR, on top of F2.2 #241). Needs backend #221. Not authorized: merge, deploy.

### PUX-001 — ETNARA Central: mobile premium layout (PR, pending Rafa's review)
- Done in branch claude/platform-mobile-premium (see AGENT_STATE 2026-10-23).
- Follow-up (needs approval): fix the 396 `text-[var(--text-*)]` classes so the
  type scale applies (`text-[length:…]`); changes typography in every portal.

### FUX-008 — Caregiver app lock with Face ID / fingerprint (Phase 12.6)

- Status: ready for review (gate). Frontend only.
- Next: SmartMatch.

### FUX-007 — Caregiver app opens with no signal (Phase 12.5)

- Status: ready for review (gate). Frontend only; no backend change.
- Next: Face ID / fingerprint unlock (WebAuthn).
### SM-005 — SmartMatch Gate 5: notifications, dashboard, mobile, Turnos link (PR #216, staging only)
- Done in staging branch: bell badge + deep links, overview panel, mobile fixes, «Crear turno con esta cuidadora».
- Gate 6 (staging): service locations, shift address, Cómo llegar (Apple/Google/Waze), Llegué with consented
  proximity, late-arrival notices, family correction requests, FILLED cancellation.
- Gate 6 fix (staging): GPS confirmed separately from written-address verification; «Ubicar en el mapa»;
  approximate-destination warning; full-screen mobile forms.
- Gate 7 (staging): «ETNARA En Camino» — declared departure/delays, family progress, «Hoy en ruta», alerts.
- Pending: manual iPhone (Safari/WebKit) check of the GPS modal; production map tile provider contract; network (inter-agency) opportunities.

### FUX-006 — Caregiver offline mode (Phase 12.4)

- Status: ready for review (gate), with backend gate/12.4-offline-mode.
- Next: WebAuthn unlock; decide on encrypted cache of today's shifts.

### FUX-005 — Agency team: invite administrators and supervisors
- Configuración → Equipo (administrators only), invite with role, cancel
- supervisors do not see Horas y facturación

Status: Implemented on `ux/12.2-equipo-agencia`; awaiting PASS with backend 12.2.

### FUX-004 — Agency: one truth for coverage and compliance
- covered only when the caregiver accepted (same rule as operations)
- "Esperando respuesta" and "Sin llegada" shown everywhere consistently
- compliance does not count establishment requirements without establishments

Status: Implemented on `fix/agency-coverage-compliance-truth`; awaiting PASS.

### FUX-004 — Caregiver offline-safe care records
- care records that fail for connectivity stay in an in-memory queue (no device storage)
- each record carries a device `clientEventId` and its real `occurredAt`, reused on every retry
- retries on reconnect, on return to the app, every 15 s and from a "Reintentar" button
- banner "Sin señal · N registros por enviar"; pending items appear in the shift activity
- "Finalizar turno" is blocked while records are pending; server rejections are shown, never dropped silently

Status: Implemented on `ux/cuidador-sin-senal`. Depends on backend Phase 12.0
(PR #181) for duplicate-safe retries and real times; publish after 080/081 are applied on Railway.

### FUX-003 — Family: switch between relatives and daily summary
- one family account can switch between every authorized relative (chips under the header, shown only with 2+)
- Today, Activity, History and Profile follow the selected relative; selection lives in memory, no storage
- "Resumen de hoy" restates meals, liquids, movement and latest mood from the curated family timeline only
- toileting is never summarized; nothing is interpreted or rated

Status: Implemented on `ux/familia-familiares-resumen`; typecheck, lint
(existing warnings only), 77 tests and production build pass. Pending review.

### FUX-001 — Caregiver and Family experience priorities
- caregiver header shows the real notification inbox (existing NotificationBell)
- caregiver "Mi día" surfaces pending open-shift offers from `/me/coverage-offers`
- caregiver shift detail shows one state-driven primary action (accept, start, record care, finish) before the care plan
- family home stays calm when there is no shift today and offers a direct way to message the agency

Status: Implemented on `ux/cuidador-familia-prioridades`; typecheck, lint
(existing warnings only), all tests and production build pass. Pending review.

### FUX-002 — Care recipient address and directions
- backend Phase 12.1 (ETNARA-Backend PR #185, migration 084) provides
  GET/PUT `/care-recipients/:id/location` with assignment-scoped RLS
- agency resident profile: "Dirección y acceso" card and editor (address,
  municipality, access notes, optional coordinates pasted from Google Maps)
- caregiver shift: "Cómo llegar" card with Google Maps, Waze and Copiar
  dirección until the visit ends; family never requests the address

Status: Implemented on `ux/12.1-como-llegar` (draft PR). Publish after
Railway returns, backend #185 (migration 084) is live.

### FPH10-001 — Phase 10.0 multi-agency establishments
- identify the active organization in Settings
- reuse the existing organization selector for multi-agency accounts
- manage real establishments through organization-scoped endpoints
- support create, edit, archive and reactivate without mock fallback
- never show a combined cross-organization establishment list

Status: Implemented locally on `phase-10/10.0-multi-agency-compliance`;
validation and coordinated publication are pending.

### FPH9-005 — Phase 9.4 B2B Agent Center

- one Agency destination coordinating the four existing agent briefings
- resilient combined analysis that preserves successful results if one agent fails
- explicit product mapping for Compliance, Workforce, Care and Family
- existing authoritative workflows only, with no duplicate logic or Family agent
- dedicated regression coverage for the Phase 7.9 pay-period surface

Status: Complete — published and merged in PR #63; typecheck, all 68
tests, production build and diff safety pass. Lint retains only existing warnings.

---

### FPH9-004 — Phase 9.3 assisted Care Quality Agent

- dedicated Agency quality destination backed by the real agent contract
- objective shift-documentation, observation and incident follow-up priorities
- visible advisory mode and authoritative workflow destinations
- no mock fallback, clinical conclusion, automatic mutation or Family exposure

Status: Complete — published and merged in frontend PR #62; CI and GitHub
Pages deployment passed.

---

### FPH9-003 — Phase 9.2 assisted Coverage Agent

- explicit manager-requested briefing in the real shifts workflow
- prioritized uncovered shifts using current campaign and eligibility data
- visible advisory mode and authoritative shift destinations
- no mock fallback, automatic offer/assignment or Family exposure

Status: Complete — published and merged in frontend PR #61; CI and GitHub
Pages deployment passed.

---

### FPH9-002 — Phase 9.1 assisted Compliance Agent

- explicit manager-requested briefing in the real compliance center
- prioritized caregiver blockers and upcoming credential expirations
- visible advisory mode, recommendations and existing workflow destinations
- no mock fallback, automatic compliance decision or Family exposure

Status: Complete — published and merged in frontend PR #60; CI and GitHub
Pages deployment passed.

---

### FPH9-001 — Phase 9.0 assisted Operations Agent

- explicit manager-requested briefing on the real operational center
- up to five ranked priorities with reasons and human workflow actions
- visible advisory mode and human-control guardrails
- no mock fallback, external model dependency or Family exposure

Status: Complete — published and merged in frontend PR #59; CI and GitHub
Pages deployment passed.

---

### FPH8-001 — Phase 8.0 agency operations and automation

- real Agency operational center with five priority alert categories
- daily summary, existing-workflow actions and Supervisor escalation
- one-minute refresh with no mock fallback or Family exposure

Status: Complete — published and merged in frontend PR #58; CI and GitHub
Pages deployment passed.

---

### FPH7-012 — Phase 7.7 planning runtime hotfix

- keep the analysis-period selector readable at mobile widths
- avoid the ETNARA `xs` spacing-token collision in Tailwind
- validate the real forecast after the backend hotfix is deployed

Status: Complete — published and merged in frontend PR #51; CI and GitHub
Pages deployment passed, and the public CSS contains the corrected width.

---

### FPH7-011 — Phase 7.7 predictive workforce planning

- add a manager-only Planning destination in Agency
- compare real scheduled demand with eligible declared workforce capacity
- explain role-specific gaps, uncovered shifts and incomplete availability
- surface credential expirations within the selected horizon
- keep every recommendation read-only and require human action

Status: Implemented locally on `phase-7/7.7-predictive-workforce`; typecheck,
production build, 49/49 tests and lint pass with existing warnings only.

---

### FPH7-006 — Phase 7.5 staged coverage escalation

- show current wave, queued candidates and automatic progression time
- refresh real campaign status while Administration remains on the shift list
- show caregiver response deadlines without resident or clinical information
- stop escalation visibly on interest and preserve final human assignment
- explain exhausted coverage and allow an explicit retry

Status: Complete — published and merged in frontend PR #40 after backend PR
#37; CI and GitHub Pages deployment passed.

---

### FPH7-004 — Phase 7.3 worker-declared availability

- let the authenticated caregiver configure weekly work windows
- add future vacation, appointment and other unavailable periods
- persist through the real organization-scoped backend API
- show declared-availability explanations in assisted coverage
- retain explicit Administration confirmation for every assignment

Status: Published and merged in frontend PR #36 after backend PR #31 was live.
Pull-request CI, post-merge CI and Pages deployment passed; the public portal
returned HTTP 200 with the new interface in its live bundle.

---

### FPH7-003 — Phase 7.2 assisted coverage intelligence

- request real coverage recommendations from the create/assign shift workflow
- explain eligibility, schedule conflicts, continuity and upcoming workload
- rank selectable candidates and disable blocked options
- preserve explicit Administration confirmation for every assignment

Status: Published and merged in frontend PR #35 after backend PR #30 was live.
Pull-request CI, post-merge CI and Pages deployment passed; the public portal
returned HTTP 200.

---

### FPH7-002 — Actionable Administration Overview

- add direct creation and navigation actions to the operational dashboard
- make summary metrics, today's shifts and recent activity interactive
- reuse the real create-and-assign shift workflow from the dashboard
- preserve the current mobile layout and real organization-scoped data

Status: Published and merged in frontend PR #34. Pull-request CI, post-merge
CI and the GitHub Pages deployment passed; the public portal returned HTTP 200.

---

### FPH7-001 — Phase 7.1 individual care plans

- let Administration create and update a resident's structured care plan
- show the active version, support level, goals, instructions, precautions and
  tasks in the real resident profile
- show the same authorized plan to an assigned caregiver inside the shift
- preserve real backend errors and avoid mock fallback
- do not expose an operational care-plan route to Family

Status: Published and merged in frontend PR #33 after backend PR #29;
post-merge CI and deployment checks passed.

---

### FPH6-001 — Phase 6 end-to-end operational synchronization

- keep Family Today limited to today's real shift
- resolve accepted/pending coverage without using rejected history
- refresh Admin and Family operational state on focus and every 30 seconds
- route shift-started/completed notifications to role-safe destinations

Status: Implemented locally; typecheck, 24/24 tests and production build pass.
Lint retains only existing warnings. Coordinated publication requires explicit
authorization.

---

### FPH5-009 — Phase 5.10 work eligibility enforcement

- distinguish active membership from apt-to-work eligibility
- show exact unmet mandatory requirements in worker and Compliance views
- disable ineligible workers before shift assignment
- preserve backend enforcement as the authoritative gate

Status: Implemented locally; typecheck, 23/23 tests, build and lint pass with
pre-existing warnings only. Publication requires explicit authorization.

---

### FPH5-008 — Safari-safe private credential upload

- send the document through the authenticated ETNARA backend
- avoid direct browser PUTs blocked by Railway bucket CORS
- preserve the existing credential form, history and review interface

Status: Implemented locally; typecheck, 22/22 tests and build pass. Publication authorized.

---

### FPH5-004 — Phase 5.5 real Administration compliance

- replace the empty Compliance placeholder with organization-scoped data
- evaluate each worker through the backend eligibility contract
- summarize fully compliant workers and workers requiring attention
- expand compact worker rows to show unmet requirements and credential alerts
- preserve direct navigation to the full caregiver profile

Status: Implemented locally; final validation and publication pending.

### FPH5-003 — Phase 5.4 actionable Admin workflows

- route notifications to authorized detail screens
- show assignment response identity, time, and reason
- allow safe future-shift cancellation with confirmation
- compact caregiver cards and add real-data caregiver detail
- correct Agency mobile navigation contrast, width, safe area, and labels

Status: Completed, published and validated in production.

---

### FDEPLOY-002 — Align Pages with active Railway backend

- replace obsolete `d460` endpoint with active `2a3a` endpoint
- keep CI and Pages deployment configuration identical
- add a regression test for endpoint drift

Status: Implemented and validated; typecheck, lint, 13/13 tests and production
build pass.

---

### FPH5-002 — Caregiver assignment response

- show pending response in Caregiver and Administration
- accept/reject through the authenticated worker endpoint
- block shift start until acceptance
- preserve Family-safe confirmation behavior

Status: Implemented and validated locally on `phase-5/assignment-responses`;
PR publication in progress.

---

### FPH5-001 — Truthful Family status

- remove hard-coded Family identity and wellbeing claim
- show care/wellbeing information only from the family-safe timeline
- preserve the existing Family Today layout

Status: Implemented on `phase-5/family-real-status`; validation and publication
in progress. No backend change required.

---

### FETN-012 — Real Administration Workers

- remove mock availability and `DemoStore`
- load organization-scoped worker memberships and profiles
- show real credential states and expiration warnings
- preserve the V23 card experience

Status: Implemented on `feature/admin-real-workers`; validation and PR
publication in progress. No backend change required.

---

### FETN-011 — Real Family History

- remove fixed demo recipient and `DemoStore` history data
- load authenticated family recipient
- load completed family-safe shifts and curated timeline
- preserve the existing V23 list/detail experience

Status: Implemented on `feature/family-real-history`; validation and draft PR
publication in progress. No backend change required.

---

### FETN-010 — Incident details and resident profile

- notification click-through for Family and Administration
- family-safe incident detail using only the curated endpoint
- operational Admin incident detail and follow-up timeline
- real Admin resident profile linked from residents and incidents

Status: Implemented on `feature/incident-details-resident-profile`; validation
and draft PR publication in progress. No backend change required.

---

### FVAL-001 — Phase 4.5 live validation corrections

- synchronize Family Today with real assigned caregiver and visit status
- expose real caregiver incident reporting
- show self credential status/expiration to caregiver
- show only verified credential summaries to authorized Family

Status: Implemented and validated locally on `fix/phase-4-5-validation`;
coordinated backend/frontend PR publication pending.

---

### FCONSOL-001 — Phase 4.5 single V23 build source

Goal:
Make the V23 source that CI validates identical to the source Pages builds,
without changing the design or production.

Acceptance criteria:
- safe restore branch points to the Phase 4 main commit
- `frontend-v23/` contains the exact V23 source previously held in the ZIP
- CI and deploy both run typecheck, lint, tests, and build there
- failed tests cannot be ignored
- real/simulated/mixed screens and backend contracts are documented
- historical source/ZIP are inactive and retained for this reversible cut

Status: Implemented on `phase-4-5/consolidate-v23-source`; pending PR checks and review.

---

### FDEPLOY-001 — Restore V23 visual deployment
Goal:
Restore the prior mobile V23 interface after PR #6 changed the GitHub Pages
artifact, while retaining the real-data frontend source for the next migration.

Acceptance criteria:
- GitHub Pages builds `frontend-v23.zip`
- V23 points to the active Railway backend
- `frontend/` real-data work remains preserved
- V23 mock-backed screens are documented and not described as real persistence

Status: Completed for emergency restoration; superseded by FCONSOL-001 for the
active build mechanism. The ZIP is no longer used by CI or deployment.

---

### FETN-001 — Audit Administration real data
Goal:
Identify and replace mock/demo/local data in Administration where real backend endpoints already exist.

Acceptance criteria:
- AgencyResidentProfilePage.tsx audited
- mock dependencies identified
- backend endpoint mapping documented
- no UI redesign
- AGENT_STATE updated

---

## Next

### FPH7-010 — Persistent platform navigation
- show a “Plataforma” destination in Agency only for platform administrators
- include the destination in both desktop sidebar and mobile drawer
- preserve the independent `PlatformGuard` authorization boundary

Status: Complete — published and merged in frontend PR #49 after CI passed;
post-merge CI and GitHub Pages deployment also passed.

### FPH7-008 — Caregiver self-identity correction
- remove fixed María identity from caregiver header and profile
- consume the authenticated tenant-scoped worker profile
- display real initials, name and organization-specific role
- local build, 43/43 tests and lint pass

Status: Complete — published and merged in PR #44 after backend PR #42; CI and
GitHub Pages deployment passed.

### FPH7-007 — Phase 7.6.1 platform credential verification
- exclusive server-authorized platform route
- real current-document review queue with private file access
- auditable verify/reject workflow and automatic eligibility messaging
- rejected-state visibility in Agency compliance and assignment blocking
- local build, 42/42 tests and lint pass

Status: Complete — published and merged in PR #42 after backend PR #40;
frontend CI and GitHub Pages deployment passed.

### FPH7-008 — Phase 7.6.2 compliance self-service
- exact eligibility causes and direct worker remediation path
- configurable credential requirements by caregiver role
- existing access/invitation controls reachable from the same workflow
- auditable policy and membership-status history
- real API only; no manual “mark apt” override
- local typecheck, build, 45/45 tests and lint pass

Status: Complete — published and merged in PR #46 after backend PR #44; CI and
GitHub Pages deployment passed.

### FPH7-005 — Phase 7.4 collaborative open-shift offers
- Administration sends a privacy-safe first wave to three ranked caregivers
- caregivers explicitly answer available or unavailable
- Administration sees interested names and retains final assignment
- notifications navigate to the appropriate role workflow
- local typecheck, 36/36 tests, build and lint pass

Status: Complete — published and merged in PR #38 after backend PR #34; CI and
GitHub Pages deployment passed.

### FETN-002 — Rewrite AgencyResidentProfilePage
- use real backend data
- preserve current layout
- remove mock fallback where backend exists
- handle loading/error states

Status: Implemented in the active V23 source as part of FETN-010; pending PR
review and merge.

### FETN-003 — Messaging across Worker / Family / Admin
- use backend conversations
- verify participants
- refetch/update after sends
- no duplicate local threads
- implementation complete on `fix/v23-real-messaging`
- local TypeScript/build pass
- pending PR merge and live three-role validation

### FETN-004 — Timeline / Care Events
- verify caregiver writes
- verify family-safe read
- verify admin read
- persistent after refresh

### FETN-005 — Shifts / Check-in / Check-out
- worker action
- admin operational visibility
- family-safe visibility
- Admin create/assign and Worker start/finish implemented on
  `fix/v23-real-shifts`; pending PRs, deployment, and live validation.
- Family-safe shift visibility remains pending and is not included in this gate.

### FETN-006 — Notifications
- messages
- care events
- incidents
- correct role recipients

Status: V23 bells and Family notification page now consume `/me/notifications`;
incident notifications are visible to the backend-selected Admin/Supervisor and
authorized Family recipients. Pending live three-role validation after deploy.

### FETN-007 — Family-safe observations / incidents
- use curated endpoints only
- never raw endpoints
- verify 403 behavior for blocked access

Admin incident listing now uses the real organization-scoped incident endpoint.
The separate Family-safe incident history surface remains pending.

### FETN-008 — Remove remaining mocks
Audit:
- dashboard
- residents
- workers
- assignments
- shifts
- messaging
- notifications

### FETN-009 — End-to-end role validation
Test:
- maria@demo.etnara.care
- familia@demo.etnara.care
- admin@demo.etnara.care

Validate same care recipient across all roles.

---

## Completed

### FSETUP-001 — Add frontend AGENTS.md
Status: Complete

### FSETUP-002 — Add frontend AGENT_STATE.md
Status: Complete

---

## Rules

- One task at a time.
- No silent scope expansion.
- Update AGENT_STATE after each task.
- Do not mark complete without validation.
- Preserve exact next step if a session ends early.
