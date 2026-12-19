import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultState,loadState,saveState,clearState,STORAGE_KEY} from '../src/state.js';
import {calculate,monthlyRaw,annualForecast,rateFor,extraFor,prorataFor,validDate,gradeOn,specialDaysIn,specialDayLabel,addMonth,monthDays,validate} from '../src/engine.js';
import {round} from '../src/money.js';
import {estimateTax} from '../src/tax.js';
function scenario(grade=2){const s=defaultState();s.configured=true;s.profile.gradeDates=Array.from({length:5},(_,i)=>`${2027-grade+i}-06-01`);s.profile.forecast.labour=612;s.profile.forecast.holiday=288;return s;}
for(let g=1;g<=5;g++)test(`R${g}: fijo oficial 2026, sin guardias`,()=>{
  const s=scenario(g),r=calculate(s);
  assert.deepEqual(r.errors,[]);assert.equal(r.fixed.salary,1387.24);assert.equal(r.fixed.training,[138.31,249.29,388.01,526.74,665.46][g-1]);assert.equal(r.guards,0);assert.equal(r.net,Math.round((r.gross-r.ss-r.withheld)*100)/100);
});
test('Tablas completas, todos los cursos y vigencias',()=>{
  const fixtures=[
    ['2026-06-30',false,[12.5,15,17.49,19.99,19.99],[14.87,17.36,19.85,22.33,22.33]],
    ['2026-07-01',false,[13.13,15.75,18.36,20.99,20.99],[15.61,18.23,20.84,23.45,23.45]],
    ['2027-01-01',false,[13.78,16.54,19.28,22.04,22.04],[16.39,19.14,21.88,24.62,24.62]],
    ['2027-01-01',true,[14.4,17.28,20.15,23.03,23.03],[17.13,20,22.86,25.73,25.73]],
  ];
  for(const [date,projected,labour,holiday]of fixtures)for(let g=1;g<=5;g++){
    assert.equal(rateFor(date,g,'labour',null,0,projected).rate,labour[g-1]);
    assert.equal(rateFor(date,g,'holiday',null,0,projected).rate,holiday[g-1]);
    assert.equal(rateFor(date,g,'locatedLabour',null,0,projected).rate,labour[g-1]/2);
    assert.equal(rateFor(date,g,'locatedHoliday',null,0,projected).rate,holiday[g-1]/2);
  }
});
test('Julio cobra junio antiguo; agosto cobra julio nuevo',()=>{
  const s=scenario();s.month='2026-07';s.hours.labour=17;assert.equal(calculate(s).guards,255);
  s.month='2026-08';assert.equal(calculate(s).guards,267.75);
});
test('Diciembre cobrado enero: tarifa, curso y MEI por fecha de devengo',()=>{
  const s=scenario();s.month='2027-01';s.hours.labour=17;s.overrides.tax=22.2;
  const r=calculate(s);assert.deepEqual(r.errors,[]);assert.equal(r.guards,267.75);assert.equal(r.fixed.training,405.91);
  assert.equal(r.parts[0].parameters.meiRate,.17);assert.equal(r.parts[1].parameters.meiRate,.15);assert.equal(r.rows[0].grade,2);assert.equal(r.rows[0].rate,15.75);
  s.projectGuardIncrease2027=false;assert.equal(calculate(s).net,r.net);
  s.month='2027-02';assert.equal(calculate(s).guards,281.18);
  s.projectGuardIncrease2027=true;assert.equal(calculate(s).guards,293.76);
});
for(let g=1;g<=5;g++)test(`2027 R${g}: sustituye complemento y proyecta el 4,5 % una sola vez`,()=>{
  const s=scenario(g);s.month='2027-01';s.delay=0;s.hours.labour=10;
  const r=calculate(s);assert.equal(r.fixed.salary,1449.67);assert.equal(r.fixed.training,[260.94,405.91,550.87,695.84,840.81][g-1]);assert.equal(r.guards,[144,172.8,201.5,230.3,230.3][g-1]);
});
test('Septiembre 2027 informa de jornada sin recortar horas',()=>{
  const s=scenario();s.month='2027-08';s.hours.labour=120;const a=calculate(s);
  s.month='2027-09';const b=calculate(s);assert.equal(a.guards,b.guards);assert.ok(b.warnings.some(w=>w.includes('no se recortan')));
});
test('Localizadas mantienen media céntima hasta importe; decimales',()=>{
  const s=scenario();s.rows=[{date:'2026-10-12',mode:'locatedLabour',hours:3.5,rate:null}];const r=calculate(s);
  assert.equal(r.guards,27.56);assert.equal(r.rows[0].rate,7.875);
});
for(const mode of ['special','locatedSpecial'])test(`${mode}: exige manual, cero manual válido y vuelta automática`,()=>{
  const s=scenario();s.rows=[{date:'2026-10-12',mode,hours:24,rate:null}];assert.ok(calculate(s).errors.length);
  s.rows[0].rate=40;assert.equal(calculate(s).guards,960);s.rows[0].rate=0;assert.equal(calculate(s).guards,0);assert.equal(calculate(s).rows[0].status,'manual');
  s.rows[0].rate=null;assert.ok(calculate(s).errors.length);
});
test('Cambio a mitad del mes obliga repartir tramos fechados',()=>{
  const s=scenario();s.profile.gradeDates[1]='2026-06-15';s.month='2026-07';s.hours.labour=20;assert.ok(calculate(s).errors.some(e=>e.includes('cambio de curso')));
  s.hours.labour=0;s.rows=[{date:'2026-06-10',mode:'labour',hours:10,rate:null},{date:'2026-06-20',mode:'labour',hours:10,rate:null}];
  const r=calculate(s);assert.deepEqual(r.errors,[]);assert.equal(r.guards,275);
});
test('Guardias de un mes se agrupan para un solo tope',()=>{
  const s=scenario();s.rows=[{date:'2026-10-10',mode:'labour',hours:100,rate:30},{date:'2026-10-20',mode:'holiday',hours:100,rate:30}];const a=calculate(s);
  s.rows=[{date:'2026-10-10',mode:'labour',hours:200,rate:30}];const b=calculate(s);assert.equal(a.ss,b.ss);assert.equal(a.parts.length,2);
});
test('Extra no duplica SS; prorrata anualiza el devengo del fijo vigente',()=>{
  const s=scenario();s.month='2026-06';const a=calculate(s);
  assert.equal(a.prorata,prorataFor('2026-06',s.profile));assert.equal(a.prorata,round(a.fixed.total*2/12));
  s.overrides.extra=9999;const b=monthlyRaw(s);assert.equal(a.ss,b.ss);assert.equal(b.extra,9999);
});
test('Extra junio2027 aplica nueva formación a todos los grados ponderados',()=>{
  const s=scenario();s.profile.gradeDates[2]='2027-07-01';assert.equal(extraFor('2027-06',s.profile),1855.58);
});
test('Ajustes manuales todos reversibles, cero conservado',()=>{
  const s=scenario(),before=calculate(s);s.overrides.tax=0;s.overrides.ss=0;s.overrides.salary=1000;s.overrides.training=0;s.overrides.extra=0;s.overrides.prorata=0;
  s.otherGross=250;s.otherDeductions=30;const r=calculate(s);assert.deepEqual(r.errors,[]);assert.equal(r.net,1220);assert.equal(r.ss,0);assert.equal(r.rate,0);
  s.overrides=defaultState().overrides;s.otherGross=0;s.otherDeductions=0;assert.equal(calculate(s).net,before.net);
});
test('Vacaciones usa media y fracción explícita, sin divisor22',()=>{
  const s=scenario();s.vacation={enabled:true,average:1200,fraction:.5};assert.equal(calculate(s).vacation,600);
});
test('Situación no cubierta requiere porcentaje manual',()=>{
  const s=scenario();s.profile.supported=false;assert.ok(calculate(s).errors.some(e=>e.includes('no está cubierta')));s.overrides.tax=20;assert.deepEqual(calculate(s).errors,[]);
});
test('Anual insuficiente bloquea IRPF automático y acumulados de otro año también',()=>{
  const s=scenario();s.profile.forecast.grossOverride=0;s.profile.forecast.ssOverride=0;assert.ok(calculate(s).errors.some(e=>e.includes('previsión anual')));
  s.overrides.tax=20;s.profile.accumulated.enabled=true;s.profile.accumulated.year=2027;
  assert.deepEqual(calculate(s).errors,[]);
  s.overrides.tax=null;assert.ok(calculate(s).errors.some(e=>e.includes('otro año')));
});
test('R1 alta parcial conserva íntegramente las horas previstas, sin pago diferido',()=>{
  const s=defaultState();s.configured=true;s.delay=0;s.profile.gradeDates=['2026-06-30','','','',''];s.profile.forecast.labour=700;
  const withGuards=annualForecast(s).gross;s.profile.forecast.labour=0;const withoutGuards=annualForecast(s).gross;
  // Junio 100h ×12,50; julio–diciembre 600h ×13,13.
  assert.ok(Math.abs((withGuards-withoutGuards)-9128)<.02);
});
test('Fecha fin acota sueldo/previsión; no liquida finiquito',()=>{
  const s=scenario(5);s.month='2027-05';const all=annualForecast(s);s.profile.endDate='2027-06-30';
  assert.equal(gradeOn('2027-07-01',s.profile),0);assert.ok(annualForecast(s).gross<all.gross);assert.equal(extraFor('2027-12',s.profile),0);
});
test('RED20 usa half-up exacto al medio céntimo',()=>{
  assert.equal(estimateTax({gross:14852.02,contributions:0,minimumRate:0}).reduction,7301.97);
});
test('Fechas reales, números finitos y negativos',()=>{
  assert.equal(validDate('2026-02-30'),false);assert.equal(validDate('2026-02-28'),true);
  const s=scenario();s.hours.labour=NaN;assert.ok(calculate(s).errors.length);s.hours.labour=-1;assert.ok(calculate(s).errors.length);
});
function storageMock(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}
test('Persistencia, recuperación, borrado limitado a Lite',()=>{
  const storage=storageMock(),s=scenario();storage.setItem('otra-app','intacta');assert.equal(saveState(s,storage),true);assert.deepEqual(loadState(storage).state,s);clearState(storage);assert.equal(storage.getItem(STORAGE_KEY),null);assert.equal(storage.getItem('otra-app'),'intacta');
});
test('Almacenamiento corrupto o incompleto no elude controles',()=>{
  const storage=storageMock(),s=scenario();s.overrides={};s.profile.supported=false;storage.setItem(STORAGE_KEY,JSON.stringify(s));assert.equal(loadState(storage).error,true);assert.ok(calculate(s).errors.length);
  storage.setItem(STORAGE_KEY,'{broken');assert.equal(loadState(storage).error,true);
});
test('Fallo de almacenamiento no interrumpe el cálculo',()=>{
  assert.equal(saveState(scenario(),{setItem(){throw Error('denied');}}),false);
});

