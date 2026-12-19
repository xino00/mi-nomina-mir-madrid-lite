/**
 * Cuotas del trabajador, Régimen General, alta ordinaria MIR (grupo 1).
 * 2026: Orden PJC/297/2026, arts. 1–4, 16, 17 y 33:
 * https://www.boe.es/eli/es/o/2026/03/30/pjc297
 * 2027: RDL 46/2026 (BOE 16/12/2026), arts. 2.1, 3.1–3.3 y DA 2.ª, y LGSS DT 42/43:
 * https://www.boe.es/eli/es/rdl/2026/12/15/46
 * https://www.boe.es/buscar/act.php?id=BOE-A-2015-11724
 *
 * El tope máximo de 2027 es 5.340,90 € (178,03 €/día × 30, +4,7 % sobre 2026) y la
 * DA 2.ª prorroga los tipos de CC, FP y desempleo. Los mínimos de 2027 se estiman con
 * el SMI publicado hasta la orden anual. Los tipos de solidaridad 2027 se derivan del
 * reparto CC: total × 4,7 / 28,3, redondeado a 2 decimales.
 * TGSS, Noticias RED 2012/11: el contrato MIR (RLCE 9902) es el 408/508.
 * El tipo temporal de desempleo admite excepciones como discapacidad >= 33 %.
 * La prorrata se recibe explícitamente; la paga extra no se vuelve a incluir.
 */

import {round} from './money.js';
const quotaKeys = ['common', 'unemployment', 'training', 'mei', 'solidarity'];
const source2026 = 'https://www.boe.es/eli/es/o/2026/03/30/pjc297';
const source2027 = 'https://www.boe.es/eli/es/rdl/2026/12/15/46';
const sourceSMI2027 = 'https://www.boe.es/eli/es/rd/2026/11/18/1013';
const sourceLGSS = 'https://www.boe.es/buscar/act.php?id=BOE-A-2015-11724';
const sourceMIR = 'https://www.seg-social.es/wps/wcm/connect/wss/599102f2-371f-421b-8160-acebd76029a2/2012-11_V1.pdf?MOD=AJPERES';
const sourceDays = 'https://www.seg-social.es/wps/wcm/connect/wss/b86a3dba-9bce-4c87-9d0c-f357d382a76b/Reglas%2Bpara%2Bdeterminar%2Bel%2Bcontrol%2Bde%2Bbases%2Bcon%2Bajuste%2Bmensual.pdf?MOD=AJPERES';

