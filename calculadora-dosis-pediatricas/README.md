# Calculadora de dosis pediátricas

Calculadora web estática para pasar de una prescripción por peso (mg, mcg o UI por kg y día o por kg y toma) al **volumen por toma** de una presentación concreta. Incluye un redondeo práctico a la graduación de la jeringa, el desarrollo paso a paso del cálculo y un resumen para la historia clínica.

Es un único archivo `index.html`, sin frameworks, sin paso de compilación y sin dependencias. Funciona en GitHub Pages y también abriéndolo en local, sin conexión.

> [!WARNING]
> **Aviso de uso clínico.** Es una herramienta de **apoyo aritmético**. No sustituye el juicio clínico, la prescripción, la ficha técnica vigente ([AEMPS/CIMA](https://cima.aemps.es/)) ni los protocolos del centro. No contiene dosis recomendadas ni topes máximos validados. Los presets son ejemplos **sin revisar**. Comprueba siempre fármaco, dosis, unidades, concentración y volumen antes de administrar. Se distribuye bajo licencia MIT, **sin garantía de ningún tipo**.

## Funciones

- **Cálculo en tiempo real**, sin botón de enviar.
- **Peso** con coma o punto decimal. Un peso ≤ 0 bloquea el cálculo. Un peso < 1 kg o > 50 kg muestra un aviso, pero no bloquea.
- **Dosis** en `mg`, `mcg` o `UI`, con selección obligatoria y muy visible entre **por kg y DÍA** (azul) y **por kg y TOMA** (naranja, borde discontinuo). La elección se repite junto a la dosis («80 mg/kg/DÍA: se divide entre 3 tomas → 26,7 mg/kg en cada toma»).
- **Concentración** en `mg`, `mcg`, `g`, `UI` o `% p/v` por un volumen en mL. Siempre se ve la concentración normalizada por 1 mL. Con `% p/v` se oculta el volumen y se aplica `1 % = 10 mg/mL`.
- **Frecuencia**: dosis única, c/24 h, c/12 h, c/8 h, c/6 h, c/4 h o un número personalizado de tomas al día (1–24).
- **Topes manuales opcionales** por toma y por día. Si se superan, aparece una alerta destacada con el exceso y el volumen correspondiente al tope. **El cálculo original no se sustituye.** También avisa si el volumen redondeado supera el tope aunque el exacto no lo haga.
- **Redondeo de jeringa**: automático (0,1 mL si < 5 mL; 0,5 mL si ≥ 5 mL) o manual (0,01 · 0,05 · 0,1 · 0,2 · 0,5 · 1,0 mL). Muestra la dosis real tras redondear (por toma, por día, por kg/día y por kg/toma) y la desviación porcentual.
- **Errores y avisos**: unidades incompatibles (UI frente a masa) dan un error y no se calcula. Además, avisa si el volumen supera 15 mL por toma (vía oral), si es menor de 0,1 mL, si el redondeo da 0 mL o si desvía la dosis más de un ±10 % (umbral orientativo y configurable).
- **Desarrollo paso a paso**: muestra cada fórmula con los números sustituidos.
- **Copiar resumen**: copia 1–2 líneas de texto plano para la historia clínica o la orden médica, con confirmación visual. Si el navegador no permite copiar, muestra el texto seleccionado para copiarlo a mano.
- **Limpiar** el formulario.
- **Tema claro/oscuro** automático según el sistema, con un botón que alterna automático → claro → oscuro.
- **Móvil primero**: botones de 48 px, una barra inferior fija con el resultado mientras se rellena el formulario y dos columnas con el resultado fijo en pantallas anchas.

## Privacidad

- **Sin peticiones de red.** Una política `Content-Security-Policy` (`default-src 'none'`) impide cargar o enviar cualquier recurso externo. No hay fuentes remotas, analítica ni telemetría.
- **Sin datos de pacientes guardados.** Nada se guarda en `localStorage`, cookies ni en la URL. El formulario usa `autocomplete="off"` y no puede enviarse: `form-action 'none'` y Enter no hace nada. Al cerrar la pestaña no queda nada.
- Lo único que se guarda en `localStorage` (clave `calcDosisPed.tema`) es la **preferencia de tema**, y solo si la cambias a mano. Al volver a «automático» se borra.

## Uso rápido

1. Abre la web publicada o haz doble clic en `index.html`.
2. Introduce peso, dosis, si es **por kg y DÍA** o **por kg y TOMA**, concentración y frecuencia.
3. Lee el volumen por toma en la tarjeta de resultado. Comprueba el bloque de **redondeo práctico** y los avisos.
4. Si quieres auditar el cálculo, abre **Desarrollo paso a paso**.
5. Pulsa **Copiar resumen** para pegarlo en la historia clínica.

## Presets

El desplegable **Cargar ejemplo (preset)** rellena fármaco, dosis, pauta, concentración y frecuencia. **No toca el peso.** Los presets se definen en el objeto `PRESETS`, al principio del `<script>` de `index.html`:

```js
{
  id: 'amoxicilina-250mg-5ml',            // identificador único
  nombre: 'Amoxicilina 250 mg/5 mL (susp. oral)',   // texto del desplegable
  farmaco: 'Amoxicilina',
  dosis: 80, unidadDosis: 'mg', base: 'dia',        // base: 'dia' | 'toma'
  concCantidad: 250, concUnidad: 'mg', concVolumen: 5,  // concUnidad: 'mg' | 'mcg' | 'g' | 'UI' | '%'
  frecuencia: 'c8', tomasDia: null,       // 'unica' | 'c24' | 'c12' | 'c8' | 'c6' | 'c4' | 'personalizada' (+ tomasDia)
  topeToma: null, topeDia: null,          // deliberadamente null
  revisado: false,                        // VERIFICAR frente a la ficha técnica vigente
  revisadoPor: '', fechaRevision: '', fuente: '',
  nota: 'Texto que se muestra al cargar el preset.'
  // pasoRedondeo (opcional): 'auto' | 0.01 | 0.05 | 0.1 | 0.2 | 0.5 | 1
}
```

- Todos los presets incluidos (amoxicilina 250 mg/5 mL, amoxicilina/clavulánico 100/12,5 mg/mL, ibuprofeno 20 y 40 mg/mL, paracetamol 100 mg/mL) son **ejemplos con `revisado: false`**. Al cargarlos aparece un aviso visible y el desplegable los marca como «sin revisar».
- **No hay topes máximos predefinidos.** Si quieres añadirlos, tómalos de la ficha técnica (CIMA) o del protocolo local. La calculadora solo avisa y nunca corrige la dosis.
- Para dar un preset por verificado, cambia `revisado` a `true` y rellena `revisadoPor`, `fechaRevision` y `fuente`. Esos datos se muestran en pantalla.
- Si cambias algún valor después de cargar un preset, el aviso indica «Has modificado valores del preset».

Los umbrales de los avisos (peso, 15 mL, 0,1 mL, ±10 %, paso automático) están en el objeto `CONFIG`, justo después de `PRESETS`. Son orientativos: ajústalos al protocolo de tu centro.

## Despliegue en GitHub Pages

1. Crea un repositorio en GitHub. Con el plan gratuito, GitHub Pages solo funciona en repositorios **públicos**. Los privados necesitan GitHub Pro, Team o Enterprise.
2. Sube `index.html`, `README.md` y `LICENSE` a la **raíz** de la rama `main`, ya sea con **Add file → Upload files → Commit changes** o con Git:
   ```sh
   git add index.html README.md LICENSE
   git commit -m "Calculadora de dosis pediátricas"
   git push origin main
   ```
3. En el repositorio ve a **Settings → Pages**.
4. En **Build and deployment**, elige **Source: Deploy from a branch**.
5. En **Branch** elige **`main`** y la carpeta **`/ (root)`**, y pulsa **Save**.
6. Espera uno o dos minutos y recarga **Settings → Pages**. Ahí aparece la dirección publicada: `https://<tu-usuario>.github.io/<nombre-del-repositorio>/`.
7. Para actualizar, sube el nuevo `index.html` a `main`. Pages vuelve a publicarse solo.

**Uso local u offline:** descarga `index.html` y ábrelo con cualquier navegador moderno. No necesita servidor ni conexión.

## Casos de prueba

Comprobados con el motor de cálculo y con la interfaz real en Chromium. Todos se introducen con paso **Automático** salvo que se indique otro.

### Casos obligatorios

| # | Entradas | Resultado esperado |
|---|---|---|
| 1 | **Amoxicilina**, 18 kg · 80 mg/kg/**día** · 250 mg / 5 mL · c/8 h | Concentración 50 mg/mL · 1.440 mg/día · 480 mg/toma · 28,8 mL/día · **9,6 mL/toma**. Redondeo 0,5 mL (el automático da 0,5 porque el volumen es ≥ 5 mL) → **9,5 mL/toma** = 475 mg/toma · **79,2 mg/kg/día** · desviación **-1,0 %** |
| 2 | 12 kg · 10 mg/kg/**toma** · 200 mg / 5 mL · c/8 h | Concentración 40 mg/mL · **3,0 mL/toma** (120 mg/toma) · **9,0 mL/día** (360 mg/día). Redondeo 0,1 mL → 3,0 mL · desviación 0,0 % |
| 3 | `8,5` kg · `0,15` mg/kg/**toma** · 1 mg / 1 mL · Dosis única | **1,275 mg** · **1,28 mL** exacto · redondeo 0,1 mL → **1,3 mL** = 1,3 mg · **0,153 mg/kg** · desviación +2,0 %. Con `8.5` y `0.15` sale lo mismo |
| 4 | 35 kg · 80 mg/kg/**día** · 250 mg / 5 mL · c/8 h · tope diario manual `1500` mg/día | **Alerta**: «2.800 mg/día supera el tope de 1.500 mg/día (exceso 1.300 mg/día; +86,7 %)». **Volumen correspondiente al tope: 30,0 mL/día** = 10,0 mL/toma c/8 h. El cálculo original se mantiene (18,67 mL/toma) y aparece el aviso de volumen > 15 mL |

Resumen que se copia en el caso 1 (con «Amoxicilina» en el campo de fármaco):

```text
Amoxicilina: 80 mg/kg/día × 18 kg = 1.440 mg/día; 480 mg/toma c/8 h. Conc. 250 mg/5 mL (50 mg/mL): 9,6 mL/toma (28,8 mL/día).
Redondeo práctico (paso 0,5 mL): 9,5 mL/toma = 475 mg/toma (79,2 mg/kg/día; desviación -1,0 %).
```

### Casos adicionales

| # | Entradas | Resultado esperado |
|---|---|---|
| 5 | Dosis en `UI` y concentración en `mg` | Error «Unidades incompatibles». No calcula |
| 6 | 10 kg · 1 mg/kg/toma · 2 % p/v · Dosis única | Volumen oculto, «2 % p/v = 20 mg/mL» · 10 mg · 0,5 mL |
| 7 | 10 kg · 5 mcg/kg/toma · 0,5 mg / 5 mL · c/12 h | 0,1 mg/mL = 100 mcg/mL · 50 mcg/toma · 0,5 mL/toma |
| 8 | Peso `0` / `0,8` / `60` | Bloqueo («mayor que 0 kg») / aviso < 1 kg / aviso > 50 kg. Los avisos no bloquean |
| 9 | Tope diario escrito como `1.500` | Se interpreta como **1,5**, con el aviso «Si querías 1500, escríbelo sin punto ni coma». `1.500,5` da error de formato |
| 10 | 12 kg · 10 mg/kg/toma · 200 mg / 5 mL · c/8 h · tope por toma 100 mg | Alerta: 120 mg/toma supera 100 mg/toma (+20,0 %). Volumen al tope 2,5 mL/toma (7,5 mL/día) |
| 11 | 9,9 kg · 10 mg/kg/toma · 200 mg / 5 mL · c/8 h · tope por toma 99 mg · paso 0,5 mL | El cálculo exacto (99 mg; 2,48 mL) no supera el tope, pero el redondeado sí: 2,5 mL = 100 mg. Alerta, con la opción «a la baja» de 2,0 mL/toma |
| 12 | 2 kg · 0,1 mg/kg/toma · 10 mg / 1 mL · c/8 h · paso 0,5 mL | 0,02 mL: aviso de volumen < 0,1 mL y redondeo no aplicable porque daría 0 mL |
| 13 | 10 kg · 50 mg/kg/día · 250 mg / 5 mL · Personalizada `5` | 100 mg/toma · 2,0 mL/toma · «5 tomas/día». Con `2,5` tomas da error (debe ser un entero de 1 a 24) |
| 14 | Pulsar Enter en cualquier campo | No se envía nada y la URL no cambia |

### Comprobación automática opcional (Node.js 18+)

El motor de cálculo no depende del DOM, así que puede cargarse en Node sin navegador. Guarda esto como `verificar.cjs` junto a `index.html` y ejecuta `node verificar.cjs`:

```js
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync('index.html', 'utf8');
const codigo = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).find(s => s.includes('const PRESETS'));
const contexto = { module: { exports: {} } };
vm.runInNewContext(codigo, contexto);
const { Motor } = contexto.module.exports;
const r = Motor.calcularDosis({
  peso: 18, dosis: 80, unidadDosis: 'mg', base: 'dia',
  concCantidad: 250, concUnidad: 'mg', concVolumen: 5,
  frecuencia: 'c8', pasoRedondeo: 'auto', topeToma: null, topeDia: null
});
console.log(Motor.generarResumen(r, 'Amoxicilina'));
```

## Estructura de `index.html`

- `<style>`: tema con variables CSS (claro y oscuro), diseño móvil primero y estilos de impresión.
- `<script>` principal, en este orden:
  1. `PRESETS`: ejemplos configurables.
  2. `CONFIG`: umbrales de los avisos.
  3. `Motor`: funciones puras sin acceso al DOM. Lee los números, convierte las unidades a una base común (microgramos o UI), calcula, redondea y formatea, y genera los pasos y el resumen. Para evitar artefactos de coma flotante, limpia el ruido binario (`toPrecision(12)`) y redondea en decimal desplazando el exponente, no con `Math.round(x * 100) / 100`.
  4. Interfaz: lee el formulario, pinta los resultados, copia, limpia y cambia el tema.
- Accesibilidad: cada control tiene su `<label>`, los grupos usan `fieldset`/`legend`, el panel de resultados tiene `aria-live="polite"`, se puede usar entero con el teclado y tiene foco visible. Se comprobó con axe-core (WCAG 2.1 AA) en tema claro y oscuro sin infracciones.

## Licencia

[MIT](LICENSE). Se ofrece «tal cual», sin garantía de ningún tipo.
