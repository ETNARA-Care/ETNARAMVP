# N2 · ¿Usa Care la organización? Frontend frente a backend (investigación en solo lectura)

Fecha: 14-dic-2026. Backend leído en el commit `84aeac1` (N1, migraciones 197 y 198), **sin modificarlo**. Observación R2 M6, que Rafa pidió cerrar el 14-dic a las 17:32.

## 1. Las dos reglas

| Dónde | Qué lee | Para qué |
|---|---|---|
| `app_network_cg_applications` (198) → `careAndNetwork` | `organizations.care_enabled` (JOIN directo) | La pantalla decide qué preguntar al aceptar: unirse (Care) o compartir contacto (solo Network) |
| `app_network_cg_respond` (198) → `v_care` | `app_org_has_product(org, 'CARE')` | El servidor decide qué exige: `joinOrganization` o nada; rechaza lo que no corresponde |
| `app_network_org_hire` (198) | `accept_mode` fijado al aceptar + `app_org_has_product(org,'CARE')` | Si era IN_ETNARA y la organización ya no tiene Care → `NETWORK_HIRE_MODE_CHANGED` |

`app_org_has_product` (197, §5) es literalmente:

```sql
SELECT CASE p_product WHEN 'CARE' THEN o.care_enabled WHEN 'NETWORK' THEN o.network_enabled END
FROM public.organizations o WHERE o.id = p_organization_id
```

**Las dos reglas leen la misma columna.** En un mismo instante no pueden dar resultados distintos. La única diferencia posible es la de `NULL` (organización inexistente), que no se da: `network_applications.organization_id` apunta a una organización existente y `care_enabled` es `NOT NULL DEFAULT true`.

## 2. Escenarios reales en que pantalla y servidor difieren

Todos son **por tiempo**: la pantalla muestra lo que el servidor dijo al cargar la lista y el servidor decide en el momento de aceptar. Solo ETNARA Central puede cambiar `care_enabled`. Lo hace con `app_platform_set_organization_products` (197 §6, con motivo y registro en `organization_product_events`); el disparador `organizations_products_guard` bloquea cualquier otro camino.

| # | Qué pasa | Qué responde el servidor | Antes de esta corrección | Ahora |
|---|---|---|---|---|
| E1 | Central **activa Care** en una organización solo Network mientras la cuidadora tiene abierta «Mis solicitudes» (selección viva) | `NETWORK_JOIN_REQUIRED`, comparta o no contacto: con Care, `cg_respond` comprueba primero la unión (198:944-945). `NETWORK_CONTACT_NOT_APPLICABLE` no puede salir desde esta interfaz, porque nunca envía unión y contacto a la vez; se trata igual por prudencia | Mensaje «marca que aceptas unirte», pero la casilla no aparecía: quedaba atascada | Se recarga la lista; el diálogo vuelve a montarse en modo Care, **todo desmarcado**, con el aviso de que cambiaron las condiciones |
| E2 | Central **apaga Care** (solo posible sin operaciones Care activas, `CARE_HAS_ACTIVE_OPERATIONS`) mientras el diálogo pide unirse | `NETWORK_JOIN_NOT_APPLICABLE` | Mensaje sin salida | Igual que E1, en modo solo Network (teléfono y correo desmarcados) |
| E3 | Aceptó **uniéndose** (IN_ETNARA) y después Central apaga Care | La organización no puede confirmar: `NETWORK_HIRE_MODE_CHANGED` (N3). Que la oferta venza **no** la cierra (`expire_offer_internal` solo cierra SUBMITTED, SHORTLISTED y SELECTED). Sigue ACCEPTED hasta que la oferta se cierra, la cuidadora retira o revoca, o la tarea la cierra 7 días después del fin del turno. La organización solo puede cerrar una oferta DRAFT, PUBLISHED, PAUSED o FILLED; una vez marcada EXPIRED, solo puede cerrarla Central (198:574-575). Si Central vuelve a activar Care, la contratación funciona de nuevo siempre que la oferta no esté bloqueada (`app_network_offer_block`: sin pausa, organización activa e identidad vigente) | La tarjeta usaba `careAndNetwork` (ya falso): decía «La organización debe confirmar» sin mencionar la unión, y «Retirar mi consentimiento» describía el efecto de solo Network, aunque el servidor iba a **retirar la solicitud** | La tarjeta y el diálogo usan el modo fijado por el servidor: `joinConsent` (ACCEPTED) |
| E4 | Aceptó **compartiendo contacto** (EXTERNAL) y después Central activa Care | La contratación sigue siendo EXTERNAL; revocar solo quita el contacto (`CONSENT_REVOKED`) | Textos de Care («te unirás», «retirarás tu aceptación») que no se cumplían | Textos de solo Network, según `joinConsent=false` |
| E5 | Contratada (HIRED) y Care cambia después | `hireMode` es el definitivo | Texto según `careAndNetwork` | Texto según `hireMode` |
| E6 | Central apaga **Network** | `offerPaused=true` y `offerActionable=false`; aceptar → bloqueado por `app_network_offer_block` | Ya correcto: sin botón «Aceptar» y con el aviso de pausa | Sin cambios |