function positiveAmount(name, value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} debe ser un número finito no negativo.`);
  }
}

function parametersFor(year, unemploymentRate, contributionDays) {
  if (year !== 2026 && year !== 2027) {
    throw new RangeError('Las cotizaciones automáticas solo admiten 2026 y 2027.');
  }
  if (unemploymentRate !== 1.6 && unemploymentRate !== 1.55) {
    throw new RangeError('El tipo de desempleo debe ser 1,60 % o 1,55 %.');
  }
  if (!Number.isInteger(contributionDays) || contributionDays < 0 || contributionDays > 30) {
    throw new RangeError('Los días de cotización mensual deben ser un entero entre 0 y 30.');
  }
  // Proyección hasta la orden 2027: SMI 2027/2026, aplicando al grupo 1 el
  // mismo criterio de actualización que el art. 3.1 del RDL 3/2026.
  const monthlyMinimumCC = year === 2026 ? 1989.30 : round(1989.30 * 1286 / 1221);
  const monthlyMinimumAT = year === 2026 ? 1424.40 : round(1286 * 14 / 12);
  const monthlyMaximum = year === 2026 ? 5101.20 : 5340.90;
  return {
    year,
    effectiveFrom: `${year}-01-01`,
    contributionDays,
    minimumCC: round(monthlyMinimumCC / 30 * contributionDays),
    minimumAT: round(monthlyMinimumAT / 30 * contributionDays),
    maximum: round(monthlyMaximum / 30 * contributionDays),
    commonRate: 4.7,
    unemploymentRate,
    trainingRate: 0.1,
    meiRate: year === 2026 ? 0.15 : 0.17,
    solidarityRates: year === 2026 ? [0.19, 0.21, 0.24] : [0.23, 0.25, 0.29],
    status: {
      bases: year === 2026 ? 'publicada' : 'provisional',
      common: 'publicada',
      training: 'publicada',
      unemployment: unemploymentRate === 1.55 ? 'manual' : 'publicada',
      mei: 'publicada',
      solidarity: year === 2026 ? 'publicada' : 'provisional',
    },
    sources: {
      bases: year === 2026 ? `${source2026} (arts. 1–3)` :
        `${source2027} (arts. 2.1 y 3.1; tope máximo 5.340,90 €); ${sourceSMI2027} (art. 1); ${sourceLGSS} (arts. 19.2–3 y DT 38.ª): mínimo general derivado y grupo 1 proyectado por variación del SMI.`,
      contributionDays: `${sourceDays} (§§ 1 y 6, control de bases con ajuste mensual)`,
      common: year === 2026 ? `${source2026} (art. 4)` : `${source2027} (DA 2.ª); ${source2026} (art. 4 prorrogado)`,
      unemployment: year === 2026 ? `${source2026} (art. 33.2.a); ${sourceMIR} (TGSS, MIR 408/508)` :
        `${source2027} (DA 2.ª); ${source2026} (art. 33.2.a prorrogado); ${sourceMIR} (TGSS, MIR 408/508)`,
      training: year === 2026 ? `${source2026} (art. 33)` : `${source2027} (DA 2.ª); ${source2026} (art. 33 prorrogado)`,
      mei: year === 2026 ? `${source2026} (art. 16)` : `${source2027} (art. 3.2); ${sourceLGSS} (DT 43)`,
      solidarity: year === 2026 ? `${source2026} (art. 17)` : `${source2027} (art. 3.3); ${sourceLGSS} (DT 42; reparto derivado)`,
    },
  };
}

function solidarityFor(raw, parameters) {
  const maximum = parameters.maximum;
  const firstLimit = round(maximum * 1.1);
  const secondLimit = round(maximum * 1.5);
  // Tres bases independientes; cada cuota se redondea a céntimos antes de sumar.
  const bases = [
    Math.max(0, Math.min(raw, firstLimit) - maximum),
    Math.max(0, Math.min(raw, secondLimit) - firstLimit),
    Math.max(0, raw - secondLimit),
  ].map(round);
  const amounts = bases.map((base, index) => round(base * parameters.solidarityRates[index] / 100));
  return { bases, amounts, total: round(amounts.reduce((sum, amount) => sum + amount, 0)) };
}

/** Cuota completa de un único mes de devengo; importes en euros y tipos en %. */
export function contributionFor({ fixed, prorata, other = 0, guards = 0, year, unemploymentRate = 1.6, contributionDays }) {
  for (const [name, value] of Object.entries({ fixed, prorata, other, guards })) positiveAmount(name, value);
  const raw = round(fixed + prorata + other + guards);
  positiveAmount('Base sin topes', raw);
  // Los llamantes históricos solo informaban importes de meses ordinarios.
  const days = contributionDays === undefined ? (raw === 0 ? 0 : 30) : contributionDays;
  const parameters = parametersFor(year, unemploymentRate, days);
  const capped = (minimum) => Math.min(parameters.maximum, Math.max(minimum, raw));
  const ccBase = capped(parameters.minimumCC);
  const atBase = capped(parameters.minimumAT);
  const solidarity = solidarityFor(days === 0 ? 0 : raw, parameters);
  const result = {
    raw,
    ccBase,
    atBase,
    common: round(ccBase * parameters.commonRate / 100),
    unemployment: round(atBase * parameters.unemploymentRate / 100),
    training: round(atBase * parameters.trainingRate / 100),
    mei: round(ccBase * parameters.meiRate / 100),
    solidarity: solidarity.total,
    solidarityBases: solidarity.bases,
    solidarityAmounts: solidarity.amounts,
    provisional: Object.values(parameters.status).includes('provisional'),
    parameters,
  };
  result.total = round(quotaKeys.reduce((sum, key) => sum + result[key], 0));
  return result;
}

/**
 * Cuota adicional de las guardias de un mes ya cotizado sin ellas.
 * Agrupar previamente todas las guardias del mismo mes evita aplicar topes varias
 * veces. El motor que llama a esta función conserva la cuota fija ya calculada.
 */
export function contributionIncrement(input) {
  let effectiveInput = input;
  if (input.contributionDays == null) {
    const { fixed, prorata, other = 0, guards = 0 } = input;
    for (const [name, value] of Object.entries({ fixed, prorata, other, guards })) positiveAmount(name, value);
    const afterRaw = round(fixed + prorata + other + guards);
    positiveAmount('Base sin topes', afterRaw);
    effectiveInput = { ...input, contributionDays: afterRaw > 0 ? 30 : 0 };
  }
  const before = contributionFor({ ...effectiveInput, guards: 0 });
  const after = contributionFor(effectiveInput);
  const result = {
    raw: round(after.raw - before.raw),
    ccBase: round(after.ccBase - before.ccBase),
    atBase: round(after.atBase - before.atBase),
    solidarityBases: after.solidarityBases.map((value, index) => round(value - before.solidarityBases[index])),
    solidarityAmounts: after.solidarityAmounts.map((value, index) => round(value - before.solidarityAmounts[index])),
    provisional: after.provisional,
    parameters: after.parameters,
    before,
    after,
  };
  for (const key of quotaKeys) result[key] = round(after[key] - before[key]);
  result.total = round(quotaKeys.reduce((sum, key) => sum + result[key], 0));
  return result;
}
