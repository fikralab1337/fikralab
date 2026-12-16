import type { AdjustmentType, CurrencyCode, LanguageCode, QuoteItem, TaxMode } from './types';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  decimals: number;
}

export const CURRENCIES: CurrencyConfig[] = [
  { code: 'MAD', symbol: 'MAD', label: 'Moroccan Dirham (MAD)', decimals: 2 },
  { code: 'USD', symbol: '$', label: 'US Dollar (USD)', decimals: 2 },
  { code: 'EUR', symbol: '€', label: 'Euro (EUR)', decimals: 2 },
  { code: 'GBP', symbol: '£', label: 'British Pound (GBP)', decimals: 2 },
  { code: 'CAD', symbol: 'CA$', label: 'Canadian Dollar (CAD)', decimals: 2 },
  { code: 'CHF', symbol: 'CHF', label: 'Swiss Franc (CHF)', decimals: 2 },
  { code: 'AED', symbol: 'AED', label: 'UAE Dirham (AED)', decimals: 2 },
  { code: 'SAR', symbol: 'SAR', label: 'Saudi Riyal (SAR)', decimals: 2 },
];

const SCALE = 10000n; // 4 decimal fixed-point precision

/**
 * Converts a finite numeric value into scaled BigInt (4 decimal places)
 * using string parsing to avoid IEEE-754 floating point drift.
 */
export function toScaled(value: number | string): bigint {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0n;
    const fixed = value.toFixed(4);
    return parseDecimalToScaled(fixed);
  }
  return parseDecimalToScaled(value);
}

function parseDecimalToScaled(raw: string): bigint {
  const cleaned = raw.trim();
  if (!cleaned) return 0n;
  const negative = cleaned.startsWith('-');
  const unsigned = negative || cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  const [intPartRaw, fracPartRaw = ''] = unsigned.split('.');
  const intDigits = intPartRaw.replace(/[^0-9]/g, '') || '0';
  const fracDigits = (fracPartRaw.replace(/[^0-9]/g, '') + '0000').slice(0, 4);
  const combined = BigInt(intDigits) * SCALE + BigInt(fracDigits);
  return negative ? -combined : combined;
}

/**
 * Half-up rounding of a scaled value (10^4) to 2 decimal places (cents/centimes),
 * returning a standard JS number rounded cleanly to 2 decimals.
 */
export function roundScaledToCents(scaled: bigint): number {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  // We want to round abs / 100 (since SCALE = 10000, cents = 100)
  const quotient = abs / 100n;
  const remainder = abs % 100n;
  const roundedCents = remainder >= 50n ? quotient + 1n : quotient;
  const signedCents = negative ? -roundedCents : roundedCents;
  return Number(signedCents) / 100;
}

export function roundMoney(value: number): number {
  return roundScaledToCents(toScaled(value));
}

export function clampMoney(value: number, min = 0): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, roundMoney(value));
}

export interface LineCalculationResult {
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
  unitNetPrice: number;
}

/**
 * Computes exact decimal line amounts supporting both tax-exclusive and tax-inclusive pricing.
 *
 * Tax Exclusive:
 *   lineSubtotal = round2(qty * unitPrice)
 *   lineTax      = round2(lineSubtotal * taxRate / 100)
 *   lineTotal    = round2(lineSubtotal + lineTax)
 *
 * Tax Inclusive:
 *   lineTotal    = round2(qty * unitPrice)
 *   lineSubtotal = round2(lineTotal / (1 + taxRate / 100))
 *   lineTax      = round2(lineTotal - lineSubtotal)
 */
export function calculateLineItem(params: {
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxMode: TaxMode;
}): LineCalculationResult {
  const qty = Number.isFinite(params.quantity) && params.quantity >= 0 ? params.quantity : 0;
  const price = Number.isFinite(params.unitPrice) && params.unitPrice >= 0 ? params.unitPrice : 0;
  const rate = Number.isFinite(params.taxRate) && params.taxRate >= 0 ? Math.min(params.taxRate, 100) : 0;

  const qtyScaled = toScaled(qty);
  const priceScaled = toScaled(price);
  const rawProductScaled = (qtyScaled * priceScaled) / SCALE; // 4 decimals

  if (params.taxMode === 'inclusive') {
    const lineTotal = roundScaledToCents(rawProductScaled);
    if (rate === 0) {
      return {
        lineSubtotal: lineTotal,
        lineTax: 0,
        lineTotal,
        unitNetPrice: roundMoney(price),
      };
    }
    // Divide in high precision: totalCents * 10000 / (10000 + rate * 100)
    const totalScaled = toScaled(lineTotal);
    const divisor = SCALE + (toScaled(rate) / 100n);
    const netScaled = (totalScaled * SCALE) / divisor;
    const lineSubtotal = roundScaledToCents(netScaled);
    const lineTax = roundMoney(lineTotal - lineSubtotal);
    const unitNetScaled = (priceScaled * SCALE) / divisor;
    return {
      lineSubtotal,
      lineTax,
      lineTotal,
      unitNetPrice: roundScaledToCents(unitNetScaled),
    };
  }

  // Exclusive
  const lineSubtotal = roundScaledToCents(rawProductScaled);
  const subtotalScaled = toScaled(lineSubtotal);
  const rateScaled = toScaled(rate);
  const taxScaled = (subtotalScaled * rateScaled) / (SCALE * 100n);
  const lineTax = roundScaledToCents(taxScaled);
  const lineTotal = roundMoney(lineSubtotal + lineTax);

  return {
    lineSubtotal,
    lineTax,
    lineTotal,
    unitNetPrice: roundMoney(price),
  };
}

