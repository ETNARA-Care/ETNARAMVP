# ETNARA Frontend Agent State

## 2026-12-17 — 3B-P · Frontend de llaves de acceso (rama claude/3bp-passkeys-frontend, PR borrador)

- Autorizado por Rafa (17-dic, 21:15 AST): continuar con el frontend de Passkeys. Sin merge, despliegue, activar MFA ni tocar producción o ETNARA Network.
- Backend: contrato del PR #357 (borrador, congelado en 511329c). Con el backend actual (sin rutas de llaves) la interfaz se comporta igual que hoy:
  - el segundo paso prueba las rutas de llaves y, con 404/503/MFA_CHALLENGE_INVALID/MFA_ENROLLMENT_NOT_OPEN/MFA_EMAIL_REQUIRED, muestra el paso TOTP existente (MfaStep);
  - «Seguridad» en el menú de la cuenta y la página /seguridad aparecen solo si GET /me/mfa trae `passkeys`;
  - la cabecera X-ETNARA-Device se envía solo si el backend entregó antes un deviceToken válido (el actual nunca lo entrega; su CORS no la admite).
- Archivos nuevos: src/api/deviceToken.ts, src/features/auth/webauthn.ts, SecondFactorStep.tsx, RecoveryCodesList.tsx, src/pages/SecurityPage.tsx, tests/passkeys-frontend-3bp.test.mjs.
- Cambios: package.json (+@simplewebauthn/browser ^13.3.0), api/client.ts (cabeceras extra, postWithHeaders), api/auth.ts (funciones de llaves, MyMfaStatus ampliado), auth/errorMessages.ts (MFA_KEY_PENDING_APPROVAL), LoginPage.tsx, App.tsx (/seguridad dentro de ProtectedRoute), AccountMenu.tsx, i18n auth/shell (es/en), tests/mfa-login-b004.test.mjs (ahora espera SecondFactorStep).
- Nada del segundo factor se guarda en el navegador (opciones, códigos, llaves). El aviso del navegador solo se abre con un toque del usuario.
- Pruebas: 645/645, typecheck, lint (solo avisos del tipo ya existente), build OK. Sin prueba en dispositivo real: requiere backend #357 desplegado, decisión de RP ID/entorno y piloto (FASE-AUTENTICACION-PENDIENTES, prioridad 2).
- Pendiente: votación de arranque (bootstrap) solo en API, sin pantalla; se añade cuando se decidan los dos aprobadores.
## 2026-12-18 — PR B (rendimiento): lista de turnos de la agencia paginada desde el servidor (borrador)

- Autorizado por Rafa (18-dic, 07:33 AST): PR B en borrador, solo laboratorio local. Sin merge ni despliegue.
- `api/shifts.ts`: `listShiftsPage` (open, limit, cursor) y `SHIFT_PAGE_SIZE`; `listShifts` sigue igual.
- `AgencyShiftsPage`: pide páginas de turnos operativos al servidor (50) con «Cargar más turnos». Las asignaciones y
  ofertas se cargan solo para la página nueva, y una recarga tras crear o asignar conserva los turnos ya mostrados.
  Se mantiene `isOperationalShift` en el navegador como salvaguarda.
- Compatible con el backend actual: ignora los parámetros y devuelve todo sin `nextCursor`, así que la página se ve
  como antes y sin botón.
- Sin cambios (necesitan todos los turnos): `useAgencySupervision` (resumen, perfil del residente con su historial,
  tablero), `PracticeHomePage` y `PracticeShiftsPage`. Pendiente aparte.
- Pruebas: 640/640, typecheck, lint y build OK. Backend: ETNARA-Backend, rama `claude/perf-shifts-pagination`.

## 2026-12-16 (10:08 →) — N5E · Integración y validación (L1–L7 y G1), rama integracion/network-frontend (sobre N5D 2047527)
- PR #355 en borrador contra main (fusionar = publicar en GitHub Pages: NO autorizado). Ramas congeladas intactas.
- L3: scripts/n5e-real (recorrido de portales, flujos de Network F1–F10, regresión de Care R1–R8 con MFA obligatorio) contra el
  backend real local de la rama de integración del backend, solo datos ficticios.
- L5: barra inferior de Central sin recortar «Contratos» a 320 px; más espacio en teléfonos de 360 px o menos; secundario de
  Administración #4A5361 (separado del atenuado); las 3 incidencias de target-size reproducidas (scripts/n5e-real/target_size.py).
- L6: docs/N5E_GUION_DISPOSITIVOS.md (Safari iOS, VoiceOver y TalkBack; pendiente de I1/I3).
- Siguiente: L7 y detenerse.