test('Half-up robusto de retención mensual, también en 150.015',()=>{
  assert.equal(round(1000.10*.15),150.02);assert.equal(round(1.005),1.01);assert.equal(round(-1.005),-1.01);
  const s=scenario();s.overrides.salary=1000.10;s.overrides.training=0;s.overrides.tax=15;assert.equal(calculate(s).withheld,150.02);
});
test('Año incompleto anualiza devengo: no divide extras cobradas entre meses sin cotización',()=>{
  const s=scenario(3);s.profile.endDate='2026-06-30';s.month='2026-05';
  const r=calculate(s);assert.equal(r.prorata,round(r.fixed.total/6));
});
test('Especiales anuales en seis meses cotizan todo el importe dentro del patrón activo',()=>{
  const s=scenario(3);s.profile.endDate='2026-06-30';s.profile.forecast.labour=0;s.profile.forecast.holiday=0;
  const a=annualForecast(s);s.profile.forecast.specialGross=1200;const b=annualForecast(s);
  assert.equal(b.gross-a.gross,1200);assert.equal(round(b.ss-a.ss),59.20);
});
test('Getter localStorage bloqueado permite iniciar y calcular sin persistencia',()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('blocked','SecurityError');}});
  try{assert.equal(loadState().error,true);assert.equal(saveState(scenario()),false);}finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;}
});

