# N5D · Accesibilidad y usabilidad (WCAG 2.2 AA)

**Estado:** implementado en `claude/n5d-accesibilidad-usabilidad` (sobre N5P `2f289a3`), PR en borrador. Sin fusionar ni
desplegar. Autorizado por Rafa el 16-dic-2026 (06:57). Solo frontend; sin cambios de contrato ni de funcionalidad comercial.

## Alcance cumplido

### Issue #347 (siete puntos, componentes compartidos de los cuatro portales)

| # | Punto | Corrección |
|---|---|---|
| 1 | `NotificationBell`: «Marcar todas» de 32 px | 44 px (`min-h-11`). |
| 2 | `PortalBottomNav`: etiquetas inactivas con contraste < 4.5:1 | El token `--color-text-muted` pasa a un gris nuevo (`slate-500`): #607089 en la base y #656E7D en Administración, ≥ 4.5:1 sobre blanco, marfil y el fondo de Familia. `slate-400` queda solo para puntos y bordes decorativos. Corrige además todo el texto atenuado del sistema. |
| 3a | `AccountMenu`: idioma de 36 px | `LanguageSwitcher` de 44 × 44 px (también el de Central, que se encogía al 90 % en el teléfono). |
| 3b | «Cerrar sesión» y «Configuración» de 40 px | 44 px. También el botón del avatar (antes 42 px). |
| 3c | `role="menu"` con hijos que no son `menuitem` (axe: crítico) | Pasa a ser un panel desplegable (patrón *disclosure*): sin `role="menu"`, con `aria-expanded` y `aria-controls`. Esc devuelve el foco al botón y el panel se cierra si el foco sale con el tabulador. |
| 4 | `AdminLogo`: «Care» con contraste < 4.5:1 | Es un logotipo: WCAG 1.4.3 exime el texto de logotipos. No se cambia el color de la marca; el logotipo se expone como una imagen llamada «ETNARA Care» (también el del portal de Familia). axe lo sigue señalando: es la excepción documentada, no un fallo. |
| 5 | Rótulos de grupo de la navegación administrativa | En la barra lateral, blanco al 70 % (≈ 7.8:1). En el menú móvil, el nuevo texto atenuado. |

### Observaciones de usabilidad móvil de N5B (ETNARA Central · Network)

| # | Observación | Corrección |
|---|---|---|
| 1 | Pestañas fuera de la pantalla | La fila sigue siendo desplazable, pero ahora muestra un degradado con flecha en el borde que tiene más pestañas, y la pestaña activa se lleva a la vista. |
| 2 | Aviso de SHIFT_BOARD de unas cinco líneas en cada pestaña | Se ve completo en el Resumen. En las demás pestañas es una línea («Efecto inmediato: no depende del interruptor de Network.») que se despliega para ver el texto completo. |
| 3 | Identidades: la primera queda bajo el pliegue | Descripción más corta, el selector sin tarjeta junto al título y el aviso de los avisos debajo de la lista. En 390 px la primera identidad se ve sin desplazarse. |
| 4 | «Renovar en Organizaciones» abre la lista general | Abre la ficha de esa organización (`?organizacion=<id>`), con el mismo «Ver resumen» de siempre. Un id desconocido no abre nada. |
| 5 | Fila de indicadores impar | Con un número impar de casillas, la última ocupa la fila en el teléfono; en escritorio hay 5 columnas. |
| 6 | Grupos largos de reportes alejan «Cargar más» | Un grupo con más de tres reportes muestra dos y un botón accesible «Ver N reportes más de esta oferta». Al pulsar «Cargar más» se despliegan todos y el foco va al primer reporte nuevo. |
| 7 | Compartidos de #347, enlaces sin nombre y contraste | Ver #347. Además, el enlace «← Organización» de Central era solo una flecha en el teléfono y ahora tiene nombre. El contraste del texto atenuado queda corregido en todo el sistema. |

### Revisión WCAG 2.2 AA adicional (encontrado y corregido)

- **2.4.11 Foco no tapado:** el foco quedaba bajo la barra inferior o el encabezado en 13 casos. Se añadieron márgenes de desplazamiento globales (`scroll-padding`), y los paneles de la campana y de la cuenta se cierran cuando el foco sale de ellos.
- **2.4.3 Orden del foco y 2.1.2 Sin trampas:**
  - las hojas «Más» de la barra inferior y del menú administrativo reciben el foco al abrirse, retienen el tabulador, se cierran con Esc y devuelven el foco a la pestaña (`useSheetFocus`);
  - la campana lleva el foco a su panel y Esc lo devuelve.
