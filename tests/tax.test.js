import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateTax} from '../src/tax.js';
// Primera serie: referencia independiente Decimal desde el PDF, sin mínimo.
for(const [gross,contributions,situation,reduction,base,quota,rate,annual]of [
  [30000,1950,'3',0,26050,4926,16.42,4926],
  [20000,1300,'3',1194.15,15505.85,1773.32,8.86,1772],
  [16000,1040,'3',7113,5847,53.32,.33,52.8],
  [18000,1170,'2',3840.5,10989.5,345.29,1.91,343.8],
  [45000,2925,'3',0,40075,9474.75,21.05,9472.5],
])test(`Algoritmo AEAT: bruto ${gross}, situación ${situation}`,()=>{
  const t=estimateTax({gross,contributions,situation,minimumRate:0});
  for(const [key,want]of Object.entries({reduction,base,quota,rate,annualWithheld:annual}))assert.ok(Math.abs(t[key]-want)<.00001,`${key}: ${t[key]} != ${want}`);
});
test('Mínimo contractual especial 15 %, también bajo umbral',()=>{
  assert.equal(estimateTax({gross:20000,contributions:1300}).rate,15);
  assert.equal(estimateTax({gross:10000,contributions:650}).rate,15);
});
test('Acumulados: estimación restante, no regularización legal completa',()=>{
  const t=estimateTax({gross:30000,contributions:1950,regularize:true,accumulatedGross:15000,accumulatedWithheld:2000});
  assert.equal(t.rate,19.5);assert.equal(t.annualWithheld,4925);
});
test('Truncamiento conserva céntimas inferiores, no redondea tipo',()=>{
  const t=estimateTax({gross:45000,contributions:2925});assert.equal(t.rate,21.05);
});
test('Cero ingresos y entradas inválidas',()=>{
  assert.equal(estimateTax({gross:0,contributions:0}).rate,0);
  assert.throws(()=>estimateTax({gross:NaN,contributions:0}));
});

// Valores y sellos devueltos por PRET-R200/mc (prewww2.aeat.es), 27/11/2026.
// Cada fila se consultó con EJER=2026 y los dos períodos oficiales PER=0 y 1.
// En ambos se recibió la misma salida. Datos ficticios, trabajador activo
// nacido en 1995, contrato 3 (especial), sin familiares a cargo. Con
// acumulados se consultó la causa 11. El resto de causas requiere otros datos.
// Protocolo y períodos: https://sede.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/espeSWRET_2026.pdf
const aeatCases = [
  [22245.54, 1536.28, '3', 0, 0, 0, 18709.26, 15.00, 3336.83, 'A643AEF61E2BM'],
  [30000, 1950, '3', 0, 0, 0.00, 26050.00, 16.42, 4926.00, 'DB241F9643C0M'],
  [20000, 1300, '3', 0, 0, 1194.15, 15505.85, 15.00, 3000.00, '9853741354B3M'],
  [16000, 1040, '3', 0, 0, 7113.00, 5847.00, 15.00, 2400.00, '1EC2099B8CAEM'],
  [18000, 1170, '2', 0, 0, 3840.50, 10989.50, 15.00, 2700.00, '565C75E6091DM'],
  [45000, 2925, '3', 0, 0, 0.00, 40075.00, 21.05, 9472.50, '23C654B57DDAM'],
  [10000, 650, '3', 0, 0, 7302.00, 48.00, 15.00, 1500.00, 'F2A59E8F99D7M'],
  [400000, 15000, '3', 0, 0, 0.00, 383000.00, 40.96, 163840.00, '4BB6CB38D87CM'],
  [300000, 6000, '2', 0, 0, 0.00, 292000.00, 40.41, 121230.00, 'B55D70B27D11M'],
  [30000, 1950, '3', 15000, 2000, 0.00, 26050.00, 19.50, 4925.00, 'D5CA998639EFM'],
  [30000, 1950, '3', 28000, 1000, 0.00, 26050.00, 47.00, 1940.00, '72C4B83D83F9M'],
  [30000, 1950, '3', 15000, 6000, 0.00, 26050.00, 15.00, 8250.00, '4509C379F35BM'],
  [19747.49, 0, '3', 0, 0, 0.01, 17747.48, 15.00, 2962.12, 'BD2A8240DE35M'],
  [19747.5, 0, '3', 0, 0, 0.00, 17747.50, 15.00, 2962.13, 'FE80580D1C14M'],
  [17673.52, 0, '2', 0, 0, 2364.34, 13309.18, 15.00, 2651.03, 'D5565A5047E4M'],
  [17673.53, 0, '2', 0, 0, 2364.33, 13309.20, 15.00, 2651.03, '9F31D39ADF21M'],
  [14852.02, 0, '3', 0, 0, 7301.97, 5550.05, 15.00, 2227.80, 'C2850AF0533CM'],
  [35200, 0, '2', 0, 0, 0.00, 33200.00, 20.08, 7068.16, '65C7F610D1FBM'],
  [35200.01, 0, '3', 0, 0, 0.00, 33200.01, 20.08, 7068.16, 'C205B7D6A1E5M'],
];

for (const [gross, contributions, situation, accumulatedGross, accumulatedWithheld,
  reduction, base, rate, annualWithheld, seal] of aeatCases) {
  test(`Servicio AEAT 2026 · contrato especial · sello ${seal}`, () => {
    const result=estimateTax({gross,contributions,situation,accumulatedGross,accumulatedWithheld,regularize:accumulatedGross>0});
    assert.deepEqual([result.reduction, Math.round(result.base*100)/100, result.rate, result.annualWithheld],
      [reduction, base, rate, annualWithheld]);
  });
}

// RDL 38/2026, art. 6. El nuevo art. 85.3 precede al límite del art. 85.4.
// Son cálculos legales de referencia, pendientes del servicio AEAT de 2027.
test('2027 · el nuevo descuento en cuota se aplica antes del límite del 43 %',()=>{
  const scenario={gross:20000,contributions:1300,accumulatedGross:15000,accumulatedWithheld:0,regularize:true};
  const tax=estimateTax({...scenario,year:2027});
  assert.ok(Math.abs(tax.workIncomeRelief-634.38)<1e-8);
  assert.ok(Math.abs(tax.quota-1410.024)<1e-8);
  assert.equal(tax.rate,28.20);
  assert.equal(tax.annualWithheld,1410);
  assert.equal(estimateTax({...scenario,year:2026}).rate,35.46);
});

test('2027 · cuota limitada a cero y mínimo de la relación especial',()=>{
  const tax=estimateTax({gross:18000,contributions:1170,year:2027});
  assert.equal(tax.quota,0);
  assert.equal(tax.rateBeforeLimits,0);
  assert.equal(tax.rate,15);
  assert.equal(tax.annualWithheld,2700);
});

test('2027 · umbrales de la minoración de cuota por rendimientos del trabajo',()=>{
  for (const [gross, expected] of [[18004,1033.58],[18004.01,1033.578],[23171.88,.004],[23171.89,0]]) {
    const tax=estimateTax({gross,contributions:0,year:2027});
    assert.ok(Math.abs(tax.workIncomeRelief-expected)<1e-8);
  }
});

test('Regularización con bruto restante cero devuelve tipo 0 %',()=>{
  const tax=estimateTax({gross:30000,contributions:1950,regularize:true,accumulatedGross:30000,accumulatedWithheld:4926});
  assert.equal(tax.remainingGross,0);
  assert.equal(tax.rate,0);
});