test('Previsión diferida conserva otros devengos en la base previa y no duplica margen de tope',()=>{
  const s=scenario(5);s.profile.gradeDates=['2020-01-01','2021-01-01','2022-01-01','2023-01-01','2024-01-01'];
  s.profile.forecast.labour=2400;s.profile.forecast.holiday=0;s.profile.forecast.specialGross=24000;
  s.delay=0;const a=annualForecast(s);s.delay=1;const b=annualForecast(s);
  assert.equal(a.ss,4096.92);assert.ok(b.ss<a.ss);assert.ok(b.ss>3900);
});

test('Guardia completa de Reyes de 2026, R2 presencial y localizada hasta el líquido',()=>{
  const s=scenario();s.month='2026-01';s.profile.gradeDates=['2024-09-01','2025-09-01','','',''];s.overrides.tax=15;
  s.rows=[{date:'2026-01-06',mode:'special',hours:24,rate:null}];
  for(const [mode,grossShift,ss,irpf,net] of [
    ['special',833.28,179.63,370.47,1919.71],['locatedSpecial',416.64,152.35,307.98,1592.84],
  ]){
    s.rows[0].mode=mode;const r=calculate(s);
    assert.deepEqual(r.errors,[]);assert.equal(r.rows[0].shiftAmount,grossShift);
    assert.deepEqual([r.guards,r.ss,r.withheld,r.net],[grossShift,ss,irpf,net]);
  }
  s.rows[0].hours=8;assert.equal(calculate(s).guards,138.88);
});

