import {SPECIAL_DAYS,SPECIAL_DATES,SPECIAL_MODES,defaultSpecialHours} from './rules.js';
export const STORAGE_KEY = 'mi-nomina-mir-madrid-lite.v1';
export function defaultState() {
  return {
    version:1, configured:false,
    profile:{endDate:'',gradeDates:['2026-01-01','2027-01-01','2028-01-01','2029-01-01','2030-01-01'], situation:'3', supported:true, unemploymentRate:1.6,
      forecast:{labour:0,holiday:0,locatedLabour:0,locatedHoliday:0,specialGross:0,otherGross:0,grossOverride:null,ssOverride:null},
      accumulated:{enabled:false,year:2026,gross:0,withheld:0}},
    month:'2026-11', delay:1, projectGuardIncrease2027:true,
    hours:{labour:0,holiday:0}, rows:[],
    // Modalidad y horas de la guardia de cada día especial fechado ('' si no hay).
    // Por defecto 24 h hasta agosto de 2027 y 17 h desde septiembre de 2027.
    specialDays:Object.fromEntries(SPECIAL_DATES.map(date=>[date,{mode:'',hours:defaultSpecialHours(date)}])),
    overrides:{tax:null,ss:null,salary:null,training:null,extra:null,prorata:null,labour:null,holiday:null,special:null,locatedSpecial:null},
    vacation:{enabled:false,average:0,fraction:1}, otherGross:0,otherDeductions:0,
  };
}
export function saveState(state, storage) {
  try {storage??=globalThis.localStorage;storage.setItem(STORAGE_KEY,JSON.stringify(state));return true;} catch {return false;}
}
export function loadState(storage) {
  try {
    storage??=globalThis.localStorage;
    const raw=storage.getItem(STORAGE_KEY);
    if(!raw)return {state:defaultState(),error:false};
    const s=JSON.parse(raw), d=defaultState();
    // Conserva los escenarios v1 previos y solo añade los campos nuevos.
    if(s?.version===1&&!Object.hasOwn(s,'projectGuardIncrease2027'))s.projectGuardIncrease2027=d.projectGuardIncrease2027;
    if(s?.version===1&&!Object.hasOwn(s,'specialDays'))s.specialDays=d.specialDays;
    else if(s?.version===1&&s.specialDays&&typeof s.specialDays==='object'&&!Array.isArray(s.specialDays)){
      const keys=Object.keys(s.specialDays);
      if(keys.some(k=>Object.hasOwn(SPECIAL_DAYS,k))){
        if(keys.some(k=>!Object.hasOwn(SPECIAL_DAYS,k)&&!SPECIAL_DATES.includes(k)))throw Error();
        const migrated=defaultState().specialDays;
        const explicit=new Set();
        for(const [key,val]of Object.entries(s.specialDays)){
          if(!SPECIAL_DATES.includes(key))continue;
          if(!validShape(val,{mode:'',hours:0}))throw Error();
          migrated[key]={...val};
          explicit.add(key);
        }
        const canShift=typeof s.month==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s.month)&&[0,1,2].includes(s.delay);
        let workedYear='',workedMonth='',workedInRange=false;
        if(canShift){
          const total=Number(s.month.slice(0,4))*12+(Number(s.month.slice(5,7))-1)-s.delay;
          const wy=Math.floor(total/12),wm=((total%12)+12)%12+1;
          workedYear=String(wy).padStart(4,'0');
          workedMonth=String(wm).padStart(2,'0');
          workedInRange=wy===2026||wy===2027;
        }
        for(const [day,mode]of Object.entries(s.specialDays)){
          if(!Object.hasOwn(SPECIAL_DAYS,day))continue;
          if(typeof mode!=='string')throw Error();
          if(!mode||!canShift)continue;
          let fullDate=null;
          if(day.slice(0,2)===workedMonth)fullDate=`${workedYear}-${day}`;
          else if(!workedInRange)fullDate=`${s.month.slice(0,4)}-${day}`;
          else continue;
          if(!fullDate||!Object.hasOwn(migrated,fullDate))throw Error();
          if(!explicit.has(fullDate))migrated[fullDate]={mode,hours:defaultSpecialHours(fullDate)};
        }
        s.specialDays=migrated;
      }else{
        if(keys.some(k=>!SPECIAL_DATES.includes(k)))throw Error();
        for(const date of SPECIAL_DATES)if(!Object.hasOwn(s.specialDays,date))s.specialDays[date]={mode:'',hours:defaultSpecialHours(date)};
      }
    }
    if(s?.version===1&&s.overrides&&typeof s.overrides==='object')for(const mode of SPECIAL_MODES)if(!Object.hasOwn(s.overrides,mode))s.overrides[mode]=null;
    if(!validShape(s,d))throw Error();
    return {state:s,error:false};
  } catch {return {state:defaultState(),error:true};}
}
export function clearState(storage){storage??=globalThis.localStorage;storage.removeItem(STORAGE_KEY);return defaultState();}

// Rechaza objetos incompletos o manipulados: undefined no puede convertirse
// silenciosamente en "automático" ni eludir una condición de seguridad fiscal.
export function validShape(s,d=defaultState()) {
  if(!s||typeof s!=='object'||Array.isArray(s))return false;
  for(const [key,value]of Object.entries(d)){
    if(!(key in s))return false;
    const actual=s[key];
    if(value===null){if(actual!==null&&(typeof actual!=='number'||!Number.isFinite(actual)))return false;}
    else if(Array.isArray(value)){
      if(!Array.isArray(actual))return false;
      if(key==='gradeDates'&&(actual.length!==5||actual.some(x=>typeof x!=='string')))return false;
      if(key==='rows'&&(actual.length>100||actual.some(row=>!validShape(row,{date:'',mode:'',hours:0,rate:null}))))return false;
    }
    else if(typeof value==='object'){
      if(!validShape(actual,value))return false;
      if(key==='specialDays'&&Object.keys(actual).some(k=>!SPECIAL_DATES.includes(k)))return false;
    }
    else if(typeof actual!==typeof value||(typeof actual==='number'&&!Number.isFinite(actual)))return false;
  }
  return s.version===undefined||s.version===1;
}
