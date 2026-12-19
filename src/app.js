import {reconcileReceipt} from './receipt.js';
import {calculate,validate,addMonth,gradeOn,activeGradesIn,rateFor,monthDays,fixedAt,specialDaysIn,specialDayLabel,round} from './engine.js';
import {defaultState,loadState,saveState,clearState} from './state.js';
import {REVIEWED,SOURCES,MODES,ROW_MODES,SPECIAL_DAYS,SPECIAL_MODES,defaultSpecialHours} from './rules.js';
const $=id=>document.getElementById(id);
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',useGrouping:'always'}).format(n);
const number=n=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:20}).format(n);
const monthLabel=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(m)?new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-15T12:00:00Z')):'Mes pendiente';
const reviewedLabel=d=>new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
const readNumber=(el,nullable=false)=>el.validity?.badInput?NaN:el.value===''?(nullable?null:NaN):Number(el.value);
const validMonth=m=>/^202[67]-(0[1-9]|1[0-2])$/.test(m);
const workedMonthOf=()=>validMonth(state.month)?addMonth(state.month,-state.delay):null;
const parsed=loadState();let state=parsed.state;
let storageError=parsed.error;
let lastSpecialWorked=null;
$('reviewed-date').textContent=`Revisión: ${reviewedLabel(REVIEWED)}`;
const overrideLabels={tax:'IRPF (%)',ss:'Cotizaciones totales (€)',salary:'Sueldo mensual (€)',training:'Complemento formativo mensual (€)',extra:'Paga extra (€)',prorata:'Prorrata mensual de extras para cotización (€)',labour:'Tarifa presencial laborable (€/h)',holiday:'Tarifa presencial sábado, domingo o festivo (€/h)'};
const forecastLabels={labour:'Horas laborables al año',holiday:'Horas sábados, domingos y festivos al año',locatedLabour:'Horas localizadas laborables al año',locatedHoliday:'Horas localizadas sábados, domingos y festivos al año',specialGross:'Importe anual de guardias especiales (€)',otherGross:'Otros ingresos anuales sujetos (€)'};
function numericInput(id,label,nullable=false,max=1000000,step='0.01'){return `<div class="${nullable?'override-field':'number-field'}"><label for="${id}">${esc(label)}</label><input id="${id}" type="number" min="0" max="${max}" step="${step}" inputmode="decimal" ${nullable?'placeholder="Automático"':''}>${nullable?`<span class="override-meta"><span id="${id}-status" class="tag">Automático</span><button type="button" data-reset="${id}">Volver a automático</button></span>`:''}</div>`;}
$('grade-dates').innerHTML=Array.from({length:5},(_,i)=>`<label>Inicio de R${i+1}<input id="grade-${i}" type="date" ${i===0?'required':''}></label>`).join('');
$('forecast-fields').innerHTML=Object.entries(forecastLabels).map(([key,label])=>numericInput('forecast-'+key,label)).join('');
$('forecast-overrides').innerHTML=numericInput('forecast-grossOverride','Bruto anual total previsto (€)',true)+numericInput('forecast-ssOverride','Cotizaciones anuales previstas (€)',true);
$('overrides').innerHTML=Object.entries(overrideLabels).map(([key,label])=>numericInput('override-'+key,label,true,key==='tax'?100:1000000,['labour','holiday'].includes(key)?'any':'0.01')).join('');
const specialModeLabels={special:'Presencial',locatedSpecial:'Localizada'};
const specialChoices={'':'Sin guardia',...specialModeLabels};
// Los cinco días se crean una vez; refresh() solo muestra los del mes trabajado.
$('special-rows').innerHTML=Object.entries(SPECIAL_DAYS).map(([day,name])=>`<div id="day-${day}" class="dia-especial" hidden>
  <p id="day-${day}-name" class="dia-fecha"><strong>${esc(name)}</strong><span id="day-${day}-date">${esc(specialDayLabel(day))}</span></p>
  <div class="opciones" role="radiogroup" aria-labelledby="day-${day}-name">${Object.entries(specialChoices).map(([mode,label])=>
    `<label class="opcion"><input type="radio" name="special-${day}" value="${mode}" data-day="${day}">${label}</label>`).join('')}</div>
  <label class="dia-horas"><span>Horas</span><input id="day-${day}-hours" type="number" min="0" max="24" step="0.01" inputmode="decimal" data-day-hours="${day}"></label>
  <p id="day-${day}-result" class="row-result"></p>
</div>`).join('');
$('special-overrides').innerHTML=SPECIAL_MODES.map(mode=>numericInput('override-'+mode,`${specialModeLabels[mode]} (€/h)`,true,1000000,'any')).join('');
$('sources').innerHTML=Object.entries(SOURCES).map(([key,s])=>`<div class="source"><div><a href="${s.url}" target="_blank" rel="noreferrer">${esc(s.title)}</a><p>${esc(s.location)}</p></div><div><span class="tag${s.status==='provisional'?' provisional':''}">${s.status==='provisional'?'Provisional':'Publicada'}</span><p>Efectos: ${esc(s.from)}</p></div></div>`).join('');
const documentLabels={gross:'Total devengado (€)',ss:'Cuotas del trabajador a la Seguridad Social (€)',
  withheld:'IRPF retenido (€)',otherDeductions:'Demás descuentos (€)',declaredNet:'Líquido que figura en el recibo (€), opcional'};