test('El acuerdo MIR se aplica por hora en cinco días especiales y conserva la vigencia del tramo',()=>{
  const dates=[
    ['2026-12-24',36.46],['2026-12-25',36.46],['2026-12-31',36.46],
    ['2027-01-01',40],['2027-01-06',40],
  ];
  for(const [date,hourly] of dates){
    assert.equal(rateFor(date,2,'special',null,3.5).rate,hourly);
    assert.equal(rateFor(date,2,'locatedSpecial',null,3.5).rate,hourly/2);
  }
  assert.equal(rateFor('2027-01-06',2,'special',null,24,false).rate,38.28);
  assert.equal(rateFor('2027-01-06',2,'locatedSpecial',null,24,false).rate,19.14);
  assert.equal(rateFor('2027-01-05',2,'special',null,12).rate,null);
});

test('La tarifa manual no crea servicios fuera del contrato, pero permite cobro posterior',()=>{
  const s=scenario();s.month='2026-11';s.profile.endDate='2026-10-14';s.overrides.tax=15;
  s.rows=[{date:'2026-10-15',mode:'labour',hours:10,rate:20}];
  assert.match(calculate(s).errors.join(' '),/fuera del período/);assert.equal(calculate(s).net,undefined);
  s.rows[0].date='2026-10-14';const r=calculate(s);assert.deepEqual(r.errors,[]);
  assert.equal(r.fixed.total,0);assert.equal(r.guards,200);assert.equal(r.parts[1].parameters.contributionDays,14);
  s.otherGross=50;assert.equal(calculate(s).net,undefined);
  s.overrides.ss=10;assert.equal(calculate(s).net,202.5);
});

test('Alta de un día en junio de 2026, neto y retención manual',()=>{
  const s=scenario();s.month='2026-06';s.profile.gradeDates=['2026-06-30','','','',''];s.overrides.tax=15;
  const r=calculate(s);assert.deepEqual(r.errors,[]);
  assert.deepEqual([r.gross,r.prorata,r.parts[0].ccBase,r.ss,r.withheld,r.net],[50.85,8.48,66.31,4.23,7.63,38.99]);
});

test('Patrón anual tras el cese: cobra en enero solo un mes de guardias del año anterior',()=>{
  const s=scenario();s.month='2027-01';s.profile.endDate='2026-12-31';s.profile.gradeDates=['2025-01-01','2026-01-01','','',''];
  s.profile.forecast.labour=120;s.profile.forecast.holiday=0;
  // 120 h de patrón / 12 meses trabajados × 15,75 €/h en diciembre.
  assert.equal(annualForecast(s).gross,157.50);
});

test('Un ajuste no expresado a céntimos impide devolver una cifra neta',()=>{
  const s=scenario();s.otherDeductions=0.005;
  assert.equal(calculate(s).net,undefined);assert.match(calculate(s).errors.join(' '),/dos decimales/);
  s.otherDeductions=0;s.overrides.tax=15.001;
  assert.equal(calculate(s).net,undefined);
});

test('La última nómina concilia con la previsión y los acumulados al céntimo',()=>{
  const s=scenario();s.overrides.salary=3051.11;s.overrides.training=0;
  s.profile.forecast.grossOverride=27051.17;
  s.profile.accumulated={enabled:true,year:2026,gross:24000.06,withheld:3000};
  assert.deepEqual(calculate(s).errors,[]);
  s.profile.forecast.grossOverride=27051.16;
  assert.equal(calculate(s).net,undefined);
});

test('Febrero R2: tabla publicada frente a proyección, manual prioritario y previsión anual',()=>{
  const s=scenario();s.month='2027-02';s.hours.labour=17;s.overrides.tax=22.2;
  const projected=calculate(s);
  assert.deepEqual([projected.fixed.total,projected.guards,projected.net],[1855.58,293.76,1510.66]);
  assert.equal(projected.rows[0].status,'provisional');
  assert.equal(projected.rows[0].projectionRule,'guardUpdate2027');
  s.projectGuardIncrease2027=false;
  const published=calculate(s);
  assert.deepEqual([published.fixed.total,published.guards,published.net],[1855.58,281.18,1501.69]);
  assert.equal(published.rows[0].status,'publicada');
  assert.ok(projected.annual.gross>published.annual.gross);
  s.projectGuardIncrease2027=true;s.overrides.labour=17;
  const manual=calculate(s);
  assert.deepEqual([manual.guards,manual.net],[289,1507.27]);
  assert.equal(manual.rows[0].status,'manual');
  assert.equal(manual.rows[0].projectionRule,undefined);
  s.hours.labour=0;s.rows=[{date:'2027-01-06',mode:'special',hours:24,rate:30}];
  assert.deepEqual([calculate(s).guards,calculate(s).rows[0].status],[720,'manual']);
});