- **1.3.1 Información y relaciones:**
  - un aviso sin leer se distinguía solo por un punto de color; ahora el lector anuncia «Sin leer:»;
  - la campana indica `aria-expanded`;
  - el fondo de las hojas ya no es un segundo «Cerrar» para el lector.
- **3.3.1 / 3.3.2 Errores e instrucciones:** `Input`, `Select` y `Textarea` quedan ligados a su error o a su ayuda (`aria-describedby`; el id que usaba `Input` no existía). Esto viene de N5C y se mantiene.
- **2.5.8 Tamaño del objetivo:** todo lo táctil mide ≥ 44 × 44 px en los cinco tamaños, también la barra lateral administrativa y las pestañas inferiores en 320 px (columnas iguales).
- **1.4.3 Contraste:** además del token, se oscurecieron los colores propios del portal de Familia: #66845f → #55734e (rótulos) y #667085 → #5d6678 (texto).
- **Otros:**
  - buscador de Organizaciones con foco visible y nombre;
  - indicadores de carga con `role="status"`.

### Criterios revisados a mano (sin cambios necesarios)

- **2.5.7 Movimientos de arrastre:** el mapa de ubicación permite colocar el PIN tocando el mapa y moverlo con el teclado; las fotos no se arrastran.
- **3.3.8 Autenticación accesible:** el inicio de sesión no tiene CAPTCHA y admite pegar y autocompletar (`username`, `current-password`).
- **4.1.3 Mensajes de estado:** los avisos emergentes usan `role="status"` y `aria-live`.
- **1.4.10 Reflujo:** no hay desplazamiento horizontal en 320 px.
- **1.4.4 Zoom al 200 %:** no hay desplazamiento horizontal ni contenido perdido.
- **1.4.12 Espaciado de texto:** con los valores del criterio aplicados, no se pierde contenido en las 21 pantallas.

## Medición (antes y después)

`scripts/n5d-capturas/ejecutar.py` revisa 21 pantallas de los cuatro portales (organización, familia, cuidadora en Care y en el perfil profesional, y Central) en 320, 375, 390, 768 y 1280 px. Mide la página entera: encabezado, barras y paneles abiertos. Ejecuta axe-core 4.10 con las reglas de WCAG 2.0, 2.1 y 2.2 A y AA en 390 y 1280 px, más medidas propias. Usa datos ficticios.

| Medida | Antes (N5P) | Después (N5D) |
|---|---|---|
| axe · contraste | 123 nodos | 5: todos son el logotipo, exento |
| axe · `aria-required-children` (crítico) | 6 | 0 |
| axe · `target-size` | 1 | 3: objetivos de 44 px parcialmente bajo la barra inferior en la posición de desplazamiento de la prueba; la página se desplaza hasta dejarlos libres (último control a 707 px, barra a 777 px) |
| Controles < 44 px (5 tamaños) | 346 | 0 |
| Foco tapado o sin indicador (5 tamaños) | 244 | 0 |
| Desplazamiento horizontal, controles sin nombre, errores de consola | 0 | 0 |

**Flujos con teclado** (modo `teclado`, 6/6):
- menú de la cuenta;
- campana;
- hoja «Más»;
- pestañas y aviso de Central;
- Identidades → ficha de la organización;
- casillas y grupos de reportes.

## Riesgos residuales

- **Logotipo:** axe seguirá marcando «Care» (exento por WCAG 1.4.3). Si se quiere que axe no lo marque, habría que cambiar el color de la marca: es decisión de identidad visual.
- **Lectores de pantalla:** se comprobaron por la estructura (roles, nombres, estados y anuncios) y con axe, no con VoiceOver o TalkBack en un teléfono real. Recomendado antes de la apertura comercial.
- **Alcance:** las pantallas de Care que no tocan componentes compartidos (por ejemplo, el detalle de un turno) no se auditaron una por una. Heredan las correcciones compartidas (contraste, menú, campana, barra y foco).
- **Cambio visual:** el texto atenuado es algo más oscuro en todos los portales, y las pestañas inferiores tienen ahora columnas iguales. Ambos cambios se ven en las capturas antes y después.
