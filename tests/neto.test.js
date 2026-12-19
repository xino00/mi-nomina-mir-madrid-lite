import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultState} from '../src/state.js';
import {calculate} from '../src/engine.js';

// Oráculo en céntimos enteros, sin importar tarifas, redondeos ni funciones del motor.
// BOCM 9/2/2026, anexo V.6 y BOCM 30/7/2026, pp. 52 y 55.
const rates = [
  [[1250,1500,1749,1999,1999], [1487,1736,1985,2233,2233]],
  [[1313,1575,1836,2099,2099], [1561,1823,2084,2345,2345]],
  [[1378,1654,1928,2204,2204], [1639,1914,2188,2462,2462]],
];
function fixedPay(month, index) {
  const training = month < '2027'
    ? [13831,24929,38801,52674,66546][index]
    : Math.round(144967 * [18,28,38,48,58][index] / 100);
  return (month<'2027'?138724:144967) + training;
}
// Orden PJC/297/2026 arts. 1–4, 16 y 33. Escenarios bajo el tope de solidaridad.
function employeeQuota(month, index, variables) {
  const fixed = fixedPay(month,index);
  const base = fixed + Math.round(fixed/6) + variables;
  const cc = Math.max(month<'2027'?198930:209520,base), cp = Math.max(month<'2027'?142440:150033,base);
  assert.ok(base <= (month<'2027'?510120:534090));
  return Math.round(cc*470/10000) + Math.round(cp*160/10000)
    + Math.round(cp*10/10000) + Math.round(cc*(month<'2027'?15:17)/10000);
}
for(let index=0;index<5;index++){
  test(`Neto R${index+1} al céntimo en 24 meses × 3 plazos de cobro × 2 modos de tarifa`,()=>{
    for(let offset=0;offset<24;offset++)for(const delay of [0,1,2])for(const projectGuardIncrease2027 of [false,true]){
      const monthAt=n=>new Date(Date.UTC(2026,n,1)).toISOString().slice(0,7);
      const month=monthAt(offset), worked=monthAt(offset-delay);
      const s=defaultState();
      s.configured=true;s.month=month;s.delay=delay;s.projectGuardIncrease2027=projectGuardIncrease2027;
      // Curso constante durante el período de cada simulación, incluidas sus extras.
      s.profile.gradeDates=Array.from({length:5},(_,i)=>i<=index?`${2019+i}-01-01`:'');
      s.profile.forecast.grossOverride=30000;s.profile.forecast.ssOverride=1950;
      // Caso de la escala AEAT: (26.050 € de base, cuota 4.926 €) / 30.000 €.
      const era=worked<'2026-07'?0:worked<'2027'?1:2;
      const prior=worked<'2026';
      const applyUpdate=cents=>era===2&&projectGuardIncrease2027?Math.round(cents*1045/1000):cents;
      const labour=prior?1400:applyUpdate(rates[era][0][index]), holiday=prior?1800:applyUpdate(rates[era][1][index]);
      s.hours={labour:17,holiday:24};
      if(prior)Object.assign(s.overrides,{labour:14,holiday:18,ss:150});
      s.rows=[
        {date:worked+'-03',mode:'locatedLabour',hours:3.5,rate:prior?7:null},
        {date:worked+'-04',mode:'locatedHoliday',hours:2,rate:prior?9:null},
        {date:worked+'-05',mode:'special',hours:2,rate:30},
        {date:worked+'-06',mode:'locatedSpecial',hours:2,rate:12},
      ];
      s.vacation={enabled:true,average:851.5,fraction:.5};
      s.otherGross=50.01;s.otherDeductions=13.47;
      const variables=42575+5001;
      const guards=labour*17+holiday*24+Math.round(labour*7/4)+holiday+8400;
      const extra=['06','12'].includes(month.slice(5))?fixedPay(month,index):0;
      const gross=fixedPay(month,index)+guards+extra+variables;
      let ss=employeeQuota(month,index,variables+(delay===0?guards:0));
      if(prior)ss=15000;
      else if(delay)ss+=employeeQuota(worked,index,guards)-employeeQuota(worked,index,0);
      const withheld=Math.round(gross*1642/10000), net=gross-ss-withheld-1347;
      const r=calculate(s);
      const label=`${month} · R${index+1} · retraso ${delay} · actualización ${projectGuardIncrease2027}`;
      assert.deepEqual(r.errors,[],label);
      assert.deepEqual([r.guards,r.gross,r.ss,r.rate,r.withheld,r.net],
        [guards/100,gross/100,ss/100,16.42,withheld/100,net/100],label);
    }
  });
}

test('La conciliación detecta diferencias de un céntimo en cualquier partida del recibo', async ()=>{
  const {receiptBalances}=await import('../src/money.js');
  const s=defaultState();
  s.configured=true;
  s.hours.labour=17;
  const result=calculate(s);
  assert.deepEqual(result.errors,[]);
  assert.equal(receiptBalances(result,s),true);
  for(const key of ['gross','guards','ss','withheld','net','extra','vacation','otherDeductions']){
    assert.equal(receiptBalances({...result,[key]:result[key]+.01},s),false,key);
  }
  for(const key of ['salary','training']){
    const fixed={...result.fixed,[key]:result.fixed[key]+.01};
    assert.equal(receiptBalances({...result,fixed},s),false,key);
  }
});

test('Recibos de noviembre 2026 publicados en la verificación, con y sin guardias',()=>{
  // Contracálculo decimal por concepto con ROUND_HALF_UP, en euros.
  const examples=[
    [1148.31,2123.40,155.74,348.66,1619.00],
    [1238.87,2341.80,171.24,384.52,1786.04],
    [1348.09,2587.53,188.86,424.87,1973.80],
    [1453.44,2833.61,206.49,465.28,2161.84],
    [1558.79,2972.33,217.09,488.06,2267.18],
  ];
  for(const [index,[netWithout,gross,ss,withheld,net]] of examples.entries()){
    const s=defaultState();
    s.configured=true;
    s.profile.gradeDates=Array.from({length:5},(_,i)=>`${2026-index+i}-06-01`);
    s.profile.forecast.grossOverride=30000;s.profile.forecast.ssOverride=1950;
    const noGuards=calculate(s);
    assert.deepEqual(noGuards.errors,[]);
    assert.equal(noGuards.net,netWithout);
    s.hours={labour:17,holiday:24};
    const result=calculate(s);
    assert.deepEqual(result.errors,[]);
    assert.deepEqual([result.gross,result.ss,result.withheld,result.net],[gross,ss,withheld,net]);
  }
});

test('R2 con previsión automática y sin guardias: caso fiscal AEAT A643AEF61E2BM',()=>{
  const s=defaultState();s.configured=true;
  s.profile.gradeDates=['2025-06-01','2026-06-01','2027-06-01','2028-06-01','2029-06-01'];
  const r=calculate(s);
  assert.deepEqual(r.errors,[]);
  assert.deepEqual([r.annual.gross,r.annual.ss,Math.round(r.tax.base*100)/100,r.rate,r.tax.annualWithheld],
    [22245.54,1536.28,18709.26,15,3336.83]);
  assert.deepEqual([r.gross,r.ss,r.withheld,r.net],[1636.53,128.94,245.48,1262.11]);
});