$('document-fields').innerHTML=Object.entries(documentLabels).map(([key,label])=>
  `<label>${label}<input id="document-${key}" type="number" step="0.01" inputmode="decimal" ${key==='declaredNet'?'':'required'}></label>`).join('');
$('document-fields').addEventListener('input',()=>refresh(false));
$('receipt-mode').addEventListener('change',()=>refresh(false));
const bindings=new Map();
function bind(id,get,set,kind='number'){
  bindings.set(id,{get,set,kind});
  $(id).addEventListener(kind==='checkbox'||kind==='string'?'change':'input',()=>{
    const element=$(id),value=kind==='checkbox'?element.checked:kind==='string'?element.value:readNumber(element,kind==='nullable');
    set(value);refresh();
  });
}
for(let i=0;i<5;i++)bind('grade-'+i,()=>state.profile.gradeDates[i],v=>state.profile.gradeDates[i]=v,'string');
bind('end-date',()=>state.profile.endDate,v=>state.profile.endDate=v,'string');
bind('month',()=>state.month,v=>{state.month=v;},'string');
bind('delay',()=>state.delay,v=>state.delay=v);
bind('project-guard-increase-2027',()=>state.projectGuardIncrease2027,v=>state.projectGuardIncrease2027=v,'checkbox');
bind('situation',()=>state.profile.situation,v=>state.profile.situation=v,'string');
bind('unemployment',()=>state.profile.unemploymentRate,v=>state.profile.unemploymentRate=v);
bind('supported',()=>state.profile.supported,v=>state.profile.supported=v,'checkbox');
for(const key of ['labour','holiday'])bind('hours-'+key,()=>state.hours[key],v=>state.hours[key]=v);
for(const key of Object.keys(forecastLabels))bind('forecast-'+key,()=>state.profile.forecast[key],v=>state.profile.forecast[key]=v);
for(const key of ['grossOverride','ssOverride'])bind('forecast-'+key,()=>state.profile.forecast[key],v=>state.profile.forecast[key]=v,'nullable');
for(const key of [...Object.keys(overrideLabels),...SPECIAL_MODES])bind('override-'+key,()=>state.overrides[key],v=>state.overrides[key]=v,'nullable');
$('special-rows').addEventListener('change',event=>{
  const e=event.target;if(!e.dataset.day)return;
  const worked=workedMonthOf(),fullDate=worked?`${worked.slice(0,4)}-${e.dataset.day}`:null;
  if(!fullDate||!Object.hasOwn(state.specialDays,fullDate))return;
  state.specialDays[fullDate].mode=e.value;refresh();
});
$('special-rows').addEventListener('input',event=>{
  const e=event.target;if(!e.dataset.dayHours)return;
  const worked=workedMonthOf(),fullDate=worked?`${worked.slice(0,4)}-${e.dataset.dayHours}`:null;
  if(!fullDate||!Object.hasOwn(state.specialDays,fullDate))return;
  state.specialDays[fullDate].hours=readNumber(e,false);refresh();
});
bind('accumulated-enabled',()=>state.profile.accumulated.enabled,v=>state.profile.accumulated.enabled=v,'checkbox');
bind('accumulated-year',()=>state.profile.accumulated.year,v=>state.profile.accumulated.year=v);
bind('accumulated-gross',()=>state.profile.accumulated.gross,v=>state.profile.accumulated.gross=v);
bind('accumulated-withheld',()=>state.profile.accumulated.withheld,v=>state.profile.accumulated.withheld=v);
bind('vacation-enabled',()=>state.vacation.enabled,v=>state.vacation.enabled=v,'checkbox');
bind('vacation-average',()=>state.vacation.average,v=>state.vacation.average=v);
bind('vacation-fraction',()=>state.vacation.fraction,v=>state.vacation.fraction=v);
bind('other-gross',()=>state.otherGross,v=>state.otherGross=v);
bind('other-deductions',()=>state.otherDeductions,v=>state.otherDeductions=v);
function fill(){
  for(const [id,b]of bindings){if(b.kind==='checkbox')$(id).checked=b.get();else $(id).value=b.get()??'';}
  lastSpecialWorked=null;
  $('special-rates').open=SPECIAL_MODES.some(mode=>state.overrides[mode]!==null);
  const grade=gradeOn(state.month+'-01',state.profile)||1;
  $('anchor-grade').value=grade;$('anchor-date').value=state.profile.gradeDates[grade-1];
  $('profile-panel').open=!state.configured;renderRows();
}
function renderRows(){
  // Una fila especial de una versión anterior conserva su modalidad hasta que se cambie.
  const modesFor=row=>ROW_MODES.includes(row.mode)?ROW_MODES:[...ROW_MODES,row.mode];
  $('rows').innerHTML=state.rows.map((row,i)=>`<div class="row"><div class="row-head"><strong>Tramo ${i+1}</strong><button type="button" class="text-button" data-remove="${i}" aria-label="Eliminar tramo ${i+1}">Eliminar</button></div><div class="field-grid"><label>Modalidad<select data-row="${i}" data-key="mode">${modesFor(row).map(key=>`<option value="${key}" ${row.mode===key?'selected':''}>${esc(MODES[key])}</option>`).join('')}</select></label><label>Fecha trabajada<input data-row="${i}" data-key="date" type="date" value="${esc(row.date)}" required></label><label>Horas<input data-row="${i}" data-key="hours" type="number" min="0" max="744" step="0.01" value="${esc(row.hours)}"></label><label>Tarifa final (€/h)<input data-row="${i}" data-key="rate" type="number" min="0" max="1000000" step="any" value="${row.rate===null?'':esc(row.rate)}" placeholder="Automática si hay tabla"><span class="override-meta"><span class="tag" id="row-status-${i}"></span><button type="button" data-reset-row="${i}">Volver a automático</button></span></label></div><p id="row-result-${i}" class="row-result"></p></div>`).join('');
}
$('rows').addEventListener('input',event=>{
  const e=event.target;if(!e.hasAttribute('data-row'))return;
  const row=state.rows[Number(e.dataset.row)],key=e.dataset.key;
  row[key]=['date','mode'].includes(key)?e.value:readNumber(e,key==='rate');refresh();
});
$('rows').addEventListener('click',event=>{
  const e=event.target;
  if(e.hasAttribute('data-remove')){state.rows.splice(Number(e.dataset.remove),1);renderRows();refresh();}
  if(e.hasAttribute('data-reset-row')){state.rows[Number(e.dataset.resetRow)].rate=null;renderRows();refresh();}
});
$('add-row').addEventListener('click',()=>{
  if(state.rows.length>=100)return;
  if(!/^202[67]-(0[1-9]|1[0-2])$/.test(state.month))return;
  state.rows.push({date:addMonth(state.month,-state.delay)+'-01',mode:'locatedLabour',hours:0,rate:null});renderRows();refresh();
  $('rows').lastElementChild.querySelector('select').focus();
});
document.addEventListener('click',event=>{
  const id=event.target.dataset.reset;if(!id)return;
  bindings.get(id).set(null);$(id).value='';refresh();
});
$('suggest-dates').addEventListener('click',()=>{
  const date=$('anchor-date').value,grade=Number($('anchor-grade').value);
  if(!date||!$('anchor-date').reportValidity())return;
  const y=Number(date.slice(0,4));
  state.profile.gradeDates=Array.from({length:5},(_,i)=>{
    const targetYear=y+i-grade+1,yearText=String(targetYear).padStart(4,'0'),month=date.slice(5,7),day=Math.min(Number(date.slice(8)),monthDays(`${yearText}-${month}`));
    return `${yearText}-${month}-${String(day).padStart(2,'0')}`;
  });
  for(let i=0;i<5;i++)$('grade-'+i).value=state.profile.gradeDates[i];refresh();
});
for(const id of ['anchor-grade','anchor-date'])$(id).addEventListener('change',()=>$('suggest-dates').click());
$('save-profile').addEventListener('click',()=>{
  const errors=validate(state);if(errors.length){renderErrors(errors);return;}
  state.configured=true;$('profile-panel').open=false;refresh();$('month').focus();
});
$('erase').addEventListener('click',()=>{
  if(!confirm('¿Borrar la configuración y el escenario guardados por esta versión Lite en este navegador?'))return;
  try{state=clearState();storageError=false;}catch{state=defaultState();storageError=true;}
  for(const key of Object.keys(documentLabels))$('document-'+key).value='';
  fill();refresh(false);$('profile-panel').open=true;$('anchor-grade').focus();
  $('storage-status').textContent=storageError?'No se pudo borrar el almacenamiento del navegador.':'Datos de Lite borrados. Puedes empezar de nuevo.';
});
$('reset-month').addEventListener('click',()=>{
  state.overrides=defaultState().overrides;state.rows.forEach(row=>row.rate=null);state.vacation=defaultState().vacation;state.otherGross=0;state.otherDeductions=0;
  fill();$('advanced').open=true;refresh();
});
function renderErrors(errors){$('errors').className=errors.length?'errors':'';$('errors').innerHTML=errors.map(e=>`<p>${esc(e)}</p>`).join('');}
// El origen llega como «Estado · detalle»: el estado se marca aparte para distinguir lo manual y lo provisional.
function origen(text){
  if(!text)return '';
  const cut=text.indexOf(' · '),mark=cut>=0?text.slice(0,cut):text==='Manual'?text:'',rest=cut>=0?text.slice(cut+3):mark?'':text;
  const kind=/^Manual/.test(mark)?'manual':/^(Provisional|Estim)/.test(mark)?'provisional':'';
  return `<small>${mark?`<span class="origen ${kind}">${esc(mark)}</span>${rest?': ':''}`:''}${esc(rest)}</small>`;
}
// Fila del recibo: el importe va en la columna de devengos ('dev') o en la de deducciones ('ded'), siempre en positivo.
function line(label,value,origin='',column='dev'){
  const amount=`<td>${money(value)}</td>`,blank='<td></td>';
  return `<tr><th scope="row">${esc(label)}${origen(origin)}</th>${column==='dev'?amount+blank:blank+amount}</tr>`;
}
function sourceLink(key,label){
  const source=SOURCES[key];
  return `<a href="${esc(source.url)}" target="_blank" rel="noreferrer">${esc(label??source.title)}</a>`;
}
function netProof(result){
  const {gross,ss,rate,withheld,otherDeductions,net}=result;
  return `<h3>Del bruto al líquido</h3><p>${money(gross)} de bruto × ${number(rate)} % de IRPF = ${money(withheld)} de retención.</p>
    <p>${money(gross)} − ${money(ss)} de cotizaciones − ${money(withheld)} de IRPF − ${money(otherDeductions)} de otros descuentos = <strong>${money(net)} líquidos</strong>.</p>`;
}
function appliedReferences(result){
  const o=state.overrides,refs=new Set();
  if(result.fixed.activeDays>0){
    if(o.salary===null){
      refs.add('salary');
      if(state.month>='2027-01'){refs.add('salary2027');refs.add('estatutario');}
    }
    if(o.training===null)refs.add(state.month>='2027-01'?'training':'salary');
  }
  if(result.extra&&o.extra===null){refs.add('salary');refs.add('residence');}
  if(state.vacation.enabled)refs.add('salary');
  for(const row of result.rows){
    if(row.source)refs.add(row.source);
    if(row.specialRule)refs.add(row.specialRule);
    if(row.projectionRule){refs.add(row.projectionRule);refs.add('salary2027');}
  }
  if(o.ss===null){
    refs.add('mirContract');
    if(result.parts.some(part=>part.parameters.year===2026))refs.add('ss');
    if(result.parts.some(part=>part.parameters.year===2027)){refs.add('ss2027');refs.add('ss');refs.add('lgss');refs.add('smi2027');}
    if(result.parts.some(part=>part.parameters.contributionDays<30))refs.add('partialBases');
  }
  if(o.tax===null){refs.add(state.month>='2027-01'?'aeat2027':'aeat');refs.add('irpf');if(state.month>='2027-01')refs.add('tax2027');}
  return refs.size?`<h3>Fuentes aplicadas al recibo</h3><ul>${[...refs].map(key=>`<li>${sourceLink(key)}. ${esc(SOURCES[key].location)}</li>`).join('')}</ul>`:'';
}
function payPeriods(months){
  const daysByGrade=new Map();
  let days=0;
  for(const month of months){
    const count=monthDays(month);
    days+=count;
    for(let day=1;day<=count;day++){
      const grade=gradeOn(month+'-'+String(day).padStart(2,'0'),state.profile);
      if(grade)daysByGrade.set(grade,(daysByGrade.get(grade)??0)+1);
    }
  }
  return [...daysByGrade].map(([grade,active])=>{
    const fixed=fixedAt(state.month+'-01',grade,state.overrides);
    return `<li>R${grade}: ${active}/${days} días × (${money(fixed.salary)} de sueldo + ${money(fixed.training)} de complemento).</li>`;
  }).join('');
}
function earningsDetail(result){
  let html='';
  if(result.fixed.activeDays&&(result.fixed.activeDays!==result.fixed.days||
     state.profile.gradeDates.some(date=>date.startsWith(state.month)&&date.slice(8)!=='01'))){
    html+=`<h3>Retribuciones por días de alta</h3><ul>${payPeriods([state.month])}</ul>
      <p>Se redondean el sueldo y el complemento por separado.</p>`;
  }
  if(result.extra&&state.overrides.extra===null){
    const months=Array.from({length:6},(_,i)=>addMonth(state.month,i-6));
    html+=`<h3>Paga extra estimada</h3><p>De ${monthLabel(months[0])} a ${monthLabel(months[5])}, con los importes del mes de cobro.</p>
      <ul>${payPeriods(months)}</ul><p>Total ponderado: ${money(result.extra)}.</p>`;
  }
  if(state.vacation.enabled)html+=`<h3>Vacaciones</h3><p>Media introducida ${money(state.vacation.average)} × fracción ${number(state.vacation.fraction)} = ${money(result.vacation)}.</p>`;
  return html;
}
function taxDetail(result){
  if(state.overrides.tax!==null)return '<p>Se ha aplicado el porcentaje de IRPF introducido para esta nómina.</p>';
  const t=result.tax,f=state.profile.forecast;
  const inputs=`Bruto previsto: ${money(t.gross)} (${f.grossOverride===null?'estimado':'manual'}).
    Cotizaciones previstas: ${money(t.contributions)} (${f.ssOverride===null?'estimadas':'manuales'}).`;
  const accumulated=t.regularize?`<p>Bruto pendiente: ${money(t.remainingGross)}. Retenciones anteriores: ${money(t.previousWithholding)}.</p>`:'';
  const forecastNote=result.guards>0&&f.grossOverride===null?'<p>La previsión anual de guardias se toma de tu configuración. Incluye allí las horas de este mes y las que esperas trabajar el resto del año.</p>':'';
  return `<h3>Retención del año ${esc(state.month.slice(0,4))}</h3><p>${inputs}</p>${forecastNote}
    <p>Gastos generales: ${money(t.expenses)}. Reducción por rendimientos: ${money(t.reduction)}.
    Base: ${money(t.base)}. Mínimo personal: ${money(5550)}.
    ${t.workIncomeRelief?`Minoración de cuota por rendimientos del trabajo: ${money(t.workIncomeRelief)}.`:''}
    Cuota calculada: ${money(t.quota)}.</p>${accumulated}
    <p>Tipo antes de límites: ${number(t.rateBeforeLimits)} %. Tipo aplicado: ${number(t.rate)} %.
    Para la relación laboral especial se aplica un mínimo del 15 % cuando hay retribuciones.</p>`;
}
function contributionPeriod(part){
  const p=part.parameters;
  const incremental=Boolean(part.before);
  const ranges=part.solidarityAmounts.map((amount,i)=>amount?
    `<li>Tramo ${i+1}: base ${money(part.solidarityBases[i])} · ${number(p.solidarityRates[i])} % · cuota ${money(amount)}</li>`:'').join('');
  return `<h3>${esc(part.kind)} · ${monthLabel(part.month)}</h3><p>${p.contributionDays} días de cotización.
    Base CC${incremental?' adicional':''}: ${money(part.ccBase)}. Base desempleo/FP${incremental?' adicional':''}: ${money(part.atBase)}.</p>
    <p>CC ${number(p.commonRate)} % · desempleo ${number(p.unemploymentRate)} % · FP ${number(p.trainingRate)} % · MEI ${number(p.meiRate)} %.
    Tope del período: ${money(p.maximum)}. Mínimo CC: ${money(p.minimumCC)}. Mínimo CP: ${money(p.minimumAT)}.</p>
    ${ranges?`<p>Solidaridad</p><ul>${ranges}</ul>`:''}
    <p>${incremental?`Cuota con guardias ${money(part.after.total)} − cuota previa estimada ${money(part.before.total)} = `:'Cuota del mes: '}${money(part.total)}.</p>`;
}
function contributionDetail(result){
  if(state.overrides.ss!==null)return '<h3>Cotizaciones</h3><p>Se ha descontado la cuota total que has introducido para esta nómina.</p>';
  const c=result.contributions;
  const items=[['Contingencias comunes',c.common],['Desempleo',c.unemployment],['Formación profesional',c.training],['MEI',c.mei],['Solidaridad',c.solidarity]];
  return `<h3>Cotizaciones del trabajador</h3><table class="mini-table"><tbody>
    ${items.map(([label,value])=>`<tr><th scope="row">${label}</th><td>${money(value)}</td></tr>`).join('')}</tbody></table>
    <p>Prorrata de extras del mes: ${money(result.prorata)} (${state.overrides.prorata===null?'estimada':'manual'}).</p>
    ${result.parts.map(contributionPeriod).join('')}`;
}
function guardDetail(result){
  if(!result.rows.length)return '';
  const items=result.rows.map(r=>{
    const basis=r.shiftAmount!==undefined?'Guardia completa de 24 h':`${number(r.hours)} h × ${number(r.rate)} €/h`;
    const source=r.source?sourceLink(r.source, 'Tabla vigente desde '+r.from):'Tarifa manual';
    const rule=r.specialRule?' · '+sourceLink(r.specialRule,'Regla de días especiales'):'';
    const projection=r.projectionRule?' · '+sourceLink(r.projectionRule,'Proyección +4,5 %'):'';
    return `<li>${esc(r.date)} · R${r.grade} · ${esc(MODES[r.mode])}: ${basis} = ${money(r.gross)}. ${esc(r.status)}. ${source}${rule}${projection}.</li>`;
  });
  return `<h3>Guardias por fecha</h3><ul>${items.join('')}</ul>`;
}
function emptyReceipt(text){return `<tr><td class="vacio" colspan="3">${esc(text)}</td></tr>`;}
function status(id,manual){$(id).textContent=manual?'Manual':'Automático';$(id).className='tag'+(manual?' manual':'');}
function renderDocument(){
  const values={};
  for(const key of Object.keys(documentLabels)){
    const input=$('document-'+key);
    values[key]=input.value===''&&!input.validity.badInput?null:input.valueAsNumber;
  }
  const result=reconcileReceipt(values),valid=result.errors.length===0;
  $('result-month').textContent='Importes del recibo';$('result-grade').textContent='';
  $('net').textContent=$('net-bar').textContent=valid?money(result.net):'—';
  $('result-note').textContent='El origen de los importes es la nómina que has transcrito.';
  $('breakdown').innerHTML=valid?line('Total devengado',values.gross,'Manual')+
    line('Seguridad Social',values.ss,'Manual','ded')+line('IRPF retenido',values.withheld,'Manual','ded')+
    line('Demás descuentos',values.otherDeductions,'Manual','ded'):emptyReceipt('Introduce los cuatro totales del recibo.');
  renderErrors(result.errors);
  $('calculation-detail').innerHTML=valid?`<p>Total devengado menos Seguridad Social, IRPF y demás descuentos:</p>
    <p>${money(values.gross)} − (${money(values.ss)}) − (${money(values.withheld)}) − (${money(values.otherDeductions)}) = <strong>${money(result.net)}</strong>.</p>`:'';
  if(valid&&result.difference!==null)$('result-note').textContent=result.difference===0?'Coincide al céntimo con el líquido del recibo.':
    `Líquido declarado: ${money(values.declaredNet)}. Diferencia (calculado menos declarado): ${money(result.difference)}.`;
}
const weekday=date=>new Intl.DateTimeFormat('es-ES',{weekday:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
// El bloque solo existe si el mes trabajado es diciembre o enero y el día cae en la residencia.
function renderSpecialDays(worked){
  const dates=worked?specialDaysIn(worked,state.profile):[];
  const workedChanged=worked!==lastSpecialWorked;
  lastSpecialWorked=worked;
  $('special-days').hidden=!dates.length;
  if(!dates.length)return;
  $('special-title').textContent=`Días especiales de ${monthLabel(worked)}`;
  for(const day of Object.keys(SPECIAL_DAYS)){
    const date=dates.find(d=>d.slice(5)===day);
    $('day-'+day).hidden=!date;if(!date)continue;
    const entry=state.specialDays[date]??{mode:'',hours:defaultSpecialHours(date)};
    for(const input of document.getElementsByName('special-'+day))input.checked=input.value===entry.mode;
    const hoursInput=$(`day-${day}-hours`);
    hoursInput.disabled=!entry.mode;
    if(workedChanged||document.activeElement!==hoursInput)hoursInput.value=Number.isFinite(entry.hours)?entry.hours:'';
    $(`day-${day}-date`).textContent=`${weekday(date)}, ${specialDayLabel(date)}`;
    $(`day-${day}-result`).textContent=specialDayResult(date,entry);
  }
  // Abre la tarifa del centro al entrar en un mes sin tabla o si una modalidad elegida carece de tarifa.
  const chosenMissing=dates.some(date=>{
    const entry=state.specialDays[date];
    return entry?.mode&&rateFor(date,gradeOn(date,state.profile),entry.mode,state.overrides[entry.mode],entry.hours,state.projectGuardIncrease2027).rate===null;
  });
  const tableMissing=workedChanged&&dates.some(date=>SPECIAL_MODES.every(mode=>rateFor(date,gradeOn(date,state.profile),mode,state.overrides[mode],defaultSpecialHours(date),state.projectGuardIncrease2027).rate===null));
  if(tableMissing||chosenMissing)$('special-rates').open=true;
}
// Importe de la guardia elegida (con sus horas) o, sin elegir, de las dos modalidades por defecto.
function specialDayResult(date,entry){
  const grade=gradeOn(date,state.profile),chosen=entry?.mode??'';
  const hours=chosen?entry.hours:defaultSpecialHours(date);
  const validHours=Number.isFinite(hours)&&hours>=0&&hours<=24;
  const rates=SPECIAL_MODES.map(mode=>({mode,...rateFor(date,grade,mode,state.overrides[mode],validHours?hours:0,state.projectGuardIncrease2027)}));
  const amount=r=>r.shiftAmount??round(hours*r.rate);
  const describe=r=>{
    const label=specialModeLabels[r.mode]+(state.overrides[r.mode]!==null?' (centro)':'');
    if(!Number.isFinite(r.rate))return `${label} sin tarifa`;
    if(!validHours)return `${label}: revisa las horas (0–24)`;
    if(!chosen)return `${label} ${money(amount(r))}`;
    return r.shiftAmount!==undefined?`${label}: guardia completa de 24 h = ${money(r.shiftAmount)}`:
      `${label}: ${number(hours)} h × ${number(r.rate)} €/h = ${money(amount(r))}`;
  };
  const shown=chosen?rates.filter(r=>r.mode===chosen):rates;
  // El aviso de tarifa solo importa si falta la elegida o, sin elegir, si faltan todas.
  const missing=shown.every(r=>r.rate===null)&&shown[0].reason,automatic=shown.find(r=>r.status!=='manual');
  return `${shown.map(describe).join(' · ')}${chosen||missing?'':` por guardia de ${number(hours)} h`}. ${missing||`R${grade}${automatic?', '+automatic.status:''}.`}`;
}
function specialOrigin(rows){
  if(rows.some(r=>r.status==='manual'))return 'Incluye tarifa del centro';
  if(rows.every(r=>r.status==='publicada'))return 'Publicado · guardia completa de 24 h';
  return `${rows.some(r=>r.status==='provisional')?'Provisional':'Derivada'} · doble de la hora festiva`;
}
function refresh(persist=true){
  const fromDocument=$('receipt-mode').value==='document';
  $('document-inputs').hidden=!fromDocument;$('estimate-inputs').hidden=fromDocument;
  $('profile-panel').hidden=$('storage-status').hidden=$('notices-panel').parentElement.hidden=fromDocument;
  $('receipt-kind').textContent=fromDocument?'Conciliación':'Estimación';
  $('net-bar-label').textContent=fromDocument?'Líquido calculado':'Líquido estimado';
  if(fromDocument){renderDocument();return;}
  let result;
  try{result=calculate(state);}catch{result={errors:['Revisa los datos introducidos. No se ha calculado un resultado con datos inválidos.']};}
  if(persist&&validate(state).length===0){const saved=saveState(state);if(saved)storageError=false;$('storage-status').textContent=saved?'Guardado solo en este navegador. Sin historial anual.':'No se pudo guardar. El cálculo funciona, pero perderás los datos al cerrar.';}
  if(storageError)$('storage-status').textContent='No se pudo recuperar la configuración anterior. Revisa los datos antes de guardar; no se ha enviado nada.';
  const monthValid=validMonth(state.month),monthGrades=monthValid?activeGradesIn(state.month,state.profile).grades:[];
  const gradeText=!monthGrades.length?'R—':monthGrades.length===1?`R${monthGrades[0]}`:`R${monthGrades[0]} → R${monthGrades.at(-1)}`;
  $('profile-summary').textContent=state.configured?`${gradeText}, situación fiscal ${state.profile.situation}`:'Empieza aquí';
  $('accumulated-fields').hidden=!state.profile.accumulated.enabled;
  $('vacation-average').disabled=!state.vacation.enabled;$('vacation-fraction').disabled=!state.vacation.enabled;
  for(const key of [...Object.keys(overrideLabels),...SPECIAL_MODES])status('override-'+key+'-status',state.overrides[key]!==null);
  for(const key of ['grossOverride','ssOverride'])status('forecast-'+key+'-status',state.profile.forecast[key]!==null);
  const worked=monthValid?addMonth(state.month,-state.delay):null;
  const activeWorked=worked?activeGradesIn(worked,state.profile):null;
  const effectiveDate=activeWorked?(activeWorked.firstActiveDate??(worked+'-01')):null;
  $('worked-month').textContent=worked?monthLabel(worked):'—';
  for(const mode of ['labour','holiday']){
    if(activeWorked?.grades.length>1){$('rate-'+mode).textContent='Cambio de curso: usa tramos con fecha';continue;}
    const grade=effectiveDate?gradeOn(effectiveDate,state.profile):0;
    const r=effectiveDate?rateFor(effectiveDate,grade,mode,state.overrides[mode],0,state.projectGuardIncrease2027):null;
    $('rate-'+mode).textContent=Number.isFinite(r?.rate)?`${number(r.rate)} €/h, R${grade}, ${r.status}`:'Tarifa pendiente';
  }
  renderSpecialDays(worked);
  state.rows.forEach((row,i)=>{
    const r=rateFor(row.date,gradeOn(row.date,state.profile),row.mode,row.rate,row.hours,state.projectGuardIncrease2027);
    status('row-status-'+i,row.rate!==null);
    $('row-result-'+i).textContent=!Number.isFinite(r.rate)?(r.reason??'Tarifa no válida.'):r.shiftAmount!==undefined?`${money(r.shiftAmount)} por guardia completa de 24 h, R${gradeOn(row.date,state.profile)}`:`${number(r.rate)} €/h × ${number(row.hours)} h, R${gradeOn(row.date,state.profile)}, ${r.status}`;
  });
  renderErrors(result.errors??[]);
  $('net').textContent=$('net-bar').textContent=result.errors?.length?'—':money(result.net);
  $('result-month').textContent=monthLabel(state.month);
  $('result-note').textContent=state.month>='2027-01'?'Estimación 2027 con sueldo y bases mínimas provisionales; tope máximo y algoritmo AEAT publicados.':'Estimación con supuestos. Revisa su origen debajo.';
  $('result-grade').textContent=gradeText;
  const o=state.overrides;
  if(result.gross===undefined||result.errors?.length){$('breakdown').innerHTML=emptyReceipt('El desglose aparecerá aquí cuando los datos estén completos.');$('calculation-detail').innerHTML='<p>El resultado aparecerá cuando los datos necesarios estén completos.</p>';}
  else{
    const ordinaryRows=result.rows.filter(r=>!SPECIAL_MODES.includes(r.mode));
    const ordinaryOrigin=ordinaryRows.some(r=>r.status==='manual')?'Manual · incluye tarifas manuales':ordinaryRows.some(r=>r.status==='provisional')?'Provisional · proyección +4,5 % sobre tabla 2027':'Tarifa y curso según fecha trabajada';
    const trainingOrigin=o.training!==null?'Manual':state.month>='2027-01'?(o.salary===null?'Provisional · mínimo 2027 × sueldo estimado':'Publicado · mínimo 2027 × sueldo manual'):'Publicado · tabla SERMAS 2026';
    $('breakdown').innerHTML=
      line('Sueldo',result.fixed.salary,o.salary!==null?'Manual':state.month>='2027-01'?'Provisional · sueldo 2026 × 1,045':'Publicado · tabla SERMAS 2026')+
      line('Complemento formativo',result.fixed.training,trainingOrigin)+
      line('Guardias',result.ordinaryGuards,ordinaryOrigin)+
      (result.rows.some(r=>SPECIAL_MODES.includes(r.mode))?line('Guardias de días especiales',result.specialGuards,specialOrigin(result.rows.filter(r=>SPECIAL_MODES.includes(r.mode)))):'')+
      (result.extra||o.extra!==null?line('Paga extra',result.extra,o.extra!==null?'Manual':'Provisional · ponderada por curso'): '')+
      (state.vacation.enabled?line('Compensación vacacional',result.vacation,'Manual · media y fracción introducidas'): '')+
      (state.otherGross?line('Otros devengos',state.otherGross,'Manual · sujetos a IRPF y cotización'): '')+
      line(`IRPF ${number(result.rate)} %`,result.withheld,o.tax!==null?'Manual':`Estimación · algoritmo AEAT ${state.month.slice(0,4)}`,'ded')+
      line('Cotizaciones',result.ss,o.ss!==null?'Manual · cuota total':'Estimadas · bases por mes de devengo','ded')+
      (state.otherDeductions?line('Otros descuentos',state.otherDeductions,'Manual','ded'): '')+
      `<tr class="total"><th scope="row">Totales</th><td>${money(result.gross)}</td><td>${money(result.ss+result.withheld+result.otherDeductions)}</td></tr>`;
    $('calculation-detail').innerHTML=netProof(result)+earningsDetail(result)+taxDetail(result)+contributionDetail(result)+guardDetail(result)+appliedReferences(result);
  }
  const warnings=result.warnings??[];
  $('warnings').innerHTML=warnings.map(w=>`<li>${esc(w)}</li>`).join('');
  $('notice-count').textContent=warnings.length?`${warnings.length} aspectos a revisar`:'Alcance de la estimación';
}
// En una columna, la barra inferior con el líquido sobra mientras el recibo está a la vista.
if('IntersectionObserver'in globalThis)new IntersectionObserver(([entry])=>{$('net-bar-link').hidden=entry.isIntersecting;},{threshold:.35}).observe($('recibo'));
fill();refresh(false);
