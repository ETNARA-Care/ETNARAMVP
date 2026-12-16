# N5D · Accesibilidad y usabilidad (WCAG 2.2 AA)

**Estado:** implementado en `claude/n5d-accesibilidad-usabilidad` (sobre N5P `2f289a3`), PR en borrador. Sin fusionar ni
desplegar. Autorizado por Rafa el 16-dic-2026 (06:57). Solo frontend; sin cambios de contrato ni de funcionalidad comercial.

## Alcance cumplido

### Issue #347 (siete puntos, componentes compartidos de los cuatro portales)

| # | Punto | Corrección |
|---|---|---|
| 1 | `NotificationBell`: «Marcar todas» de 32 px | 44 px (`min-h-11`). |
| 2 | `PortalBottomNav`: etiquetas inactivas con contraste < 4.5:1 | El texto atenuado pasa a un gris nuevo (`slate-500`). Tras la revisión independiente, los tokens de texto quedan así:<br>• **Base:** secundario #505C71 (antes #5B6B85, 4.3:1 sobre marfil 200) y atenuado #59657B.<br>• **Administración:** atenuado #5A626E.<br>• **Avisos y éxito en Administración:** `warning-700` (#8F5713 en Administración y #8E5419 en la base) y `success-700` (#4A6B53 en Administración) pasan de 3.95–4.3:1 a ≥ 4.8:1 sobre su fondo 100.<br>El secundario y el atenuado dan ≥ 4.5:1 sobre blanco, marfil 50/100/200, el fondo de Familia y los fondos de color 100. Los textos de aviso y éxito dan ≥ 4.5:1 sobre blanco, marfil 50/100 y su propio fondo 100. En Administración, sobre marfil 200, quedan en 4.47–4.49:1; no hay ningún uso así. La prueba unitaria calcula todas estas parejas. El atenuado sigue siendo más claro que el secundario (jerarquía). `slate-400` queda solo para puntos y bordes decorativos. |
| 3a | `AccountMenu`: idioma de 36 px | `LanguageSwitcher` de 44 × 44 px (también el de Central, que se encogía al 90 % en el teléfono). |
| 3b | «Cerrar sesión» y «Configuración» de 40 px | 44 px. También el botón del avatar (antes 42 px). |
| 3c | `role="menu"` con hijos que no son `menuitem` (axe: crítico) | Pasa a ser un panel desplegable (patrón *disclosure*): sin `role="menu"`, con `aria-expanded` y `aria-controls`. Esc devuelve el foco al botón y el panel se cierra si el foco sale con el tabulador. |
| 4 | `AdminLogo`: «Care» con contraste < 4.5:1 | Es un logotipo: WCAG 1.4.3 exime el texto de logotipos. Se conserva el verde de la marca, fijado como #567A60 para que el cambio del token de éxito no lo altere. El logotipo se expone como una imagen llamada «ETNARA Care» (también el del portal de Familia). axe lo sigue señalando: es la excepción documentada, no un fallo. |
| 5 | Rótulos de grupo de la navegación administrativa | En la barra lateral, blanco al 70 % (≈ 8.8:1). En el menú móvil, el nuevo texto atenuado. |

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

- **2.4.11 Foco no tapado:** el foco quedaba bajo la barra inferior o el encabezado en 13 casos. Se corrigió así:
  - márgenes de desplazamiento globales (`scroll-padding`);
  - los paneles de la campana y de la cuenta se cierran cuando el foco sale de ellos;
  - para no mover la página al enfocar algo del propio encabezado o de las barras (la revisión independiente encontró saltos de unos 400 px), esos controles anulan el margen y el foco programado usa `preventScroll`. Comprobado en los portales de organización, familia, cuidadora, Central y profesional: abrir y cerrar con la página desplazada no la mueve. El script `saltos` cubre los cuatro primeros; Central en móvil y el portal profesional los verificó la segunda revisión.
  - Ese margen negativo también impedía que la lista de avisos, que se desplaza dentro de la campana, siguiera al foco: al tabular, algunos avisos quedaban cortados u ocultos. La segunda revisión lo detectó, y ahora la lista se ajusta sola sin mover la página. Lo comprueba `scripts/n5d-capturas/lista_avisos.py` (14 avisos, organización 390/1280 y familia 390).
- **2.4.3 Orden del foco y 2.1.2 Sin trampas:**
  - las hojas «Más» de la barra inferior y del menú administrativo reciben el foco al abrirse, retienen el tabulador, se cierran con Esc y devuelven el foco a la pestaña (`useSheetFocus`);
  - la campana lleva el foco a su panel y Esc lo devuelve.
- **1.3.1 Información y relaciones:**
  - un aviso sin leer se distinguía solo por un punto de color; ahora el lector anuncia «Sin leer:»;
  - la campana indica `aria-expanded`;
  - el fondo de las hojas ya no es un segundo «Cerrar» para el lector.
- **3.3.1 / 3.3.2 Errores e instrucciones:** `Input`, `Select` y `Textarea` quedan ligados a su error o a su ayuda (`aria-describedby`; el id que usaba `Input` no existía). Esto viene de N5C y se mantiene.
- **2.5.8 Tamaño del objetivo:** todo lo táctil mide ≥ 44 × 44 px en los cinco tamaños, también la barra lateral administrativa. Las pestañas inferiores tienen un mínimo de 44 px por columna sin recortar etiquetas: en 320 y 375 px van de 47 a 84 px de ancho.
- **2.5.3 Etiqueta en el nombre:** los enlaces de Identidades tienen nombres que empiezan por su texto visible («Renovar en Organizaciones: X», «Ver sus ofertas: X»).
- **1.4.3 Contraste:** además de los tokens, se oscurecieron los colores propios del portal de Familia: #66845f → #55734e (rótulos) y #667085 y #98a2b3 → #5d6678 (texto). Un barrido de todos los colores de texto escritos a mano encontró otros claros, pero todos están sobre los paneles azul marino (≈ 7:1) o son iconos.
- **Ficha abierta por enlace** (`?organizacion=`): al cerrarla se quita el parámetro (recargar o volver no la reabre) y el foco vuelve a su «Ver resumen».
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

**Alcance de las cifras:** son de estas 21 pantallas con datos ficticios, no de toda la aplicación. Las pantallas de Care que no se abrieron (por ejemplo, el detalle de un turno o los informes) se benefician de los tokens y componentes compartidos, pero no se midieron una por una.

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
- **Barra inferior de Central en 320 px** (anterior a N5D, sin cambios): «Contratos» se corta con puntos suspensivos. Cada pestaña mide 58 px, así que el tamaño táctil es correcto.
- **Inglés en 320 px:** las pestañas del portal de organización caben justas; con espaciado de texto aumentado, alguna etiqueta puede cortarse.
- **Administración:** el texto secundario y el atenuado quedan muy parecidos (6.56 y 6.16:1).
- **Alcance:** la medición cubre 21 pantallas (de la organización, solo la sección Network). El resto de las pantallas de Care no se auditó una por una: heredan los tokens y los componentes compartidos. La revisión independiente encontró, fuera de la muestra, texto atenuado sobre fondos de color en el detalle de turno, las fotos y la cartera; quedó corregido con los tokens y lo calcula la prueba unitaria, pero esas pantallas no se recorrieron en el navegador.
- **Cambio visual:** el texto secundario y el atenuado son algo más oscuros en todos los portales, y los verdes y ocres de los textos de estado en Administración también. Se ven en las capturas antes y después.