test('El selector nuevo conserva el contenido de un escenario v1 y persiste apagado',()=>{
  const storage=storageMock(),old=scenario();
  old.hours.labour=17;
  delete old.projectGuardIncrease2027;
  storage.setItem(STORAGE_KEY,JSON.stringify(old));
  const loaded=loadState(storage);
  assert.deepEqual(loaded,{state:{...old,projectGuardIncrease2027:true},error:false});
  loaded.state.projectGuardIncrease2027=false;
  assert.equal(saveState(loaded.state,storage),true);
  assert.equal(loadState(storage).state.projectGuardIncrease2027,false);
});

test('Días especiales: solo en diciembre y enero, y dentro de la residencia',()=>{
  const p=scenario().profile;
  assert.deepEqual(specialDaysIn('2026-12',p),['2026-12-24','2026-12-25','2026-12-31']);
  assert.deepEqual(specialDaysIn('2027-01',p),['2027-01-01','2027-01-06']);
  for(let m=2;m<=11;m++)assert.deepEqual(specialDaysIn(`2026-${String(m).padStart(2,'0')}`,p),[]);
  p.endDate='2026-12-28';assert.deepEqual(specialDaysIn('2026-12',p),['2026-12-24','2026-12-25']);
  p.endDate='';p.gradeDates=['2027-01-05','','','',''];assert.deepEqual(specialDaysIn('2027-01',p),['2027-01-06']);
});

test('Navidad 2026 cobrada en enero: guardias por defecto de 24 h al doble de la festiva y subtotal propio',()=>{
  const s=scenario();s.month='2027-01';s.hours.holiday=10;
  s.specialDays['2026-12-24']={mode:'special',hours:24};s.specialDays['2026-12-25']={mode:'locatedSpecial',hours:24};
  const r=calculate(s);assert.deepEqual(r.errors,[]);
  // R2 de diciembre de 2026: 24 h × 2 × 18,23 = 875,04 €; la localizada, la mitad.
  assert.deepEqual(r.rows.filter(row=>row.specialDay).map(row=>[row.date,row.mode,row.hours,row.rate,row.gross]),
    [['2026-12-24','special',24,36.46,875.04],['2026-12-25','locatedSpecial',24,18.23,437.52]]);
  assert.deepEqual([r.ordinaryGuards,r.specialGuards,r.guards],[182.3,1312.56,1494.86]);
  assert.ok(r.rows.filter(row=>row.specialDay).every(row=>row.specialRule==='specialGuards'));
  // Cobro en el mismo mes: se trabaja enero y las guardias de diciembre no cuentan.
  s.delay=0;const jan=calculate(s);assert.deepEqual(jan.errors,[]);assert.equal(jan.specialGuards,0);
});

test('Fuera de diciembre y enero las guardias especiales no cuentan y quedan aisladas por año',()=>{
  const s=scenario();s.month='2026-11';s.specialDays['2026-12-24']={mode:'special',hours:24};
  const r=calculate(s);assert.deepEqual(r.errors,[]);assert.equal(r.specialGuards,0);assert.equal(r.guards,0);
  s.month='2027-01';assert.equal(calculate(s).specialGuards,875.04);
  // Cambiar a enero de 2026 (diciembre de 2025) o diciembre de 2027 no arrastra la selección de 2026.
  s.month='2026-01';assert.deepEqual(calculate(s).errors,[]);assert.equal(calculate(s).specialGuards,0);
  s.month='2027-12';s.delay=0;assert.deepEqual(calculate(s).errors,[]);assert.equal(calculate(s).specialGuards,0);
  s.month='2027-01';s.delay=1;
  s.profile.endDate='2026-12-20';const ended=calculate(s);assert.deepEqual(ended.errors,[]);assert.equal(ended.specialGuards,0);
  s.specialDays['2026-12-25']={mode:'12h',hours:24};assert.match(calculate(s).errors.join(' '),/Revisa la guardia del 25 de diciembre de 2026/);
});

test('Enero: guardia completa de Reyes 2026 y proyección 2027',()=>{
  const s=scenario();s.profile.gradeDates=['2024-09-01','2025-09-01','','',''];s.month='2026-02';s.overrides.tax=15;
  s.specialDays['2026-01-06']={mode:'special',hours:24};const r=calculate(s);assert.deepEqual(r.errors,[]);
  assert.deepEqual([r.specialGuards,r.rows[0].shiftAmount],[833.28,833.28]);
  s.specialDays['2026-01-06']={mode:'locatedSpecial',hours:24};assert.equal(calculate(s).specialGuards,416.64);
  // 12 h en Reyes 2026 usa la regla horaria (doble de la festiva), no la tabla de 24 h.
  s.specialDays['2026-01-06']={mode:'special',hours:12};assert.equal(calculate(s).specialGuards,416.64);
  assert.equal(calculate(s).rows[0].shiftAmount,undefined);
  const t=scenario();t.month='2027-02';t.specialDays['2027-01-01']={mode:'special',hours:24};
  const projected=calculate(t);assert.equal(projected.specialGuards,960);assert.equal(projected.rows[0].projectionRule,'guardUpdate2027');
  t.projectGuardIncrease2027=false;assert.equal(calculate(t).specialGuards,918.72);
});

