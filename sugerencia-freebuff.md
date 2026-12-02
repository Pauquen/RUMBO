# Sugerencias para Rumbo (Fase 5 cerrada)

> Notas de Buffy tras completar la Fase 5. No son cambios de alcance: son ideas para las fases 6–8 y detalles que conviene revisar antes de mostrar la dinámica a familias.

## 1. Carta IA (Fase 6)

- **Hacer que el mock proponga señales en R3.** Hoy `proveedorIAMock.responder` devuelve `senalesPropuestas: []`, así que la sección de confirmación de señales nunca se ve en la demo. Una plantilla determinista con una o dos señales permitiría probar la confirmación y el combo «Decisión propia» sin red ni API key.
- **Validador anti-alucinación**: comprobar que cada nombre de carrera, requisito y salida laboral exista literalmente en el CSV antes de responder; si falla, regenerar una vez y caer a la plantilla. Ya está marcado `TODO ADK` en `backend/api/ia.ts`.
- **Señales solo en R3** como dice el prompt: el panel las muestra únicamente en esa ronda, pero la API las acepta en cualquier fase. Conviene alinear el motor o documentar por qué no.
- **No persistir el chat**: hoy vive en memoria del servidor y en estado local del panel. Conviene limpiarlo explícitamente al cerrar la partida y no enviarlo al reporte.

## 2. Interfaz y legibilidad

- **Nombre visible en la mano**: el abanico enseña el arte, pero con 5–7 cartas el nombre queda tapado por el solape. Una etiqueta flotante sobre la carta seleccionada (o al enfocar) haría la mano legible sin perder el efecto de abanico.
- **Arrastre real y atajos**: la Fase 7 puede sustituir los botones ◀/▶ por arrastre manteniéndolos como alternativa. Atajos sugeridos: `←/→` seleccionar, `Enter` detalle, `D` descartar, `R` robar, `J` jugar, `Esc` cerrar.
- **Anunciar el resultado a lectores de pantalla**: añadir `aria-live="polite"` al total y a la comparación con la meta. Hoy la animación es puramente visual.
- **Foco atrapado en hojas**: `BottomSheet` enfoca el botón de cerrar, pero no atrapa el foco. Un `focus trap` sencillo evitaría que el teclado se escape al fondo del tablero.
- **Barra fija en móvil**: ya se corrigió el scroll al cambiar de fase; conviene revisar con `safe-area-inset-top` en móviles con notch.

## 3. Responsive y rendimiento (Fases 7–8)

- **PC de 3 zonas**: el tablero hereda el ancho de la V2 (`--ancho-app: 430px`). Para escritorio habrá que permitir un ancho propio de Rumbo (~1280 px) sin ensanchar el resto de la app.
- **Lazy de rutas y del chat**: las 40 cartas SVG se importan con `import.meta.glob` *eager*. Mover la ruta `#/rumbo` y el panel de chat a `import()` (o `React.lazy`) aliviaría la carga inicial y ayudaría a Lighthouse móvil ≥ 90.
- **Probar 360×780, 768×1024 y 1440×900** con la partida completa; la Fase 5 solo verificó móvil.

## 4. Producto y contenido

- **Dos dinámicas conviviendo**: la app V2 (3 ejes) sigue en `#/mano` y la nueva (3 rondas) en `#/rumbo`. La tarjeta de Inicio ya la marca como «en pruebas»; cuando el usuario valide la nueva, conviene decidir si la V2 se retira o queda como modo alternativo.
- **Copys de metas**: las metas calibradas son 65/55/58 (no crecientes), una desviación aprobada. Se corrigió el texto de Inicio y del setup para no prometer «metas crecientes». Revisar cualquier copy futuro que lo sugiera.
- **Score total del reporte**: sumar 65 + 55 + 58 no representa una meta global. Mostrar «2 de 3 metas alcanzadas» o el mejor score comunica mejor que un total de 175.9.
- **Perfil P10 (Música)**: llegar al setup y no encontrar carreras de música es un caso real; el reporte debería reforzar el mensaje honesto de exploración que ya existe en la V2.

## 5. Pruebas

- **e2e en la Fase 8**: automatizar el recorrido P09 ya verificado a mano (setup → 3 rondas → reporte) y el camino «No, conservarla». `playwright-core` sirvió para la verificación local, pero no quedó como dependencia; para e2e conviene añadir Playwright con su navegador administrado.
- **Test del cliente**: no hay tests del hook ni de que el front no recalcule score. Un test que compare el score mostrado con el de la API cubriría el contrato «servidor como única fuente de verdad».
- **Invariante de no bloqueo**: merece un e2e que falle las tres metas y confirme que el reporte aparece igual, sin pantalla de game over.
