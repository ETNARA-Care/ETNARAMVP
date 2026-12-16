# N5E · Guion de pruebas en dispositivos reales (Safari iOS, VoiceOver y TalkBack)

Preparado en N5E (L6). **No se ejecuta todavía**: necesita el entorno aislado (I1) y las pruebas en dispositivos (I3), que requieren autorización expresa. Solo datos ficticios.

## Preparación

- Usar el entorno aislado autorizado, con las cuentas ficticias del escenario de `scripts/n5e/servidorE2E.ts` (backend). Nunca producción.
- **iPhone:** Safari actualizado.
  - Activar VoiceOver en Ajustes › Accesibilidad › VoiceOver (o con el atajo de accesibilidad, triple clic).
  - El rotor (girar dos dedos) cambia entre encabezados, enlaces y controles.
- **Android:** Chrome actualizado. Activar TalkBack en Ajustes › Accesibilidad › TalkBack.
- Para cada tarea, anotar «la completé», «con dificultad» o «no pude», más una captura y una línea sobre qué pasó.

## Tareas

| # | Portal | Cuenta ficticia | Tarea | Qué comprobar |
| --- | --- | --- | --- | --- |
| D1 | Inicio de sesión | cualquiera | Iniciar sesión y cerrarla desde el menú de la cuenta | Los campos se anuncian con su nombre; el error de contraseña se lee; el menú abre y cierra; el foco vuelve al botón |
| D2 | Cuidadora | ana | Ver ofertas, abrir una y solicitarla con su credencial y el consentimiento | Cada oferta se lee completa (pago, municipio, fecha); las casillas se anuncian marcadas o sin marcar; el envío confirma |
| D3 | Cuidadora | ana | «Mis solicitudes»: aceptar o retirar | El diálogo atrapa el foco; Esc o «Cerrar» devuelve el foco; el estado nuevo se anuncia |
| D4 | Cuidadora | dora | Reportar una oferta | Los motivos son botones de opción con nombre; la confirmación se anuncia |
| D5 | Organización | admin.brisa | Crear una oferta y publicarla | Cada campo tiene nombre y error legible; la vista previa se recorre en orden; la publicación pide confirmación |
| D6 | Organización | admin.brisa | Revisar una solicitud: seleccionar, liberar con categoría | El selector de motivo se anuncia como obligatorio; el foco no queda bajo el encabezado ni la barra inferior |
| D7 | Organización | admin.brisa | Campana: abrir, recorrer los avisos con el dedo o con Tab, «Marcar todas» | Los avisos sin leer se anuncian «Sin leer: …»; la lista se desplaza siguiendo el foco (corrección de N5D); el foco sigue en el panel |
| D8 | Central | central | Reportes: mantener uno con motivo | Solo se lee la fecha, nunca la hora; el motivo es obligatorio; el resultado se anuncia |
| D9 | Central | central | Ofertas: «Cargar más»; Identidades: abrir «Renovar» | La segunda página llega sin saltos; la ficha se abre y al cerrarla el foco vuelve a «Ver resumen» |
| D10 | Familia | familia | «Hoy» y avisos | Nada de Network; los avisos se leen en orden |
| D11 | Todos | — | Barra inferior en el teléfono más pequeño disponible y con el texto grande del sistema | Ninguna etiqueta cortada; cada pestaña se toca sin errores; «Más» abre y cierra su hoja |
| D12 | Todos | — | Zoom de Safari al 200 % y orientación horizontal | Sin desplazamiento horizontal; nada tapado |

## Particularidades de Safari en iOS que hay que mirar

- El foco al abrir y cerrar diálogos.
- `scroll-padding` con el teclado en pantalla abierto.
- El área segura inferior en iPhone con barra de inicio.
- El comportamiento de `position: sticky` al hacer zoom.

## Criterio

Aprobado si todas las tareas quedan en «la completé», o en «con dificultad» con una corrección menor registrada. Cualquier «no pude» bloquea la apertura comercial (no la privada, salvo que afecte a una tarea básica del piloto: D1, D2, D5, D6 o D8).
