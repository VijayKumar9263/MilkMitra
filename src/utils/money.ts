/**
 * Integer-paise & integer-millilitre financial helpers.
 * All monetary math uses integer paise (1 INR = 100 paise) and
 * quantity math uses integer millilitres (1 Litre = 1000 ml)
 * to eliminate IEEE-754 floating-point drift.
 */

export function rupeesToPaise(rupees: number | string): number {
  const num = typeof rupees === 'string' ? parseFloat(rupees) : rupees;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return paise / 100;
}

export function formatINR(paise: number, options?: { showDecimals?: boolean }): string {
  const rupees = paiseToRupees(paise);
  const hasFraction = Math.abs(paise % 100) !== 0;
  const showDecimals = options?.showDecimals ?? hasFraction;

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(rupees);
}

export function formatINRPlain(paise: number): string {
  const rupees = paiseToRupees(paise);
  const hasFraction = Math.abs(paise % 100) !== 0;
  return `Rs. ${rupees.toFixed(hasFraction ? 2 : 0)}`;
}

export function litresToMl(litres: number | string): number {
  const num = typeof litres === 'string' ? parseFloat(litres) : litres;
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 1000);
}

export function mlToLitres(ml: number): number {
  if (!Number.isFinite(ml)) return 0;
  return ml / 1000;
}

export function formatLitres(ml: number): string {
  const litres = mlToLitres(ml);
  // Show up to 3 decimal places without trailing zeros (e.g. 1.5, 2, 0.25)
  const formatted = Number(litres.toFixed(3)).toString();
  return `${formatted} L`;
}

export function formatLitresNumber(ml: number): string {
  const litres = mlToLitres(ml);
  return Number(litres.toFixed(3)).toString();
}

export function calculateEntryAmountPaise(quantityMl: number, ratePaisePerLitre: number): number {
  if (quantityMl <= 0 || ratePaisePerLitre <= 0) return 0;
  return Math.round((quantityMl * ratePaisePerLitre) / 1000);
}
