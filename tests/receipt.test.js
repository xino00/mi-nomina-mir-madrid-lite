import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileReceipt} from '../src/receipt.js';

// Ejemplos sintéticos: las cuotas y retenciones son importes ya liquidados.
for (const [description,gross,ss,withheld,otherDeductions,declaredNet,net,difference] of [
  ['IT y complemento de prestación',1844.51,115.92,171.06,0,1557.53,1557.53,0],
  ['jornada parcial y anticipo',800,54.37,40,200,null,505.63,null],
  ['finiquito con indemnización exenta en el devengo',5300,114.23,157.67,0,5028.09,5028.10,.01],
  ['atrasos con retención ya liquidada',71.05,4.68,10.66,0,55.72,55.71,-.01],
  ['reintegro con devolución de IRPF y cuotas',-500,-32.50,-75,0,-392.50,-392.50,0],
  ['devolución de un descuento',0,0,0,-24.09,24.09,24.09,0],
  ['recibo íntegramente a cero',0,0,0,0,0,0,0],
]) {
  test(`Conciliación de ${description}`, () => {
    const result = reconcileReceipt({gross,ss,withheld,otherDeductions,declaredNet});
    assert.deepEqual(result,{errors:[],net,difference});
  });
}

test('Un campo obligatorio vacío exige completarlo antes de dar el líquido', () => {
  const complete = {gross:10,ss:0,withheld:0,otherDeductions:0};
  for (const key of Object.keys(complete)) {
    for (const missing of [null,undefined,'']) {
      const result = reconcileReceipt({...complete,[key]:missing});
      assert.ok(result.errors.length);
      assert.equal(result.net,null);
      assert.equal(result.difference,null);
    }
  }
  assert.deepEqual(reconcileReceipt(complete),{errors:[],net:10,difference:null});
});

test('Admite céntimos exactos y rechaza decimales excesivos e importes no finitos', () => {
  const valid = {gross:1.15,ss:.29,withheld:.57,otherDeductions:.01,declaredNet:.28};
  assert.deepEqual(reconcileReceipt(valid),{errors:[],net:.28,difference:0});
  for (const key of Object.keys(valid)) {
    const outOfRange = key === 'declaredNet' ? [4_000_000.01,-4_000_000.01] : [1_000_000.01,-1_000_000.01];
    for (const invalid of [NaN,Infinity,-Infinity,.001,1.005,...outOfRange]) {
      assert.ok(reconcileReceipt({...valid,[key]:invalid}).errors.length);
    }
  }
});

test('Admite líquido declarado exacto hasta ±4.000.000 €', () => {
  assert.deepEqual(
    reconcileReceipt({gross:1_000_000,ss:0,withheld:0,otherDeductions:-1_000_000,declaredNet:2_000_000}),
    {errors:[],net:2_000_000,difference:0},
  );
  assert.deepEqual(
    reconcileReceipt({gross:1_000_000,ss:-1_000_000,withheld:-1_000_000,otherDeductions:-1_000_000,declaredNet:4_000_000}),
    {errors:[],net:4_000_000,difference:0},
  );
  assert.deepEqual(
    reconcileReceipt({gross:-1_000_000,ss:1_000_000,withheld:1_000_000,otherDeductions:1_000_000,declaredNet:-4_000_000}),
    {errors:[],net:-4_000_000,difference:0},
  );
});
