import {SALARY_2026,SALARY_2027,TRAINING_2026,TRAINING_2027,GENERAL_INCREASE_2027,GUARD_TABLES,SPECIAL_SHIFT_JAN_2026,SPECIAL_DAYS,SPECIAL_MODES,MODES} from './rules.js';
import {contributionFor,contributionIncrement} from './contributions.js';
import {estimateTax} from './tax.js';
import {validShape} from './state.js';
import {round,receiptBalances} from './money.js';
export {round} from './money.js';
const YEAR_MONTH_RE=/^(-?\d{4})-(0[1-9]|1[0-2])$/;
const MONTHS_ES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const FIELD_LABELS={
  labour:'guardias laborables',
  holiday:'guardias festivas',
  locatedLabour:'guardias localizadas laborables',
  locatedHoliday:'guardias localizadas festivas',
  special:'guardia especial presencial',
  locatedSpecial:'guardia especial localizada',
  tax:'IRPF manual',
  ss:'Seguridad Social manual',
  salary:'sueldo base',
  training:'complemento de formación',
  extra:'paga extra',
  prorata:'prorrata de pagas extra',
  grossOverride:'bruto anual previsto',
  ssOverride:'Seguridad Social anual prevista',
  specialGross:'bruto de días especiales',
  otherGross:'otros devengos',
  gross:'bruto acumulado',
  withheld:'IRPF retenido acumulado',
};
const fieldLabel=key=>FIELD_LABELS[key]??key;
function parseYearMonth(month){
  if(typeof month!=='string')return null;
  const match=YEAR_MONTH_RE.exec(month);
  if(!match)return null;
  return {year:Number(match[1]),month:Number(match[2])};
}
function formatYearMonth(year,month){
  return `${year<0?'-':''}${String(Math.abs(year)).padStart(4,'0')}-${String(month).padStart(2,'0')}`;
}
export function monthDays(month){
  const parsed=parseYearMonth(month);
  if(!parsed)return 0;
  const {year,month:m}=parsed;
  if(m===2)return (year%4===0&&(year%100!==0||year%400===0))?29:28;
  return [4,6,9,11].includes(m)?30:31;
}
export function addMonth(month,n){
  const parsed=parseYearMonth(month);
  if(!parsed||!Number.isInteger(n))return month;
  const total=parsed.year*12+(parsed.month-1)+n;
  const targetYear=Math.floor(total/12);
  const targetMonth=((total%12)+12)%12+1;
  return formatYearMonth(targetYear,targetMonth);
}
export function validDate(date){return typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&!isNaN(Date.parse(date))&&new Date(date+'T12:00:00Z').toISOString().slice(0,10)===date;}
export function gradeOn(date,profile){if(profile.endDate&&date>profile.endDate)return 0;let grade=0;profile.gradeDates.forEach((from,i)=>{if(from&&from<=date)grade=i+1;});return grade;}
export function activeGradesIn(month,profile){
  const grades=new Set();let firstActiveDate=null;
  for(let d=1;d<=monthDays(month);d++){
    const date=`${month}-${String(d).padStart(2,'0')}`,grade=gradeOn(date,profile);
    if(grade){if(!firstActiveDate)firstActiveDate=date;grades.add(grade);}
  }
  return {grades:[...grades],firstActiveDate};
}
// Días especiales que admite un mes trabajado: 24, 25 y 31 de diciembre o 1 y 6
// de enero, y solo dentro de la residencia. En otros meses no hay ninguno.
export function specialDaysIn(month,profile){
  return Object.keys(SPECIAL_DAYS).filter(day=>day.slice(0,2)===month.slice(5,7))
    .map(day=>`${month.slice(0,4)}-${day}`).filter(date=>gradeOn(date,profile)>0);
}
export function specialDayLabel(date){
  if(!validDate(date))return date;
  return `${Number(date.slice(8,10))} de ${MONTHS_ES[Number(date.slice(5,7))-1]}`;
}
export function fixedAt(date,grade,overrides={}){
  if(!grade)return {salary:0,training:0,total:0};
  const salary=overrides.salary??(date>='2027-01-01'?SALARY_2027:SALARY_2026);
  const training=overrides.training??(date>='2027-01-01'?round(salary*TRAINING_2027[grade-1]):TRAINING_2026[grade-1]);
  return {salary,training,total:round(salary+training)};
}
export function fixedFor(month,profile,overrides={}){
  let salary=0,training=0,activeDays=0;const days=monthDays(month);
  for(let d=1;d<=days;d++){
    const date=`${month}-${String(d).padStart(2,'0')}`, grade=gradeOn(date,profile), f=fixedAt(date,grade,overrides);
    salary+=Math.round(f.salary*100);training+=Math.round(f.training*100);if(grade)activeDays++;
  }
  salary=round(salary/(100*days));training=round(training/(100*days));
  return {salary,training,total:round(salary+training),activeDays,days,contributionDays:activeDays===days?30:activeDays};
}
// Supuesto explícito: dic–may / jun–nov, ponderado por días y grados.
// Se valoran los grados a la fecha de la paga, no a su antigua tarifa histórica.
export function extraFor(month,profile,overrides={}){
  if(!parseYearMonth(month)||!['06','12'].includes(month.slice(-2))||(profile.endDate&&month+'-01'>profile.endDate))return 0;
  const payDate=month+'-01',currentGrade=gradeOn(payDate,profile);
  let total=0,days=0;
  for(let k=-6;k<0;k++){
    const m=addMonth(month,k);
    for(let d=1;d<=monthDays(m);d++){
      const grade=gradeOn(`${m}-${String(d).padStart(2,'0')}`,profile);
      const dayOverrides=grade===currentGrade?overrides:{salary:overrides.salary??null,training:null};
      total+=fixedAt(payDate,grade,dayOverrides).total;days++;
    }
  }
  return round(total/days);
}
// Devengo anualizado: dos mensualidades del fijo vigente /12, no solo extras
// pagadas en el año natural. Estimación editable cuando hay cambios de curso.
export function prorataFor(month,profile,overrides={}) {
  return round(fixedFor(month,profile,overrides).total*2/12);
}
export function rateFor(date,grade,mode,manual=null,hours=0,projectGuardIncrease2027=true){
  if(!Object.hasOwn(MODES,mode))return {rate:null,status:'error',reason:'Modalidad de guardia no válida.'};
  if(!grade)return {rate:null,status:'manual',reason:'La fecha trabajada queda fuera del período de residencia. Revisa la fecha o el perfil.'};
  if(manual!==null)return {rate:manual,status:'manual',source:null,from:date};
  const table=GUARD_TABLES.filter(t=>t.from<=date).at(-1);
  if(!table||date>'2027-12-31')return {rate:null,status:'manual',reason:'Fecha fuera de las tablas 2026–2027: introduce tarifa manual.'};
  const projected=table.from==='2027-01-01'&&projectGuardIncrease2027;
  const hourly=kind=>projected?round(table[kind][grade-1]*(1+GENERAL_INCREASE_2027)):table[kind][grade-1];
  const projection=projected?{projectionRule:'guardUpdate2027'}:{};
  if(mode==='special'||mode==='locatedSpecial'){
    if(!Object.hasOwn(SPECIAL_DAYS,date.slice(5))){
      return {rate:null,status:'manual',reason:'Para esta fecha no consta tarifa MIR especial automática. Revisa el día o introduce una tarifa contrastada.'};
    }
    if(hours===24&&['2026-01-01','2026-01-06'].includes(date)){
      const shiftAmount=round(SPECIAL_SHIFT_JAN_2026[grade-1]*(mode==='special'?1:0.5));
      return {shiftAmount,rate:shiftAmount/24,status:'publicada',source:'salary',from:'2026-01-01'};
    }
    return {rate:hourly('holiday')*(mode==='special'?2:1),status:projected?'provisional':'derivada',source:table.source,specialRule:'specialGuards',from:table.from,...projection};
  }
  const located=mode.startsWith('located'), kind=mode.toLowerCase().includes('holiday')?'holiday':'labour';
  // Se conserva la media céntima del 50% hasta redondear el importe del concepto.
  return {rate:hourly(kind)*(located?.5:1),status:projected?'provisional':table.status,source:table.source,from:table.from,...projection};
}
export function validate(state){
  const errors=[];
  if(!validShape(state))return ['La configuración está incompleta o contiene datos no válidos.'];
  if(!/^202[67]-(0[1-9]|1[0-2])$/.test(state.month))errors.push('Elige un mes entre enero de 2026 y diciembre de 2027.');
  const dates=state.profile.gradeDates;
  if(state.profile.endDate&&(!validDate(state.profile.endDate)||state.profile.endDate<dates[0]))errors.push('Revisa la fecha de fin de residencia.');
  if(dates.length!==5||!dates[0]||dates.some(d=>d&&!validDate(d)))errors.push('Revisa las fechas de inicio de cada curso.');
  let previous='';let gap=false;
  for(const date of dates){if(!date){gap=true;continue;}if(gap||date<=previous)errors.push('Los cursos deben tener fechas consecutivas y crecientes, sin huecos.');previous=date;}
  if(![0,1,2].includes(state.delay))errors.push('El retraso de pago debe ser 0, 1 o 2 meses.');
  const check=(value,label,max=1000000)=>{if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>max)errors.push(`Revisa ${label}: debe ser un número entre 0 y ${max}.`);};
  for(const [date,entry]of Object.entries(state.specialDays)){
    const label=`${specialDayLabel(date)} de ${date.slice(0,4)}`;
    if(!['',...SPECIAL_MODES].includes(entry.mode))errors.push(`Revisa la guardia del ${label}.`);
    if(entry.mode!=='')check(entry.hours,`horas del ${label}`,24);
  }
  const checkCents=(value,label)=>{if(value!==null&&Number.isFinite(value)&&Number.isFinite(Math.abs(value)*100)&&round(value)!==value)errors.push(`Revisa ${label}: admite hasta dos decimales.`);};
  const overrideLabel=key=>['tax','ss'].includes(key)?fieldLabel(key):`ajuste de ${fieldLabel(key)}`;
  const forecastLabel=key=>['grossOverride','ssOverride'].includes(key)?fieldLabel(key):`previsión de ${fieldLabel(key)}`;
  for(const [key,value]of Object.entries(state.hours))check(value,`horas de ${fieldLabel(key)}`,744);
  for(const [key,value]of Object.entries(state.overrides))if(value!==null)check(value,overrideLabel(key),key==='tax'?100:1000000);
  for(const [key,value]of Object.entries(state.profile.forecast))if(value!==null)check(value,forecastLabel(key));
  if(state.profile.accumulated.enabled)for(const [key,value]of Object.entries(state.profile.accumulated))if(['gross','withheld'].includes(key))check(value,fieldLabel(key));
  if(state.overrides.tax===null&&state.profile.accumulated.enabled&&state.profile.accumulated.year!==Number(state.month.slice(0,4)))errors.push('Los acumulados pertenecen a otro año. Cámbialos o desactívalos.');
  if(state.vacation.enabled){check(state.vacation.average,'media vacacional');check(state.vacation.fraction,'fracción de vacaciones',1);}
  check(state.otherGross,'otros devengos');check(state.otherDeductions,'otros descuentos');
  for(const key of ['tax','ss','salary','training','extra','prorata'])checkCents(state.overrides[key],overrideLabel(key));
  for(const key of ['specialGross','otherGross','grossOverride','ssOverride'])checkCents(state.profile.forecast[key],forecastLabel(key));
  if(state.profile.accumulated.enabled)for(const key of ['gross','withheld'])checkCents(state.profile.accumulated[key],fieldLabel(key));
  if(state.vacation.enabled)checkCents(state.vacation.average,'media vacacional');
  checkCents(state.otherGross,'otros devengos');checkCents(state.otherDeductions,'otros descuentos');
  if(![1.55,1.6].includes(state.profile.unemploymentRate))errors.push('Revisa el tipo de desempleo.');
  if(!['2','3'].includes(state.profile.situation))errors.push('Selecciona una situación fiscal admitida.');
  for(const row of state.rows){
    if(!validDate(row.date)||row.date.slice(0,7)>state.month)errors.push('Cada tramo debe tener una fecha trabajada válida, anterior o igual al mes de cobro.');
    if(!Object.hasOwn(MODES,row.mode))errors.push('Modalidad de guardia no válida.');
    check(row.hours,'horas del tramo',744);if(row.rate!==null)check(row.rate,'tarifa del tramo');
  }
  return [...new Set(errors)];
}
export function guardRows(state){
  const worked=addMonth(state.month,-state.delay);
  const {firstActiveDate}=activeGradesIn(worked,state.profile);
  const date=firstActiveDate??(worked+'-01');
  const general=['labour','holiday'].map(mode=>({date,mode,hours:state.hours[mode],rate:state.overrides[mode],aggregate:true}));
  const special=specialDaysIn(worked,state.profile).filter(day=>state.specialDays[day]?.mode).map(day=>{
    const {mode,hours}=state.specialDays[day];
    return {date:day,mode,hours,rate:state.overrides[mode],specialDay:true};
  });
  return [...general,...special,...state.rows].map(row=>{
    const grade=gradeOn(row.date,state.profile),rate=rateFor(row.date,grade,row.mode,row.rate,row.hours,state.projectGuardIncrease2027);
    return {...row,grade,...rate,gross:rate.shiftAmount??(rate.rate===null?null:round(row.hours*rate.rate))};
  }).filter(row=>row.hours>0);
}
function summedContributions(list){
  const result={common:0,unemployment:0,training:0,mei:0,solidarity:0,total:0};
  for(const part of list)for(const key of Object.keys(result))result[key]=round(result[key]+part[key]);
  return result;
}
export function monthlyRaw(state){
  const year=Number(state.month.slice(0,4)), p=state.profile, o=state.overrides;
  const fixed=fixedFor(state.month,p,o),rows=guardRows(state),warnings=[],errors=[];
  rows.forEach(r=>{if(r.gross===null)errors.push(r.reason);});
  const guards=round(rows.reduce((sum,r)=>sum+(r.gross??0),0));
  const specialGuards=round(rows.filter(r=>SPECIAL_MODES.includes(r.mode)).reduce((sum,r)=>sum+(r.gross??0),0));
  const ordinaryGuards=round(guards-specialGuards);
  const extra=o.extra??extraFor(state.month,p,o);
  const vacation=state.vacation.enabled?round(state.vacation.average*state.vacation.fraction):0;
  const prorata=o.prorata??(fixed.activeDays?prorataFor(state.month,p,o):0);
  const grouped=new Map();for(const row of rows){const m=row.date.slice(0,7);grouped.set(m,round((grouped.get(m)??0)+(row.gross??0)));}
  const current=contributionFor({fixed:fixed.total,prorata,other:vacation+state.otherGross,guards:grouped.get(state.month)??0,year,unemploymentRate:p.unemploymentRate,contributionDays:fixed.contributionDays});
  const parts=[{...current,month:state.month,kind:'Mes actual'}];
  for(const [month,gross]of grouped){
    if(month===state.month)continue;
    if(month<'2026-01'){
      if(gross>0){
        if(o.ss===null)errors.push('Guardias anteriores a 2026: introduce las cotizaciones totales manuales de esta nómina.');
        warnings.push('La cotización de las guardias anteriores a 2026 requiere datos del período original.');
      }
      continue;
    }
    const previous=fixedFor(month,p);const priorProrata=prorataFor(month,p);
    parts.push({...contributionIncrement({fixed:previous.total,prorata:priorProrata,guards:gross,year:Number(month.slice(0,4)),unemploymentRate:p.unemploymentRate,contributionDays:previous.contributionDays}),month,kind:'Incremento por guardias'});
  }
  const contributions=summedContributions(parts),ss=o.ss??contributions.total;
  const gross=round(fixed.total+guards+extra+vacation+state.otherGross);
  if(fixed.activeDays>0&&fixed.activeDays<fixed.days)warnings.push('Alta o cese durante el mes: fijo proporcional a los días naturales de alta y topes de cotización ajustados a esos días.');
  if(!fixed.activeDays&&(vacation+state.otherGross+prorata)>0&&o.ss===null)errors.push('Hay devengos sin período de alta en el mes de cobro. Introduce las cotizaciones totales de la nómina.');
  if(p.endDate&&state.month===p.endDate.slice(0,7))warnings.push('Mes de cese. Añade la parte pendiente de paga extra y los demás conceptos del finiquito según la liquidación de tu centro.');
  if(rows.some(r=>r.aggregate&&activeGradesIn(r.date.slice(0,7),p).grades.length>1))errors.push('Hay un cambio de curso en el mes trabajado. Pon las horas generales a cero y reparte las horas en tramos con fecha antes y después del cambio.');
  if(extra>0&&o.extra===null)warnings.push('Paga extra provisional: se ponderan los cursos de diciembre–mayo o junio–noviembre por días, a importes de la fecha de paga. Confirma el período con tu centro o ajusta el importe.');
  if(o.ss===null)warnings.push('Cotización estimada: prorrata provisional = dos mensualidades del fijo vigente / 12 (devengo anualizado). Los incrementos de guardias se imputan a su mes trabajado; otros devengos previos pueden cambiar sus topes.');
  if(p.unemploymentRate===1.55&&o.ss===null)warnings.push('Desempleo: aplicas el 1,55 % de trabajador por un supuesto específico, como discapacidad reconocida de al menos el 33 %. El contrato MIR temporal ordinario tiene el 1,60 % en 2026.');
  if(year===2027)warnings.push('Proyección 2027: sueldo base estimado con el incremento estatal del 4,5 % sobre la tabla de 2026, pendiente del cierre del IPC y de la tabla SERMAS. Tope máximo de cotización publicado en el RDL 46/2026 (5.340,90 €) y tipos prorrogados; bases mínimas y reparto de solidaridad pendientes de orden anual. IRPF según algoritmo AEAT 2027 publicado (16/12/2026). MEI y mínimos formativos tienen reglas publicadas.');
  if(state.rows.some(row=>SPECIAL_MODES.includes(row.mode)&&row.hours>0))warnings.push('Hay tramos con modalidad especial de una versión anterior. Los días especiales tienen ahora su propio bloque cuando el mes trabajado es diciembre o enero: no repitas esas guardias.');
  if(rows.some(row=>row.projectionRule))warnings.push('Guardias 2027: estimación con un 4,5 % sobre la tabla de julio del BOCM, pendiente de la tabla definitiva del SERMAS. Puedes comparar sin esta actualización en el selector de guardias.');
  if(state.month>='2027-09')warnings.push('Desde septiembre de 2027 cambia la normativa de jornada. Estas horas mensuales no certifican descansos ni límites por guardia y no se recortan automáticamente.');
  return {fixed,rows,guards,ordinaryGuards,specialGuards,extra,vacation,prorata,parts,contributions,ss,gross,warnings,errors};
}
// Previsión de cobros del año: no se almacena historial de nóminas. Las horas
// anuales se distribuyen uniformemente entre los meses con residencia activa.
export function annualForecast(state){
  const year=Number(state.month.slice(0,4)),p=state.profile,f=p.forecast;
  const activeIn=calendarYear=>Array.from({length:12},(_,i)=>`${calendarYear}-${String(i+1).padStart(2,'0')}`).filter(month=>
    month+'-01'<=(p.endDate||'9999-12-31')&&month+'-'+monthDays(month)>=p.gradeDates[0]);
  const active=activeIn(year),previousActive=activeIn(year-1);
  let gross=0,ss=0;
  for(let i=1;i<=12;i++){
    const month=`${year}-${String(i).padStart(2,'0')}`,fixed=fixedFor(month,p),worked=addMonth(month,-state.delay);
    const workedMonths=worked.slice(0,4)===month.slice(0,4)?active:previousActive;
    const rows=[];
    // En enero de 2026 no se inventan tarifas 2025: entradas de diciembre se
    // incorporan con el campo otros ingresos o la previsión manual anual.
    const activeDays=Array.from({length:monthDays(worked)},(_,d)=>gradeOn(`${worked}-${String(d+1).padStart(2,'0')}`,p)).filter(Boolean).length;
    if(worked>='2026-01'&&activeDays){
      for(const mode of ['labour','holiday','locatedLabour','locatedHoliday']){
        const hours=f[mode]/workedMonths.length;
        // Reparto uniforme por días para respetar promociones dentro del mes.
        for(let day=1;day<=monthDays(worked);day++){
          const date=`${worked}-${String(day).padStart(2,'0')}`,grade=gradeOn(date,p);
          if(grade)rows.push({date,mode,hours:hours/activeDays,rate:null});
        }
      }
    }
    let guards=0;for(const row of rows){const rate=rateFor(row.date,gradeOn(row.date,p),row.mode,null,0,state.projectGuardIncrease2027);guards+=row.hours*(rate.rate??0);}guards=round(guards);
    // Importes anuales cobrados: repartir solo en meses con actividad evita
    // dejar parte del bruto fuera de las bases en años de alta o finalización.
    const other=active.includes(month)?(f.specialGross+f.otherGross)/Math.max(active.length,1):0;
    const extra=extraFor(month,p);
    gross+=fixed.total+extra+guards+other;
    if(fixed.activeDays){
      const cur=contributionFor({fixed:fixed.total,prorata:prorataFor(month,p),other,guards:state.delay===0?guards:0,year,unemploymentRate:p.unemploymentRate,contributionDays:fixed.contributionDays});ss+=cur.total;
    }
    if(state.delay>0&&guards){const prior=fixedFor(worked,p);ss+=contributionIncrement({fixed:prior.total,prorata:prorataFor(worked,p),other:(f.specialGross+f.otherGross)/workedMonths.length,guards,year:Number(worked.slice(0,4)),unemploymentRate:p.unemploymentRate,contributionDays:prior.contributionDays}).total;}
  }
  if(!active.length)gross+=f.specialGross+f.otherGross;
  return {activeMonths:active.length,gross:f.grossOverride??round(gross),ss:f.ssOverride??round(ss),automaticGross:round(gross),automaticSS:round(ss)};
}
export function calculate(state){
  const errors=validate(state);if(errors.length)return {errors};
  if(!state.configured)return {errors:['Completa y guarda tu configuración para calcular.']};
  const raw=monthlyRaw(state),annual=annualForecast(state),warnings=[...raw.warnings];errors.push(...raw.errors);
  if(state.overrides.tax===null&&!state.profile.supported)errors.push('Tu situación fiscal no está cubierta. Introduce un porcentaje de IRPF manual.');
  if(state.overrides.tax===null&&annual.gross<round(raw.gross+(state.profile.accumulated.enabled?state.profile.accumulated.gross:0)))errors.push('La previsión anual debe cubrir esta nómina y el bruto ya acumulado. Corrige la previsión o introduce un IRPF manual.');
  if(state.overrides.tax===null&&annual.ss>annual.gross)errors.push('Las cotizaciones anuales no pueden superar el bruto anual.');
  if(annual.activeMonths===0&&(state.profile.forecast.specialGross+state.profile.forecast.otherGross)>0&&state.profile.forecast.ssOverride===null&&state.overrides.tax===null)errors.push('Sin meses activos, introduce las cotizaciones anuales manuales de los ingresos previstos.');
  const accum=state.profile.accumulated;
  if(state.overrides.tax===null&&accum.enabled&&(accum.gross>=annual.gross||accum.withheld>accum.gross))errors.push('Revisa los acumulados: debe quedar bruto pendiente y las retenciones no pueden superar lo cobrado.');
  if(errors.length)return {...raw,annual,errors:[...new Set(errors)],warnings};
  const tax=estimateTax({year:Number(state.month.slice(0,4)),gross:annual.gross,contributions:annual.ss,situation:state.profile.situation,minimumRate:15,accumulatedGross:accum.enabled?accum.gross:0,accumulatedWithheld:accum.enabled?accum.withheld:0,regularize:accum.enabled});
  const rate=state.overrides.tax??tax.rate,withheld=round(raw.gross*rate/100),net=round(raw.gross-raw.ss-withheld-state.otherDeductions);
  if(accum.enabled&&state.overrides.tax===null)warnings.push('IRPF con acumulados: estimación del porcentaje restante. No reproduce todas las causas y límites de una regularización legal de la AEAT.');
  if(state.overrides.tax===null)warnings.push('IRPF: estimación según el algoritmo de retenciones AEAT para el supuesto admitido, con mínimo del 15 % por relación laboral especial.');
  if(Number(state.month.slice(0,4))===2026&&state.delay>0)warnings.push('Previsión fiscal 2026: incorpora los cobros de guardias de 2025 en «Otros ingresos anuales», o ajusta el bruto y cotizaciones anuales. No se inventan tarifas anteriores.');
  if(state.month.startsWith('2027')&&state.delay>0)warnings.push('Previsión fiscal 2027: para las guardias cobradas con retraso desde 2026 se utiliza el mismo patrón anual, distribuido entre los meses activos de 2026. Si difiere, ajusta la previsión.');
  if(raw.rows.length||state.otherGross||state.vacation.enabled||Object.values(state.overrides).some(v=>v!==null))warnings.push('Las horas y los ajustes de esta nómina se aplican al mes seleccionado. Actualiza también el patrón anual si cambian tus ingresos o cotizaciones previstos.');
  if(annual.gross<raw.gross)warnings.push('El bruto de este mes supera la previsión anual: revisa tu previsión fiscal.');
  const result={...raw,annual,tax,rate,withheld,net,otherDeductions:state.otherDeductions,warnings:[...new Set(warnings)],errors:[]};
  if(!receiptBalances(result,state))return {errors:['Los conceptos y las deducciones no concilian al céntimo. Revisa los datos.']};
  return result;
}