test('Tarifa especial del centro: sustituye la derivada y es necesaria en diciembre de 2025',()=>{
  const s=scenario();s.month='2027-01';s.specialDays['2026-12-25']={mode:'locatedSpecial',hours:24};s.specialDays['2026-12-31']={mode:'special',hours:24};
  s.overrides.special=40;s.overrides.locatedSpecial=20;const manual=calculate(s);
  assert.equal(manual.specialGuards,1440);assert.ok(manual.rows.every(row=>row.status==='manual'));
  s.overrides.special=null;s.overrides.locatedSpecial=null;assert.equal(calculate(s).specialGuards,1312.56);
  const old=scenario();old.month='2026-01';old.specialDays['2025-12-24']={mode:'special',hours:24};
  assert.match(calculate(old).errors.join(' '),/fuera de las tablas/);
  old.overrides.special=30;old.overrides.ss=150;const r=calculate(old);
  assert.deepEqual(r.errors,[]);assert.equal(r.specialGuards,720);
});

test('Días especiales desde septiembre 2027: 17 h por defecto y horas editables',()=>{
  const d=defaultState();
  assert.equal(d.specialDays['2026-12-24'].hours,24);
  assert.equal(d.specialDays['2027-01-06'].hours,24);
  assert.equal(d.specialDays['2027-12-24'].hours,17);
  assert.equal(d.specialDays['2027-12-31'].hours,17);
  const s=scenario();s.month='2027-12';s.delay=0;s.specialDays['2027-12-24'].mode='special';
  // R3 en dic 2027 con +4,5 %: festiva 22,86 €/h -> especial 45,72 €/h × 17 h = 777,24 €
  assert.equal(calculate(s).specialGuards,777.24);
  s.specialDays['2027-12-24'].hours=12;
  assert.equal(calculate(s).specialGuards,548.64);
  s.specialDays['2027-12-24'].hours=25;
  assert.match(calculate(s).errors.join(' '),/horas del 24 de diciembre de 2027/);
});

test('Un tramo especial antiguo se sigue calculando y avisa de no duplicar',()=>{
  const s=scenario();s.month='2027-01';s.rows=[{date:'2026-12-24',mode:'special',hours:4,rate:null}];
  const r=calculate(s);assert.deepEqual(r.errors,[]);
  assert.equal(r.specialGuards,145.84);assert.ok(r.warnings.some(w=>w.includes('versión anterior')));
});

test('Un escenario v1 anterior recibe los días especiales vacíos y conserva sus datos',()=>{
  const storage=storageMock(),old=scenario(),d=defaultState();old.hours.labour=17;
  delete old.specialDays;delete old.overrides.special;delete old.overrides.locatedSpecial;
  storage.setItem(STORAGE_KEY,JSON.stringify(old));
  const loaded=loadState(storage);assert.equal(loaded.error,false);
  assert.deepEqual(loaded.state,{...old,specialDays:d.specialDays,overrides:{...old.overrides,special:null,locatedSpecial:null}});
  assert.deepEqual(calculate(loaded.state).errors,[]);
});

test('Migración de specialDays legado MM-DD a fechas completas del mes trabajado',()=>{
  const storage=storageMock(),old=scenario();
  old.month='2027-01';old.delay=1;
  old.specialDays={'12-24':'special','12-25':'','12-31':'locatedSpecial','01-01':'special','01-06':''};
  storage.setItem(STORAGE_KEY,JSON.stringify(old));
  const loaded=loadState(storage);assert.equal(loaded.error,false);
  assert.deepEqual(loaded.state.specialDays['2026-12-24'],{mode:'special',hours:24});
  assert.deepEqual(loaded.state.specialDays['2026-12-31'],{mode:'locatedSpecial',hours:24});
  assert.deepEqual(loaded.state.specialDays['2025-12-24'],{mode:'',hours:24});
  assert.deepEqual(loaded.state.specialDays['2027-01-01'],{mode:'',hours:24});
  assert.deepEqual(calculate(loaded.state).errors,[]);
});

test('Alta inicial de R1 a mitad de mes admite horas generales sin error falso de cambio de curso',()=>{
  const s=defaultState();s.configured=true;
  s.profile.gradeDates=['2026-06-05','2027-06-05','2028-06-05','2029-06-05','2030-06-05'];
  s.month='2026-07';s.delay=1;s.hours.labour=17;s.overrides.tax=15;
  const r=calculate(s);assert.deepEqual(r.errors,[]);
  assert.equal(r.rows[0].date,'2026-06-05');
  assert.equal(r.rows[0].grade,1);
  assert.equal(r.guards,212.5);
});

