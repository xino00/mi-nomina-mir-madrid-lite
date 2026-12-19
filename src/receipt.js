const receiptFields = {
  gross: 'total devengado',
  ss: 'cotizaciones del trabajador',
  withheld: 'IRPF retenido',
  otherDeductions: 'otros descuentos',
  declaredNet: 'líquido declarado',
};

// Los cuatro totales se copian del recibo. Una devolución lleva signo negativo
// en la columna de descuentos. El líquido declarado es opcional.
export function reconcileReceipt(receipt) {
  const errors = [];
  const cents = {};
  for (const [key,label] of Object.entries(receiptFields)) {
    const value = receipt?.[key];
    const limit = key === 'declaredNet' ? 4_000_000 : 1_000_000;
    const limitLabel = key === 'declaredNet' ? '4.000.000' : '1.000.000';
    if (value == null && key === 'declaredNet') continue;
    if (value == null) {
      errors.push(`Introduce el importe de «${label}», también si es cero.`);
    } else if (!Number.isFinite(value) || Math.abs(value) > limit) {
      errors.push(`Revisa «${label}». Admite importes entre −${limitLabel} y ${limitLabel} €.`);
    } else {
      const amount = Math.round(value * 100);
      if (amount / 100 !== value) errors.push(`Revisa «${label}». Admite hasta dos decimales.`);
      cents[key] = amount;
    }
  }
  if (errors.length) return {errors, net: null, difference: null};
  const net = cents.gross - cents.ss - cents.withheld - cents.otherDeductions;
  const difference = cents.declaredNet === undefined ? null : (net - cents.declaredNet) / 100;
  return {errors, net: net / 100, difference};
}
