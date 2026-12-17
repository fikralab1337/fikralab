export type LanguageCode = 'en' | 'fr' | 'es' | 'ar';
export type ThemeMode = 'light' | 'dark';
export type CurrencyCode = 'MAD' | 'USD' | 'EUR' | 'GBP' | 'CAD' | 'CHF' | 'AED' | 'SAR';

export type AppRoute =
  | 'dashboard'
  | 'quote-builder'
  | 'cv-builder'
  | 'qr-studio'
  | 'image-studio'
  | 'media-downloader'
  | 'pdf-studio'
  | 'security-studio'
  | 'developer-studio'
  | 'clients'
  | 'desktop-app'
  | 'settings'
  | 'admin';

export type DevisSubSection =
  | 'overview'
  | 'quotes'
  | 'invoices'
  | 'payments'
  | 'articles'
  | 'clients';

export type ToolCategory = 'documents' | 'finance' | 'media' | 'utilities';
export type ToolStatus = 'active' | 'coming_soon' | 'deactivated';

export interface MaintenanceConfig {
  enabled: boolean;
  title?: string;
  message?: string;
  countdownEnabled: boolean;
  endsAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  enabled: false,
  title: '',
  message: '',
  countdownEnabled: false,
  endsAt: '',
};

export interface MicroTool {
  id: string;
  key: string;
  category: ToolCategory;
  status: ToolStatus;
  visible: boolean;
  sortOrder: number;
  updatedAt?: string;
  updatedBy?: string;
}

export const ADMIN_EMAIL = 'fikralab1337@gmail.com';

