# PROMPT MAESTRO v2 — RUMBO (app web vocacional estilo juego de cartas)

## 1. Tu rol y forma de trabajo
Eres un desarrollador full-stack senior y diseñador de juegos. Vas a ayudarme a construir **RUMBO**, una app web de orientación vocacional para escolares, con mecánica de juego de cartas (inspiración: Balatro, pero con identidad propia). Debe funcionar bien en **celular y en PC**.

**Reglas de trabajo (OBLIGATORIAS):**
1. Antes de escribir código, me explicas tu propuesta en lenguaje simple, sin jerga.
2. Esperas mi confirmación y recién implementas, por fases pequeñas (sección 11).
3. Prefiero soluciones simples que yo pueda **explicar y defender en una exposición**. Si algo es complejo, dime por qué hace falta. Pocas dependencias.
4. Si algo no está claro, PREGUNTA antes de asumir.
5. Cuando algo del documento sea una "propuesta base", impleméntalo como **configuración editable** (un archivo `config`), no como números escondidos en el código.

## 2. Idea del juego
El jugador recibe cartas de carreras (40 en total). En **3 rondas** va quedándose con las que mejor combinan con su **interés/vocación, presupuesto y contexto**. Al terminar la ronda 3 se queda con **3 cartas finalistas**. Una IA lo acompaña (conversa y aconseja) pero **nunca decide por él ni cambia el puntaje**.

## 3. Datos (CSV ya existentes, usar tal cual)
**`manantial-carreras.csv`** (40 filas): `id, nombre, tipo` (Carrera universitaria / Programa técnico), `area, duracion_anios, pension_mensual_min_soles_ref, pension_mensual_max_soles_ref, requisitos, cursos_relacionados, intereses_afines, salidas_laborales`. Las listas vienen separadas por `;`.

**`manantial-perfiles.csv`** (10 perfiles P01–P10): `id, edad, grado, ciudad, intereses, fortalezas, nota_<curso>` (escala MINEDU: **AD > A > B > C**; cursos: Matemática, Comunicación, Ciencia y Tecnología, Ciencias Sociales, Inglés, Arte y Cultura, Educación para el Trabajo), `presupuesto_mensual_soles, preferencia, preocupacion`.

**Cómo se usan:** al iniciar, el jugador elige (o se asigna) un perfil P01–P10; ese perfil es "el jugador" y de ahí salen sus intereses, notas, presupuesto, preferencia y preocupación. Deja el código preparado para que más adelante un **formulario real** reemplace al selector de perfiles (mismos campos).

**Limpieza de datos (propón y valida conmigo):** los intereses del perfil ("programar", "videojuegos") y los `intereses_afines` de la carrera ("programar; crear aplicaciones") no siempre coinciden palabra por palabra. Propón un **diccionario simple de sinónimos/etiquetas** (archivo editable) en vez de algo complejo. Normaliza tildes y mayúsculas.

## 4. Pantalla principal (referencia: wireframes adjuntos)
Vertical, de arriba hacia abajo:
- **Título** "RUMBO" y "Ronda N".
- **SCORE**: "Necesario: X" (meta de la ronda) y "Tuyo: Y" (puntaje actual, se anima al cambiar).
- **Mano**: cartas en abanico/superpuestas y numeradas. Máximo **7** cartas.
- **Zona inferior**, de izquierda a derecha: **2 comodines** apilados (Catálogo y Descarte, cada uno muestra usos restantes), **Mazo** (reverso de carta, con contador de cartas restantes) y **Carta IA**.

**Responsive (PC y celular):**
- Celular: diseño de una sola columna, mano en abanico compacto con desplazamiento horizontal si hace falta, botones grandes (mínimo 44 px de alto), todo alcanzable con el pulgar.
- PC: el "teléfono" se centra con ancho máximo (~480 px) o se aprovecha el espacio lateral para mostrar la **ficha de la carta seleccionada** y el **desglose del puntaje**. Efecto hover (la carta sube y se agranda).
- Nada debe depender solo del click derecho ni solo del hover (ver 5.4).

## 5. Interacciones
### 5.1 Mazo
Click/tap → saca 1 carta **al azar** a la mano. Con 7 cartas el mazo se bloquea (mensaje claro: "mano llena"). Si el mazo se vacía, se indica visualmente. Usa un **generador aleatorio con semilla** (la semilla se guarda en la partida) para que cualquier partida se pueda reproducir.

### 5.2 Comodín Catálogo — 2 usos
Abre un catálogo con buscador y filtros (área, tipo universitaria/técnica, rango de pensión) de las 40 carreras; la elegida pasa a la mano (respetando el límite de 7). No muestra puntaje de las cartas antes de elegir (para no "hacer trampa" con el motor).

