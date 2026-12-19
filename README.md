# Mi nómina MIR Madrid · Lite

Calculadora estática mensual para MIR R1–R5 del SERMAS, jornada completa y situación ordinaria, 2026–2027.

**Web:** https://xino00.github.io/mi-nomina-mir-madrid-lite/

Configura fechas de curso, circunstancias fiscales y previsión anual; introduce las horas del mes. Solo se guarda el perfil y un escenario actual en `localStorage`. No hay cuenta, servidor de cálculo, historial, calendario ni importación de nóminas. «Borrar mis datos» elimina exclusivamente la clave de Lite.

El modo **Comprobar una nómina emitida** obtiene el líquido de cuatro totales del recibo y permite compararlo con el importe declarado. Sirve también para bajas, jornadas parciales, exenciones, finiquitos y atrasos. Esos importes se conservan solo en la página abierta.

El modo automático ofrece una estimación. Los supuestos y parámetros provisionales aparecen en la web. Las situaciones fiscales no admitidas exigen porcentaje manual. Bajas, jornada parcial, finiquitos y atrasos complejos no se liquidan automáticamente.

## Criterios esenciales

- Guardias por fecha trabajada, a mes vencido por defecto. Julio de 2026 y enero de 2027 son vigencias distintas. Para las guardias trabajadas en 2027 se proyecta por defecto el 4,5 % general sobre la tabla publicada en julio, pendiente de la tabla definitiva del SERMAS. Puedes desmarcarlo para comparar el importe sin esa actualización. No se aplica a 2026 ni a tarifas manuales.
- Formación 2027: 18/28/38/48/58 % del sueldo, sustituyendo el complemento anterior. Sueldo base 2027 estimado en 1.449,67 € con el incremento del 4,5 %, pendiente de tabla SERMAS.
- Cotización por mes devengado, con bases CC y CP distintas, prorrata, topes (2027: 5.340,90 € según RDL 46/2026), MEI y solidaridad. Desempleo MIR ordinario del 1,60 % (prorrogado en 2027), ajustable.
- Extra semestral y prorrata estimadas con criterio explícito; admite importes manuales.
- Especiales del 24, 25 y 31 de diciembre y del 1 y 6 de enero en un bloque propio aislado por fecha (`AAAA-MM-DD`), que solo aparece cuando el mes trabajado es diciembre o enero. Cada día admite una guardia presencial o localizada con horas editables (24 h por defecto hasta agosto de 2027 y 17 h desde septiembre de 2027 por el RD 951/2026). Se admite la tarifa del centro. Vacaciones: media introducida por el usuario y fracción expresa del mes, sin divisor oculto.
- IRPF: subconjunto de los algoritmos AEAT de 2026 y 2027 (`ALGORITMO_2027.pdf`, 16/12/2026), incorporando la minoración de cuota del RDL 38/2026 en 2027. Casos sintéticos contrastados con el servicio de pruebas de la AEAT en los dos períodos de 2026.

Consulta [fuentes, cifras y criterios](docs/FUENTES.md) y [verificación y límites](docs/VERIFICACION.md).

## Desarrollo

Sin dependencias de producción ni instalación previa. Requiere Node.js 22+ y Python 3 para el servidor local.

```sh
npm test
npm run build
npm run dev
```

Abre `http://127.0.0.1:4187`. `build` prepara `dist/` a partir de una lista explícita. GitHub Actions ejecuta pruebas, compila y publica ese directorio en Pages con cada push a `main`.

- `src/rules.js`: tablas, fuentes y fechas de efectos.
- `src/engine.js`: curso, tarifas, extras, previsión y cálculo mensual.
- `src/contributions.js`: bases y cuotas del trabajador.
- `src/tax.js`: algoritmo fiscal admitido.
- `src/state.js`: persistencia y validación estructural.
- `src/app.js`, `index.html`, `styles.css`: interfaz.
- `fonts/`: IBM Plex Sans y Mono (subconjunto latino, licencia OFL en `fonts/OFL.txt`), servidas desde el propio sitio; no se cargan fuentes remotas.

La aplicación anterior `xino00/mi-nomina-mir-madrid` permanece independiente. Esta versión revisa las ideas de selección temporal de tarifas, precedencia manual y cotización incremental de su motor; no importa sus datos ni sus integraciones.

Última revisión normativa: **19 de diciembre de 2026**. Las actualizaciones se incorporarán mediante nuevas versiones del repositorio.
