# Verificación de Lite

Revisión del 19 de diciembre de 2026.

## Recibos de noviembre de 2026

Ejemplos a jornada completa, sin promoción durante octubre o noviembre, con cobro a mes vencido y desempleo ordinario del 1,60 %. Se fijan la previsión bruta anual en 30.000 € y las cotizaciones anuales en 1.950 € para que se pueda repetir cada cálculo. Situación fiscal 3, sin acumulados. El tipo automático es el 16,42 %. Se aplican la prorrata estimada de dos extras y las bases por mes trabajado. Los recibos con guardias incluyen 17 h laborables y 24 h de sábado, domingo o festivo en octubre. Los demás conceptos variables valen cero.

| Curso | Neto sin guardias | Guardias | Bruto con guardias | Cotizaciones | IRPF | Neto con guardias |
|---|---:|---:|---:|---:|---:|---:|
| R1 | 1.148,31 | 597,85 | 2.123,40 | 155,74 | 348,66 | **1.619,00** |
| R2 | 1.238,87 | 705,27 | 2.341,80 | 171,24 | 384,52 | **1.786,04** |
| R3 | 1.348,09 | 812,28 | 2.587,53 | 188,86 | 424,87 | **1.973,80** |
| R4 | 1.453,44 | 919,63 | 2.833,61 | 206,49 | 465,28 | **2.161,84** |
| R5 | 1.558,79 | 919,63 | 2.972,33 | 217,09 | 488,06 | **2.267,18** |