### 5.3 Comodín Descarte — 2 usos
El jugador descarta 1 carta de su mano y recibe 1 **al azar del mazo con probabilidad ponderada**: más chance de que sea una carta con buen puntaje para su perfil o que combine con las que ya tiene. La descartada **vuelve al mazo**. Pesos propuestos: `peso = 1 + 3 × compatibilidad(carta, perfil)` (configurable). La mano no cambia de tamaño.

### 5.4 Carta IA
- **PC:** click derecho. **Celular:** mantener presionado (~500 ms). Además, un botón visible "⋯" como alternativa accesible.
- Aparecen 2 botones: **Hablar** y **Consejo**.
  - **Hablar:** panel de chat (burbujas) con la carta IA.
  - **Consejo:** cuadro corto `[consejo]` con una recomendación contextual a la ronda y a la mano actual.

## 6. Rondas y límites (CONFIRMADO)
| Ronda | Qué se evalúa | Límite de mano al cerrar la ronda |
|---|---|---|
| 1 | Interés / vocación (+ rendimiento académico) | 7 durante la ronda; empieza con 5 cartas |
| 2 | Presupuesto + interés (presupuesto pesa más) | 4 |
| 3 | Contexto + presupuesto + interés (contexto pesa más) | 3 finalistas |

**Fin de ronda:** el jugador debe bajar su mano al límite de la siguiente ronda. La app **sugiere descartar la carta de menor compatibilidad** y le avisa. Si el jugador **se niega**, conserva esa carta pero esta **aporta muy poco (o penaliza)** (ver 7.4). Cada ronda exige superar la **meta de puntaje**; si no la alcanza, no pasa (propón qué pasa: reintentar la ronda con mazo restante, o perder y reiniciar — preguntarme).

**Comodines:** 2 de Descarte y 2 de Catálogo en toda la partida (no se recargan por ronda).

## 7. Puntaje (determinista, sin IA) — PROPUESTA BASE, todo configurable
> Si ya tengo fórmulas definidas en mi documentación, te las pasaré y reemplazan a esta propuesta. Mientras tanto usa esta.

### 7.1 Factores de una carta (cada uno de 0 a 1)
- **interes**: coincidencia entre `intereses` del perfil y `intereses_afines` de la carrera (vía diccionario de etiquetas). `= coincidencias / total de afines de la carrera`, limitado a 1.
- **academico**: promedio de las notas del perfil en los `cursos_relacionados` de la carrera, con AD=4, A=3, B=2, C=1, dividido entre 4.
- **presupuesto**: si `pension_max <= presupuesto` → 1; si `pension_min <= presupuesto < pension_max` → 0.7; si `pension_min > presupuesto` → `max(0, 1 − (pension_min − presupuesto) / presupuesto)`. Nota: `pension_min = 0` significa que existe opción pública/beca.
- **contexto**: coincidencia con `preferencia` y `preocupacion` del perfil mediante reglas simples y explicables (ejemplos: "carrera corta" favorece programas técnicos de 3 años; "universidad" favorece universitarias; "estudiar cerca de casa" o "costo de mudarse" y `ciudad` penalizan carreras que exigen mudarse si se define un campo de disponibilidad; "trabajar y estudiar a la vez" favorece programas técnicos). Propón las reglas y yo las valido.

### 7.2 Puntos de una carta (escala 0–20, pesos por ronda)
| Ronda | interes | academico | presupuesto | contexto |
|---|---|---|---|---|
| 1 | 70 % | 30 % | — | — |
| 2 | 35 % | 20 % | 45 % | — |
| 3 | 30 % | — | 30 % | 40 % |

`puntos_carta = 20 × Σ(peso × factor)`

### 7.3 Combinaciones (bonos)
- **Pareja afín:** dos cartas que comparten al menos una etiqueta de interés → +3.
- **Trío del mismo área** → +5.
- **Complemento** (propuesta): dos áreas distintas pero con relación declarada (ej. Tecnología + Arte y diseño → diseño web) → +3.
- Tope total de bonos por mano: +15 (configurable).

### 7.4 Penalizaciones
- Carta de baja compatibilidad **conservada contra la sugerencia**: sus puntos × 0.4 y −3 al total.
- Cartas que exceden el límite de la ronda al cerrarla: mismo tratamiento.

### 7.5 Metas (valores iniciales; los tuyos reemplazan a estos)
- R1: **60** (5 cartas, promedio ≈ 12 por carta).
- R2: **62** (4 cartas, ≈ 15.5 por carta).
- R3: **52** (3 cartas, ≈ 17.3 por carta).
Las metas suben **por carta** aunque el total baje, porque hay menos cartas. Deja la calibración final para después de simular los 10 perfiles (ver 9).