Lo que **no** puede pasar: que el servidor una a alguien sin su casilla marcada, o comparta un contacto sin la suya. `cg_respond` exige `joinOrganization=true` con Care y rechaza el contacto; sin Care, rechaza la unión.

## 3. Corrección (solo frontend; el servidor es la fuente de verdad)

- `networkRules.ts`: `MODE_CHANGED_CODES`, `isModeChanged`, `MODE_CHANGED_MESSAGE` y `fixedMode(a)`. Este último devuelve `joinConsent` para ACCEPTED y `hireMode` para HIRED.
- `NetworkPages.tsx`:
  - Con uno de esos códigos, el diálogo no muestra un error sin salida: avisa a la tarjeta, que recarga la lista del servidor.
  - El diálogo lleva `key={careAndNetwork}`, así que con el modo nuevo se monta de cero y todo queda desmarcado.
  - Si la selección ya no está viva, el diálogo se cierra.
  - Las tarjetas ACCEPTED y HIRED y «Retirar mi consentimiento» usan `fixedMode`.
- Pruebas en `tests/n2-network-cuidadora.test.mjs` y captura `28_aceptar_condiciones_cambiaron` (E1 simulado: el primer «Aceptar» recibe `NETWORK_JOIN_REQUIRED` y la lista recargada trae `careAndNetwork=true`).

## 4. Para el backend (sin tocar N1)

- No hay discrepancia de datos que corregir: es la misma columna.
- **Sugerencia para N3 o posterior:** exponer `acceptMode` en `app_network_cg_applications`. Hoy el frontend lo deduce de `joinConsent` (equivalente mientras ACCEPTED, porque `join_consent = v_care` al aceptar y revocar en IN_ETNARA termina la solicitud).
- E3 deja a la cuidadora en ACCEPTED hasta que la oferta se cierra (si está EXPIRED, solo Central), ella retira o revoca, o pasan 7 días desde el fin del turno. Conviene que N3 le dé a la organización una salida clara.

## 5. Revisión independiente R2b (14-dic)

La revisión confirmó la tesis central y señaló dos inexactitudes, ya corregidas arriba: el código de E1 y el cierre en E3. También pidió añadir la reactivación de Care en E3.

Cambios en el código por la misma revisión:
- Mientras llega la lista recargada, «Aceptar» queda bloqueado.
- El diálogo se vuelve a montar al llegar la lista, aunque el modo haya vuelto a ser el mismo.

## 6. Revisión independiente R2c (14-dic)

Resultado: APROBADO CON OBSERVACIONES, sin bloqueantes ni importantes. Se corrigieron:
- O1: «Solicitar» con un id inválido muestra «ya no está disponible».
- O2: precisión en E3.
- O3: números de línea de E1.