test('extraFor no traslada overrides.training del mes de cobro a cursos previos del semestre',()=>{
  const p=scenario(2).profile;
  // R1 hasta el 31/05/2026, R2 desde el 01/06/2026 -> extra de junio 2026 pondera 182 días R1 (solo dic-may 2026 = 182 días)
  const autoExtra=extraFor('2026-06',p);
  const withTrainingOverride=extraFor('2026-06',p,{training:999});
  // Como todos los 182 días de dic 2025–may 2026 son R1 (no R2), cambiar training para junio no debe alterar la extra de R1.
  assert.equal(withTrainingOverride,autoExtra);
  // Si el mes de cobro ya incluye días del curso actual en el semestre (R2 desde 2026-05-01), sí pondera solo esos días.
  p.gradeDates[1]='2026-05-01';
  const expected=round(((151*1525.55)+(31*(1387.24+999)))/182);
  assert.equal(extraFor('2026-06',p,{training:999}),expected);
});

test('Guardias anteriores a 2026 con tarifa manual 0 € no exigen cotización manual',()=>{
  const s=scenario();s.month='2026-01';s.delay=1;s.overrides.tax=15;
  s.rows=[{date:'2025-12-10',mode:'labour',hours:10,rate:0}];
  const r=calculate(s);assert.deepEqual(r.errors,[]);
  assert.equal(r.guards,0);
});

test('validate aplica límite de 100 tramos y omite secciones desactivadas',()=>{
  const s=scenario();
  s.rows=Array.from({length:101},()=>({date:'2026-10-01',mode:'labour',hours:1,rate:null}));
  assert.ok(validate(s).length>0);
  assert.ok(calculate(s).errors.length>0);
  s.rows=[];
  s.vacation={enabled:false,average:-5,fraction:2};
  s.profile.accumulated={enabled:false,year:2020,gross:-10,withheld:1.005};
  s.specialDays['2026-12-24']={mode:'',hours:99};
  assert.deepEqual(validate(s),[]);
  assert.deepEqual(calculate(s).errors,[]);
  s.vacation.enabled=true;
  assert.ok(validate(s).length>=2);
  s.vacation.enabled=false;
  s.specialDays['2026-12-24']={mode:'special',hours:99};
  assert.match(validate(s).join(' '),/horas del 24 de diciembre de 2026/);
  s.specialDays['2026-12-24']={mode:'',hours:24};
  s.profile.accumulated.enabled=true;
  assert.ok(validate(s).some(e=>e.includes('bruto acumulado')));
  assert.ok(validate(s).some(e=>e.includes('IRPF retenido acumulado')));
  assert.ok(validate(s).some(e=>e.includes('otro año')));
});

test('validate utiliza etiquetas en español en los mensajes de error',()=>{
  const s=scenario();
  s.hours={labour:-1,holiday:-1};
  s.overrides={tax:101,ss:-1,salary:1e307,training:-1,extra:-1,prorata:-1,labour:-1,holiday:-1,special:-1,locatedSpecial:-1};
  s.profile.forecast={labour:-1,holiday:-1,locatedLabour:-1,locatedHoliday:-1,specialGross:-1,otherGross:-1,grossOverride:-1,ssOverride:-1};
  s.profile.accumulated={enabled:true,year:2026,gross:-1,withheld:-1};
  const joined=validate(s).join('\n');
  for(const expected of [
    'horas de guardias laborables','horas de guardias festivas','previsión de guardias localizadas laborables','previsión de guardias localizadas festivas',
    'ajuste de guardia especial presencial','ajuste de guardia especial localizada','Revisa IRPF manual:','Revisa Seguridad Social manual:',
    'ajuste de sueldo base','ajuste de complemento de formación','ajuste de paga extra','ajuste de prorrata de pagas extra',
    'Revisa bruto anual previsto:','Revisa Seguridad Social anual prevista:','previsión de bruto de días especiales','previsión de otros devengos',
    'Revisa bruto acumulado:','Revisa IRPF retenido acumulado:',
  ]){
    assert.ok(joined.includes(expected),`Falta etiqueta: ${expected}`);
  }
  for(const forbidden of [
    'acumulado bruto acumulado','acumulado IRPF retenido acumulado',
    'ajuste IRPF manual','ajuste Seguridad Social manual',
    'previsión bruto anual previsto','previsión Seguridad Social anual prevista',
    'horas guardias laborables',
  ]){
    assert.ok(!joined.includes(forbidden),`Prefijo redundante presente: ${forbidden}`);
  }
});

