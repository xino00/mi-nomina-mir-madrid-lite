import test from 'node:test';
import assert from 'node:assert/strict';
import {round,toCents} from '../src/money.js';

test('round y toCents aplican tolerancia IEEE754 bajo 2^52 y coinciden al céntimo',()=>{
  for(const [value,cents,rounded] of [
    [1.005,101,1.01],
    [-1.005,-101,-1.01],
    [0.145,15,0.15],
    [1000.10*0.15,15002,150.02],
    [0,0,0],
  ]){
    assert.equal(toCents(value),cents);
    assert.equal(round(value),rounded);
  }
});

test('round y toCents evitan deriva en magnitudes grandes y rechazan desbordamiento a infinito',()=>{
  assert.equal(round(45035996273704.96),45035996273704.96);
  assert.equal(round(1e15),1e15);
  assert.equal(toCents(45035996273704.96),4503599627370496);
  for(const bad of [NaN,Infinity,-Infinity,1e307,-1e307]){
    assert.throws(()=>round(bad),RangeError);
    assert.throws(()=>toCents(bad),RangeError);
  }
});