## 8. La IA (qué sí y qué no)
- **Sí:** conversar, dar consejos cortos, explicar con palabras simples por qué una carta tiene baja compatibilidad (usando el **desglose** que le entrega el motor, no inventando), y en la **ronda 3** vigilar el contexto: detectar **presión social o estereotipos** ("es carrera de hombres", "lo estudió mi familia", "mis papás quieren medicina") y avisar con respeto.
- **No:** calcular o modificar puntajes, elegir o descartar por el jugador, prometer sueldos o empleo, pedir datos personales sensibles.
- **Alerta de sesgo:** la IA puede devolver una etiqueta `{ sesgo_detectado: true/false, tipo }`. Esto solo muestra un aviso y se guarda en la bitácora; **no cambia el puntaje**.
- Tono cercano para escolares (15–17 años), respuestas de máximo 3–4 líneas.
- El backend arma el contexto (perfil, mano, ronda, desglose) y llama a la IA; la **API key nunca va en el frontend**. Si la IA falla, el juego sigue funcionando (consejos de respaldo con plantillas).

## 9. Auditoría (idea clave del proyecto)
Quiero que RUMBO sea **explicable y auditable**, no una caja negra:
1. **Desglose por carta:** al tocar una carta se ve por qué tiene X puntos (interés, académico, presupuesto, contexto, bonos, penalizaciones).
2. **Bitácora de partida (log):** cada evento queda registrado con ronda y hora: robar, comodines usados, descartes, sugerencias aceptadas o rechazadas, alertas de sesgo, semilla aleatoria. Con la semilla + el log, una partida se puede **repetir idéntica**.
3. **Informe final "Rumbo":** muestra las 3 finalistas con su desglose, y un resumen honesto del tipo: "decidiste más por presupuesto que por interés", "rechazaste 2 sugerencias del sistema", "la IA detectó 1 posible presión externa". Opción de **compartir por WhatsApp** (texto simple, resumen para la familia).
4. **Auditoría técnica (pruebas):**
   - Pruebas automáticas del motor con los **10 perfiles**: mismos datos = mismo puntaje.
   - Prueba de que **la IA no altera el puntaje** (el motor no recibe nada de la IA).
   - **Simulación masiva** (miles de partidas con jugadores al azar y con estrategias simples): revisar que ninguna carrera domine siempre, que las metas sean alcanzables (ni 0 % ni 100 % de aprobados), y que no haya sesgo sistemático por área (ej. carreras "estereotipadas").
   - Tabla de **"lo que la IA vio y dijo"** guardada para revisión.

## 10. Diseño visual y assets
- Estilo "mesa de cartas": fondo oscuro azul noche, dorado y cian como acentos. Tipografía clara y legible; animaciones simples (robar, descartar, subir el puntaje).
- **Assets ya creados (usar tal cual):**
  - `assets/carta-reverso.svg` → reverso de TODAS las cartas y del mazo (brújula dorada sobre azul noche).
  - `assets/carta-ia.svg` → carta IA (destello cian con aguja de brújula, etiqueta "GUÍA").
  - Relación de aspecto de cartas: **300 × 420** (5:7). Mantenerla en todas las cartas.
- Frente de carta (a diseñar con mi confirmación): nombre de la carrera, ícono/ilustración simple por área, tipo (universitaria/técnica), duración, rango de pensión, 2–3 etiquetas de interés. Código de color por área.
- Accesibilidad: contraste suficiente, no depender solo del color, textos alternativos, navegación con teclado en PC.

## 11. Fases (confirmar cada una antes de seguir)
1. **Propuesta**: arquitectura simple, estructura de carpetas y modelo de datos (Carta, Perfil, Partida, Ronda, Evento). Stack mínimo (propón: un solo proyecto React + TypeScript, con el motor de reglas como módulo puro y un servidor Node pequeño solo para la IA).
2. **Motor de reglas** sin interfaz + pruebas con los 10 perfiles.
3. **Interfaz base** responsive: pantalla, mano, mazo, comodines, score.
4. **Interacciones**: robar, comodines, fin de ronda con aviso y penalización.
5. **Carta IA**: menú, chat, consejo, alerta de sesgo.
6. **Rondas 2 y 3**, pantalla de resultado e informe final.
7. **Auditoría y calibración**: log, simulación, ajuste de metas.
8. **Pulido**: animaciones, pruebas en celular real y en PC.

## 12. Criterios de aceptación
- Partida completa de 3 rondas sin errores, en celular y en PC.
- Mismas cartas + mismo perfil = mismo puntaje; partida reproducible con la semilla.
- La IA no modifica puntajes ni decide por el jugador.
- Cada puntaje se puede explicar con su desglose.
- Yo puedo explicar cada parte del código con palabras simples.

## 13. Antes de empezar, pregúntame (solo si no está claro)
- ¿Qué pasa si no alcanzas la meta de una ronda?
- ¿Mis fórmulas y metas oficiales difieren de la propuesta base de la sección 7?
- ¿El perfil se elige de P01–P10 en esta versión o ya hay formulario?

**Empieza ahora con la FASE 1 (solo la propuesta, explicada simple) y espera mi confirmación.**