test('specialDayLabel cubre los 12 meses y devuelve la clave original si no es válida',()=>{
  const months=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  months.forEach((name,i)=>{
    const mm=String(i+1).padStart(2,'0');
    assert.equal(specialDayLabel(`2026-${mm}-04`),`4 de ${name}`);
  });
  for(const invalid of ['12345','2026-13-01','2026-02-30','','12-24']){
    assert.equal(specialDayLabel(invalid),invalid);
  }
});

test('rateFor rechaza modalidades inválidas en lugar de usar labour',()=>{
  const r=rateFor('2026-06-01',2,'invalidMode',null,0,true);
  assert.equal(r.rate,null);
  assert.equal(r.status,'error');
  assert.ok(r.reason);
});

test('addMonth, monthDays y extraFor gestionan años 0/negativos y cadenas malformadas',()=>{
  assert.equal(addMonth('0000-01',-1),'-0001-12');
  assert.equal(addMonth('0000-01',0),'0000-01');
  assert.equal(addMonth('-0001-12',1),'0000-01');
  assert.equal(addMonth('202',0),'202');
  assert.equal(monthDays('202'),0);
  assert.equal(monthDays('0000-02'),29);
  assert.equal(extraFor('202',scenario().profile),0);
});

test('monthlyRaw solo avisa de tramo especial legado cuando hours > 0',()=>{
  const s=scenario();s.month='2027-01';
  s.rows=[{date:'2026-12-24',mode:'special',hours:0,rate:null}];
  assert.ok(!monthlyRaw(s).warnings.some(w=>w.includes('versión anterior')));
  s.rows[0].hours=4;
  assert.ok(monthlyRaw(s).warnings.some(w=>w.includes('versión anterior')));
});

test('validShape y loadState rechazan claves no canónicas en specialDays y migran objetos v1 mixtos',()=>{
  const storage=storageMock();
  for(const badKey of ['2026-07-04','','foo']){
    const s=scenario();
    s.specialDays[badKey]={mode:'special',hours:25};
    assert.ok(validate(s).length>0);
    storage.setItem(STORAGE_KEY,JSON.stringify(s));
    assert.equal(loadState(storage).error,true);
  }
  const withFoo=scenario();
  withFoo.specialDays={'12-24':'special','foo':'bar'};
  storage.setItem(STORAGE_KEY,JSON.stringify(withFoo));
  assert.equal(loadState(storage).error,true);

  const mixed=scenario();
  mixed.month='2027-01';mixed.delay=1;
  mixed.specialDays={'12-24':'special','2026-12-25':{mode:'locatedSpecial',hours:12},'2026-12-24':{mode:'locatedSpecial',hours:10}};
  storage.setItem(STORAGE_KEY,JSON.stringify(mixed));
  const loadedMixed=loadState(storage);
  assert.equal(loadedMixed.error,false);
  assert.deepEqual(loadedMixed.state.specialDays['2026-12-24'],{mode:'locatedSpecial',hours:10});
  assert.deepEqual(loadedMixed.state.specialDays['2026-12-25'],{mode:'locatedSpecial',hours:12});

  const mixedNew=scenario();
  mixedNew.month='2027-01';mixedNew.delay=1;
  mixedNew.specialDays={'12-24':'special','2026-12-25':{mode:'special',hours:24}};
  storage.setItem(STORAGE_KEY,JSON.stringify(mixedNew));
  const loadedMixedNew=loadState(storage);
  assert.equal(loadedMixedNew.error,false);
  assert.deepEqual(loadedMixedNew.state.specialDays['2026-12-24'],{mode:'special',hours:24});
  assert.deepEqual(loadedMixedNew.state.specialDays['2026-12-25'],{mode:'special',hours:24});

  const jan2026=scenario();
  jan2026.month='2026-01';jan2026.delay=1;
  jan2026.specialDays={'12-24':'special','01-01':'special'};
  storage.setItem(STORAGE_KEY,JSON.stringify(jan2026));
  const loadedJan2026=loadState(storage);
  assert.equal(loadedJan2026.error,false);
  assert.deepEqual(loadedJan2026.state.specialDays['2025-12-24'],{mode:'special',hours:24});
  assert.deepEqual(loadedJan2026.state.specialDays['2026-01-01'],{mode:'special',hours:24});

  const jan2028=scenario();
  jan2028.month='2028-01';jan2028.delay=1;
  jan2028.specialDays={'12-24':'special'};
  storage.setItem(STORAGE_KEY,JSON.stringify(jan2028));
  const loadedJan2028=loadState(storage);
  assert.equal(loadedJan2028.error,false);
  assert.deepEqual(loadedJan2028.state.specialDays['2027-12-24'],{mode:'special',hours:17});

  const unmappable=scenario();
  unmappable.month='2028-06';unmappable.delay=1;
  unmappable.specialDays={'12-24':'special'};
  storage.setItem(STORAGE_KEY,JSON.stringify(unmappable));
  assert.equal(loadState(storage).error,true);
});
