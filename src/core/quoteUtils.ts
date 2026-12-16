import type {
  CurrencyCode,
  InvoiceDocument,
  PaymentMethod,
  PaymentRecord,
  QuoteDocument,
  QuoteItem,
} from './types';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}${rand}`;
}

export function generateQuoteNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const entropy = Math.random().toString(36).toUpperCase().slice(2, 4);
  return `DEV-${year}${month}-${randomDigits}${entropy}`;
}

export function generateInvoiceNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const entropy = Math.random().toString(36).toUpperCase().slice(2, 4);
  return `FAC-${year}${month}-${randomDigits}${entropy}`;
}

export function generatePaymentNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  const entropy = Math.random().toString(36).toUpperCase().slice(2, 4);
  return `PAY-${year}${month}-${randomDigits}${entropy}`;
}

export function getDefaultQuoteDates(): { quoteDate: string; expirationDate: string } {
  const today = new Date();
  const expiry = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000);
  return {
    quoteDate: today.toISOString().slice(0, 10),
    expirationDate: expiry.toISOString().slice(0, 10),
  };
}

export function createEmptyQuoteItem(defaultTaxRate = 20): QuoteItem {
  return {
    id: generateId('item'),
    details: '',
    description: '',
    unit: 'unit',
    quantity: 1,
    unitPrice: 0,
    taxRate: defaultTaxRate,
    taxMode: 'exclusive',
    lineSubtotal: 0,
    lineTax: 0,
    lineTotal: 0,
  };
}

export function createBlankQuote(params: {
  ownerId: string;
  currency?: CurrencyCode;
  sellerName?: string;
  sellerDetails?: string;
  defaultTaxRate?: number;
  defaultTerms?: string;
}): QuoteDocument {
  const { quoteDate, expirationDate } = getDefaultQuoteDates();
  const defaultTax = params.defaultTaxRate ?? 20;
  return {
    id: generateId('quote'),
    ownerId: params.ownerId,
    quoteNumber: generateQuoteNumber(),
    referenceNumber: '',
    status: 'draft',
    quoteDate,
    expirationDate,
    sellerName: params.sellerName ?? '',
    sellerDetails: params.sellerDetails ?? '',
    projectName: '',
    clientId: '',
    clientName: '',
    billingAddress: '',
    shippingAddress: '',
    currency: params.currency ?? 'MAD',
    companyLogoUrl: '',
    companyLogoPath: '',
    items: [createEmptyQuoteItem(defaultTax)],
    discountType: 'fixed',
    discountValue: 0,
    shippingFee: 0,
    adjustmentType: 'fixed',
    adjustmentValue: 0,
    adjustmentLabel: '',
    discountAmount: 0,
    adjustmentAmount: 0,
    subtotal: 0,
    taxTotal: 0,
    grandTotal: 0,
    termsAndConditions: params.defaultTerms ?? '',
    notes: '',
    attachments: [],
  };
}

export function createBlankInvoice(params: {
  ownerId: string;
  currency?: CurrencyCode;
  sellerName?: string;
  sellerDetails?: string;
  defaultTaxRate?: number;
  defaultTerms?: string;
}): InvoiceDocument {
  const { quoteDate, expirationDate } = getDefaultQuoteDates();
  const defaultTax = params.defaultTaxRate ?? 20;
  return {
    id: generateId('inv'),
    ownerId: params.ownerId,
    invoiceNumber: generateInvoiceNumber(),
    referenceNumber: '',
    sourceQuoteId: '',
    sourceQuoteNumber: '',
    status: 'draft',
    invoiceDate: quoteDate,
    dueDate: expirationDate,
    sellerName: params.sellerName ?? '',
    sellerDetails: params.sellerDetails ?? '',
    projectName: '',
    clientId: '',
    clientName: '',
    billingAddress: '',
    shippingAddress: '',
    currency: params.currency ?? 'MAD',
    companyLogoUrl: '',
    companyLogoPath: '',
    items: [createEmptyQuoteItem(defaultTax)],
    discountType: 'fixed',
    discountValue: 0,
    shippingFee: 0,
    adjustmentType: 'fixed',
    adjustmentValue: 0,
    adjustmentLabel: '',
    discountAmount: 0,
    adjustmentAmount: 0,
    subtotal: 0,
    taxTotal: 0,
    grandTotal: 0,
    amountPaid: 0,
    balanceDue: 0,
    termsAndConditions: params.defaultTerms ?? '',
    notes: '',
    attachments: [],
  };
}

export function convertQuoteToInvoice(quote: QuoteDocument): InvoiceDocument {
  const { quoteDate, expirationDate } = getDefaultQuoteDates();
  return {
    id: generateId('inv'),
    ownerId: quote.ownerId,
    invoiceNumber: generateInvoiceNumber(),
    referenceNumber: quote.referenceNumber || quote.quoteNumber,
    sourceQuoteId: quote.id,
    sourceQuoteNumber: quote.quoteNumber,
    status: 'draft',
    invoiceDate: quoteDate,
    dueDate: expirationDate,
    sellerName: quote.sellerName ?? '',
    sellerDetails: quote.sellerDetails ?? '',
    projectName: quote.projectName ?? '',
    clientId: quote.clientId ?? '',
    clientName: quote.clientName,
    billingAddress: quote.billingAddress ?? '',
    shippingAddress: quote.shippingAddress ?? '',
    currency: quote.currency,
    companyLogoUrl: quote.companyLogoUrl ?? '',
    companyLogoPath: quote.companyLogoPath ?? '',
    items: quote.items.map((item) => ({ ...item })),
    discountType: quote.discountType,
    discountValue: quote.discountValue,
    shippingFee: quote.shippingFee,
    adjustmentType: quote.adjustmentType,
    adjustmentValue: quote.adjustmentValue,
    adjustmentLabel: quote.adjustmentLabel ?? '',
    discountAmount: quote.discountAmount,
    adjustmentAmount: quote.adjustmentAmount,
    subtotal: quote.subtotal,
    taxTotal: quote.taxTotal,
    grandTotal: quote.grandTotal,
    amountPaid: 0,
    balanceDue: quote.grandTotal,
    termsAndConditions: quote.termsAndConditions ?? '',
    notes: quote.notes ?? '',
    attachments: quote.attachments.map((att) => ({ ...att })),
  };
}

export function createBlankPayment(params: {
  ownerId: string;
  invoice?: InvoiceDocument;
  method?: PaymentMethod;
}): PaymentRecord {
  const today = new Date().toISOString().slice(0, 10);
  const inv = params.invoice;
  return {
    id: generateId('pay'),
    ownerId: params.ownerId,
    paymentNumber: generatePaymentNumber(),
    invoiceId: inv?.id ?? '',
    invoiceNumber: inv?.invoiceNumber ?? '',
    clientId: inv?.clientId ?? '',
    clientName: inv?.clientName ?? '',
    paymentDate: today,
    amount: inv ? Math.max(0, Number((inv.balanceDue ?? inv.grandTotal).toFixed(2))) : 0,
    currency: inv?.currency ?? 'MAD',
    method: params.method ?? 'bank_transfer',
    reference: '',
    notes: '',
  };
}