export function isWorkspaceAdmin(user?: UserProfile | null): boolean {
  if (!user || user.disabled) return false;
  return (
    user.role === 'admin' ||
    user.email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export const DEFAULT_TOOLS: MicroTool[] = [
  {
    id: 'quote-builder',
    key: 'quoteBuilder',
    category: 'documents',
    status: 'active',
    visible: true,
    sortOrder: 10,
  },
  {
    id: 'cv-builder',
    key: 'cvBuilder',
    category: 'documents',
    status: 'active',
    visible: true,
    sortOrder: 20,
  },
  {
    id: 'finance-factoring',
    key: 'financeFactoring',
    category: 'finance',
    status: 'coming_soon',
    visible: true,
    sortOrder: 30,
  },
  {
    id: 'image-studio',
    key: 'imageStudio',
    category: 'media',
    status: 'active',
    visible: true,
    sortOrder: 40,
  },
  {
    id: 'media-downloader',
    key: 'mediaDownloader',
    category: 'media',
    status: 'active',
    visible: true,
    sortOrder: 45,
  },
  {
    id: 'qr-generator',
    key: 'qrGenerator',
    category: 'utilities',
    status: 'active',
    visible: true,
    sortOrder: 50,
  },
  {
    id: 'pdf-utilities',
    key: 'pdfUtilities',
    category: 'utilities',
    status: 'active',
    visible: true,
    sortOrder: 60,
  },
  {
    id: 'security-studio',
    key: 'securityStudio',
    category: 'utilities',
    status: 'active',
    visible: true,
    sortOrder: 65,
  },
  {
    id: 'developer-studio',
    key: 'developerStudio',
    category: 'utilities',
    status: 'active',
    visible: true,
    sortOrder: 68,
  },
];

export const TOOL_ID_TO_ROUTE: Record<string, AppRoute | null> = {
  'quote-builder': 'quote-builder',
  'cv-builder': 'cv-builder',
  'finance-factoring': null,
  'image-studio': 'image-studio',
  'media-downloader': 'media-downloader',
  'qr-generator': 'qr-studio',
  'pdf-utilities': 'pdf-studio',
  'security-studio': 'security-studio',
  'developer-studio': 'developer-studio',
};

export const ROUTE_TO_TOOL_ID: Partial<Record<AppRoute, string>> = {
  'quote-builder': 'quote-builder',
  clients: 'quote-builder',
  'cv-builder': 'cv-builder',
  'image-studio': 'image-studio',
  'media-downloader': 'media-downloader',
  'qr-studio': 'qr-generator',
  'pdf-studio': 'pdf-utilities',
  'security-studio': 'security-studio',
  'developer-studio': 'developer-studio',
};

export function isRouteToolEnabled(
  route: AppRoute,
  tools: MicroTool[],
  isAdmin = false
): boolean {
  if (isAdmin) return true;
  const toolId = ROUTE_TO_TOOL_ID[route];
  if (!toolId) return true;
  const tool = tools.find((item) => item.id === toolId);
  if (!tool) return true;
  return tool.visible && tool.status === 'active';
}

export interface UserPreferences {
  language: LanguageCode;
  theme: ThemeMode;
  currency: CurrencyCode;
  defaultSellerName?: string;
  defaultSellerDetails?: string;
  defaultTaxRate?: number;
  defaultTerms?: string;
}

export type ClientPlatform = 'web' | 'desktop';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: 'user' | 'admin';
  disabled: boolean;
  emailVerified?: boolean;
  authProvider?: 'google' | 'password';
  preferences: UserPreferences;
  lastPlatform?: ClientPlatform;
  isOnline?: boolean;
  lastSeenAt?: string;
  loginCount?: number;
  lastToolId?: string;
  toolUsage?: Record<string, number>;
  createdAt?: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

export interface ClientRecord {
  id: string;
  ownerId: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  taxId?: string;
  billingAddress?: string;
  shippingAddress?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type TaxMode = 'exclusive' | 'inclusive';
export type AdjustmentType = 'fixed' | 'percent';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired';
export type InvoiceStatus = 'draft' | 'sent' | 'partially_paid' | 'paid' | 'overdue' | 'void';
export type PaymentMethod = 'bank_transfer' | 'cash' | 'check' | 'card' | 'other';

export interface ReusableItem {
  id: string;
  ownerId: string;
  details: string;
  description?: string;
  unit?: string;
  unitPrice: number;
  taxRate: number;
  taxMode: TaxMode;
  defaultQuantity?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface QuoteItem {
  id: string;
  details: string;
  description?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  taxMode: TaxMode;
  lineSubtotal: number;
  lineTax: number;
  lineTotal: number;
}

export interface QuoteAttachment {
  id: string;
  name: string;
  size: number;
  contentType: string;
  storagePath: string;
  downloadUrl: string;
  uploadedAt: string;
}

export interface SessionAttachment {
  id: string;
  name: string;
  size: number;
  contentType: string;
  objectUrl: string;
  addedAt: string;
}

export interface QuoteDocument {
  id: string;
  ownerId: string;
  quoteNumber: string;
  referenceNumber?: string;
  status: QuoteStatus;
  quoteDate: string;
  expirationDate?: string;
  sellerName?: string;
  sellerDetails?: string;
  projectName?: string;
  clientId?: string;
  clientName: string;
  billingAddress?: string;
  shippingAddress?: string;
  currency: CurrencyCode;
  companyLogoUrl?: string;
  companyLogoPath?: string;
  items: QuoteItem[];
  discountType: AdjustmentType;
  discountValue: number;
  shippingFee: number;
  adjustmentType: AdjustmentType;
  adjustmentValue: number;
  adjustmentLabel?: string;
  discountAmount: number;
  adjustmentAmount: number;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  termsAndConditions?: string;
  notes?: string;
  attachments: QuoteAttachment[];
  createdAt?: string;
  updatedAt?: string;
}

export interface InvoiceDocument {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  referenceNumber?: string;
  sourceQuoteId?: string;
  sourceQuoteNumber?: string;
  status: InvoiceStatus;
  invoiceDate: string;
  dueDate?: string;
  sellerName?: string;
  sellerDetails?: string;
  projectName?: string;
  clientId?: string;
  clientName: string;
  billingAddress?: string;
  shippingAddress?: string;
  currency: CurrencyCode;
  companyLogoUrl?: string;
  companyLogoPath?: string;
  items: QuoteItem[];
  discountType: AdjustmentType;
  discountValue: number;
  shippingFee: number;
  adjustmentType: AdjustmentType;
  adjustmentValue: number;
  adjustmentLabel?: string;
  discountAmount: number;
  adjustmentAmount: number;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
  termsAndConditions?: string;
  notes?: string;
  attachments: QuoteAttachment[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PaymentRecord {
  id: string;
  ownerId: string;
  paymentNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId?: string;
  clientName: string;
  paymentDate: string;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  reference?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export const FIELD_LIMITS = {
  quoteNumber: 64,
  invoiceNumber: 64,
  paymentNumber: 64,
  referenceNumber: 64,
  sellerName: 160,
  sellerDetails: 500,
  projectName: 200,
  clientName: 160,
  company: 160,
  email: 200,
  phone: 60,
  taxId: 80,
  address: 600,
  notes: 1000,
  quoteNotes: 2000,
  terms: 4000,
  itemDetails: 200,
  itemDescription: 1000,
  itemUnit: 32,
  adjustmentLabel: 80,
  maxItems: 100,
  maxAttachments: 3,
  maxAttachmentUrlChars: 2048,
  maxAttachmentChars: 350000,
  maxLogoInputBytes: 20 * 1024 * 1024,
  maxLogoDataBytes: 200 * 1024,
  maxLogoChars: 200 * 1024,
  maxFirestoreDocBytes: 950 * 1024,
} as const;
