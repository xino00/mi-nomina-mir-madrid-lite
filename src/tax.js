// AEAT ALGORITMO_2026.pdf, Algoritmo Retenciones-2026_10sept.pdf y ALGORITMO_2027.pdf (16/12/2026).
// Subconjunto peninsular descrito en la interfaz.
// Retención del trabajo, no cuota de la declaración de renta.
import {round} from './money.js';
const trunc=n=>Math.trunc((n+1e-10)*100)/100;
export function taxScale(base){
  const caps=[12450,20200,35200,60000,300000,Infinity],rates=[.19,.24,.30,.37,.45,.47];
  let previous=0,total=0;
  caps.forEach((cap,i)=>{total+=Math.max(0,Math.min(base,cap)-previous)*rates[i];previous=cap;});
  return total;
}
export function estimateTax({gross,contributions,situation='3',minimumRate=15,accumulatedGross=0,accumulatedWithheld=0,regularize=false,year=2026}){
  for(const n of [gross,contributions,minimumRate,accumulatedGross,accumulatedWithheld])if(!Number.isFinite(n)||n<0)throw new RangeError('Dato fiscal no válido.');
  if(!['2','3'].includes(situation)||minimumRate>47||![2026,2027].includes(year))throw new RangeError('Situación fiscal no admitida.');
  const rnt=Math.max(0,gross-contributions),expenses=Math.min(2000,rnt);
  // RNT en céntimos evita perder el half-up en 7301.965 por binarios IEEE754.
  const cents=Math.round(rnt*100);
  const reductionCents=cents<=1485200?730200:cents<=1767352?Math.floor((73020000-175*(cents-1485200)+50)/100):cents<1974750?Math.floor((23643400-114*(cents-1767352)+50)/100):0;
  const reduction=reductionCents/100;
  const base=Math.max(0,rnt-expenses-reduction),threshold=situation==='2'?17197:15876;
  let quota=Math.max(0,taxScale(base)-taxScale(5550));
  // RIRPF art. 85.3 desde 2027. En este perfil la totalidad del bruto
  // corresponde a trabajo efectivo. La minoración precede al límite del 43 %.
  const workIncomeRelief=year===2027&&gross>threshold&&gross<23171.89
    ?Math.min(quota,1033.58-.20*Math.max(0,gross-18004)):0;
  quota-=workIncomeRelief;
  if(gross<=threshold)quota=0;
  else if(gross<=35200)quota=Math.min(quota,.43*(gross-threshold));
  const remainingGross=regularize?round(gross-accumulatedGross):gross;
  const previousWithholding=regularize?accumulatedWithheld:0;
  const rateBeforeLimits=remainingGross>0?trunc(Math.max(0,quota-previousWithholding)/remainingGross*100):0;
  const rate=gross===0||remainingGross<=0?0:Math.min(47,Math.max(minimumRate,rateBeforeLimits));
  const annualWithheld=round(Math.max(0,remainingGross)*rate/100+previousWithholding);
  // Cuota mantiene máxima precisión hasta el truncamiento del tipo.
  return {gross,contributions,rnt,expenses,reduction,base,workIncomeRelief,quota,threshold,remainingGross,previousWithholding,rateBeforeLimits,rate,annualWithheld,regularize};
}