## 2026-12-16 (06:57 →) — N5D · Accesibilidad y usabilidad (rama claude/n5d-accesibilidad-usabilidad, sobre N5P 2f289a3)
- Autorizado por Rafa (06:57): N5P congelado (backend #355 `0470a87`, frontend #353 `2f289a3`); solo N5D; sin merge ni despliegue; no N5E. Condiciones de N5E registradas en el backlog.
- Resueltos los 7 puntos del Issue #347 y las 7 observaciones móviles de N5B, más lo que encontró la revisión WCAG 2.2 AA (foco tapado, hojas «Más», campana, contraste de Familia, objetivos de 44 px en 5 tamaños). Detalle: `docs/N5D_ACCESIBILIDAD.md`.
- Medición (21 pantallas × 5 tamaños, 4 portales): contraste de axe 123 → 5 nodos (los 5 son el logotipo, exento); críticos 6 → 0; objetivos < 44 px 346 → 0; foco tapado 244 → 0. Flujos con teclado 6/6; espaciado de texto y zoom al 200 % 21/21.
- Pruebas: `npm test` 741/741; navegador N3 14/14, N4 17/17, N5A 20/20, N5B 22/22 (F26 versionada: grupos plegables; F22 espera el foco), N5C 10/10, N5P 3/3, N2 28/28 sin errores de consola.
- Dos revisiones independientes:
  - Primera: aprobado con observaciones (9 puntos), todos corregidos. Entre ellos: saltos de página al abrir o cerrar la campana o el menú, el contraste del texto atenuado sobre fondos de color, la etiqueta en el nombre (2.5.3) y el cierre de la ficha abierta por enlace.
  - Segunda: verificó esas correcciones y encontró una regresión en la lista de avisos al tabular, ya corregida. La comprueba `scripts/n5d-capturas/lista_avisos.py`: 14 de 14 avisos visibles en organización 390 y 1280 y en familia 390.

## 2026-12-15 (21:26 →) — N5P · privacidad de las horas de reportes (rama claude/n5p-network-privacidad-horas, sobre N5C 2087776)
- Autorizado por Rafa (21:26). El contrato de la API no cambia (backend 216: listas de reportes con la misma firma, `createdAt` = mediodía de la fecha). Frontend: solo textos.
  - Central: la lista de reportes explica que cada reporte lleva solo su fecha y que, dentro del día, el orden no indica cuál llegó antes.
  - Organización: la pausa por reportes explica que el aviso llega en la siguiente ventana (7:00 a. m. o 5:00 p. m.).
- Funciona igual con un backend con o sin la 216; se puede desplegar antes o después del backend.
- Pruebas: `npm test` 730/730; navegador N5P 3/3 (`scripts/n5p-capturas/`, con el backend ficticio de Central en modo 216), regresión N3 14/14, N4 17/17, N5A 20/20, N5B 22/22, N5C 10/10, N2 28/28; accesibilidad sin problemas de diseño (solo el contraste compartido de #347).

## 2026-12-15 (20:15 →) — N5C · frontend de liberación individual, pausa voluntaria y reanudación (rama claude/n5c-network-liberacion-pausa, sobre N5B 919adc4)
- Autorizado por Rafa (20:15): solo N5C (D1–D8). N5B congelado. Sin merge ni despliegue. No N5D ni N5E.
- Organización (`NetworkAdminPages.tsx`): «Pausar» solo en publicadas, con motivo por categoría y nota interna opcional (obligatoria en «Otro»); aviso previo si hay seleccionadas esperando; reanudar la pausa propia (si el servidor la deja retenida por reportes se dice y no se ofrece reanudar); «Liberar la solicitud» solo en aceptadas (nunca contratadas) con confirmación que explica efectos; tarjeta «Historial de tus decisiones».
- Cuidadora (`NetworkPages.tsx`): solicitud liberada con etiqueta «Liberada por la organización» y solo la categoría del motivo; avisos nuevos con texto propio.
- Central: pausa voluntaria etiquetada y retenible; fuente «Decisiones de organizaciones» en la auditoría solo con `capabilities.orgDecisions`.
- Todo depende de capacidades del servidor: sin 215 no aparece nada nuevo ni se llama a rutas nuevas (prueba F08).
- Revisión independiente R1 (frontend y backend): APROBADO CON OBSERVACIONES. Corregido: liberar envía `confirm: true` (la API lo exige); error local que dice lo que falta y lleva el foco al campo; `Select`/`Textarea`/`Input` ligados a su error o ayuda (`aria-describedby`; el id que usaba `Input` no existía); foco al estado tras una decisión; resultado propio de las decisiones de organizaciones en la auditoría de Central; texto de límite «publicar o reanudar»; backend ficticio con los códigos reales (`NETWORK_OFFER_LIMIT`, `REASON_REQUIRED`, `NETWORK_REASON_NOT_ALLOWED` con `word`) y F05 comprobando el mensaje real. No aplicado por diseño: filtrar selecciones por plazo con el reloj del dispositivo (regla de N3).
- Pruebas: `npm test` 727/727; `tsc -b` y build OK. Navegador (datos ficticios, `scripts/n5c-capturas/`): N5C 10/10; regresión N3 14/14, N4 17/17, N5A 20/20, N5B 22/22, N2 28/28 sin errores de consola. Accesibilidad: 8 pantallas × 5 tamaños sin problemas de diseño; axe solo contraste de la barra inferior y del logotipo «Care» compartidos (preexistentes, Issue #347).

## 2026-12-15 (18:16 →) — N5B · frontend de avisos de identidad, paginación, motivos por categoría y cursor (rama claude/n5b-network-avisos-paginacion, sobre N5A bac3d78)

- Autorizado: solo N5B, en rama aislada sobre N5A, con datos ficticios y PR en borrador. N5A (#350) congelado y sin tocar. Productos siguen en solo lectura. No N5C, N5D ni N5E.
- Commit `7dfc864`. Todo depende de las capacidades nuevas del backend (214): `reasonCodes`, `pagedLists`, `identityExpiring`, `auditAsOf`. Sin ellas, la pantalla es la de N5A (o la de N4 sin `auditV2`).
  - Motivos: selector de categoría (solo las que admite cada decisión) y nota opcional de hasta 200 (obligatoria en «Otro motivo»). Si el servidor rechaza un nombre, el mensaje dice qué palabra cambiar (`api/client.ts` pasa `category` y `word` solo si son texto corto de letras).
  - Ofertas y reportes: «Cargar más» con cursor, foco en la primera fila nueva y anuncio; sin aviso de lista truncada (`usePagedCentral`).
  - Identidades por vencer: pestaña nueva, indicador en el resumen y aviso de la campana (NETWORK_IDENTITY_EXPIRING_CENTRAL / EXPIRED_CENTRAL).
  - Auditoría: aviso de filas tardías (arriba y junto a «Cargar más», anunciado) con recarga desde el principio.
- Revisión independiente R2: APROBADO CON OBSERVACIONES (1 importante, 5 menores). Corregido: foco en el primer reporte nuevo por id (reportes enfocables), foco y anuncio al recargar la auditoría, cursor caducado (más de 30 min) vuelve al principio con su explicación, «en lo cargado» solo si queda página, aviso al moderar con páginas cargadas, nota contada como el servidor. Queda como mejora: el enlace «Renovar en Organizaciones» abre la lista (la página no admite abrir una ficha por enlace).
- Cierre condicionado de N5B (15-dic 19:35): el mensaje de nombre ya no afirma que la palabra pertenezca a una persona registrada («parece un nombre propio»); la lista de identidades muestra también los avisos de la organización; observaciones de usabilidad móvil registradas para N5D (backlog NETWORK-N5D-MOVIL).
- Pruebas: `npm test` 716/716; navegador con backend ficticio: N5B 21 flujos + global (F21–F26), contra N5A 19 + global, contra N4 16 + global; 63 capturas sin errores de consola; axe solo con los problemas compartidos de #347; resto de Central idéntico píxel a píxel frente a N5A.

## 2026-12-14 (21:21 →) — N5A · frontend de la auditoría administrativa (rama claude/n5a-network-auditoria, sobre el plan de N5 b1de950 y N4 ef4b2a6)

- Autorizado: N5A y N5A+ en rama aislada, con datos ficticios y PR en borrador. N1, N2, N3 y N4 siguen congelados y sus PR no se tocan. Productos siguen en solo lectura.
- Commits: a1330b7 (implementación) y 3bf9ed9 (correcciones de la revisión R2).
- Qué hace:
  - Lee las capacidades del backend (`capabilities` en GET /platform/network/settings).
    - Sin ellas, en una respuesta correcta (backend sin 212), todo se comporta exactamente como N4.
    - Si la lectura falla, muestra un error con reintento.
  - Con auditV2:
    - motivo obligatorio para mantener y descartar reportes y para cambiar límites, con comprobación previa de datos de contacto, y se envía la versión leída;
    - A9: no se ofrece lo que el servidor rechaza;
    - A10: oferta por id, también las antiguas, y reportes filtrados por oferta en el servidor;
    - pantalla de Auditoría con filtros y «Cargar más» por cursor;
    - historial de decisiones en cada oferta;
    - revisión de cada reporte (persona, fecha, motivo y bloque).
- Pruebas:
  - Unitarias y de código: 707/707.
  - Navegador, backend sin 212: los 15 flujos de N4 más F19 (compatibilidad), OK.
  - Navegador, backend 212/213 en fase 2: los 15 flujos de N4 más F16, F17 (auditoría y A10 con una oferta antigua), F18 y F20 (error de capacidades), OK.
  - Capturas: 49 sin errores de consola.
  - axe: solo los pendientes compartidos de #347.
  - Regresión contra la build de N4 sin 212: el portal de Central es idéntico. En las capturas, 3 diferencias de desplazamiento del modal o del cursor de texto, con el mismo contenido.
- Scripts: `scripts/n4-capturas` tiene el modo `N5A_AUDIT=1`, que imita 212/213.

## 2026-12-14 (21:14 →) — N5 · plan de endurecimiento (solo plan)

- Plan general de N5 (A–E) y plan detallado de N5A en docs/network/N5_PLAN_ENDURECIMIENTO.md. Sin código.
- Se revisaron las migraciones de las 347 ramas remotas del backend: la 199 está ocupada (MFA); se propone reservar 212–214.
- Pendiente: la aprobación de Rafa y sus 4 decisiones sobre N5A.

## 2026-12-14 (21:14) — N4 · cierre funcional provisional aprobado; commit final de código ef4b2a6

- Rafa aprobó provisionalmente el cierre funcional de N4 (ETNARAMVP PR #349), sujeto a documentar el commit final y verificar de forma independiente las tres últimas correcciones menores.
- **Commit final de código de N4: `ef4b2a6`.** Después solo hay cambios de documentación.
- Verificación independiente, solo de ef4b2a6 y sin revisión general: **APROBADO**.
  - Corrige tres puntos:
    1. Fusión de límites también al guardar.
    2. La redacción corta tras la puntuación y ya no trata «y» como partícula.
    3. Partículas encadenadas.
  - Sin regresiones; 699/699.
- CI equivalente en clon limpio en ef4b2a6: npm ci, tsc, lint, 699/699, build y diff-check en verde. Sin datos ficticios en src/ ni dist/.
- N4 sigue en borrador, sin fusionar ni desplegar. Autorizado a continuación: solo preparar el plan de N5 (sin código).

## 2026-12-14 (20:16 →) — N4 · ETNARA Network en ETNARA Central (rama claude/n4-network-central, apilada sobre N3 b1c8c1a)

- Plan aprobado por Rafa (20:16), con sus condiciones:
  - sección Network y tarjetas en la ficha;
  - productos solo lectura, sin variable de compilación;
  - SHIFT_BOARD no es protección;
  - acciones individuales;
  - parciales y truncadas identificados;
  - proteger a quien reporta;
  - no simular auditoría.
- Implementado (solo frontend):
  - /platform/network con Resumen, Ofertas, detalle con acciones, Reportes, Límites y Auditoría disponible;
  - tarjetas Productos (lectura) e Identidad Network en la ficha de organización;
  - aviso NETWORK_REPORT_PENDING en la campana.
- Archivos nuevos:
  - src/api/networkCentral(.ts, Rules.ts);
  - src/pages/platform/network/NetworkCentralPages.tsx;
  - src/features/platform/network/{centralUi.tsx, useCentralLoad.ts, OrganizationNetworkCards.tsx};
  - tests/n4-network-central.test.mjs;
  - scripts/n4-capturas/.
- Archivos modificados:
  - App.tsx, PlatformLayout (entrada Network, barra móvil de 5), PlatformOrganizationsPage (2 tarjetas);
  - NotificationBell y notifications.ts (aviso de Central);
  - shell.json es/en;
  - tests/n2 (una aserción adaptada, como en N3).
- Pruebas:
  - 699/699;
  - interacción 15/15 + comprobación global (ninguna escritura de productos ni datos de quien reporta);
  - 39 capturas sin errores de consola;
  - axe: solo pendientes compartidos (#347; nuevos (6) y (7) registrados, iguales en main);
  - regresión contra main: Torre y Contratos idénticos; las demás solo difieren en la entrada Network y las tarjetas nuevas.
- Revisión independiente R2: APROBADO CON OBSERVACIONES (1 importante y 10 menores), corregidas en 264f5be.
  - Re-revisión de 264f5be: las 11 cerradas; 3 menores nuevas (A, B, C), corregidas en 6d2ce30.
  - Re-revisión de 6d2ce30: A, B y C cerradas; 3 detalles menores más (redacción que cruzaba el final de la frase, partículas encadenadas y fusión de límites al guardar), corregidos en el commit siguiente y cubiertos por pruebas (unitarias y F15), sin otra vuelta de revisión.
- Backlog: A1, A2, A3 y A8 obligatorias; A5 y A6 alta; A4 y A7 media; A9 y A10 propuestas. Propuesta de endurecimiento en docs/network/N4_PROPUESTA_ENDURECIMIENTO_FINAL.md.
- Sin tocar N1, N2, N3 (rama), producción, staging, respaldos ni interruptores. Sin fusionar ni desplegar.

## 2026-12-14 — N3 congelado en b1c8c1a; plan de N4 (ETNARA Central)

- N3: observaciones cerradas; CI equivalente OK en b1c8c1a (671/671); PR #348 en borrador y congelado. Sin fusionar ni desplegar.
- N4: plan para aprobación en docs/network/N4_PLAN_ETNARA_CENTRAL.md (rama claude/n4-network-central-plan). Sin código.

## 2026-12-14 (19:40) — N3 · cierre de observaciones antes de congelar

- Cierre funcional provisional de N3 aprobado en 3cdf301. Sin revisión general nueva.
- R2c: (a) documentado; (b) y (c) corregidos (textos de la oferta en pausa y de las credenciales no disponibles).
- Avisos con varias organizaciones:
  - Toda lectura va a la organización activa, y el servidor solo devuelve lo suyo.
  - Una oferta o solicitud que no es de la organización activa muestra «Esta … no está en <organización>» y ofrece cambiar de organización (componente NotInThisOrganization).
  - Un aviso de identidad de otra organización, o una organización activa sin Network, lleva a elegir organización.
  - Flujo F14 en navegador: OK, sin ninguna petición a la otra organización.
- Registrados como obligatorios antes de fusionar y activar: CI oficial de GitHub e integración con el backend real (backlog NETWORK-ANTES-DE-FUSIONAR-Y-ACTIVAR).
- Revisión independiente de 70fd825: APROBADO CON OBSERVACIONES. El aislamiento entre organizaciones es correcto. Corregido después:
  - Título honesto: «No encontramos esta … en <organización>», con un texto veraz y la nota de las 200 ofertas más recientes.
  - El texto de credenciales ya no nombra una causa que la pantalla no detecta.
  - Sin «No hay decisiones pendientes» junto al aviso de oferta en pausa.
  - Pruebas de aviso sin id y de aviso de identidad sin organización activa; la nota de las 200 ofertas solo sale al venir de un aviso.
- Capturas actualizadas (54) e interacción repetida: 14/14 OK.

## 2026-12-14 (18:34 →) — N3 · portal administrativo de ETNARA Network (rama claude/n3-network-admin, apilada sobre N2 89d7105)

- Autorizado por Rafa: desarrollo, pruebas y revisiones independientes en esta rama con datos ficticios. Sin merge ni despliegue; sin tocar N1, N2, producción, staging, respaldos ni interruptores; sin N4.
- Decisiones aprobadas:
  - N3 apilado sobre N2.
  - Portal propio para organizaciones solo Network (/organizacion/network).
  - «Duplicar como borrador» sin copiar solicitudes, contrataciones, consentimientos, estado ni historial, y con revisión obligatoria de fechas y paga.
  - Accesibilidad compartida en un PR aparte (#347).
  - Cambios mínimos en los avisos compartidos.
- Código nuevo: src/auth/products.ts; src/api/networkAdminRules.ts y networkAdmin.ts; src/pages/network/NetworkAdminPages.tsx; src/layouts/NetworkOrgLayout.tsx.
- Cambios en código existente, sin alterar Care:
  - Entrada «Ofertas de trabajo» en AgencyLayout, solo para administración con Network.
  - RoleGuard: una organización solo Network va a su portal.
  - Props opcionales en AdminTopbar, AdminSidebar y AccountMenu, con los valores por defecto de siempre.
  - Avisos de administración en notifications.ts y NotificationBell.
  - `products` en MeOrganization y la clave i18n shell agency.items.network.
- Pruebas de N2 ajustadas: 2 aserciones de tests/n2-network-cuidadora.test.mjs ahora admiten la sección Network de agencias y la línea de avisos ampliada.
- Navegador: scripts/n3-capturas (backend ficticio con las reglas de estado de 198).
- Revisión independiente R2 (sesión aparte): NO APROBADO por B1. La interfaz ofrecía pedir Ley 300 y antecedentes, y el servidor los rechaza (191: `wallet_enabled = false`). Correcciones:
  - B1: solo CPR, BLS, identificación y licencia, y texto corregido.
  - I1: con `products: []`, portal solo Network con «desactivado», nunca el de Care.
  - I2: «Cerrar la oferta» en el panel de modo cambiado solo si el estado lo permite.
  - I3: el backend ficticio aplica las reglas de 198 (offer_block, códigos habilitados, offerSchema estricto, horario respecto a la hora del servidor, LEAST de vencimiento y plazo, closed_reason, plazas en vivo, contacto 30 días, borrado de credenciales y cierre al cubrir).
  - M1: la identidad vigente bloquea seleccionar, contratar, contacto y credenciales.
  - M2: mensaje del contacto vencido.
  - M3: sin la promesa «ETNARA te avisará».
  - M4: cerrar una oferta en revisión la deja cerrada por ETNARA.
  - M5: el aviso busca primero las ofertas con solicitudes, de 3 en 3.
  - M6: la campana elige el portal según los productos.
  - M7: la identidad se refresca tras NETWORK_IDENTITY_REQUIRED.
  - M8 a M10: textos, vencimiento incompleto, `key` de la lista, `role="status"`, i18n del portal solo Network y línea en blanco final.
- Interacción: 13 flujos OK, con 2 nuevos: validación del servidor; identidad vencida, oferta vencida y productos vacíos.
- Revisión independiente R2b de esas correcciones: APROBADO CON OBSERVACIONES, sin bloqueantes. Corregidos sus menores 1 y 2 (mensajes contradictorios con la identidad vencida; SELECTED también explica el bloqueo). Documentados:
  - (3) «Seleccionar» en una oferta PUBLISHED ya vencida antes de que pase la tarea: lo rechaza el servidor (NETWORK_OFFER_NOT_OPEN). La pantalla no usa el reloj del dispositivo para anticiparlo.
  - (4) Diferencias restantes del backend ficticio: límite de ofertas activas, modalidad, validación de formatos, `end_application`, versión reducida de `text_problem`.

## 2026-12-14 (18:08) — N2 cerrado funcionalmente; plan de N3

- Rafa aprobó el cierre funcional de N2 sobre 89d7105 (PR #346, congelado y en borrador).
- N3: plan para aprobación en docs/network/N3_PLAN_PORTAL_ADMINISTRATIVO.md (rama claude/n3-network-admin, apilada sobre N2 sin modificarla). Sin código.
- Pendientes de accesibilidad compartidos registrados como obligatorios antes de la apertura comercial (backlog A11Y-COMPARTIDO + Issue #347).
- Nada tocado en N1, N2, producción, staging, respaldos ni interruptores.

## 2026-12-14 (17:32) — N2 · observaciones de la aprobación provisional

- Rafa aprobó N2 provisionalmente con 5 observaciones; PR #346 sigue en borrador. N1 y todo lo demás sin tocar.
- (1) Care/Network: investigación en solo lectura → docs/network/N2_INVESTIGACION_CARE_NETWORK.md. Las dos reglas leen la misma columna (`organizations.care_enabled`); solo difieren si ETNARA Central cambia productos entre la carga y «Aceptar». Corrección en el frontend: con NETWORK_JOIN_REQUIRED, JOIN_NOT_APPLICABLE o CONTACT_NOT_APPLICABLE se recarga la lista y el diálogo se vuelve a montar desmarcado. Lo ya aceptado o contratado usa el modo fijado por el servidor (`joinConsent` / `hireMode`).
- (2) Barra inferior: las superposiciones de las capturas eran un efecto de `full_page`. Ahora cada pantalla se captura arriba y al final del desplazamiento. Nuevo scripts/n2-capturas/accesibilidad.py: 23 pantallas × 5 tamaños (320×568, 375×667, 390×844, 430×932, 667×375), con desplazamiento horizontal, último contenido sobre la barra, controles sin tapar, 44 px y axe-core 4.10.3. Arreglado: cabecera del Perfil Profesional sobre la barra (el panel de avisos quedaba debajo en horizontal); enlaces con botón del tamaño del botón; contraste (gris tenue → secundario; ámbar sobre ámbar → texto oscuro). Quedan dos avisos de componentes compartidos con agencias que N2 no cambia: «Marcar todas» de la campana (32 px) y el contraste de las etiquetas inactivas de la barra inferior.
- (3) Credenciales requeridas con nombre (`requirementLabel`); los códigos se conservan (data-code, contratos sin cambios).
- (4) Revisión independiente R2b de las correcciones post-R2: APROBADO CON OBSERVACIONES, sin bloqueantes; todas las correcciones de R2 son correctas. Corregido después:
  - (importante) «Reportar» desde «Mis solicitudes» solo con la oferta PUBLISHED, PAUSED o EXPIRED, que son las que acepta cg_report;
  - tras reportar desde «Mis solicitudes», se vuelve allí;
  - cambio de modo: «Aceptar» bloqueado hasta que llega la lista y remontaje siempre;
  - INVALID_ID ya no se traduce como «oferta no disponible» fuera de la pantalla de la oferta;
  - la prueba de 44 px recorre todas las etiquetas;
  - documento de investigación: E1 (el código es JOIN_REQUIRED) y E3 (el vencimiento no cierra ACCEPTED; reactivar Care lo arregla).
  - Revisión independiente R2c de esas correcciones: APROBADO CON OBSERVACIONES, sin bloqueantes ni importantes. Corregidos O1 (ApplyPage con oferta inexistente), O2 (E3) y O3 (líneas de E1).
  - Pendiente: las pruebas de React son estáticas (expresiones regulares); el comportamiento se comprueba en navegador con scripts/n2-capturas.
- (5) El primer commit (0e2bad4) lleva un trailer «Claude-Session» copiado de un commit anterior (#323); no corresponde a esta sesión. No se reescribe el historial.

## 2026-12-14 — N2 · ETNARA Network: portal de la cuidadora (rama claude/n2-network-cuidadora, PR en borrador)

- Autorizado por Rafa (14-dic, 16:43): desarrollo en esta rama y PR en borrador. Solo frontend. N1 congelado (backend 84aeac1, PR #339 sin fusionar; Issue #349 es dependencia de su despliegue). Sin cambios en backend, producción, staging, respaldos ni interruptores. Sin merge ni despliegue; N3/N4 sin empezar.
- Pestaña «Ofertas» en /profesional (5 pestañas: Inicio, Ofertas, Perfil, Cartera, Privacidad) con título principal «Ofertas de trabajo». Pantallas: lista con filtros (municipio, lugar, compatibles), detalle, solicitar, reportar, «Mis solicitudes» (retirar, aceptar/rechazar la selección, retirar consentimiento). Tarjeta de Inicio «Ofertas de trabajo» sustituye a «ETNARA Turnos Disponibles · Próximamente».
- Contratos: las 10 rutas /me/network/* de 198 (commit 84aeac1), cliente compartido; con SHIFT_BOARD apagado el servidor responde 404 NOT_AVAILABLE → «Muy pronto».
- Reglas: solo municipio (nunca dirección); paga «por hora»/«por turno» con total estimado y aviso de que ETNARA no es empleador; «Identidad verificada por ETNARA» siempre con la aclaración de que no es garantía; todas las casillas desmarcadas (credenciales, consentimiento, unirse, teléfono, correo, compatibles) y el consentimiento se desmarca al cambiar credenciales; Ley 300 y antecedentes nunca se ofrecen; acciones solo con datos del servidor (estado, offerActionable); la hora del teléfono solo se usa para una pista «quedan unas X h», nunca para habilitar o bloquear.
- Avisos: textos propios para NETWORK_APPLICATION_SELECTED/REJECTED/EXPIRED/CLOSED y NETWORK_HIRE_CONFIRMED (el servidor responde «Notificación»); abren «Mis solicitudes». Los avisos de administración de Network no cambian.
- Corrección en NotificationBell: el panel fija su color de texto. Bajo la cabecera oscura del Perfil Profesional heredaba blanco (también afectaba a los avisos de la Cartera). Portal de agencias idéntico píxel a píxel.
- Archivos: src/api/networkRules.ts (reglas puras), src/api/network.ts, src/pages/professional/NetworkPages.tsx; cambios en App.tsx, ProfessionalPages.tsx (pestaña, tarjeta de Inicio, export de useProfessional), notifications.ts, NotificationBell.tsx, tests/pr5-wallet.test.mjs (lista de pestañas). Nuevo tests/n2-network-cuidadora.test.mjs (14). Capturas: scripts/n2-capturas/ (datos ficticios marcados N2_FICTICIO, fuera de src/; la prueba comprueba que no llegan a src/ ni a dist/).
- Pruebas: 651/651, typecheck, lint (2 avisos nuevos del mismo tipo que el resto), build, git diff --check. Navegador 390 px: 27 capturas sin errores de consola; regresión de agencias (4 pantallas) idéntica a main.
- Revisión independiente R2: APROBADO CON OBSERVACIONES, sin bloqueantes. Se corrigió en un segundo commit: (I1) «compatible» en 198 es municipio preferido + horario, no la cartera: textos cambiados; (I2) aviso NETWORK_OFFER_MATCH con texto propio que abre la oferta; (I3) useLoad descarta respuestas tardías; además: reportar desde «Mis solicitudes» (ofertas en pausa o vencidas), texto de pausa sin atribuir la causa, casillas de 44 px, logo sin token no lanza excepción, 400 INVALID_ID = «ya no está disponible», sesión vencida con enlace a iniciar sesión. Pruebas 653/653; 27 capturas; agencias idénticas a main.
- Para backend (sin tocar): careAndNetwork sale de org.care_enabled y cg_respond decide con app_org_has_product(CARE); si difieren, el diálogo pediría lo contrario (R2 M6).
- No autorizado: merge, despliegue, encender SHIFT_BOARD, N3/N4.

## 2026-12-12 — Cloudflare Fase 0 · H15: una sola URL del backend (rama claude/cf-fase0-endpoint-unico, PR en revisión)

- Autorizado por Rafa (12 dic): desarrollo y pruebas de la Fase 0. Sin merge ni despliegue.
- `.env.production` apuntaba a un backend retirado (`d460`) y `.env.example` a otro (`b0b7`); solo se salvaba porque el workflow define VITE_API_URL. Ahora ambos archivos son solo comentarios y la fuente única es VITE_API_URL en deploy.yml (igual en la CI).
- Prueba nueva en tests/deployment-endpoint.test.mjs: los .env no definen VITE_API_URL ni mencionan backends retirados, y CI y despliegue usan la misma URL. 631/631 pruebas, typecheck, lint y build OK (el bundle solo contiene 2a3a).

## 2026-12-08 — Seguridad · react-router 7.18.7 (rama claude/seguridad-dependencias-react-router, PR borrador)
- npm audit (producción): react-router/react-router-dom <=7.18.4 con 6 avisos (alta). Subida dentro de v7 a 7.18.7: 0 vulnerabilidades. Suite 601/601, typecheck y build OK. NO autorizado: merge.
## 2026-12-08 — PR 5 consolidado (#329 principal; autorizado por Rafa)
- Base cambiada al PR 4 (sin reescribir historia: commits encima). Pantallas de organización separadas a un PR 5b en borrador (sin autorización de implementación): AgencyWalletPages, /agency/credenciales, CARTERA_VERIFICACION, enlace en la ficha, avisos dirigidos a la organización.
- Incorporado de #330: el consentimiento se desmarca al cambiar organización o alcance; mensajes para cierre pendiente y almacenamiento no disponible; prueba de que la parte de la cuidadora solo usa /me/wallet.
- Pruebas: pr5-wallet 16/16; suite 629/629; tsc, build y oxlint sin errores. CI de GitHub no corre con base distinta de main: la batería se ejecutó completa en local.
- Interruptores apagados. Sin merge ni despliegue.

## 2026-12-08 — PR 5 · Wallet de credenciales (rama claude/pr5-wallet-credenciales sobre PR 4; backend 191–193 ya en producción, todo apagado)
- Aprobado por Rafa el 8-dic a las 15:27 con condiciones: privada por defecto, ningún acceso sin consentimiento vigente, «Vigente» ≠ «Verificada por <organización>», retirada inmediata sin «Deshacer», Ley 300 y antecedentes deshabilitados, independientes fuera de la verificación organizacional, sin foto de perfil ni infraestructura nueva, interruptores apagados.
- Cuidadora (pestaña «Cartera» en /profesional, pantallas 1–11): Mi cartera (contadores, aviso del vencimiento más próximo, cupos), vacía, añadir (tipo, emisor, fechas, PDF/JPG/PNG ≤10 MB), actualizar documento (3 versiones, aviso de nueva verificación), detalle (vigencia con barra, versiones, organizaciones con acceso y su verificación), visor (enlace de 60 s, solo https, sin referer, marca «Solo para ti» en pantalla), avisos (vencimientos y revisiones), compartir (organización, alcance, casilla de consentimiento con la versión del servidor y el documento publicado), con quién compartes + retirar (todas o una; DELETE inmediato), historial de accesos (nombre profesional y rol), estados (confirmación, error con reintento, «Muy pronto»). Campana en la cabecera del portal. /cuidadores/cartera → /profesional/cartera.
- Con CAREGIVER_WALLET apagado: «Muy pronto»; las pantallas internas vuelven ahí; retirar accesos sigue disponible (GET/DELETE /me/wallet/grants no dependen del interruptor).
- Organización (/agency/credenciales, pantallas 12–15 + turnos afectados): cola por verificar, credenciales de una cuidadora (enlace también desde su ficha), verificar documento (abrir antes de decidir, motivo obligatorio, nota interna, vencida no se aprueba; el documento pasa por el backend y vive solo en memoria), quién puede ver documentos (solo administración, nombre profesional obligatorio), anulación por fraude o impedimento legal → turnos afectados. Solo con CARTERA_VERIFICACION, solo administración o supervisión, nunca INDEPENDENT_PROVIDER (ruta añadida a INDEPENDENT_HIDDEN_AGENCY_PATHS).
- Compartir exige además que GET /me/wallet/grants devuelva consentUrl (https); lo añade el backend #320 (196).
- Mensajes de archivos rechazados iguales a los del PR de seguridad de subidas (frontend #326, backend #321). Nombres del catálogo (en inglés en la base) mostrados en español.
- Archivos: src/api/wallet.ts, src/api/walletRules.ts (reglas puras), src/features/wallet/WalletUi.tsx, src/pages/professional/WalletPages.tsx, src/pages/agency/AgencyWalletPages.tsx; cambios en App.tsx, ProfessionalPages.tsx, AgencyLayout.tsx, AgencyWorkerProfilePage.tsx, NotificationBell.tsx, notifications.ts, orgFeatures.tsx, practice/modality.ts, shell.json (es/en); test PR 4 ajustado (/cuidadores/cartera).
- Pruebas: 629/629 (nuevo tests/pr5-wallet.test.mjs, 16), typecheck, build, lint (solo avisos del mismo tipo que el resto del código). Navegador (390 px, red simulada solo en Playwright): 57/57 — pantallas 22, navegación móvil 15, organización 9, permisos 11.
- Ajustes autorizados (8-dic, 16:17): (1) consentUrl llega del backend #320 (sin migración nueva); (2) «Eliminar credencial» en el detalle con el backend existente: hoja de confirmación con casilla «Entiendo», aviso de organizaciones con acceso y de verificaciones (dejan de valer para asignaciones nuevas; los turnos ya asignados siguen sus reglas), DELETE inmediato, la evidencia se conserva; documento en retención → mensaje y no se borra.
- Pruebas tras los ajustes: 630/630, typecheck, build, lint; navegador 63/63 (pantallas 22, eliminar 6, navegación 15, organización 9, permisos 11).
- No autorizado: merge, despliegue, encender interruptores.

## 2026-12-08 — PR 4 · legales publicados (backend 196) y corrección del registro
- Direcciones legales desde el servidor (196: aprobada ⇒ publicada en https); se quitaron las variables VITE_LEGAL_*. legalReady exige versiones Y direcciones: sin ellas el registro muestra «Muy pronto», la casilla está desactivada y el envío se bloquea (también en «Crea tu perfil»).
- Corregido: el registro leía v.terms pero el servidor responde termsVersion/privacyVersion; con versiones aprobadas habría seguido «cerrado». Ahora se normaliza en getSignupLegalVersions. Las capturas usan las respuestas reales del servidor.
- Orden de despliegue: backend #319 (195) → #320 (196) → este PR. Foto de perfil: backlog (PERFIL-PRO-FOTO), sin implementar.
- Pruebas: 613/613, typecheck, build, lint (solo avisos previos de otros portales).

## 2026-12-08 — PR 4 · ajustes pedidos por Rafa antes del merge (#324)
- Únete: botón principal «Crear mi perfil gratis» en la cabecera (blanco sobre azul marino), visible sin desplazarse; se mantiene el de abajo.
- Disponibilidad: máximo 21 franjas (mañana/tarde/noche × 7). Requiere el backend 195 (ETNARA-Backend #319) desplegado ANTES de este PR.
- Barra inferior: espacio final de 104 px + área segura; comprobado en el navegador que el último contenido queda por encima de la barra en las 8 pantallas con barra.
- Legales: enlaces «Términos y condiciones» y «Política de privacidad» en la casilla de aceptación (registro y alta desde cuenta). Abren un diálogo con la versión; si existen VITE_LEGAL_TERMS_URL / VITE_LEGAL_PRIVACY_URL (variables de GitHub LEGAL_TERMS_URL / LEGAL_PRIVACY_URL, solo https) enlazan al documento oficial; si no, dicen que se publicará cuando esté aprobado. No se publica ningún texto.
- Textos de ayuda: tamaño --text-small solo bajo data-portal="profesional" (professional.css); el kit compartido y los otros portales no cambian.
- Pruebas: 612/612, typecheck, build, lint.

## 2026-12-07 — PR 4 · Registro y Perfil Profesional (rama claude/pr4-registro-perfil-profesional; backend ETNARA-Backend migración 194)
- Público: /cuidadores («Únete», P2), /cuidadores/registro (respuesta uniforme, trampa `website`, Turnstile solo con VITE_TURNSTILE_SITE_KEY), /cuidadores/registro/verificar; /cuidadores/cartera → /profesional. Cerrado → «Muy pronto».
- Portal /profesional (sesión): Inicio (avance), Perfil (datos + teléfono privado P4, experiencia, municipios ≤10, disponibilidad, preferencias P3), Privacidad (versiones, novedades, «Descargar mis datos» P5), /crear (P1, CAREGIVER_PROFILE_EXISTING). Barra inferior compartida PortalBottomNav (P6).
- Cuentas autenticadas sin organizaciones y que no son administradoras → /profesional SOLO si ya tienen perfil o el alta está abierta (useZeroOrgDestination); en cualquier otro caso, igual que antes. Comparado con main en navegador: 24 casos (plataforma, agencia, supervisor, hogar, independiente, familiar, cuidadora con 1 y 2 organizaciones, sin organizaciones) idénticos salvo «sin organizaciones con perfil» → /profesional. Tarjeta en «Mi perfil» del cuidador oculta salvo perfil existente o alta abierta.
- deploy.yml: VITE_TURNSTILE_SITE_KEY desde la variable de GitHub TURNSTILE_SITE_KEY (sin valor hasta autorización).
- Pruebas: 611/611 (nuevo tests/pr4-perfil-profesional.test.mjs, 10), typecheck, build, lint sin errores. Capturas de las 12 pantallas reales (390 px) presentadas a Rafa.
- Merge de este repo = despliegue a GitHub Pages: NO autorizado.

## 2026-11-25 — Fase 1 independientes, portal (rama claude/fase1-independientes, PR borrador; backend ETNARA-Backend #284, migración 164)
- Textos según el tipo de organización (features/practice/practiceText.ts, arrivalText.proximityText): en una práctica no hay «agencia» en la familia (inicio y lugar del servicio), en «Mi día» («Ir a Mi práctica»), en el detalle del turno ni en la llegada («queda registrado»; «No requiere revisión de otra persona» en la administración). Agencias y hogares sin cambios.
- Activación: «Tu nombre profesional» obligatorio solo al crear la cuenta de una práctica (invitation.independent).
- Pruebas: 472/472 (nuevo tests/fase1-independientes.test.mjs; 3 pruebas existentes ajustadas sin perder su intención), build, lint igual que main; E2E aislado con el backend 164: Fase 1 9/9 y regresiones 9/17/15/13/5/15.
- Pendiente: texto de «Informe de turno» en la tarjeta de Central para prácticas (choca con #291 hogares; después de fusionar hogares).

## Current Status

## 2026-11-25 — 171 Hogares F1 (portal) — rama claude/171-hogares-f1 (apilada sobre claude/170-hogares-f0; local, sin PR)
- Menú «Hogar» → «Establecimientos y habitaciones» (/agency/hogar/establecimientos y /:id), solo hogares. Unidades (con «General»), habitaciones, camas registradas (aviso: no es capacidad autorizada por el Departamento de la Familia), ocupación con «Sin configurar», ubicar y trasladar residentes con historial, geocerca (50–300 m, motivo, historial), comprobación y cierre con confirmación escrita.
- Solo backend real (/residential/* de la 171); tras cada cambio se vuelve a leer del servidor. Sin piezas técnicas ni datos clínicos.
- Pruebas: npm test 470/470, tsc, build, lint sin errores; prueba real en navegador (390 px y escritorio) con backend local y datos ficticios: traslado y cierre por la interfaz verificados en la base.

## 2026-11-23 — 161 PR C (portal): «Mis documentos», confirmación e «Informe del proveedor» — rama claude/161-mis-documentos-informe-proveedor (apilada sobre claude/160b-mi-practica), PR borrador
- api/practice.ts; /agency/documents (PracticeDocumentsPage): requisitos propios, registrar/corregir/renovar/retirar; estados Registrado · Vence pronto · Vencido · Falta · Retirado; «Autodeclarado»; nunca Verificado/Aprobado.
- Mis turnos: advertencia con lo que falta, casilla «Confirmo que cumplo…» y aviso legal fijo antes de enviar confirmSelfDeclaration.
- ShiftReportPanel providerMode: «Publicar a la familia» como «Informe del proveedor»; familia: etiquetas del proveedor (lista, detalle); agencia: «Registrado por la cuidadora · pendiente de revisión de la agencia».
- Pruebas: 461/461 (mis-documentos-161), typecheck, build; E2E local iPhone 14 + escritorio 11/11. Requiere backend PR C.

## 2026-11-23 — 160 PR B «Mi práctica» (portal) — rama claude/160b-mi-practica (apilada sobre claude/160-central-cuidador-independiente), PR borrador
- features/practice/modality.ts (puro): isIndependentOrganization, secciones de agencia ocultas y redirigidas a /agency.
- AgencyLayout: menú «Mi práctica» (Inicio, Turnos, Clientes, Incidentes, Mensajes + Configuración, Contratos) y pestañas móviles; «Mi día de cuidador» se mantiene.
- PracticeHomePage y PracticeShiftsPage (crear turno + «Asignármelo» vía /me/shifts/:id/self-assign; mensajes sin aprobación ni certificación; caso confirmation_required preparado para el PR C).
- Configuración sin equipo ni establecimientos; portal de cuidadora sin «Escribir a mi agencia», ofertas de cobertura ni establecimientos en independientes.
- Pruebas: 455/455 (mi-practica-160b), typecheck, build; E2E local iPhone 14 + escritorio 17/17 (incluye persona que también trabaja en una agencia y 0 llamadas a rutas cerradas). Requiere backend PR B.

## 2026-11-23 — 160 en Central: «Cuidador independiente» (PR A) — rama claude/160-central-cuidador-independiente, PR borrador
- api/platformOrganizations: tres tipos con tablas de traducción (antes todo lo que no era agencia se mostraba como hogar) y listAvailableOrganizationTypes (GET /platform/organization-types).
- Central: la opción aparece solo si el backend la declara disponible; aviso de una sola persona y sin verificación de ETNARA; errores INDEPENDENT_MODALITY_DISABLED e INDEPENDENT_SINGLE_OPERATOR. SelectOrganizationPage con la etiqueta.
- Pruebas: 449/449 (incluye central-cuidador-independiente-160), typecheck, build; E2E local iPhone 14 + escritorio 8/8. Requiere backend 160.

## 2026-11-23 — 159 en el portal: mensajes de activación y aviso de documentos profesionales — rama claude/159-mensajes-activacion, PR borrador
- ActivateInvitationPage: mensaje claro por código (WORKER_ALREADY_IN_ORGANIZATION, WORKER_PROFILE_CONFLICT, WORKER_ALREADY_LINKED, WORKER_NOT_ACTIVE, ACCOUNT_DISABLED, vencida); aviso en invitaciones de cuidador: la organización podrá ver credenciales y documentos profesionales mientras trabaje con ella.
- Pruebas: 446/446, typecheck, lint, build; E2E iPhone 14 local 4/4. Requiere backend 159.

## 2026-11-21 — Firma: campo «Código de verificación» de 12 px en iPhone — rama claude/codigo-verificacion-ancho, PR borrador
- Causa: el tema define --spacing-xs (0,75 rem) y Tailwind v4 resuelve `max-w-<nombre>` con los espaciados del tema; el contenedor del campo medía 12 px (30 px con el borde).
- Corrección: ancho explícito `w-full max-w-[20rem]`, dígitos más grandes y ayuda «Escribe o pega». Validación, vencimiento e intentos sin cambios; sin maxLength para poder pegar «123 456».
- Prevención: tests/tamanos-tailwind-colision.test.mjs falla si una clase de ancho/alto usa un nombre de espaciado del tema. Era el único uso en src.
- Pruebas: 443/443, typecheck, lint, build; E2E local 15/15 (iPhone SE, 14, 15 Pro Max y escritorio: escribir, pegar, firmar). Con el código anterior: 7/15 (campo de 30 px).

## 2026-11-21 — Central: administrar contratos por agencia (acompaña a backend 158) — rama claude/central-contratos-admin, PR borrador
- `/platform/contracts` con pestañas «Estado» (la consulta de siempre) y «Administrar por agencia» (`features/contracts/central/CentralAgencyContractsPanel.tsx`): interruptor «Contratos» con motivo; representantes (solo administradoras activas que da el servidor; revocar con motivo); documentos de PRUEBA de esa agencia (crear borrador con marcas obligatorias, publicar con confirmación, ver aceptaciones, retirar con motivo); estado de la agencia.
- No crea documentos oficiales ni registra aprobación jurídica; Central nunca firma.
- Pruebas: 440/440, typecheck, lint, build; E2E local 12/12 (escritorio + iPhone 14).

## 2026-11-21 — Interruptor «Contratos» por agencia (acompaña a backend 157, PR #271) — rama claude/contratos-interruptor-agencia, PR borrador
- Central: «Contratos» en OrganizationFeaturesCard. Agencia: menú «Contratos», pantallas (FeatureRoute) y aviso de términos solo con CONTRACTS en las funciones de la agencia.
- Pruebas: 434/434, typecheck, lint, build; E2E iPhone 14 local 7/7 (Casa Demo encendida, otra agencia apagada, apagar en Central).

## 2026-11-21 — Contrato Oficial v1.1: Word original y términos por función (acompaña a backend 156, PR #270) — rama claude/contrato-oficial-156, PR borrador
- `api/contracts.ts`: `sourceFile`, descarga `docx` y `roleTermsApi`. `AgencyContractDetailPage`: botón «Word original (.docx)» con su huella.
- `features/contracts/RoleTermsGate.tsx` en los tres portales: términos de la función con casilla desmarcada, PDF y aceptación con la huella vista; «Más tarde» (por sesión). No bloquea; con el módulo apagado (404) no aparece.
- Pruebas: typecheck, 430/430, lint, build; E2E iPhone 14 local 10/10.

## 2026-11-16 — SmartMatch «Hay una nueva oportunidad» en la campana (acompaña a backend 155) — rama claude/smartmatch-push-new-opportunity, PR borrador
- `notifications.ts`: texto del aviso; `NotificationBell`: abre `/caregiver/smartmatch`. El push abre lo mismo vía `/abrir` (destino decidido por el servidor).
- Pruebas: typecheck, 423/423, build.

## 2026-11-09 — Etapa 0: Central nunca muestra el enlace de activación (rama claude/session-continuation-q649y3, sin desplegar)
- `PlatformOrganizationsPage`:
  - se quitó la caja que mostraba el token cuando fallaba el correo; en su lugar hay un aviso con los pasos («Reenviar», o revocar e invitar a la dirección correcta);
  - nueva sección «Invitaciones enviadas por ETNARA Central» con estado, vencimiento y los botones Reenviar y Revocar (según `resendable`/`revocable` del backend).
- `api/platformOrganizations.ts`: sin `activationToken`; `inviteOrganizationAdmin` solo pasa `invitation` y `emailDelivery` normalizado; nuevas funciones `listCentralAdminInvitations`, `resendCentralAdminInvitation` y `revokeCentralAdminInvitation`.
- La página de activación del invitado no cambia.
- **Pruebas:**
  - `tests/etapa0-invitacion-central-sin-token.test.mjs`; la suite completa da 399/399;
  - typecheck y build;
  - prueba en navegador (Playwright) contra el backend local con el correo sin configurar: ningún token en la página ni en las respuestas de la API, tanto al invitar como al reenviar.
- **Depende de:** backend Etapa 0 (misma rama en ETNARA-Backend). El frontend tolera el backend anterior.
- **Siguiente paso:** revisión de Rafa. No fusionar ni desplegar sin autorización.

## 2026-11-03 — Fotos v2: endurecimiento (backend 145) en el portal (rama local claude/activity-photos-v2-frontend-hardening, sobre #261 `ec104a7`, sin publicar)
- **M1:** `PHOTO_KEPT_BY_AGENCY` → «La agencia conserva esta foto».
- **§5:** `usePhotoMode()`:
  - Con el módulo encendido no hace ninguna petición.
  - Con el módulo apagado, solo para la administración, pregunta `GET …/activity-photos/mode`.
  - Si el modo es `legal-review`, «Fotos» sigue en el menú y la página muestra solo las retenciones legales: sin pestañas ni acciones ordinarias, solo «Confirmar revisión» y «Levantar».
  - La imagen no se pide hasta pulsar «Ver imagen», y esa vista queda auditada en el backend.
  - La ruta `/agency/photos` ya no usa FeatureRoute: decide la página y, sin permiso, redirige a `/agency`.
- **§6:** la supervisión ve «La base y la referencia solo las ve la administración».
- **§4:** la campana entiende `AGENCY_NO_ACTIVE_ADMIN` (solo lectura) y `PLATFORM_AGENCY_NO_ACTIVE_ADMIN` (abre Organizaciones). ETNARA central tiene campana en su cabecera.
- **Central:** al apagar Fotos en una agencia con retenciones legales aparece una advertencia sin cifras; nunca se bloquea.
- Pruebas: `tests/fotos-endurecimiento-145.test.mjs`; E2E local `e2e-145.mjs` (iPhone y Android).

## 2026-11-02 — Fotos v2: D1 y D2 en el portal (rama local claude/activity-photos-v2-frontend, sobre #261, sin publicar)
- **D1:** la miniatura de la cuidadora muestra «La agencia conserva esta foto; no se puede quitar» y oculta «Quitar foto» si `keptByAgency`. El 409 `PHOTO_ON_HOLD` o `PHOTO_ON_LEGAL_HOLD` tiene mensaje propio y nunca muestra el motivo.
- **D2:**
  - La campana de la administración muestra «N fotografías con retención legal tienen la revisión vencida» y abre `/agency/photos?legal=overdue`.
  - Esa vista muestra solo esas fotos, con explicación (un texto aparte para supervisión, que no puede revisarlas) y el botón «Ver todas las fotos».
- Pruebas: node 361/361, tsc, lint sin avisos nuevos, build. E2E D1/D2 9/9 en iPhone y Android; regresión V3–V5 26/26.

## 2026-11-02 — Fotos v2: V3 familia, V4 agencia y V5 cuidadora (rama local claude/activity-photos-v2-frontend, sobre main)
- **Solo local:** sin push, PR, fusión ni despliegue. `ACTIVITY_PHOTOS` apagado; sin él nada cambia. Requiere el backend v2 (141, 142 y 143; PR #248, #249 y la rama local de retención legal).
- **Sin aprobación manual:** la foto se comparte al enviarse si hay consentimiento de compartir y el familiar autorizó recibir fotos. La agencia retira, vuelve a mostrar, elimina y retiene; todo queda en el historial.
- **V3 familia:** tarjeta «Fotos de actividades» en «Hoy». Empieza en «No» (sin fotos y sin pedir imágenes); aceptar, rechazar y cambiar de opinión. No retroactiva. Se guarda la versión del texto (`autorizacion-familia-v1`). «Disponible hasta» en la miniatura y en el visor.
- **V4 agencia:** `/agency/photos` es el historial administrativo. Pestañas Compartidas · Solo agencia · Retiradas · Eliminadas.
  - Acciones: retirar (motivo ≥ 3); volver a mostrar (solo si ya se compartió); eliminar (motivo, oculto con retención); retención ordinaria (colocar/renovar/levantar, motivo ≥ 10, revisión ≤ 90 días, 3 acciones).
  - Retención legal: solo ORGANIZATION_ADMIN; base y referencia; aviso si la revisión está vencida.
  - Lápida sin imagen para eliminadas y vencidas.
  - Perfil del residente: «Familiares que reciben fotos» (solo lectura; la agencia no acepta por ellos).
- **V5 cuidadora:** aviso de si la foto se compartió o quedó solo para la agencia; «Quitar foto» con confirmación (se elimina para todos); nota de la ventana de la visita. Sin galería propia.
- **Pruebas:** node 358/358, tsc, lint (sin avisos nuevos en fotos), build. E2E local V3–V5 en iPhone 390×844 y Android 412×915 (ver informe del proyecto).

## 2026-10-31 — Fotos E3: revocación en ≤ 10 s con el visor abierto (rama local claude/activity-photos-e3-refresh-10s, sobre #259)
- **Solo local:** sin push ni cambios en los PR #257–#259. Backend sin cambios; el servidor sigue negando la imagen en la primera petición.
- **Hook común `useFamilyRefresh`** para «Hoy», «Actividad» e «Historial»:
  - cada 30 s sin visor (como antes);
  - cada 10 s solo mientras el visor está abierto;
  - nada con la app oculta;
  - una sola actualización inmediata al volver (`visibilitychange` o `focus`).
- **Qué se pide:** solo la línea de tiempo, nunca la imagen otra vez.
- **Pruebas:** node 351/351; E2E de la ventana 7/7 en iPhone y Android (cierre en 10,4 s en 3/3 retiros; 2/min sin visor; 6/min con visor; 0 con la app oculta); regresión E1 24/24, E2 20/20 y E3 16/16 en ambos.

## 2026-10-31 — Fotos de actividades E3: Portal Familiar (rama local claude/activity-photos-e3-family, sobre E1 y E2)
- **Solo local:** sin push, PR, fusión ni despliegue. Backend sin cambios. `ACTIVITY_PHOTOS` apagado; sin él las tres pantallas no cambian.
- **Pantallas:** «Hoy» → sección «Fotos de hoy» (cuadrícula o estado vacío claro); «Actividad» → la foto dentro de su registro; «Historial» → «N fotos» en el turno y «Fotos del turno» en el detalle.
- **Qué ve la familia:** solo las referencias que el backend envía en cada respuesta (aprobada, consentimientos vigentes, `can_view_photos`, interruptor). Nada se guarda en el teléfono.
- **Visor a pantalla completa:** áreas seguras de iPhone, cerrar de 44 px, anterior/siguiente, deslizar, doble toque y pellizco (1–4×), Escape. Pide la imagen de nuevo al abrirla. Sin botón de descarga; no se promete impedir capturas.
- **Revocación:** «Hoy», «Actividad» e «Historial» se actualizan cada 30 s y al volver a la app. Si la foto abierta deja de estar compartida, el visor se cierra con aviso. Una miniatura cuya imagen da 404 desaparece.
- **Pruebas:** node 345/345, tsc, lint 109 avisos (2 menos que main), build. E2E E3 16/16 en iPhone 390×844 y Android 412×915; regresión E1 24/24 y E2 20/20 en ambos.

## 2026-10-31 — Fotos de actividades E1 + E2: cuidador y agencia (ramas locales claude/activity-photos-e1-caregiver y claude/activity-photos-e2-agency)
- **Solo local:** sin push, PR, fusión ni despliegue. Backend sin cambios (115/116 ya en producción). `ACTIVITY_PHOTOS` sigue apagado; sin él nada cambia.
- **E1 cuidador:** «Foto (opcional)» en el registro: «Tomar foto» (cámara trasera) o galería → JPEG ≤ 2048 px sin EXIF en el teléfono → subida tras guardar. Sin consentimiento: botones desactivados. Sin conexión: aviso de que la foto necesita internet; el registro va a la cola cifrada y la foto no se guarda en el teléfono (E6). Fallo pasajero: «Reintentar foto» solo en memoria. Cola: `submitWithEventId` (formato cifrado sin cambios).
- **E2 agencia** (solo ORGANIZATION_ADMIN y SUPERVISOR, decisión D5-B): `/agency/photos` (FeatureRoute ACTIVITY_PHOTOS, enlace en Cuidado) con pestañas Por revisar · Compartidas · No compartidas · Retiradas; compartir (confirmación), no compartir y retirar (motivo ≥ 3), volver a compartir; concurrencia optimista (`expectedStatus`, 409 → recarga); historial de solo inserción; aviso y botón desactivado si falta el consentimiento de compartir. Perfil del residente: «Consentimiento de fotografía» (registrar con formulario PDF/foto, ver formulario como Blob privado, revocar con motivo, versiones anteriores). Central: nombre legible del interruptor.
- **Textos:** namespace `photos` (es-PR / en-US) y `shell:agency.items.photos`.
- **Pruebas:** node 337/337, tsc, lint (sin avisos nuevos), build. E2E local (backend como app_runtime, S3 local, datos e imágenes sintéticas): E1 24/24 y E2 20/20 en iPhone 390×844 y Android 412×915.
- **Siguiente:** E3 Portal Familiar (pendiente de autorización de Rafa).

## 2026-10-25 — Facturación Premium F2.3 (portal): emitir, PDF, anular, datos de facturación (claude/facturacion-f2-3)
- Borrador → «Emitir factura» (solo con billing.issue; desactivado mientras la lista «Antes de emitir» no esté vacía) → confirmación con total y aviso de que no se puede editar ni borrar → número consecutivo (FAC-000001…).
- Emitida/anulada: número, quién y cuándo, retención, sin acciones de edición; «Descargar PDF» y «Descargar copia ANULADA» leídos con la sesión (blob, sin enlaces públicos ni firmados, `cache: no-store`). «Anular factura» (billing.void) exige motivo; los turnos quedan libres.
- Lista: chips Emitidas y Anuladas (número, fecha, total; anuladas tachadas).
- «Datos de facturación»: lo que bloquea la emisión, perfil del emisor, prefijo (fijo tras la primera emisión), retención ≥ 6 años, nombre del cuidador apagado por defecto, logo PNG/JPEG ≤ 300 KB, validación de IVU con casilla y nota obligatoria. Solo billing.manage edita. Con un backend anterior la sección se oculta (404).
- Requiere el backend #221 (migración 127) y el portal #241 (F2.2). Pruebas: 259/259, build; E2E iPhone 22/22 con backend local + S3 local (moto), PDF verificado con pdftotext.

## 2026-10-25 — Informe de Turno F1: vista y aprobación de la agencia (claude/shift-report-f1)
- **Requiere** el backend `claude/shift-report-f1` (migración 126). Visible solo con SHIFT_REPORTS (ETNARA central lo enciende por agencia); admin y supervisor.
- **Pantallas:**
  - «Informes de turno» (`/agency/shift-reports`, con enlace desde Turnos): «Por aprobar», «Aprobados» y «Todos».
  - Tarjeta en el detalle del turno con el informe (horas reales, secciones desde los registros y secciones vacías explícitas), «Actualizar borrador», «Revisar y aprobar» (qué verá la familia, con los valores por defecto de ETNARA, y resumen opcional) e historial.
  - Central: interruptor «Informe de turno».
- **Sin cambios** en cuidadora, familia, Gate 6, SmartMatch, Finanzas, bilingüe ni invitaciones.
- **Pruebas:** 249/249, tsc y build; E2E en iPhone 10/10.
## 2026-10-25 — Gate 6: «Llegué» separado de «Comenzar turno» (claude/llegue-arrival-clarity)
- **Textos:** «Comenzar turno» ya no dice que registra la llegada. Ahora dice «Iniciando turno…», «Turno iniciado» y, en la línea de tiempo, «Turno iniciado» / «Turno finalizado». La cola sin señal usa «Inicio del turno» y «Final del turno».
- **Con EN_CAMINO y sin «Llegué»** (ni guardado ni en cola): «Comenzar turno» abre «¿Registrar tu llegada primero?», con dos opciones: «Registrar «Llegué»» (lleva a la tarjeta) y «Comenzar sin «Llegué»» (inicia igual). Nunca bloquea.
- **Agencia** (`ShiftVisitPanel`, solo con EN_CAMINO): «Inició sin «Llegué»» por cuidadora; el retraso medido desde el inicio dice «Inició N min tarde».
- **Sin cambios de backend ni de API:** llegada, inicio y salida siguen siendo registros separados.
- **Pruebas:** 246/246 unitarias, tsc y build; E2E en iPhone 15/15; verificadores del backend en main: Gate 6 93/93, Gate 7 36/36, En Camino 27/27, Check-out 16/16, LocationPaste 33/33, OrgFeatures 15/15.

## 2026-10-24 — PR 0: recuperación de contraseña por correo (claude/password-recovery-email)
- «¿Olvidaste tu contraseña?» en el login → `/forgot-password` (mismo mensaje exista o no la cuenta) → correo con enlace → `/reset-password` (token leído una vez y quitado de la barra de direcciones; 12–128 caracteres con confirmación; enlace usado/vencido → «Pedir un enlace nuevo»; al terminar se cierra también la sesión local).
- Antes el correo enlazaba a `/reset-password`, que no existía: nadie podía recuperar su contraseña.
- Títulos del login y de estas pantallas con su tamaño real (`text-[length:var(--text-h1)]`; Tailwind v4 leía `text-[var(--text-h1)]` como color).
- Requiere el PR del backend `claude/password-recovery-email`. Pruebas: 199/199, typecheck, build; E2E iPhone en los tres portales 35/35.

## 2026-10-24 — En Camino: cancelación, reasignación y sin señal (claude/en-camino-fixes)
- **Cuidadora:** la tarjeta del recorrido se actualiza sola (cada 45 s y al volver a la app o recuperar la señal). Si la agencia cancela la visita o la quita del turno, ve un aviso claro.
- **Sin señal:** «Voy en camino» y «Llegué» quedan en la cola de envío (`careEventQueue`, con `clientEventId`) y se envían al volver la señal. «Llegué» sin señal no lleva lectura GPS y queda en revisión. El recorrido se guarda en la caché cifrada del teléfono.
- **Avisos nuevos en la campana:** `SHIFT_CANCELLED`, `SHIFT_UNASSIGNED`, `FAMILY_VISIT_CANCELLED` y `FAMILY_CAREGIVER_CHANGED`. El historial muestra la retirada del turno.
- **Requiere** la migración backend 112 (PR del backend `claude/en-camino-fixes`).
- **Pruebas:** typecheck, 187/187 y build. E2E en iPhone: cola sin señal, aviso de cancelación sin recargar, aviso de retirada en 1 s y textos de la campana.

## 2026-10-24 — Navegación unificada en los tres portales (ux/navegacion-unificada)

- layouts/PortalBottomNav.tsx: one bottom bar for Administrativo, Cuidador and
  Familiar with the Administrative measures (21 px icons, 11 px labels, salvia
  active line, translucent surface, Safari safe area). AdminMobileNav renders
  it (with its "Más" sheet); MobileTabBar removed. Caregiver/Family bars stay
  visible at every width (they have no sidebar); admin hides it from lg.
- Each portal keeps its sections and routes. Caregiver "Ofertas" still appears
  only when SmartMatch is enabled for the agency (unchanged).
- layouts/AccountMenu.tsx: the Administrative avatar menu (Configuración,
  Cerrar sesión, Cambiar organización when there are several) now in the
  three headers. Configuración → /agency/settings, /caregiver/profile,
  /family/profile. Caregiver logout asks to confirm when unsent offline
  records would be lost. Family header keeps logo and bell, adds the avatar.
- No change to SmartMatch, En Camino, shifts, permissions, patient data or
  backend.
- Validation: typecheck, 182 tests, build, lint unchanged (89). E2E at iPhone
  size (390×844, local backend) for the three roles: 42/42 with SmartMatch off
  and 43/43 with it on (login, every tab navigates and is active, avatar menu,
  Configuración, Cerrar sesión clears the session and blocks the portal; the
  three bars measure the same).

## 2026-10-23 — ETNARA Central mobile premium (claude/platform-mobile-premium)

- Rafa (iPhone): organization cards too big, modals cut off, top navigation too
  tall, «Funciones piloto» not found. Not merged / not deployed: PR for review.
- Root causes found: (1) Tailwind v4 reads `text-[var(--x)]` as a COLOR; the
  shared Button size class produced an invalid color, so buttons inherited the
  parent's (white «Actualizar» on white in the navy banner) — fixed with
  explicit `length:` keeping the rendered 1rem. The same ambiguity affects 396
  `text-[var(--text-*)]` classes app-wide (their sizes never applied): NOT
  changed here (would restyle every portal) — reported for a decision.
  (2) Safari collapses a 0% flex-basis inside a max-height column: modal body
  now `flex-auto`. (3) `--color-sage-*` only existed for [data-portal=admin]:
  added platform-theme.css (sage scale only). (4) `max-w-md` resolves to
  --spacing-md (24px) in this theme.
- PlatformLayout: phones get a 56px header + bottom navigation (safe area);
  md+ unchanged. Organizations: compact phone cards (initials, translated
  status chip, Ver resumen / Invitar / «Más» sheet for lifecycle), desktop
  layout kept. Modal `sheetOnMobile` / `eyebrow` / `wide` (platform only).
  «Funciones piloto»: switches show saved state; tapping opens the existing
  reason-required confirmation (no new API, no save on tap).
- Validation: typecheck, 178 tests (+6), build, lint (no new errors).
  Chromium iPhone emulation 320/375/393/430 + desktop 1280: no horizontal
  overflow, modals fit, both switches off, confirm disabled without reason,
  cancel keeps off, 0 JS errors, 0 feature events written. Button contrast
  scan across agency/caregiver/family/platform (phone+desktop): before 2
  invisible buttons, after 0. WebKit could not be installed in the sandbox:
  real Safari check on Rafa's iPhone pending.

## 2026-10-23 — Phase 12.6 bloqueo con Face ID / huella (ux/12.6-bloqueo-faceid)

- Rafa: password login already works with iPhone Face ID autofill; what was
  missing is protecting the 7-day kept caregiver session. Decision: lock on
  open and after 5 minutes away.
- offline/appLock.ts: WebAuthn platform credential (userVerification
  required, UV flag checked). Local screen lock: verified by the phone, so
  it works offline; credential id stored encrypted (secureStore); wiped on
  logout. Only kept caregiver sessions.
- AppLockGate in CaregiverLayout (inside the queue provider so pending
  records keep sending): portal stays mounted but hidden while locked.
  "Entrar con mi contraseña" signs out, warning about unsent records.
  One-time offer on Mi día; on/off in Más.
- Validation: typecheck, 125 tests, build, lint unchanged (76). Real-browser
  E2E with a virtual authenticator: 12/12 (lock on reopen, failed
  verification stays locked, unlock offline, off/on, password exit wipes the
  phone, administrators unaffected).

## 2026-10-23 — Phase 12.5 abrir sin señal desde cero (ux/12.5-abrir-sin-senal)

- public/sw.js: service worker with the app PROGRAM only (index.html, /assets,
  icons, fonts). API (other origin) never passes through it; navigation is
  network-first with the cached index.html as fallback. Each build stamps
  BUILD (vite plugin) so old copies are dropped. Manifest + apple meta so it
  can be added to the home screen (iOS keeps storage better that way).
- offline/shiftCache.ts (decision approved by Rafa 2026-10-23): for a kept
  caregiver session, the caregiver's own shifts that are not finished and
  start within 36 h — with their residents (filtered), care plan, address
  and visit records — are saved encrypted (secureStore) and restored on open.
  Expires 12 h after the last of those shifts (max 7 days); logout wipes it.
- Shifts page: open-shift offers no longer block the own shift list offline.
- Like "bajar el expediente" before a visit (Rafa's request): each upcoming
  shift shows "Listo para usar sin señal" once it is saved on the phone; the
  shift detail offers "Descargar para usar sin señal" when it is not yet.
- Fix: Today card for an in-progress shift kept the white Card background
  (white on white); now navy as designed.
- Validation: typecheck, 122 tests, build, lint unchanged (76). Real-browser
  E2E (service worker on localhost + local backend): 12/12 — opens from zero
  offline with today's shift, a shift 5 days away is not stored, offline
  check-in arrives marked offline, logout wipes the phone.

## 2026-10-23 — Security audit fixes (claude/smartmatch-frontend-v23)

- parseMapPoint: stray «%» no longer throws; out-of-range match tries next pattern; Apple «coordinate=».
- Offline cache forgets a remembered response on 401/403/404 (address after unassignment).
- Family arrival notice text «Llegada registrada»; «Llegué» outside its window explains when it opens.
- Open decision: production map tile provider (VITE_MAP_TILE_URL) — OSM public tiles are not for production.
- Checks: 157/157 static; E2E Gate 7 9/9, Gate 6 22/22, Turnos 13/13, Gate 5 21/21, Gate 4 22/22.

## 2026-10-23 — Gate 7 «ETNARA En Camino» (claude/smartmatch-frontend-v23)

- features/journey: CaregiverJourneyCard («Voy en camino», «Informar retraso» with minute chips and
  reason categories, window from start-2h to start+1h, no location), FamilyJourneyProgress (assigned →
  en camino → llegada registrada → servicio iniciado → finalizado, declared delay labelled «no es una
  hora estimada», cancellation), TodayJourneysPanel (Operaciones «Hoy en ruta», risks, preventive
  wording), ShiftJourneyHistory (agency «Historial operativo»). Bell labels/routes for 5 new notices.
- Checks: 153/153 static; lint 0 errors; build; audit 0. E2E 390x844: Gate 7 9/9, Gate 6 22/22,
  Turnos 13/13, Gate 5 21/21, Gate 4 22/22.

## 2026-10-23 — Gate 6 close: family form on iPhone, approval authorization (claude/smartmatch-frontend-v23)

- Modal follows window.visualViewport when fullScreenOnMobile (iOS keyboard): sheet height = visible
  area, buttons and focused field stay above the keyboard (data-keyboard-open).
- Family «Solicitar corrección»: full-screen sheet, one-row footer (Cancelar + Enviar a la agencia).
- Agency «Aprobar corrección»: current vs proposed address; when upcoming shifts use it, warning +
  required «Autorizo…» checkbox -> confirmUpcomingShifts. Full-screen on mobile.
- Checks: 148/148 static; E2E 390x844 Gate 6 22/22 (FM1 keyboard-aware family form, FM2 approval
  with shifts), Turnos 13/13, Gate 5 21/21, Gate 4 22/22.

## 2026-10-23 — Gate 6 fix: «Ubicar en el mapa», GPS state, iPhone forms (claude/smartmatch-frontend-v23)

- Badges «Dirección verificada / sin verificar» and «GPS confirmado / sin confirmar» are independent.
- GpsConfirmModal: local search only (municipality centres from Census centroids; pasted Apple/Google
  Maps link or "lat, lng" parsed locally, PR bounds), tap/drag marker, preview, required checkbox,
  «Confirmar GPS». Opens after adding an address; «Corregir punto» later. No geocoding provider.
- Map removed from the address form. Modal fullScreenOnMobile (100dvh sheet, header/footer z-10 with
  background, safe areas, focused field scrolled into view); Leaflet container isolate z-0.
  Tile URL/attribution configurable (VITE_MAP_TILE_URL / VITE_MAP_TILE_ATTRIBUTION).
- Turnos: LocationSelect shows GPS state per option and a non-blocking warning. Cómo llegar: Apple,
  Google, Waze use coordinates only when confirmed; otherwise written address + «Destino aproximado».
- Checks: tsc, lint (0 errors), 146/146 static tests, build; E2E 390x844: Gate 6 20/20, Turnos 13/13,
  Gate 5 21/21, Gate 4 22/22. Chromium only (no WebKit here) -> iPhone check is manual.

## 2026-10-23 — Gate 6: service location, Cómo llegar, Llegué (claude/smartmatch-frontend-v23)

- Resident record: «Ubicación del servicio» (ServiceLocationSection) replaces the Phase 12.1 card:
  addresses, ZIP, access notes, Leaflet + OpenStreetMap marker (no geocoding; leaflet 1.9.4 pinned),
  verify, primary, archive, history + caregiver access log, family permission, correction requests,
  explicit «Actualizar turnos» when the primary address changes.
- Turnos forms: «Dirección del servicio» (primary preselected; SmartMatch requires a choice).
- Caregiver: «Cómo llegar» from the shift's confirmed location (Apple Maps, Google Maps, Waze);
  «Llegué» with one-time consent modal, one getCurrentPosition reading, never blocks «Comenzar turno»;
  consent card in profile. Agency shift detail: address, real times, lateness, arrival review.
- Family profile: «Lugar del servicio» (permission-gated) + correction request and status.
- SmartMatch: cancel FILLED with reason; active shift sends the admin to Turnos.
- Tests 142/142; E2E 390x844: Gate 6 16/16, Turnos 13/13, Gate 5 21/21, Gate 4 22/22.

## 2026-10-23 — SmartMatch Gate 5: Crear turno con esta cuidadora (claude/smartmatch-frontend-v23)

- After approval: "Solicitud aprobada" prompt with «Crear turno con esta cuidadora» / «Más tarde».
- Filled cards: «Cubierta — pendiente de asignación» + button, or «Turno creado · …» + «Ver turno».
- /agency/shifts?create=1&smartmatch=<id>: the Turnos create form in SmartMatch mode (caregiver and
  schedule fixed, person receiving care from the agency, private instructions, one server call).
- ShiftPrivateInstructions card: agency shift detail (editable) and caregiver shift detail (read).
- Tests 134/134; browser E2E 390x844: Turnos 13/13, Gate 5 21/21, Gate 4 22/22.

## 2026-10-23 — SmartMatch Gate 5: notifications, dashboard panel, mobile fixes (claude/smartmatch-frontend-v23)

- Bell: numeric badge (9+), "Marcar todas", SmartMatch notifications deep-link to the exact
  application (/agency/smartmatch?application=, /caregiver/smartmatch?tab=mine&application=).
- Agency overview: SmartMatch panel (admins only): Pendientes / Publicadas / Cubiertas + Revisar.
- Mobile: ScrollToTop on route change; Modal fits 100dvh with scrolling body and safe-area footer;
  es-PR explicit date parts; short privacy lines; role Select + "Otro" mirroring server validation.
- tests/smartmatch-gate5.test.mjs (6). Browser E2E 390x844: Gate 5 21/21, Gate 4 22/22.

## 2026-10-22 — SmartMatch Gate 4: UI in frontend-v23 (claude/smartmatch-frontend-v23)

- SmartMatch was only in the legacy `frontend/` (not deployed). Integrated into `frontend-v23/`
  with the existing UI kit and layouts: /caregiver/smartmatch (bottom tab "Ofertas") and
  /agency/smartmatch (Operación group; hidden for supervisors, like billing).
- Caregiver: list, 78-municipality filter, apply with explicit consent (smartmatch-consent-v1),
  Mis solicitudes with full history, withdraw, re-apply. No travel-time estimates shown.
- Agency: create draft, publish by any admin, review queue, live eligibility checks, approve
  (disabled unless verifiable, then confirmed) / reject (confirmed), decision history, Cubiertas.
- Tab label is "Ofertas": at 360px "Mensajes" already fills its 72px tab, longer labels touched.
- Tests: tests/smartmatch-gate4.test.mjs (static); real-browser E2E at 390x844 against the local
  backend as app_runtime with two synthetic agencies: 22/22.
- Requires backend PR ETNARA-Care/ETNARA-Backend#198 (endpoints).
## 2026-10-22 — Phase 12.4 modo sin señal (ux/12.4-modo-sin-senal)

- offline/secureStore.ts: IndexedDB + AES-GCM with a non-extractable key; each
  value expires (max 7 days); logout clears everything including the key.
- auth/token.ts: decision change approved by Rafa — a caregiver-only session
  (backend keepSignedIn) is kept encrypted on the device up to 7 days and
  restored on open; all other sessions stay tab-only (sessionStorage).
  AuthProvider opens with the cached identity when there is no signal and
  re-checks with the server when it returns.
- Care event queue now also holds check-in/check-out, in order, each with its
  own clientEventId and real time; saved encrypted per user for kept
  sessions (memory only otherwise). A queued visit shows as started/finished.
  Finishing with pending records is allowed only when the queue is saved.
- api/client.ts: caregiver shift reads remembered in memory only (never on
  disk) so screens keep working when signal drops; 20 s request timeout
  counts as no signal. Upcoming shift details prefetched while online.
- "Sin señal" notice; lists show "Sin conexión" and reload when signal
  returns. Agency timesheets show "Registrada sin conexión".
- Known limit: if the app is closed with no signal, reopening shows no shift
  list (only pending records persist). Decision pending with Rafa.
- Validation: typecheck, 118 tests, build; lint unchanged (76). Real-browser
  E2E against the local backend: 17/17.

## 2026-10-22 — Phase 12.3 supervisor from caregiver + existing accounts (ux/12.3-supervisora-cuenta-existente)

- roles.ts allowedExperiences: staff who also work shifts open both /agency
  (default) and /caregiver. RoleGuard allows any allowed portal. Agency sidebar
  "Mi día como cuidador/a"; caregiver portal "Ir a la agencia".
- StaffRoleCard on the caregiver profile (administrators only): "Hacer
  supervisor/a" / "Quitar supervisor/a" via POST /team/roles.
- TeamPanel: "También cuidador/a" badge and "Quitar …" per role (not self);
  clearer ALREADY_A_MEMBER message.
- Invitation page: existing account signs in on the page and accepts via
  POST /platform/admin-invitations/accept; identity mismatch explained.
- Organization picker: readable heading, Spanish type and role labels.
- Validation: typecheck, 112 tests, build; lint unchanged (76). Full flow
  checked against a local backend.

## 2026-10-22 — Messages and care quality (ux/agency-messages-quality)

- RealMessagingPanel names each conversation by its resident (agency and
  caregiver via listCareRecipients; family via its relatives), sorts by the
  latest message and shows its time. Mobile rows keep the name readable.
- Agency: "Nuevo mensaje" picks a resident and opens or creates its
  conversation through POST /care-recipients/:id/conversation (backend checks
  access). New api/messaging openRecipientConversation.
- Calidad del cuidado runs its review when the page opens (deterministic, no
  AI) instead of showing an empty page.
- Validation: typecheck, 109 tests, build; lint unchanged (76). Checked against
  a local backend: new conversation about José Méndez, message sent, list order.

## 2026-10-22 — Phase 12.2 agency team (ux/12.2-equipo-agencia)

- api/team.ts + features/agency/TeamPanel.tsx: Configuración → "Equipo" for
  ORGANIZATION_ADMIN only — list administrators/supervisors, invite by email
  with role (Supervisor | Administrador), cancel pending invitations, copy the
  activation link when the email cannot be sent.
- Activation page (/invite/organization-admin) names the invited role.
- Supervisors: "Horas y facturación" removed from navigation and the page shows
  an administrator-only notice (backend 085 also returns 403 and RLS denies).
- Validation: typecheck, 105 tests, build; lint unchanged (76). Full flow
  checked against a local backend: invite → activate → sign in as supervisor.
- Pairs with ETNARA-Backend gate/12.2-team-invitations-admin-authority.

## 2026-10-22 — Agency plain language and missing rates (fix/agency-plain-language-and-rates)

- Removed internal jargon from agency screens ("B2B", "endpoint", "briefing",
  "Family conserva endpoints"); buttons now say "Generar resumen".
- Real plurals instead of "(s)"/"(es)" via overviewModel `plural`.
- Dates without seconds (dateStyle medium + timeStyle short).
- Horas y facturación: warning "Falta(n) la(s) tarifa(s) de …" with "Poner
  tarifa", plus "Falta tarifa" on each row without rates.
- Validation: typecheck, 101 tests, build; lint unchanged (76 pre-existing).
- Pairs with ETNARA-Backend fix/agency-plain-language.

## 2026-10-22 — Agency coverage and compliance truth (fix/agency-coverage-compliance-truth)

- New `features/agency/shiftCoverage.ts`: one coverage rule for the agency
  portal, matching the backend operations center — covered only when the
  caregiver ACCEPTED; pending = "Esperando respuesta"; accepted + 15 min past
  start without check-in = "Sin llegada".
- useAgencySupervision exposes `assignmentResponse`. Briefing ("Turnos
  confirmados hoy"), ShiftBoard, Shifts list and Residents list use the rule.
  Removed the double "Sin asignar" + "Esperando respuesta" badges.
- Compliance: with zero active establishments the establishment panel no
  longer counts 5 "faltantes" against a nonexistent establishment; the
  residents card explains establishment requirements; readiness ring says
  "Sin establecimientos".
- Validation: typecheck, 97 tests, build; lint unchanged (76 pre-existing).
  Checked against a local backend with seeded demo data.
- Pairs with ETNARA-Backend fix/coverage-truth-and-alert-time.

## 2026-10-21 — Phase 12.1 "Cómo llegar" (ux/12.1-como-llegar)

- Added `api/recipientLocation.ts` (shared client; 404 = no access → null).
- Added `features/caregiver/directions.ts` (address text, Google Maps and Waze
  links preferring coordinates, coordinate parsing) and `DirectionsCard.tsx`.
- Caregiver shift detail loads the location without blocking the shift and
  shows the card until the visit is completed or cancelled.
- Agency resident profile has a "Dirección y acceso" card and editor.
- Family pages do not call the location endpoint (asserted in tests).
- Validation: typecheck, 82 tests, build; lint unchanged (75 pre-existing
  warnings, none new). Screenshots checked with a mocked API.
- Exact next step: publish only after Railway returns, backend #185 is merged
  and migration 084 is applied.
## 2026-10-21 — Caregiver offline-safe care records (ux/cuidador-sin-senal)

- `features/caregiver/careEventQueue.ts` (contract + helpers) and
  `CareEventQueueProvider.tsx` (provider + banner). The queue lives in memory only.
- Saving a care record sends `clientEventId` + `occurredAt`. Connectivity failures
  queue the record; other API errors surface immediately as before.
- Shift detail lists pending records in the activity, blocks "Finalizar turno"
  while any are pending and shows server-rejected records with a "Quitar" action.
- Simulated offline → online with intercepted requests: one queued record, banner,
  finish blocked, delivered on retry with the same clientEventId and occurredAt.
- Typecheck, lint (no new warnings), 82 tests and build pass.
- Exact next step: publish after backend PR #181 and migrations 080/081 on Railway.

## 2026-10-21 — Family relatives and daily summary (ux/familia-familiares-resumen)

- Added `features/family/familyRecipient.ts` (selection helpers + context) and
  `FamilyRecipientContext.tsx` (provider + switcher). FamilyLayout wraps the
  portal; the switcher only renders when the account has 2+ relatives.
- Today, Activity, History and Profile resolve the relative with
  `pickRecipient(recipients, activeOrganization?.id, selectedKey)` and reload on change.
- `features/family/dailySummary.ts` builds "Resumen de hoy" from the curated
  family timeline only (MEAL, HYDRATION, MOBILITY/ACTIVITY, latest MOOD).
- Fixed the unreadable status pill on the navy hero and the "last update" line.
- Reviewed at 390 px with intercepted fixtures (two relatives). Typecheck, lint
  (existing warnings only), 77 tests and build pass.

## 2026-10-21 — UX priorities for Caregiver and Family (ux/cuidador-familia-prioridades)

- Caregiver header now mounts the existing real NotificationBell; its
  caregiver routing (assignments and open-shift offers) already existed.
- Caregiver "Mi día" shows a card with pending open-shift offers from the real
  `/me/coverage-offers` contract; a failure there never hides the worker's own shifts.
- Caregiver shift detail renders one state-driven primary action: accept or
  reject, "Comenzar turno", then the care grid and incident report while active,
  then the care plan and "Finalizar turno". No contract or permission change.
- Family Today no longer shows an amber warning or "Aún sin cuidador asignado"
  when there is no shift; it shows a calm state with a link to agency messages.
- Reviewed at 390 px with intercepted API fixtures. Typecheck, lint (existing
  warnings only), 74 tests and production build pass.
- Exact next step: Rafa reviews the PR; recipient address needs a backend gate (FUX-002).

Project: ETNARA Care
Branch: design/claude-admin-full-integration

## 2026-10-05 — Admin Portal visual system (design/claude-admin-full-integration)

- Applied the approved Claude Admin Portal design to the whole Agency
 experience, not only the Overview: new app shell (navy sidebar with
 Operación / Cuidado / Administración groups, topbar with active
 organization, organization switch link, notifications and account menu),
 mobile bottom navigation (Inicio, Compliance, Turnos, Residentes, Más) and
 a “Más” sheet with every Agency section.
- Visual tokens live in `src/styles/admin-theme.css`, scoped to
 `[data-portal="admin"]` (set by AgencyLayout). Family and Caregiver keep the
 base tokens; shared primitives only gained inert `data-ui` attributes.
- Overview is an action-oriented command center built only on existing
 contracts: Operations Center alerts (“Hoy hay X asuntos urgentes y Y por
 planificar”), resident record readiness, today’s shift timeline, workforce
 alerts, expiring documents, incidents, care activity and quick actions.
 No mock data and no new endpoints.
- Resident document readiness moved unchanged into
 `features/agency/useResidentCompliance.ts`, shared by Compliance and Overview.
- Platform access stays limited to `isPlatformAdmin`; no backend, auth, role or
 tenant-isolation change.
- Fixed Tailwind v4 named-size conflicts with ETNARA spacing tokens
 (`max-w-lg` resolved to 2rem) by using explicit widths.
- Reviewed Overview, Compliance, Personal, Residentes, Turnos and Incidentes at
 390 px and 1440 px with intercepted API fixtures: no horizontal overflow.
- Exact next step: apply the patch on a branch, open the PR, verify the GitHub
 Pages preview against Railway with a real organization admin account.
Branch: phase-10/10.0-multi-agency-compliance
## 2026-09-27 — Phase 10.0 multi-agency establishments

- Replaced the empty organization-settings placeholder with a real
  manager-facing establishment workspace backed by the existing API tenant.
- The screen names the active organization and explains that residents,
  personnel, shifts and documents remain exclusive to it.
- Users with multiple memberships can return to the existing organization
  selector; no combined or cross-agency view was introduced.
- Managers can add, edit, archive and reactivate establishments with loading,
  empty, error and mutation feedback states and no mock fallback.
- Exact next step: complete validation, publish after the backend PR, then
  verify the deployed GitHub Pages interface against Railway.

## 2026-09-26 — Phase 9.4 B2B Agent Center

- Added one “Centro de agentes” destination for the four existing Agency
  briefings: Operations, Compliance, Coverage and Care Quality.
- A combined manager-requested analysis uses each existing protected contract
  and preserves successful cards when another agent fails.
- The product map makes Compliance, Workforce, Care and Family explicit while
  keeping Family outside organization-wide agent requests.
- The center performs no operational mutation and keeps advisory mode and
  human control visible.
- Added dedicated regressions for the Agent Center and the existing Phase 7.9
  pay-period surface.
- Published and merged in frontend PR #63 after typecheck, all 68 tests,
  production build and CI passed.

## 2026-09-26 — Phase 9.3 assisted Care Quality Agent

- Added a dedicated “Calidad” destination for authorized Agency users.
- Administration explicitly requests a briefing and receives real counts plus
  up to five ranked documentation or follow-up gaps with authoritative links.
- Advisory mode and human control remain visible; the UI never implies that a
  note, verification, observation or incident changed.
- There is no mock fallback and Family has no quality route or API request.
- Published and merged in frontend PR #62 after typecheck, all 65 tests,
  production build and CI passed; GitHub Pages serves the quality workspace.

## 2026-09-26 — Phase 9.2 assisted Coverage Agent

- Added an “Agente de Cobertura” briefing inside the real Agency shifts page.
- Administration explicitly requests analysis and receives up to five ranked
  uncovered shifts with urgency, eligible-option counts and authoritative links.
- Advisory mode and human control remain visible; the UI never implies that an
  offer, campaign or assignment changed.
- There is no mock fallback and Family has no agent route or API request.
- Published and merged in frontend PR #61 after typecheck, 62/62 tests, build
  and CI passed; GitHub Pages serves the Coverage Agent bundle.

## 2026-09-26 — Phase 9.1 assisted Compliance Agent

- Added an “Agente de Cumplimiento” briefing inside the real Agency compliance
  center.
- Administration explicitly requests analysis and receives up to five ranked
  caregivers with reasons, recommendations and existing workflow actions.
- Advisory mode and human control remain visible; the UI never implies that a
  credential, eligibility value, membership or policy changed.
- There is no mock fallback and Family has no agent route or API request.
- Published and merged in frontend PR #60 after typecheck, 59/59 tests, build
  and CI passed; GitHub Pages serves the Compliance Agent bundle.

## 2026-09-26 — Phase 9.0 assisted Operations Agent

- Added an “Agente de Operaciones” surface inside the real Agency operational
  center.
- Administration explicitly requests a briefing and receives up to five
  ranked priorities with reasons, recommendations and authoritative actions.
- The interface identifies advisory mode and human control; it never presents
  a recommendation as an executed decision.
- There is no mock fallback and Family has no agent route or API request.
- Published and merged in frontend PR #59 after typecheck, 56/56 tests, build
  and CI passed; GitHub Pages serves the Operations Agent bundle.

## 2026-09-26 — Phase 8.0 agency operations and automation

- Added “Centro operacional” to Agency with a real manager-authorized API and
  automatic one-minute refresh.
- The page prioritizes uncovered shifts, missed check-ins, expiring
  credentials, unresolved incidents and hours requiring review.
- Alerts open existing workflows and can be escalated once to active
  Supervisors; no operational decision is performed automatically.
- Family has no route or API dependency for organization-wide alerts.
- Published and merged in frontend PR #58 after typecheck, 53/53 tests, build
  and CI passed; GitHub Pages serves the operational center bundle.

## 2026-09-22 — Phase 7.7 planning runtime hotfix

- Replaced the ambiguous `max-w-xs` planning-selector constraint with a full
  mobile width and an explicit 320 px desktop maximum.
- The custom ETNARA spacing token named `xs` had caused Tailwind to compile
  `max-w-xs` as 0.75 rem instead of the expected container width.
- Added a regression that prevents the narrow class from returning.
- Frontend PR #51 was merged after typecheck, production build, 50/50 tests,
  lint and diff-safety checks passed.
- GitHub Pages deployment succeeded; the public CSS contains the explicit
  320 px maximum and the public bundle contains the Planning screen.
- Exact next step: validate the selector and authenticated forecast on mobile.

## 2026-09-21 — Phase 7.7 predictive workforce planning

- Added a new Administration destination, “Planificación”, backed only by the
  real manager-authorized workforce forecast API.
- Administration can analyze 7, 14 or 30 days and see daily risk, required and
  known available hours, role-specific gaps and uncovered shifts.
- ETNARA explains uncertainty when eligible caregivers have not configured
  availability and surfaces credentials that expire inside the horizon.
- Recommended actions link to existing human workflows; the page never assigns
  a caregiver or starts a coverage campaign automatically.
- New shifts persist the selected caregiver role as forecast demand.
- Typecheck, production build and 49/49 tests pass; lint retains only existing
  repository warnings.
- Exact next step: review the final diff and publish with the backend only after
  explicit authorization.

## 2026-09-21 — Persistent platform navigation hotfix

- Confirmed that the root redirect correctly opens `/platform` for a platform
  administrator, but Agency had no return link after selecting “Agencia”.
- Added “Plataforma” to the Agency sidebar and mobile drawer only when the
  authenticated `/me` result grants independent platform authority.
- Ordinary organization administrators, supervisors and caregivers never see
  the link, and `/platform` remains protected by `PlatformGuard`.
- Frontend validation passed: typecheck, production build, 45/45 tests and
  lint; lint retains only existing warnings. `git diff --check` also passed.
- Published and merged in frontend PR #49; pull-request CI, post-merge CI and
  GitHub Pages deployment passed.

## 2026-09-21 — Phase 7.6.2 compliance self-service

- The existing Cumplimiento page is now an operational center: it shows exact
  worker causes, policies by caregiver role, access/invitation guidance and an
  auditable administrative history.
- Admin/Supervisor can select credential types, decide whether each is
  mandatory and require an additional agency review; saving uses only the real
  backend configuration endpoint.
- Platform defaults are clearly distinguished from organization policies and
  can be adopted as the starting point for a role-specific policy.
- The worker detail action leads to the existing credential and secure-access
  controls rather than duplicating invitation behavior.
- Frontend PR #46 was merged after typecheck, production build, 45/45 tests,
  lint and every CI check passed; lint retained only existing warnings.
- Credential-document upload remains intentionally deferred to the final
  technical close and does not block this phase.
- GitHub Pages deployed successfully and the live bundle contains the new
  requirements, audit and access surfaces.
- Exact next step: configure and verify one role policy on mobile.

## 2026-09-20 — Caregiver identity hotfix

- Removed the fixed “María Rivera” name and “Cuidadora certificada” label from
  the caregiver header and profile.
- The avatar, name and role now come from the authenticated worker profile for
  the active organization; email is only a safe fallback when no display name
  has been registered.
- Credentials remain account-specific and continue using the existing real
  credential endpoint.
- Frontend PR #44 was merged after typecheck/build, 43/43 tests, lint and diff
  safety passed; lint retained only the repository's existing warnings.
- GitHub Pages serves the new worker-profile contract and no longer contains
  the fixed “Cuidadora certificada” profile label.
- Exact next step: validate Carlos and Rafael after signing out and back in.

## 2026-09-20 — Phase 7.6.1 platform credential verification

- Added an exclusive platform-administration experience backed by the real
  server-side `platform_admins` authority rather than an organization role.
- The queue shows current credential files, organization context and the latest
  current-version decision, with signed private document viewing.
- Platform administrators can verify or reject; rejection requires a reason
  and work eligibility is recalculated by the backend automatically.
- Agency compliance surfaces now distinguish a pending verification from a
  rejected one; there is no manual “mark apt” control.
- Frontend PR #42 was merged after typecheck/build, 42/42 tests, lint and diff
  safety passed; lint retained only the repository's existing warnings.
- GitHub Pages deployment succeeded after Railway served the protected backend
  route; the public bundle contains the platform queue and review interface.
- Exact next step: validate one approval and one rejection on mobile using the
  demo platform administrator.

## 2026-09-20 — Phase 7.5 staged coverage escalation

- Administration now sees the active wave, interested and pending responses,
  queued candidates and the next automatic wave time on the existing shift card.
- An interested response visibly stops escalation while preserving the existing
  human-only final assignment button.
- Exhausted campaigns explain that all eligible staff were consulted and allow
  Administration to retry without deleting prior history.
- Caregivers see the response deadline while resident identity and clinical
  information remain hidden before final assignment.
- The Administration view refreshes coverage state every 30 seconds without a
  mock fallback or visual redesign.
- Frontend PR #40 was merged after typecheck, 39/39 tests, production build,
  lint and diff safety passed.
- GitHub Pages deployment succeeded after backend PR #37 was healthy; the live
  public bundle contains the Phase 7.5 wave progress and response deadline UI.
- Exact next step: validate one timed second-wave progression with real roles.

## 2026-09-20 — Phase 7.4 collaborative open-shift offers

- Administration can send an uncovered shift to the top three real coverage
  recommendations and monitor pending and interested responses.
- Interested caregiver names appear beside the shift so the administrator can
  make the final assignment through the existing confirmed workflow.
- Caregivers see only date, time and requested role before assignment and must
  confirm whether they are available; no resident or clinical data is exposed.
- New offer and response notifications open the correct role-specific shift view.
- Typecheck, 36/36 boundary tests, production build and lint pass; lint retains
  only the existing project warnings.
- Published and merged in frontend PR #38 after backend PR #34 was live.
  Pull-request CI, post-merge CI and GitHub Pages deployment passed; the public
  bundle contains the Phase 7.4 offer and response workflow.
- Exact next step: validate the complete responsive flow with real Admin and
  caregiver roles on mobile.

## 2026-09-20 — Phase 7.3 worker-declared availability

- The caregiver profile now manages real weekly availability and future
  vacation, appointment or other unavailable periods.
- The interface loads and saves only through the authenticated organization API
  and clearly distinguishes pending from configured availability.
- Administration coverage recommendations consume the backend's declared-
  availability reasons while retaining explicit human assignment confirmation.
- Typecheck, 33/33 boundary tests, production build and lint pass; lint retains
  only the existing project warnings.
- Published and merged in frontend PR #36 after backend PR #31 was live.
  Pull-request CI, post-merge CI and GitHub Pages deployment passed; the public
  portal returned HTTP 200 with the availability interface in its live bundle.
- Exact next step: validate saving availability and coverage blocking on mobile.

## 2026-09-19 — Phase 7.2 assisted coverage intelligence

- Administration can request real coverage recommendations while creating or
  assigning a shift.
- The ranked options explain eligibility, schedule conflicts, continuity with
  the resident and scheduled load over the next seven days.
- Conflicted or ineligible options are disabled; ETNARA recommends but the
  administrator must explicitly confirm the assignment.
- Typecheck, 31/31 boundary tests, production build and lint pass; lint retains
  only the existing project warnings.
- Published and merged in frontend PR #35 after backend PR #30 was live.
  Pull-request CI, post-merge CI and GitHub Pages deployment passed; the public
  portal returned HTTP 200.
- Exact next step: validate one recommended and one blocked candidate on mobile.

## 2026-09-19 — Actionable Administration Overview

- The Administration Overview now includes direct actions for creating a
  shift and opening residents, caregivers and incidents.
- All four summary metrics are interactive; shift and activity rows now open
  their corresponding real-data detail screens.
- The empty-day state can start the existing create-and-assign shift workflow.
- The shift page accepts `?create=1` and opens that existing workflow without
  adding a duplicate form or mock state.
- Typecheck, 29/29 boundary tests, production build and lint pass; lint retains
  only the existing project warnings.
- Published and merged in frontend PR #34. Pull-request CI, post-merge CI and
  the GitHub Pages deployment passed; the public portal returned HTTP 200.
- Exact next step: validate the new actions while signed in as Administration
  on mobile, then continue with the next Phase 7 increment.

## 2026-09-19 — Phase 7.1 individual care plans

- Administration can create or update the active plan from the real resident
  profile; each save is a new backend version.
- The plan captures support level, goals, instructions, precautions and
  structured tasks with category, frequency, suggested time and priority.
- Assigned caregivers see the active plan inside the real shift detail.
- Family has no care-plan route in this delivery and no mock fallback was
  introduced.
- Typecheck, 27/27 boundary tests and production build pass; lint retains only
  the existing warnings.
- Phase 7.1 was published and merged in frontend PR #33 after the coordinated
  backend PR #29; post-merge CI and deployment checks passed.

## 2026-09-15 — Phase 6 end-to-end operational synchronization

- Family Today now shows only a shift scheduled for the current local day;
  it no longer labels a future shift as today's care.
- Administration resolves the active caregiver from accepted, then pending,
  assignments and never treats a rejected historical response as coverage.
- Administration supervision, shift detail and Family Today refresh every 30
  seconds and when the browser regains focus, while preserving manual retry.
- Shift-started and shift-completed notifications navigate Admin to the shift
  and Family to its safe Today view.
- Existing real APIs for activities, incidents, messages and notifications
  remain in place; no mock fallback or UI redesign was added.
- Phase 5.9 private-document transport remains deferred and isolated.
- Typecheck, 24/24 boundary tests and production build pass. Lint reports only
  the existing project warnings.
- Exact next step: publish after the backend PR, wait for Railway and Pages,
  then validate one complete Admin → María → Family shift.

## 2026-09-15 — Phase 5.10 work eligibility enforcement

- Worker profiles now show employment membership and work eligibility as two
  independent states.
- Administration sees the exact unmet mandatory requirements on the profile
  and in Compliance, including revoked credentials.
- Shift creation and assignment load fresh backend compliance, mark eligible
  workers as apt and disable workers who are not eligible with a bounded reason.
- Reactivation copy no longer implies that an active worker can immediately
  work; mandatory requirements must still pass.
- Phase 5.9 document transport remains deferred and isolated from this phase.
- Typecheck, 23/23 boundary tests, production build and lint pass; lint retains
  only the pre-existing warnings.
- Exact next step: publish after explicit authorization, deploy backend first,
  then validate one blocked and one allowed assignment.

## 2026-09-13 — Secure credential upload hotfix

- Replaced the browser-to-bucket PUT with an authenticated binary POST through
  the existing API client and backend.
- The UI, accepted document types, 10 MB limit, completion step, document
  versioning and review workflow remain unchanged.
- No mock fallback or direct bucket credential is introduced in the browser.
- Typecheck, 22/22 boundary tests and production build pass; lint reports only
  the pre-existing warnings.
- Exact next step: publish after the backend PR, merge, wait for Pages, and
  validate one credential document upload from Safari.

## Last Known Frontend Checkpoint

Backend connectivity is working.

Known product issue:
- Administration Workers has been migrated to real organization data locally.
- The active Agency resident profile is backed by real organization data.
- Caregiver / Family / Administration synchronization still requires frontend validation.
- Messaging backend fixes may exist or be pending deployment depending on backend state.
- Family-safe endpoints for observations/incidents/shifts exist and must be used rather than raw endpoints.

## Mandatory Next Step

Before implementing frontend changes:

1. Inspect git status
2. Inspect git diff
3. Locate AgencyResidentProfilePage.tsx
4. Identify mock/demo/local state dependencies
5. Confirm available backend endpoints before changing UI
6. Do not redesign the page

## Current Product Priority

1. Administration real data
2. Messaging across Worker / Family / Admin
3. Timeline / care events
4. Shifts / check-in / check-out
5. Notifications
6. Family-safe observations / incidents
7. Remove remaining mocks from real product flows

## Deployment

Frontend deploys through GitHub Pages.

Verify GitHub Actions deployment before assuming new code is live.

## Session Handoff

### 2026-09-12 — Phase 5.5 real Administration compliance

- Replaced the empty Administration Compliance placeholder with real,
  organization-scoped workforce, credential and eligibility data.
- Summary metrics distinguish active personnel, fully compliant workers and
  workers requiring attention without double-counting credential alerts.
- Caregiver rows remain compact and expand on demand to show requirement
  failures, organization-review needs and credential expiration/revocation
  alerts; full worker profiles remain one action away.
- No mock fallback or Family-facing contract is involved; the existing
  manager-authorized `/workers/:membershipId/compliance` contract remains
  authoritative.
- Exact next step: finish validation, review the diff and publish only with
  explicit authorization.

### 2026-09-12 — Phase 5.4 Admin workflows and actionable notifications

- Notification items now open the exact authorized shift, incident,
  conversation, care activity, or resident destination and mark themselves
  read without losing navigation context.
- Admin shift detail shows caregiver responses, response time, rejection
  reason (or `Sin motivo indicado`) and a confirmed safe cancellation action.
- Worker cards are compact and open a dedicated real-data profile with work
  information and credential status.
- The Agency mobile drawer is narrower, uses stronger contrast and safe-area
  spacing, labels Overview as Resumen, and derives organization/user avatars
  from authenticated data instead of conflicting hard-coded initials.
- Typecheck, 16/16 boundary tests, lint (pre-existing warnings only), and the
  production build pass.
- Exact next step: publish only after backend migration 044 is merged and live,
  then wait for Pages and validate notification click-through and cancellation.

### 2026-09-11 — Phase 5.3 operational shift cleanup

- Administration now excludes completed, cancelled, and other expired shifts
  from the active assignment list while preserving in-progress shifts.
- Historical rows remain in the backend for audit; no records are deleted.
- Assignment lookups now run only for the operational rows shown on screen.
- The empty state now accurately says there are no active shifts.
- Local typecheck, 14/14 tests, lint (pre-existing warnings only), and the
  production build pass.
- Exact next step: publish and merge after backend migration 043 passes CI,
  wait for Pages, then verify the old September 8/10 cards are absent.

### 2026-09-10 — Align GitHub Pages with the active Railway backend

- The public V23 bundle was proven to call the obsolete `d460` Railway
  endpoint while the maintained backend and its logs run on `2a3a`.
- CI and Pages now build against the same active `2a3a` endpoint.
- Added a regression test that prevents either workflow from returning to the
  obsolete endpoint.
- No UI, API contract, role permission, or backend code changed.
- Typecheck, lint, 13/13 tests and the production build pass locally.
- Exact next step: publish, wait for Pages, sign in again, and validate one new
  Admin → María assignment response against `2a3a`.

### 2026-09-09 — Phase 5.2 caregiver assignment response

- Caregiver shifts expose the real pending/accepted assignment state.
- María can accept or reject from the shift detail; rejection supports an
  optional reason.
- Start and care controls remain disabled until acceptance.
- Administration distinguishes “Esperando respuesta” from “Aceptado” and a
  rejected shift becomes assignable again.
- Frontend typecheck, lint (warnings only), 12/12 boundary tests and production
  build pass locally.
- Exact next step: publish the coordinated frontend PR after the backend PR and
  wait for CI before requesting merge authorization.

### 2026-09-09 — Phase 5 start: truthful Family status

- Removed the hard-coded Family greeting name and the unsupported claim that
  the recipient “está bien hoy”.
- Family Today now identifies the real authorized recipient without asserting
  a wellbeing status.
- A wellbeing/care update appears only from the real family-safe timeline; when
  none exists, the screen says there are no updates today.
- No backend change is required. Exact next step: validate and publish this
  isolated Phase 5 correction.

### 2026-09-09 — Administration Workers real-data migration

- Removed the final operational `DemoStore` import from Administration.
- The caregiver list now loads organization memberships and each real worker
  profile, including credential type, status and expiration.
- Replaced unsupported mock availability with the actual membership state.
- Added visible expired and 30-day expiration warnings, plus loading, empty,
  error and retry states.
- Existing backend contracts cover the scope; no backend change is required.
- Exact next step: validate, commit, publish and integrate the frontend PR.

### 2026-09-09 — Family History real-data migration

- Removed the fixed Carmen demo identity and all `DemoStore` reads from Family
  History.
- The screen now resolves the authenticated Family recipient, loads completed
  family-safe shifts and uses the curated timeline for each shift detail.
- Existing V23 list/detail layout is preserved with loading, empty and visible
  API error states.
- No backend change is required. Exact next step: validate, commit and create a
  draft frontend PR; do not merge without explicit authorization.

### 2026-09-09 — Incident details and real resident profile

- Family and Agency incident notifications now open role-appropriate detail
  routes instead of only changing read state.
- Family detail uses only the curated `family-incidents` contract and never
  receives internal actions, assignment or resolution fields.
- Agency incident cards open the full operational detail, including reporter,
  immediate actions, status, resolution when present and follow-up timeline.
- Agency incident detail links directly to the associated resident.
- Agency resident rows open a real profile with demographics, care information,
  shift/caregiver, open incidents and recent care events.
- No backend change was required; existing protected contracts cover the scope.
- Production remains unchanged. Exact next step: finish validation, commit and
  create a draft frontend PR without merging.

### 2026-09-08 — Real incidents and notifications correction

- Branch: `fix/v23-real-incidents-notifications` from deployed frontend commit
  `38be84a807e72ec8bbf2fbf730c7c85d4eff62de`.
- Administration Incidents now lists organization-scoped backend incidents and
  resolves recipient names from the real recipient endpoint.
- Notification bells in Family, Caregiver and Agency now load the authenticated
  user's `/me/notifications` inbox, refresh when opened/focused and poll every
  30 seconds.
- Family Notifications now renders real items and supports one/all read actions.
- Removed the fake fixed Admin incident badge and the caregiver success message
  that claimed delivery before another portal had loaded it.
- Backend required no code change: incident creation and recipient notification
  insertion already occur in the same transaction.
- Validation passed: typecheck, 5/5 boundary tests, lint (warnings only),
  production build; backend regression 15/15 passed.
- Production remains unchanged. Exact next step: review diff, commit and create
  a frontend PR; do not merge without explicit authorization.

### 2026-09-08 — Validation findings: shifts, incidents and credentials

- Family Today now uses the curated family shift and timeline contracts; the
  assigned caregiver and check-in/out state no longer come from DemoStore.
- Caregiver shift detail includes a real incident form backed by the existing
  incident endpoint.
- Caregiver Profile loads the authenticated worker's credential summaries and
  highlights pending, expiring and expired items.
- Family Profile and Today show only the assigned caregiver's verified,
  family-safe credential summaries; no documents or internal review fields.
- Requires the coordinated backend branch `feature/shift-incidents-credentials`.
- Frontend typecheck, lint, 4/4 boundary tests and production build pass.
- Production remains unchanged. Exact next step: commit, then
  request authorization to publish coordinated backend/frontend PRs.

### 2026-09-08 — Phase 4.5 first consolidation cut

- Restore point created at `restore/phase4-stable-2026-09-08` from main commit
  `73bc3697391b6cba94cc718995d4cd7ca32417e3`.
- Extracted the exact deployed V23 artifact into tracked source at
  `frontend-v23/`; visual source is unchanged.
- CI and Pages deployment now validate/build that same directory.
- Removed `continue-on-error`; typecheck, lint, boundary tests, and build are
  blocking in both PR validation and deployment.
- Added `docs/FRONTEND_DATA_AUDIT.md` with real/simulated/mixed classification.
- Backend `main` was inspected at `46002664806854defe2576e3633de317fcddfcbb`;
  no backend changes were made.
- Frontend validation passed: typecheck, lint (warnings only), 3/3 boundary
  tests, and production build.
- Backend read-only regression passed: TypeScript build and 11/11 tests.

### Exact next task after this cut

- Review this PR, then migrate Family Today and Family History from DemoStore
  to the family-safe recipient timeline/shift contracts without changing V23.

### 2026-09-07 — Emergency visual restoration

- GitHub Pages had switched from the prior V23 experience to the incomplete
  `frontend/` interface when PR #6 changed the deployment artifact.
- The deployment workflow is being restored to build `frontend-v23.zip`.
- The deployed V23 build now targets the active Railway backend (`d460`).
- The real-data `frontend/` implementation remains in the repository and is
  not deleted or reverted.
- Important: V23 still contains DemoStore-backed feature screens. Restore is
  for visual continuity only; those screens must not be represented as
  backend-persisted data.

### Exact next task after restoration

- Port the verified real API flows from `frontend/` into the V23 visual shell,
  beginning with messaging and the Family care summary, without mock fallback.

### 2026-09-07 — V23 real messaging integration

- Branch: `fix/v23-real-messaging`
- Replaced DemoStore messaging in Caregiver, Family, and Agency with the real
  Railway messaging endpoints.
- Preserved the V23 layouts, routes, navigation, and visual components.
- Messages are loaded from and written to the authenticated user's authorized
  backend conversation; no local/mock fallback remains in messaging.
- Local TypeScript and production build pass.
- Pending: PR review, merge, GitHub Pages deployment, and three-role live test.

### 2026-09-07 — V23 real shifts integration

- Branch: `fix/v23-real-shifts`
- Administration now loads real recipients, workers, shifts, and assignments.
- Administration can create a shift and assign an active worker through the
  existing scheduling and assignment endpoints.
- Caregiver now loads only the authenticated worker's real assignments through
  `GET /organizations/:organizationId/me/shifts`.
- Caregiver shift detail uses real visit verification for start/check-in and
  finish/check-out; no DemoStore fallback remains in these three shift screens.
- Mock care-event entry was removed from the real shift detail rather than
  pretending those records persist. Care events remain a separate task.
- Local TypeScript production build and lint pass (warnings only).
- Pending: backend demo eligibility seed PR, frontend PR, merges, deployment,
  and live Admin → María start/finish validation.

### Completed
- Frontend AGENTS.md created

### Files Changed
- AGENTS.md
- docs/AGENT_STATE.md

### Tests Run
- Phase 4.5 frontend: typecheck, lint, 3 boundary tests, production build
- Backend contract regression: build and 11 tests

### Failures / Risks
- Real/mock data boundaries still need audit

### Uncommitted Work
- To be determined

### Exact Next Step
- Review the coordinated backend eligibility and frontend V23 shifts PRs, merge
  backend first, verify Railway, then merge frontend and validate Admin → María.

## 19-dic-2026 · DUET-B-013 (documentos de residentes y establecimientos)
- La subida envía título, notas, nombre de archivo y fechas en la cabecera `X-Document-Metadata` (JSON en base64url), nunca en la URL (`frontend-v23/src/api/documentMetadata.ts`).
- Los selectores ofrecen solo PDF, JPEG y PNG. Un 415 `UNSUPPORTED_DOCUMENT_TYPE` se explica al usuario.
- Requiere el backend de la rama `claude/duet-b013-documentos`. El backend acepta la query durante la transición, así que el orden de despliegue es indiferente.
- Pruebas: `frontend-v23/tests/duet-b013-documents.test.mjs` (3).
