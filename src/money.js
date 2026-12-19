const EPSILON_NUDGE_LIMIT = 4503599627370496; // 2^52

// Convierte a céntimos con redondeo half-up simétrico y tolerancia relativa
// para ruido IEEE754 alrededor de x.xx5 cuando scaled < 2^52.
export function toCents(value) {
  if (!Number.isFinite(value)) throw new RangeError('Importe no finito.');
  const scaled = Math.abs(value) * 100;
  if (!Number.isFinite(scaled)) throw new RangeError('Importe no finito.');
  const nudged = scaled < EPSILON_NUDGE_LIMIT ? scaled + 4 * Number.EPSILON * Math.max(1, scaled) : scaled;
  return Math.sign(value) * Math.round(nudged);
}

// Half-up simétrico a céntimos. La tolerancia relativa de unas pocas ULP corrige
// únicamente ruido IEEE754 alrededor de x.xx5 (p. ej. 1000.10 × 15 %).
// No usar para la cuota fiscal intermedia: AEAT exige conservar su precisión.
export function round(value) {
  return toCents(value) / 100;
}

// Comprueba las partidas que se presentan en el recibo, ya liquidadas a céntimos.
// Una cuota manual sustituye a la cuota automática entera.
export function receiptBalances(result,state) {
  const cents = value => Number.isFinite(value) ? toCents(value) : NaN;
  const sum = amounts => amounts.reduce((total,amount)=>total+cents(amount),0);
  const guards = sum(result.rows.map(row=>row.gross));
  const earnings = sum([result.fixed.salary,result.fixed.training,result.guards,
    result.extra,result.vacation,state.otherGross]);
  const deductions = sum([result.ss,result.withheld,result.otherDeductions]);
  const contribution = state.overrides.ss === null
    ? sum(['common','unemployment','training','mei','solidarity'].map(key=>result.contributions[key]))
    : cents(state.overrides.ss);
  return guards === cents(result.guards) && earnings === cents(result.gross)
    && contribution === cents(result.ss)
    && cents(round(result.gross*result.rate/100)) === cents(result.withheld)
    && earnings-deductions === cents(result.net);
}