export function recalculateQuoteItem(item: Omit<QuoteItem, 'lineSubtotal' | 'lineTax' | 'lineTotal'>): QuoteItem {
  const calc = calculateLineItem({
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    taxRate: item.taxRate,
    taxMode: item.taxMode,
  });
  return {
    ...item,
    lineSubtotal: calc.lineSubtotal,
    lineTax: calc.lineTax,
    lineTotal: calc.lineTotal,
  };
}

export interface TaxRateBreakdown {
  rate: number;
  taxMode: TaxMode;
  netBase: number;
  taxAmount: number;
}

export interface QuoteTotalsResult {
  items: QuoteItem[];
  subtotal: number;
  discountAmount: number;
  taxableSubtotal: number;
  taxTotal: number;
  shippingFee: number;
  adjustmentAmount: number;
  grandTotal: number;
  taxBreakdown: TaxRateBreakdown[];
}

export function calculateQuoteTotals(input: {
  items: QuoteItem[];
  discountType: AdjustmentType;
  discountValue: number;
  shippingFee: number;
  adjustmentType: AdjustmentType;
  adjustmentValue: number;
}): QuoteTotalsResult {
  const recalculatedItems = input.items.map((item) => recalculateQuoteItem(item));

  let subtotalCents = 0n;
  let rawTaxCents = 0n;

  const breakdownMap = new Map<string, { rate: number; taxMode: TaxMode; netScaled: bigint; taxScaled: bigint }>();

  for (const item of recalculatedItems) {
    const itemNetScaled = toScaled(item.lineSubtotal);
    const itemTaxScaled = toScaled(item.lineTax);
    subtotalCents += itemNetScaled;
    rawTaxCents += itemTaxScaled;

    const key = `${item.taxRate}-${item.taxMode}`;
    const existing = breakdownMap.get(key);
    if (existing) {
      existing.netScaled += itemNetScaled;
      existing.taxScaled += itemTaxScaled;
    } else {
      breakdownMap.set(key, {
        rate: item.taxRate,
        taxMode: item.taxMode,
        netScaled: itemNetScaled,
        taxScaled: itemTaxScaled,
      });
    }
  }

  const subtotal = roundScaledToCents(subtotalCents);
  const rawTaxTotal = roundScaledToCents(rawTaxCents);

  const safeDiscountVal = Number.isFinite(input.discountValue) && input.discountValue >= 0 ? input.discountValue : 0;
  let discountAmount = 0;
  if (input.discountType === 'percent') {
    const pct = Math.min(safeDiscountVal, 100);
    const discScaled = (toScaled(subtotal) * toScaled(pct)) / (SCALE * 100n);
    discountAmount = roundScaledToCents(discScaled);
  } else {
    discountAmount = Math.min(roundMoney(safeDiscountVal), subtotal);
  }

  const taxableSubtotal = Math.max(0, roundMoney(subtotal - discountAmount));

  // If discount is applied, scale tax proportionally to the discounted taxable base
  let taxTotal = rawTaxTotal;
  const discountRatio = subtotal > 0 ? taxableSubtotal / subtotal : 1;
  if (discountAmount > 0 && subtotal > 0) {
    const scaledAdjustedTax = (toScaled(rawTaxTotal) * toScaled(discountRatio)) / SCALE;
    taxTotal = roundScaledToCents(scaledAdjustedTax);
  }

  const taxBreakdown: TaxRateBreakdown[] = Array.from(breakdownMap.values())
    .sort((a, b) => a.rate - b.rate)
    .map((entry) => {
      const baseNum = roundScaledToCents(entry.netScaled);
      const taxNum = roundScaledToCents(entry.taxScaled);
      return {
        rate: entry.rate,
        taxMode: entry.taxMode,
        netBase: discountAmount > 0 ? roundMoney(baseNum * discountRatio) : baseNum,
        taxAmount: discountAmount > 0 ? roundMoney(taxNum * discountRatio) : taxNum,
      };
    });

  const shippingFee = clampMoney(input.shippingFee, 0);
  const preAdjustmentTotal = roundMoney(taxableSubtotal + taxTotal + shippingFee);

  const safeAdjVal = Number.isFinite(input.adjustmentValue) ? input.adjustmentValue : 0;
  let adjustmentAmount = 0;
  if (input.adjustmentType === 'percent') {
    const adjScaled = (toScaled(preAdjustmentTotal) * toScaled(safeAdjVal)) / (SCALE * 100n);
    adjustmentAmount = roundScaledToCents(adjScaled);
  } else {
    adjustmentAmount = roundMoney(safeAdjVal);
  }

  const grandTotal = Math.max(0, roundMoney(preAdjustmentTotal + adjustmentAmount));

  return {
    items: recalculatedItems,
    subtotal,
    discountAmount,
    taxableSubtotal,
    taxTotal,
    shippingFee,
    adjustmentAmount,
    grandTotal,
    taxBreakdown,
  };
}

const LOCALE_MAP: Record<LanguageCode, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  ar: 'ar-MA',
};

export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'MAD',
  language: LanguageCode = 'en'
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = LOCALE_MAP[language] || 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    const cfg = CURRENCIES.find((c) => c.code === currency);
    return `${safe.toFixed(2)} ${cfg?.symbol ?? currency}`;
  }
}

export function formatNumber(value: number, language: LanguageCode = 'en', maxDecimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  const locale = LOCALE_MAP[language] || 'en-US';
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(safe);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