Importes en euros. Para el R2, el fijo de 1.636,53 € más 17 × 15,75 € y 24 × 18,23 € suma 2.341,80 €. Al descontar 171,24 € de cotizaciones y 384,52 € de IRPF, quedan 1.786,04 €. [BOCM, anexo V.6, pág. 78](https://www.bocm.es/boletin/CM_Orden_BOCM/2026/02/09/BOCM-20260209-6.PDF#page=52) · [BOCM, guardias, pág. 52](https://www.bocm.es/boletin/CM_Orden_BOCM/2026/07/30/BOCM-20260730-9.PDF#page=3) · [BOE, cotizaciones](https://www.boe.es/eli/es/o/2026/03/30/pjc297) · [AEAT, retenciones 2026](https://sede.agenciatributaria.gob.es/Sede/Retenciones.shtml).

Con la previsión automática y cero guardias anuales, el mismo R2 que empezó R1 el 1/6/2025 y R2 el 1/6/2026 tiene un tipo diferente. El bruto previsto es 22.245,54 € y las cotizaciones anuales son 1.536,28 €. El servicio de la AEAT devolvió el 15,00 % para esas entradas (sello `A643AEF61E2BM`). En noviembre el resultado es **1.636,53 − 128,94 − 245,48 = 1.262,11 €**. El cambio de retención explica la diferencia con la columna sin guardias de la tabla.

## Qué se comprueba

Ejecuta `npm test`. En `tests/neto.test.js` hay un cálculo en céntimos independiente de las funciones de producción y una prueba de las diez cifras líquidas de la tabla. La matriz adicional cruza cinco cursos, los 24 meses de 2026–2027, tres plazos de cobro y los dos modos de guardias 2027. Cada uno de esos 720 recibos incluye los seis tipos de guardia, vacaciones, otros devengos y otro descuento. Comprueba guardias, bruto, cotizaciones, tipo, retención y líquido. Para cobros por horas anteriores a 2026 usa tarifas y cuota manuales. Los parámetros de 2027 conservan el carácter provisional indicado en las fuentes.

Las pruebas del motor, de cotizaciones y fiscales cubren además promociones, altas y ceses, pagas extras, suelos y topes, solidaridad, tipos manuales, acumulados y entradas que deben impedir una cifra final. Las pruebas de retenciones incorporan 19 casos sintéticos cotejados en cada período (38 respuestas) del entorno oficial de pruebas de la AEAT de 2026. Los datos salariales oficiales y los supuestos de cálculo pueden consultarse en [Fuentes y criterios](FUENTES.md).

En **Comprobar una nómina emitida** se introducen total devengado, Seguridad Social del trabajador, importe retenido de IRPF y demás descuentos. Este modo sirve para conciliar aritméticamente jornadas parciales, bajas, atrasos, exenciones y finiquitos. Admite regularizaciones con signo. Si se introduce el líquido declarado, se informa la diferencia al céntimo. La comprobación del derecho a cada concepto requiere los documentos del caso.

Ejemplos sintéticos de conciliación en euros, reproducibles en `tests/receipt.test.js`:

| Nómina emitida | Total devengado | SS | IRPF | Otros descuentos | Neto calculado |
|---|---:|---:|---:|---:|---:|
| IT con complemento | 1.844,51 | 115,92 | 171,06 | 0,00 | 1.557,53 |
| Jornada parcial con anticipo | 800,00 | 54,37 | 40,00 | 200,00 | 505,63 |
| Finiquito con indemnización exenta | 5.300,00 | 114,23 | 157,67 | 0,00 | 5.028,10 |
| Atrasos | 71,05 | 4,68 | 10,66 | 0,00 | 55,71 |
| Reintegro con devolución de cuotas e IRPF | −500,00 | −32,50 | −75,00 | 0,00 | −392,50 |

## Límites pendientes

- Período exacto de extras MIR pendiente de confirmación primaria específica SERMAS. Supuestos visibles y ajustes manuales disponibles.
- Para 2027 siguen pendientes las tablas nominales SERMAS, las bases mínimas definitivas y el reparto oficial de solidaridad en la orden anual. El incremento salarial general (RDL 37/2026), el SMI (RD 1013/2026), la minoración de cuota (RDL 38/2026), el tope máximo de cotización de 5.340,90 € y prórroga de tipos (RDL 46/2026, BOE 16/12/2026) y el algoritmo AEAT 2027 (16/12/2026) ya están publicados.
- Un navegador simulado no sustituye prueba en un teléfono físico ni la comparación con nóminas reales.

## Interfaz y publicación

El 27/11/2026 se probó la compilación local en Chromium. El R2 de la tabla mostró 1.238,87 € sin guardias y 1.786,04 € al introducir las 41 horas. Una especial sin tarifa aplicable retiró el líquido anterior y el desglose. La conciliación de un recibo con devolución dio 1.634,50 € e identificó una diferencia de 0,01 € respecto al declarado. Se comprobaron el cambio entre modos, la persistencia del escenario estimado, la desaparición de los importes transcritos al recargar y el ancho móvil de 360 px. El borrado eliminó también los importes transcritos. Para Navidad de 2026, el detalle de un R1 mostró 7,5 h × 31,22 €/h = 234,15 € y enlazó la regla aplicable.

Revisión histórica del 11/11/2026 en Chromium: 31 comprobaciones de interfaz aprobadas, sin errores JavaScript. Se verificaron anchos de 320, 390, 768 y 1440 píxeles; ajustes manuales y retorno automático; especiales sin tarifa bloqueadas; transición diciembre/enero; teclado; persistencia decimal tras recarga; borrado exclusivo de Lite y funcionamiento sin envíos de formulario. La captura de red solo registró peticiones GET de recursos estáticos locales. Se inspeccionaron visualmente las capturas de móvil y escritorio. El repositorio no contiene datos de nóminas ni identificadores personales. Capturas y perfiles de prueba quedan fuera del despliegue.

El 06/12/2026 se volvió a probar el sitio compilado en Chromium a 390 y 1280 px: alta de un perfil sintético, cambio de tarifa de guardias de 2027 y neto, persistencia del selector al recargar y comprobación de que la tarifa de diciembre de 2026 no cambia al cobrarla en enero. Con IRPF automático, cambiar la previsión de guardias del año sí puede modificar la retención del mes sin modificar su tarifa histórica.

El 18/12/2026 se probó en Chromium a 360 y 1280 px el bloque de días especiales. Con cobro en noviembre no aparece. En enero de 2027 a mes vencido muestra solo el 24, 25 y 31 de diciembre de 2026; cobrado en el mismo mes, solo el 1 y 6 de enero. Un R2 con guardia presencial el 24 y localizada el 25 obtuvo 875,04 € y 437,52 € (24 h × 36,46 y 18,23 €/h), en una línea propia del recibo de 1.312,56 €. Se comprobaron la persistencia al recargar, la elección con teclado, la tarifa del centro para diciembre de 2025, que se abre sola, y que los tramos ya no ofrecen modalidades especiales. Sin errores JavaScript.
