import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { createDefaultQrConfig, createDefaultQrFields, getDynamicQrBaseUrl } from '../../core/qrEngine';
import type { QrStudioConfig } from '../../core/qrTypes';
import {
  estimateFirestoreDocumentBytes,
  isSafeLegacyDataUrl,
  isSafePersistedLogoUrl,
  validateHttpsUrl,
} from '../../core/documentMedia';
import { calculateQuoteTotals } from '../../core/money';
import {
  DEFAULT_MAINTENANCE_CONFIG,
  DEFAULT_TOOLS,
  FIELD_LIMITS,
  type ClientRecord,
  type InvoiceDocument,
  type MaintenanceConfig,
  type MicroTool,
  type PaymentRecord,
  type QuoteAttachment,
  type QuoteDocument,
  type ReusableItem,
  type UserPreferences,
  type UserProfile,
} from '../../core/types';
import {
  applyPendingOpsToCollection,
  deleteCachedEntity,
  enqueuePendingOp,
  getActiveOfflineUid,
  getPendingOps,
  getVaultSync,
  markVaultSyncedNow,
  removePendingOp,
  setCachedCollection,
  upsertCachedEntity,
  type OfflineEntityType,
} from '../offline/offlineStore';
import { auth, db, isBrowserOnline, isOfflineOrNetworkError } from './config';
import { handleFirestoreError, OperationType } from './errors';

function sanitizePersistedLogoUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.startsWith('blob:')) return '';
  if (!isSafePersistedLogoUrl(trimmed)) return '';
  return trimmed;
}

function sanitizePersistedAttachments(attachments: QuoteAttachment[]): QuoteAttachment[] {
  const sanitized: QuoteAttachment[] = [];
  for (const att of attachments) {
    if (sanitized.length >= FIELD_LIMITS.maxAttachments) break;
    const rawUrl = (att.downloadUrl ?? '').trim();
    if (!rawUrl || rawUrl.startsWith('blob:')) {
      continue;
    }
    const httpsUrl = validateHttpsUrl(rawUrl, FIELD_LIMITS.maxAttachmentUrlChars);
    if (httpsUrl) {
      sanitized.push({
        id: att.id,
        name: att.name.trim().slice(0, 200) || 'Link',
        size: 0,
        contentType: 'text/uri-list',
        storagePath: '',
        downloadUrl: httpsUrl,
        uploadedAt: att.uploadedAt,
      });
      continue;
    }
    if (isSafeLegacyDataUrl(rawUrl) && rawUrl.length <= FIELD_LIMITS.maxAttachmentChars) {
      sanitized.push({
        id: att.id,
        name: att.name.slice(0, 200),
        size: Number(att.size) || 0,
        contentType: att.contentType.slice(0, 120),
        storagePath: (att.storagePath ?? '').slice(0, 400),
        downloadUrl: rawUrl,
        uploadedAt: att.uploadedAt,
      });
    }
  }
  return sanitized;
}

function mapTimestamp(val: unknown): string | undefined {
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof val === 'string' ? val : undefined;
}

function sortDescByUpdated<T extends { updatedAt?: string; createdAt?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const tb = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return tb - ta;
  });
}

function isNotFoundFirestoreError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code).toLowerCase()
      : '';
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return code.includes('not-found') || msg.includes('no document to update');
}

// ============================================================================
// CLIENTS
// ============================================================================

function buildClientWriteFields(client: Omit<ClientRecord, 'ownerId' | 'createdAt' | 'updatedAt'>) {
  return {
    name: client.name.trim().slice(0, FIELD_LIMITS.clientName),
    company: (client.company ?? '').trim().slice(0, FIELD_LIMITS.company),
    email: (client.email ?? '').trim().slice(0, FIELD_LIMITS.email),
    phone: (client.phone ?? '').trim().slice(0, FIELD_LIMITS.phone),
    taxId: (client.taxId ?? '').trim().slice(0, FIELD_LIMITS.taxId),
    billingAddress: (client.billingAddress ?? '').trim().slice(0, FIELD_LIMITS.address),
    shippingAddress: (client.shippingAddress ?? '').trim().slice(0, FIELD_LIMITS.address),
    notes: (client.notes ?? '').trim().slice(0, FIELD_LIMITS.notes),
  };
}

export async function fetchUserClients(uid: string): Promise<ClientRecord[]> {
  const path = 'clients';
  if (!isBrowserOnline()) {
    return sortDescByUpdated(getVaultSync(uid).clients);
  }
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    const list: ClientRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        name: String(data.name ?? ''),
        company: data.company ? String(data.company) : '',
        email: data.email ? String(data.email) : '',
        phone: data.phone ? String(data.phone) : '',
        taxId: data.taxId ? String(data.taxId) : '',
        billingAddress: data.billingAddress ? String(data.billingAddress) : '',
        shippingAddress: data.shippingAddress ? String(data.shippingAddress) : '',
        notes: data.notes ? String(data.notes) : '',
        createdAt: mapTimestamp(data.createdAt),
        updatedAt: mapTimestamp(data.updatedAt),
      };
    });
    const merged = applyPendingOpsToCollection(uid, 'client', list);
    setCachedCollection(uid, 'clients', merged);
    return merged;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return sortDescByUpdated(getVaultSync(uid).clients);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveClientRecord(
  uid: string,
  client: Omit<ClientRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<ClientRecord> {
  const path = `clients/${client.id}`;
  const ref = doc(db, 'clients', client.id);
  const sanitizedFields = buildClientWriteFields(client);
  const nowIso = new Date().toISOString();

  const savedRecord: ClientRecord = {
    id: client.id,
    ownerId: uid,
    ...sanitizedFields,
    createdAt: isNew ? nowIso : undefined,
    updatedAt: nowIso,
  };

  upsertCachedEntity(uid, 'clients', savedRecord);

  if (!isBrowserOnline()) {
    enqueuePendingOp(uid, {
      entity: 'client',
      action: isNew ? 'create' : 'update',
      docId: savedRecord.id,
      payload: savedRecord,
    });
    return savedRecord;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...sanitizedFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        await updateDoc(ref, {
          ...sanitizedFields,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, {
            ownerId: uid,
            ...sanitizedFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    }
    return savedRecord;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      enqueuePendingOp(uid, {
        entity: 'client',
        action: isNew ? 'create' : 'update',
        docId: savedRecord.id,
        payload: savedRecord,
      });
      return savedRecord;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteClientRecord(clientId: string, uid?: string): Promise<void> {
  const ownerUid = uid ?? getActiveOfflineUid();
  if (ownerUid) {
    deleteCachedEntity(ownerUid, 'clients', clientId);
  }

  if (!isBrowserOnline()) {
    if (ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'client',
        action: 'delete',
        docId: clientId,
      });
    }
    return;
  }

  const path = `clients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (error) {
    if (isNotFoundFirestoreError(error)) return;
    if (isOfflineOrNetworkError(error) && ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'client',
        action: 'delete',
        docId: clientId,
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// REUSABLE ITEM LIBRARY
// ============================================================================

function buildLibraryItemWriteFields(item: Omit<ReusableItem, 'ownerId' | 'createdAt' | 'updatedAt'>) {
  return {
    details: item.details.trim().slice(0, FIELD_LIMITS.itemDetails),
    description: (item.description ?? '').trim().slice(0, FIELD_LIMITS.itemDescription),
    unit: (item.unit ?? 'unit').trim().slice(0, FIELD_LIMITS.itemUnit),
    unitPrice: Math.max(0, Number(item.unitPrice) || 0),
    taxRate: Math.min(100, Math.max(0, Number(item.taxRate) || 0)),
    taxMode: item.taxMode === 'inclusive' ? ('inclusive' as const) : ('exclusive' as const),
    defaultQuantity: Math.max(0.01, Number(item.defaultQuantity) || 1),
  };
}

export async function fetchLibraryItems(uid: string): Promise<ReusableItem[]> {
  const path = 'itemLibrary';
  if (!isBrowserOnline()) {
    return sortDescByUpdated(getVaultSync(uid).libraryItems);
  }
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    const list: ReusableItem[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        details: String(data.details ?? ''),
        description: data.description ? String(data.description) : '',
        unit: data.unit ? String(data.unit) : 'unit',
        unitPrice: Number(data.unitPrice ?? 0),
        taxRate: Number(data.taxRate ?? 0),
        taxMode: data.taxMode === 'inclusive' ? 'inclusive' : 'exclusive',
        defaultQuantity: Number(data.defaultQuantity ?? 1),
        createdAt: mapTimestamp(data.createdAt),
        updatedAt: mapTimestamp(data.updatedAt),
      };
    });
    const merged = applyPendingOpsToCollection(uid, 'libraryItem', list);
    setCachedCollection(uid, 'libraryItems', merged);
    return merged;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return sortDescByUpdated(getVaultSync(uid).libraryItems);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveLibraryItem(
  uid: string,
  item: Omit<ReusableItem, 'ownerId' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<ReusableItem> {
  const path = `itemLibrary/${item.id}`;
  const ref = doc(db, 'itemLibrary', item.id);
  const sanitized = buildLibraryItemWriteFields(item);
  const nowIso = new Date().toISOString();

  const savedRecord: ReusableItem = {
    id: item.id,
    ownerId: uid,
    ...sanitized,
    createdAt: isNew ? nowIso : undefined,
    updatedAt: nowIso,
  };

  upsertCachedEntity(uid, 'libraryItems', savedRecord);

  if (!isBrowserOnline()) {
    enqueuePendingOp(uid, {
      entity: 'libraryItem',
      action: isNew ? 'create' : 'update',
      docId: savedRecord.id,
      payload: savedRecord,
    });
    return savedRecord;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        await updateDoc(ref, {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, {
            ownerId: uid,
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    }
    return savedRecord;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      enqueuePendingOp(uid, {
        entity: 'libraryItem',
        action: isNew ? 'create' : 'update',
        docId: savedRecord.id,
        payload: savedRecord,
      });
      return savedRecord;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteLibraryItem(itemId: string, uid?: string): Promise<void> {
  const ownerUid = uid ?? getActiveOfflineUid();
  if (ownerUid) {
    deleteCachedEntity(ownerUid, 'libraryItems', itemId);
  }

  if (!isBrowserOnline()) {
    if (ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'libraryItem',
        action: 'delete',
        docId: itemId,
      });
    }
    return;
  }

  const path = `itemLibrary/${itemId}`;
  try {
    await deleteDoc(doc(db, 'itemLibrary', itemId));
  } catch (error) {
    if (isNotFoundFirestoreError(error)) return;
    if (isOfflineOrNetworkError(error) && ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'libraryItem',
        action: 'delete',
        docId: itemId,
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// QUOTES
// ============================================================================

function buildQuoteWriteFields(uid: string, quote: QuoteDocument) {
  const path = `quotes/${quote.id}`;
  const totals = calculateQuoteTotals({
    items: quote.items.slice(0, FIELD_LIMITS.maxItems),
    discountType: quote.discountType,
    discountValue: quote.discountValue,
    shippingFee: quote.shippingFee,
    adjustmentType: quote.adjustmentType,
    adjustmentValue: quote.adjustmentValue,
  });

  const cleanItems = totals.items.map((item) => ({
    id: item.id,
    details: item.details.trim().slice(0, FIELD_LIMITS.itemDetails),
    description: (item.description ?? '').trim().slice(0, FIELD_LIMITS.itemDescription),
    unit: (item.unit ?? 'unit').trim().slice(0, FIELD_LIMITS.itemUnit),
    quantity: Math.max(0, Number(item.quantity) || 0),
    unitPrice: Math.max(0, Number(item.unitPrice) || 0),
    taxRate: Math.min(100, Math.max(0, Number(item.taxRate) || 0)),
    taxMode: item.taxMode,
    lineSubtotal: item.lineSubtotal,
    lineTax: item.lineTax,
    lineTotal: item.lineTotal,
  }));

  const cleanAttachments = sanitizePersistedAttachments(quote.attachments);

  const mutableFields = {
    quoteNumber: quote.quoteNumber.trim().slice(0, FIELD_LIMITS.quoteNumber),
    referenceNumber: (quote.referenceNumber ?? '').trim().slice(0, FIELD_LIMITS.referenceNumber),
    status: quote.status,
    quoteDate: quote.quoteDate.slice(0, 20),
    expirationDate: (quote.expirationDate ?? '').slice(0, 20),
    sellerName: (quote.sellerName ?? '').trim().slice(0, FIELD_LIMITS.sellerName),
    sellerDetails: (quote.sellerDetails ?? '').trim().slice(0, FIELD_LIMITS.sellerDetails),
    projectName: (quote.projectName ?? '').trim().slice(0, FIELD_LIMITS.projectName),
    clientId: (quote.clientId ?? '').slice(0, 128),
    clientName: quote.clientName.trim().slice(0, FIELD_LIMITS.clientName),
    billingAddress: (quote.billingAddress ?? '').trim().slice(0, FIELD_LIMITS.address),
    shippingAddress: (quote.shippingAddress ?? '').trim().slice(0, FIELD_LIMITS.address),
    currency: quote.currency,
    companyLogoUrl: sanitizePersistedLogoUrl(quote.companyLogoUrl),
    companyLogoPath: (quote.companyLogoPath ?? '').slice(0, 300),
    items: cleanItems,
    discountType: quote.discountType,
    discountValue: Math.max(0, Number(quote.discountValue) || 0),
    shippingFee: totals.shippingFee,
    adjustmentType: quote.adjustmentType,
    adjustmentValue: Number(quote.adjustmentValue) || 0,
    adjustmentLabel: (quote.adjustmentLabel ?? '').trim().slice(0, FIELD_LIMITS.adjustmentLabel),
    discountAmount: totals.discountAmount,
    adjustmentAmount: totals.adjustmentAmount,
    subtotal: totals.subtotal,
    taxTotal: totals.taxTotal,
    grandTotal: totals.grandTotal,
    termsAndConditions: (quote.termsAndConditions ?? '').trim().slice(0, FIELD_LIMITS.terms),
    notes: (quote.notes ?? '').trim().slice(0, FIELD_LIMITS.quoteNotes),
    attachments: cleanAttachments,
  };

  const estimatedBytes = estimateFirestoreDocumentBytes(path, {
    ownerId: uid,
    ...mutableFields,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  if (estimatedBytes > FIELD_LIMITS.maxFirestoreDocBytes) {
    throw new Error('FIRESTORE_DOC_TOO_LARGE');
  }

  return mutableFields;
}

export async function fetchUserQuotes(uid: string): Promise<QuoteDocument[]> {
  const path = 'quotes';
  if (!isBrowserOnline()) {
    return sortDescByUpdated(getVaultSync(uid).quotes);
  }
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const list: QuoteDocument[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        quoteNumber: String(data.quoteNumber ?? ''),
        referenceNumber: data.referenceNumber ? String(data.referenceNumber) : '',
        status: (data.status as QuoteDocument['status']) ?? 'draft',
        quoteDate: String(data.quoteDate ?? ''),
        expirationDate: data.expirationDate ? String(data.expirationDate) : '',
        sellerName: data.sellerName ? String(data.sellerName) : '',
        sellerDetails: data.sellerDetails ? String(data.sellerDetails) : '',
        projectName: data.projectName ? String(data.projectName) : '',
        clientId: data.clientId ? String(data.clientId) : '',
        clientName: String(data.clientName ?? ''),
        billingAddress: data.billingAddress ? String(data.billingAddress) : '',
        shippingAddress: data.shippingAddress ? String(data.shippingAddress) : '',
        currency: (data.currency as QuoteDocument['currency']) ?? 'MAD',
        companyLogoUrl: data.companyLogoUrl ? String(data.companyLogoUrl) : '',
        companyLogoPath: data.companyLogoPath ? String(data.companyLogoPath) : '',
        items: Array.isArray(data.items) ? data.items : [],
        discountType: data.discountType === 'percent' ? 'percent' : 'fixed',
        discountValue: Number(data.discountValue ?? 0),
        shippingFee: Number(data.shippingFee ?? 0),
        adjustmentType: data.adjustmentType === 'percent' ? 'percent' : 'fixed',
        adjustmentValue: Number(data.adjustmentValue ?? 0),
        adjustmentLabel: data.adjustmentLabel ? String(data.adjustmentLabel) : '',
        discountAmount: Number(data.discountAmount ?? 0),
        adjustmentAmount: Number(data.adjustmentAmount ?? 0),
        subtotal: Number(data.subtotal ?? 0),
        taxTotal: Number(data.taxTotal ?? 0),
        grandTotal: Number(data.grandTotal ?? 0),
        termsAndConditions: data.termsAndConditions ? String(data.termsAndConditions) : '',
        notes: data.notes ? String(data.notes) : '',
        attachments: Array.isArray(data.attachments) ? data.attachments : [],
        createdAt: mapTimestamp(data.createdAt),
        updatedAt: mapTimestamp(data.updatedAt),
      };
    });
    const merged = applyPendingOpsToCollection(uid, 'quote', list);
    setCachedCollection(uid, 'quotes', merged);
    return merged;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return sortDescByUpdated(getVaultSync(uid).quotes);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveQuoteDocument(
  uid: string,
  quote: QuoteDocument,
  isNew: boolean
): Promise<QuoteDocument> {
  const path = `quotes/${quote.id}`;
  const ref = doc(db, 'quotes', quote.id);
  const mutableFields = buildQuoteWriteFields(uid, quote);
  const nowIso = new Date().toISOString();

  const savedRecord: QuoteDocument = {
    ...quote,
    ...mutableFields,
    ownerId: uid,
    createdAt: quote.createdAt ?? (isNew ? nowIso : undefined),
    updatedAt: nowIso,
  };

  upsertCachedEntity(uid, 'quotes', savedRecord);

  if (!isBrowserOnline()) {
    enqueuePendingOp(uid, {
      entity: 'quote',
      action: isNew ? 'create' : 'update',
      docId: savedRecord.id,
      payload: savedRecord,
    });
    return savedRecord;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, {
            ownerId: uid,
            ...mutableFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    }

    return savedRecord;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      enqueuePendingOp(uid, {
        entity: 'quote',
        action: isNew ? 'create' : 'update',
        docId: savedRecord.id,
        payload: savedRecord,
      });
      return savedRecord;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteQuoteDocument(quoteId: string, uid?: string): Promise<void> {
  const ownerUid = uid ?? getActiveOfflineUid();
  if (ownerUid) {
    deleteCachedEntity(ownerUid, 'quotes', quoteId);
  }

  if (!isBrowserOnline()) {
    if (ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'quote',
        action: 'delete',
        docId: quoteId,
      });
    }
    return;
  }

  const path = `quotes/${quoteId}`;
  try {
    await deleteDoc(doc(db, 'quotes', quoteId));
  } catch (error) {
    if (isNotFoundFirestoreError(error)) return;
    if (isOfflineOrNetworkError(error) && ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'quote',
        action: 'delete',
        docId: quoteId,
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// INVOICES (FACTURES)
// ============================================================================

function buildInvoiceWriteFields(uid: string, invoice: InvoiceDocument) {
  const path = `invoices/${invoice.id}`;
  const totals = calculateQuoteTotals({
    items: invoice.items.slice(0, FIELD_LIMITS.maxItems),
    discountType: invoice.discountType,
    discountValue: invoice.discountValue,
    shippingFee: invoice.shippingFee,
    adjustmentType: invoice.adjustmentType,
    adjustmentValue: invoice.adjustmentValue,
  });

  const cleanItems = totals.items.map((item) => ({
    id: item.id,
    details: item.details.trim().slice(0, FIELD_LIMITS.itemDetails),
    description: (item.description ?? '').trim().slice(0, FIELD_LIMITS.itemDescription),
    unit: (item.unit ?? 'unit').trim().slice(0, FIELD_LIMITS.itemUnit),
    quantity: Math.max(0, Number(item.quantity) || 0),
    unitPrice: Math.max(0, Number(item.unitPrice) || 0),
    taxRate: Math.min(100, Math.max(0, Number(item.taxRate) || 0)),
    taxMode: item.taxMode,
    lineSubtotal: item.lineSubtotal,
    lineTax: item.lineTax,
    lineTotal: item.lineTotal,
  }));

  const cleanAttachments = sanitizePersistedAttachments(invoice.attachments);

  const amountPaid = Math.max(0, Number(invoice.amountPaid) || 0);
  const balanceDue = Math.max(0, Number((totals.grandTotal - amountPaid).toFixed(2)));

  let resolvedStatus = invoice.status;
  if (resolvedStatus !== 'void') {
    if (amountPaid >= totals.grandTotal && totals.grandTotal > 0) {
      resolvedStatus = 'paid';
    } else if (amountPaid > 0 && amountPaid < totals.grandTotal) {
      resolvedStatus = 'partially_paid';
    } else if (amountPaid === 0 && (resolvedStatus === 'paid' || resolvedStatus === 'partially_paid')) {
      resolvedStatus = 'sent';
    }
  }

  const mutableFields = {
    invoiceNumber: invoice.invoiceNumber.trim().slice(0, FIELD_LIMITS.invoiceNumber),
    referenceNumber: (invoice.referenceNumber ?? '').trim().slice(0, FIELD_LIMITS.referenceNumber),
    sourceQuoteId: (invoice.sourceQuoteId ?? '').slice(0, 128),
    sourceQuoteNumber: (invoice.sourceQuoteNumber ?? '').trim().slice(0, FIELD_LIMITS.quoteNumber),
    status: resolvedStatus,
    invoiceDate: invoice.invoiceDate.slice(0, 20),
    dueDate: (invoice.dueDate ?? '').slice(0, 20),
    sellerName: (invoice.sellerName ?? '').trim().slice(0, FIELD_LIMITS.sellerName),
    sellerDetails: (invoice.sellerDetails ?? '').trim().slice(0, FIELD_LIMITS.sellerDetails),
    projectName: (invoice.projectName ?? '').trim().slice(0, FIELD_LIMITS.projectName),
    clientId: (invoice.clientId ?? '').slice(0, 128),
    clientName: invoice.clientName.trim().slice(0, FIELD_LIMITS.clientName),
    billingAddress: (invoice.billingAddress ?? '').trim().slice(0, FIELD_LIMITS.address),
    shippingAddress: (invoice.shippingAddress ?? '').trim().slice(0, FIELD_LIMITS.address),
    currency: invoice.currency,
    companyLogoUrl: sanitizePersistedLogoUrl(invoice.companyLogoUrl),
    companyLogoPath: (invoice.companyLogoPath ?? '').slice(0, 300),
    items: cleanItems,
    discountType: invoice.discountType,
    discountValue: Math.max(0, Number(invoice.discountValue) || 0),
    shippingFee: totals.shippingFee,
    adjustmentType: invoice.adjustmentType,
    adjustmentValue: Number(invoice.adjustmentValue) || 0,
    adjustmentLabel: (invoice.adjustmentLabel ?? '').trim().slice(0, FIELD_LIMITS.adjustmentLabel),
    discountAmount: totals.discountAmount,
    adjustmentAmount: totals.adjustmentAmount,
    subtotal: totals.subtotal,
    taxTotal: totals.taxTotal,
    grandTotal: totals.grandTotal,
    amountPaid,
    balanceDue,
    termsAndConditions: (invoice.termsAndConditions ?? '').trim().slice(0, FIELD_LIMITS.terms),
    notes: (invoice.notes ?? '').trim().slice(0, FIELD_LIMITS.quoteNotes),
    attachments: cleanAttachments,
  };

  const estimatedBytes = estimateFirestoreDocumentBytes(path, {
    ownerId: uid,
    ...mutableFields,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  if (estimatedBytes > FIELD_LIMITS.maxFirestoreDocBytes) {
    throw new Error('FIRESTORE_DOC_TOO_LARGE');
  }

  return mutableFields;
}

export async function fetchUserInvoices(uid: string): Promise<InvoiceDocument[]> {
  const path = 'invoices';
  if (!isBrowserOnline()) {
    return sortDescByUpdated(getVaultSync(uid).invoices);
  }
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const list: InvoiceDocument[] = snap.docs.map((d) => {
      const data = d.data();
      const grandTotal = Number(data.grandTotal ?? 0);
      const amountPaid = Number(data.amountPaid ?? 0);
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        invoiceNumber: String(data.invoiceNumber ?? ''),
        referenceNumber: data.referenceNumber ? String(data.referenceNumber) : '',
        sourceQuoteId: data.sourceQuoteId ? String(data.sourceQuoteId) : '',
        sourceQuoteNumber: data.sourceQuoteNumber ? String(data.sourceQuoteNumber) : '',
        status: (data.status as InvoiceDocument['status']) ?? 'draft',
        invoiceDate: String(data.invoiceDate ?? ''),
        dueDate: data.dueDate ? String(data.dueDate) : '',
        sellerName: data.sellerName ? String(data.sellerName) : '',
        sellerDetails: data.sellerDetails ? String(data.sellerDetails) : '',
        projectName: data.projectName ? String(data.projectName) : '',
        clientId: data.clientId ? String(data.clientId) : '',
        clientName: String(data.clientName ?? ''),
        billingAddress: data.billingAddress ? String(data.billingAddress) : '',
        shippingAddress: data.shippingAddress ? String(data.shippingAddress) : '',
        currency: (data.currency as InvoiceDocument['currency']) ?? 'MAD',
        companyLogoUrl: data.companyLogoUrl ? String(data.companyLogoUrl) : '',
        companyLogoPath: data.companyLogoPath ? String(data.companyLogoPath) : '',
        items: Array.isArray(data.items) ? data.items : [],
        discountType: data.discountType === 'percent' ? 'percent' : 'fixed',
        discountValue: Number(data.discountValue ?? 0),
        shippingFee: Number(data.shippingFee ?? 0),
        adjustmentType: data.adjustmentType === 'percent' ? 'percent' : 'fixed',
        adjustmentValue: Number(data.adjustmentValue ?? 0),
        adjustmentLabel: data.adjustmentLabel ? String(data.adjustmentLabel) : '',
        discountAmount: Number(data.discountAmount ?? 0),
        adjustmentAmount: Number(data.adjustmentAmount ?? 0),
        subtotal: Number(data.subtotal ?? 0),
        taxTotal: Number(data.taxTotal ?? 0),
        grandTotal,
        amountPaid,
        balanceDue:
          data.balanceDue !== undefined
            ? Number(data.balanceDue)
            : Math.max(0, Number((grandTotal - amountPaid).toFixed(2))),
        termsAndConditions: data.termsAndConditions ? String(data.termsAndConditions) : '',
        notes: data.notes ? String(data.notes) : '',
        attachments: Array.isArray(data.attachments) ? data.attachments : [],
        createdAt: mapTimestamp(data.createdAt),
        updatedAt: mapTimestamp(data.updatedAt),
      };
    });
    const merged = applyPendingOpsToCollection(uid, 'invoice', list);
    setCachedCollection(uid, 'invoices', merged);
    return merged;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return sortDescByUpdated(getVaultSync(uid).invoices);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveInvoiceDocument(
  uid: string,
  invoice: InvoiceDocument,
  isNew: boolean
): Promise<InvoiceDocument> {
  const path = `invoices/${invoice.id}`;
  const ref = doc(db, 'invoices', invoice.id);
  const mutableFields = buildInvoiceWriteFields(uid, invoice);
  const nowIso = new Date().toISOString();

  const savedRecord: InvoiceDocument = {
    ...invoice,
    ...mutableFields,
    ownerId: uid,
    createdAt: invoice.createdAt ?? (isNew ? nowIso : undefined),
    updatedAt: nowIso,
  };

  upsertCachedEntity(uid, 'invoices', savedRecord);

  if (!isBrowserOnline()) {
    enqueuePendingOp(uid, {
      entity: 'invoice',
      action: isNew ? 'create' : 'update',
      docId: savedRecord.id,
      payload: savedRecord,
    });
    return savedRecord;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        await updateDoc(ref, {
          ...mutableFields,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, {
            ownerId: uid,
            ...mutableFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    }

    return savedRecord;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      enqueuePendingOp(uid, {
        entity: 'invoice',
        action: isNew ? 'create' : 'update',
        docId: savedRecord.id,
        payload: savedRecord,
      });
      return savedRecord;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteInvoiceDocument(invoiceId: string, uid?: string): Promise<void> {
  const ownerUid = uid ?? getActiveOfflineUid();
  if (ownerUid) {
    deleteCachedEntity(ownerUid, 'invoices', invoiceId);
  }

  if (!isBrowserOnline()) {
    if (ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'invoice',
        action: 'delete',
        docId: invoiceId,
      });
    }
    return;
  }

  const path = `invoices/${invoiceId}`;
  try {
    await deleteDoc(doc(db, 'invoices', invoiceId));
  } catch (error) {
    if (isNotFoundFirestoreError(error)) return;
    if (isOfflineOrNetworkError(error) && ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'invoice',
        action: 'delete',
        docId: invoiceId,
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// PAYMENTS RECEIVED (PAIEMENTS REÇUS)
// ============================================================================

function buildPaymentWriteFields(payment: PaymentRecord) {
  return {
    paymentNumber: payment.paymentNumber.trim().slice(0, FIELD_LIMITS.paymentNumber),
    invoiceNumber: payment.invoiceNumber.trim().slice(0, FIELD_LIMITS.invoiceNumber),
    clientId: (payment.clientId ?? '').slice(0, 128),
    clientName: payment.clientName.trim().slice(0, FIELD_LIMITS.clientName),
    paymentDate: payment.paymentDate.slice(0, 20),
    amount: Math.max(0.01, Number(payment.amount) || 0),
    currency: payment.currency,
    method: payment.method,
    reference: (payment.reference ?? '').trim().slice(0, 120),
    notes: (payment.notes ?? '').trim().slice(0, FIELD_LIMITS.notes),
  };
}

export async function fetchUserPayments(uid: string): Promise<PaymentRecord[]> {
  const path = 'payments';
  if (!isBrowserOnline()) {
    return sortDescByUpdated(getVaultSync(uid).payments);
  }
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    const list: PaymentRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        paymentNumber: String(data.paymentNumber ?? ''),
        invoiceId: String(data.invoiceId ?? ''),
        invoiceNumber: String(data.invoiceNumber ?? ''),
        clientId: data.clientId ? String(data.clientId) : '',
        clientName: String(data.clientName ?? ''),
        paymentDate: String(data.paymentDate ?? ''),
        amount: Number(data.amount ?? 0),
        currency: (data.currency as PaymentRecord['currency']) ?? 'MAD',
        method: (data.method as PaymentRecord['method']) ?? 'bank_transfer',
        reference: data.reference ? String(data.reference) : '',
        notes: data.notes ? String(data.notes) : '',
        createdAt: mapTimestamp(data.createdAt),
        updatedAt: mapTimestamp(data.updatedAt),
      };
    });
    const merged = applyPendingOpsToCollection(uid, 'payment', list);
    setCachedCollection(uid, 'payments', merged);
    return merged;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return sortDescByUpdated(getVaultSync(uid).payments);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePaymentRecord(
  uid: string,
  payment: PaymentRecord,
  isNew: boolean
): Promise<PaymentRecord> {
  const path = `payments/${payment.id}`;
  const ref = doc(db, 'payments', payment.id);
  const sanitizedFields = buildPaymentWriteFields(payment);
  const nowIso = new Date().toISOString();

  const savedRecord: PaymentRecord = {
    ...payment,
    ...sanitizedFields,
    ownerId: uid,
    createdAt: payment.createdAt ?? (isNew ? nowIso : undefined),
    updatedAt: nowIso,
  };

  upsertCachedEntity(uid, 'payments', savedRecord);

  if (!isBrowserOnline()) {
    enqueuePendingOp(uid, {
      entity: 'payment',
      action: isNew ? 'create' : 'update',
      docId: savedRecord.id,
      payload: savedRecord,
    });
    return savedRecord;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        invoiceId: payment.invoiceId.slice(0, 128),
        ...sanitizedFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        await updateDoc(ref, {
          ...sanitizedFields,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, {
            ownerId: uid,
            invoiceId: payment.invoiceId.slice(0, 128),
            ...sanitizedFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    }

    return savedRecord;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      enqueuePendingOp(uid, {
        entity: 'payment',
        action: isNew ? 'create' : 'update',
        docId: savedRecord.id,
        payload: savedRecord,
      });
      return savedRecord;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deletePaymentRecord(paymentId: string, uid?: string): Promise<void> {
  const ownerUid = uid ?? getActiveOfflineUid();
  if (ownerUid) {
    deleteCachedEntity(ownerUid, 'payments', paymentId);
  }

  if (!isBrowserOnline()) {
    if (ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'payment',
        action: 'delete',
        docId: paymentId,
      });
    }
    return;
  }

  const path = `payments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'payments', paymentId));
  } catch (error) {
    if (isNotFoundFirestoreError(error)) return;
    if (isOfflineOrNetworkError(error) && ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'payment',
        action: 'delete',
        docId: paymentId,
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// TOOLS CATALOG & ADMIN MANAGEMENT
// ============================================================================

function mergeToolsWithDefaults(remoteTools: MicroTool[]): MicroTool[] {
  if (remoteTools.length === 0) return DEFAULT_TOOLS;
  const remoteMap = new Map(remoteTools.map((t) => [t.id, t]));
  const merged = DEFAULT_TOOLS.map((def) => remoteMap.get(def.id) ?? def);
  for (const remote of remoteTools) {
    if (!DEFAULT_TOOLS.some((d) => d.id === remote.id)) {
      merged.push(remote);
    }
  }
  return merged.sort((a, b) => a.sortOrder - b.sortOrder);
}

function mapToolDoc(id: string, data: DocumentData): MicroTool {
  const rawStatus = data.status;
  return {
    id,
    key: String(data.key ?? id),
    category: (data.category as MicroTool['category']) ?? 'utilities',
    status:
      rawStatus === 'active'
        ? 'active'
        : rawStatus === 'deactivated'
          ? 'deactivated'
          : 'coming_soon',
    visible: data.visible !== false,
    sortOrder: Number(data.sortOrder ?? 100),
    updatedAt: mapTimestamp(data.updatedAt),
    updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
  };
}

export async function fetchToolsCatalog(): Promise<MicroTool[]> {
  const path = 'tools';
  const activeUid = getActiveOfflineUid();
  if (!isBrowserOnline()) {
    return activeUid ? getVaultSync(activeUid).tools : DEFAULT_TOOLS;
  }
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) {
      return DEFAULT_TOOLS;
    }
    const remoteTools = snap.docs.map((d) => mapToolDoc(d.id, d.data()));
    const sorted = mergeToolsWithDefaults(remoteTools);
    if (activeUid) {
      setCachedCollection(activeUid, 'tools', sorted);
    }
    return sorted;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return activeUid ? getVaultSync(activeUid).tools : DEFAULT_TOOLS;
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToolsCatalog(
  onTools: (tools: MicroTool[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'tools';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onTools(DEFAULT_TOOLS);
        return;
      }
      const remoteTools = snap.docs.map((d) => mapToolDoc(d.id, d.data()));
      const sorted = mergeToolsWithDefaults(remoteTools);
      const activeUid = getActiveOfflineUid();
      if (activeUid) {
        setCachedCollection(activeUid, 'tools', sorted);
      }
      onTools(sorted);
    },
    (error) => {
      if (isOfflineOrNetworkError(error)) return;
      onError?.(error);
    }
  );
}

export async function seedDefaultToolsCatalog(adminUid: string): Promise<void> {
  for (const tool of DEFAULT_TOOLS) {
    const path = `tools/${tool.id}`;
    try {
      await setDoc(doc(db, 'tools', tool.id), {
        id: tool.id,
        key: tool.key,
        category: tool.category,
        status: tool.status,
        visible: tool.visible,
        sortOrder: tool.sortOrder,
        updatedAt: serverTimestamp(),
        updatedBy: adminUid,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function adminSaveTool(adminUid: string, tool: MicroTool): Promise<void> {
  const path = `tools/${tool.id}`;
  try {
    await setDoc(doc(db, 'tools', tool.id), {
      id: tool.id,
      key: tool.key,
      category: tool.category,
      status: tool.status,
      visible: tool.visible,
      sortOrder: Number(tool.sortOrder) || 0,
      updatedAt: serverTimestamp(),
      updatedBy: adminUid,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// SYSTEM MAINTENANCE CONFIGURATION (WITH OFFLINE CACHE MIRROR)
// ============================================================================

const MAINTENANCE_CACHE_KEY = 'fikralab.maintenanceConfig.v1';

function sanitizeMaintenanceConfig(raw?: Partial<MaintenanceConfig> | null): MaintenanceConfig {
  if (!raw || typeof raw !== 'object') return DEFAULT_MAINTENANCE_CONFIG;
  return {
    enabled: Boolean(raw.enabled),
    title: typeof raw.title === 'string' ? raw.title.slice(0, 160) : '',
    message: typeof raw.message === 'string' ? raw.message.slice(0, 1000) : '',
    countdownEnabled: Boolean(raw.countdownEnabled),
    endsAt: typeof raw.endsAt === 'string' ? raw.endsAt.slice(0, 40) : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}

export function getCachedMaintenanceConfig(): MaintenanceConfig {
  if (typeof localStorage === 'undefined') return DEFAULT_MAINTENANCE_CONFIG;
  try {
    const raw = localStorage.getItem(MAINTENANCE_CACHE_KEY);
    if (!raw) return DEFAULT_MAINTENANCE_CONFIG;
    return sanitizeMaintenanceConfig(JSON.parse(raw) as Partial<MaintenanceConfig>);
  } catch {
    return DEFAULT_MAINTENANCE_CONFIG;
  }
}

function setCachedMaintenanceConfig(config: MaintenanceConfig): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(MAINTENANCE_CACHE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota failure
  }
}

function mapMaintenanceDoc(data?: DocumentData | null): MaintenanceConfig {
  if (!data) return DEFAULT_MAINTENANCE_CONFIG;
  return {
    enabled: Boolean(data.enabled),
    title: typeof data.title === 'string' ? data.title.slice(0, 160) : '',
    message: typeof data.message === 'string' ? data.message.slice(0, 1000) : '',
    countdownEnabled: Boolean(data.countdownEnabled),
    endsAt: typeof data.endsAt === 'string' ? data.endsAt.slice(0, 40) : '',
    updatedAt: mapTimestamp(data.updatedAt),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}

export async function fetchMaintenanceConfig(): Promise<MaintenanceConfig> {
  if (!isBrowserOnline()) {
    return getCachedMaintenanceConfig();
  }
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'maintenance'));
    const next = snap.exists() ? mapMaintenanceDoc(snap.data()) : DEFAULT_MAINTENANCE_CONFIG;
    setCachedMaintenanceConfig(next);
    return next;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return getCachedMaintenanceConfig();
    }
    return getCachedMaintenanceConfig();
  }
}

export function subscribeMaintenanceConfig(
  onChange: (config: MaintenanceConfig) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, 'systemConfig', 'maintenance');
  return onSnapshot(
    ref,
    (snap) => {
      const next = snap.exists() ? mapMaintenanceDoc(snap.data()) : DEFAULT_MAINTENANCE_CONFIG;
      setCachedMaintenanceConfig(next);
      onChange(next);
    },
    (error) => {
      if (isOfflineOrNetworkError(error)) return;
      onError?.(error);
    }
  );
}

export async function adminSaveMaintenanceConfig(
  adminUid: string,
  config: Omit<MaintenanceConfig, 'updatedAt' | 'updatedBy'>
): Promise<MaintenanceConfig> {
  const path = 'systemConfig/maintenance';
  const cleanTitle = (config.title ?? '').trim().slice(0, 160);
  const cleanMessage = (config.message ?? '').trim().slice(0, 1000);
  const cleanEndsAt = config.countdownEnabled ? (config.endsAt ?? '').trim().slice(0, 40) : '';

  const payload: Record<string, unknown> = {
    enabled: Boolean(config.enabled),
    title: cleanTitle,
    message: cleanMessage,
    countdownEnabled: Boolean(config.countdownEnabled),
    endsAt: cleanEndsAt || null,
    updatedAt: serverTimestamp(),
    updatedBy: adminUid.slice(0, 128),
  };

  try {
    await setDoc(doc(db, 'systemConfig', 'maintenance'), payload);
    const saved: MaintenanceConfig = {
      enabled: Boolean(config.enabled),
      title: cleanTitle,
      message: cleanMessage,
      countdownEnabled: Boolean(config.countdownEnabled),
      endsAt: cleanEndsAt,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUid,
    };
    setCachedMaintenanceConfig(saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function mapUserDoc(id: string, data: DocumentData): UserProfile {
  const rawUsage = data.toolUsage;
  const toolUsage: Record<string, number> = {};
  if (rawUsage && typeof rawUsage === 'object') {
    for (const [k, v] of Object.entries(rawUsage as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        toolUsage[k] = v;
      }
    }
  }
  return {
    uid: String(data.uid ?? id),
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
    role: data.role === 'admin' ? 'admin' : 'user',
    disabled: Boolean(data.disabled),
    preferences: data.preferences ?? { language: 'en', theme: 'light', currency: 'MAD' },
    lastPlatform:
      data.lastPlatform === 'desktop'
        ? 'desktop'
        : data.lastPlatform === 'web'
          ? 'web'
          : undefined,
    isOnline: Boolean(data.isOnline),
    lastSeenAt: mapTimestamp(data.lastSeenAt),
    loginCount: typeof data.loginCount === 'number' ? data.loginCount : undefined,
    lastToolId: typeof data.lastToolId === 'string' ? data.lastToolId : undefined,
    toolUsage,
    createdAt: mapTimestamp(data.createdAt),
    updatedAt: mapTimestamp(data.updatedAt),
    lastLoginAt: mapTimestamp(data.lastLoginAt),
  };
}

export async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUserDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAllUsersForAdmin(
  onUsers: (users: UserProfile[]) => void,
  onError?: (error: Error) => void
): () => void {
  const path = 'users';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapUserDoc(d.id, d.data()));
      list.sort((a, b) => {
        const ta = new Date(a.lastSeenAt || a.lastLoginAt || a.updatedAt || 0).getTime();
        const tb = new Date(b.lastSeenAt || b.lastLoginAt || b.updatedAt || 0).getTime();
        return tb - ta;
      });
      onUsers(list);
    },
    (error) => {
      if (isOfflineOrNetworkError(error)) return;
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }
  );
}

export async function adminUpdateUserAccount(
  adminUid: string,
  targetUser: UserProfile,
  patch: { role: 'user' | 'admin'; disabled: boolean }
): Promise<void> {
  const userPath = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: patch.role,
      disabled: patch.disabled,
      updatedAt: serverTimestamp(),
    });

    if (patch.role === 'admin') {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (targetUser.uid !== adminUid) {
      try {
        await deleteDoc(doc(db, 'admins', targetUser.uid));
      } catch {
        // Ignore if doc didn't exist
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

// ============================================================================
// DYNAMIC EDITABLE QR CODES
// ============================================================================

function sanitizeCustomSocialLinks(raw: unknown): QrStudioConfig['fields']['socialCustomLinks'] {
  if (!Array.isArray(raw)) return [];
  const cleaned: QrStudioConfig['fields']['socialCustomLinks'] = [];
  for (let i = 0; i < raw.length && cleaned.length < 15; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const url = typeof item.url === 'string' ? item.url.trim().slice(0, 500) : '';
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 60) : '';
    if (!url && !label) continue;
    cleaned.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `custom_${i}`,
      label,
      url,
    });
  }
  return cleaned;
}

function sanitizeDynamicFields(raw: QrStudioConfig['fields']): QrStudioConfig['fields'] {
  const defaults = createDefaultQrFields();
  const result = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof QrStudioConfig['fields'])[]) {
    const val = raw[key];
    if (key === 'socialCustomLinks') {
      result.socialCustomLinks = sanitizeCustomSocialLinks(val);
    } else if (typeof val === 'boolean') {
      (result as Record<string, unknown>)[key] = val;
    } else if (key === 'locOutputMode') {
      result.locOutputMode = val === 'geo' ? 'geo' : 'maps';
    } else if (key === 'twitterMode') {
      result.twitterMode = val === 'tweet' ? 'tweet' : 'profile';
    } else if (key === 'wifiEncryption') {
      result.wifiEncryption = val === 'WEP' || val === 'nopass' ? val : 'WPA';
    } else if (key === 'cryptoCoin') {
      result.cryptoCoin =
        val === 'bitcoincash' || val === 'ethereum' || val === 'litecoin' ? val : 'bitcoin';
    } else if (typeof val === 'string') {
      (result as Record<string, unknown>)[key] = val.slice(0, 1500);
    }
  }
  return result;
}

function buildDynamicQrWriteFields(qr: QrStudioConfig) {
  const safeLogoSrc = (qr.logo.src ?? '').slice(0, 240000);
  const sanitizedFields = sanitizeDynamicFields(qr.fields);
  const baseUrl = (qr.dynamicBaseUrl || getDynamicQrBaseUrl()).slice(0, 300);

  return {
    name: (qr.name.trim() || 'Dynamic QR').slice(0, 160),
    type: qr.type,
    active: qr.active !== false,
    editableTracking: Boolean(qr.editableTracking),
    dynamicBaseUrl: baseUrl,
    fields: sanitizedFields,
    colors: {
      mode: (qr.colors.mode === 'gradient' ? 'gradient' : 'single') as 'gradient' | 'single',
      foregroundColor: String(qr.colors.foregroundColor || '#0F172A').slice(0, 20),
      gradientColor2: String(qr.colors.gradientColor2 || '#2563EB').slice(0, 20),
      gradientType: (qr.colors.gradientType === 'radial' ? 'radial' : 'linear') as 'radial' | 'linear',
      gradientAngle: Number(qr.colors.gradientAngle) || 0,
      backgroundColor: String(qr.colors.backgroundColor || '#FFFFFF').slice(0, 20),
      transparentBg: Boolean(qr.colors.transparentBg),
      customEyeColor: Boolean(qr.colors.customEyeColor),
      eyeFrameColor: String(qr.colors.eyeFrameColor || '#0F172A').slice(0, 20),
      eyeBallColor: String(qr.colors.eyeBallColor || '#2563EB').slice(0, 20),
    },
    logo: {
      src: safeLogoSrc,
      presetId: qr.logo.presetId ? String(qr.logo.presetId).slice(0, 64) : null,
      removeBackground: Boolean(qr.logo.removeBackground),
      sizePercent: Math.min(40, Math.max(10, Number(qr.logo.sizePercent) || 22)),
    },
    design: {
      bodyShape: qr.design.bodyShape,
      eyeFrameShape: qr.design.eyeFrameShape,
      eyeBallShape: qr.design.eyeBallShape,
      margin: Math.min(6, Math.max(0, Number(qr.design.margin) || 2)),
      errorCorrection: qr.design.errorCorrection,
    },
    sizePx: Math.min(2400, Math.max(200, Number(qr.sizePx) || 1000)),
  };
}

function mapDocToDynamicQr(id: string, data: Record<string, unknown>): QrStudioConfig {
  const defaults = createDefaultQrConfig();
  const rawFields = (data.fields as Partial<QrStudioConfig['fields']>) ?? {};
  return {
    ...defaults,
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
    name: typeof data.name === 'string' && data.name.trim() ? data.name : 'Dynamic QR',
    type: (typeof data.type === 'string' ? data.type : 'url') as QrStudioConfig['type'],
    isDynamic: true,
    active: data.active !== false,
    dynamicBaseUrl:
      typeof data.dynamicBaseUrl === 'string' && data.dynamicBaseUrl.trim()
        ? data.dynamicBaseUrl
        : getDynamicQrBaseUrl(),
    editableTracking: Boolean(data.editableTracking),
    fields: {
      ...createDefaultQrFields(),
      ...rawFields,
      socialCustomLinks: sanitizeCustomSocialLinks(rawFields.socialCustomLinks),
    },
    colors: {
      ...defaults.colors,
      ...((data.colors as Partial<QrStudioConfig['colors']>) ?? {}),
    },
    logo: {
      ...defaults.logo,
      ...((data.logo as Partial<QrStudioConfig['logo']>) ?? {}),
    },
    design: {
      ...defaults.design,
      ...((data.design as Partial<QrStudioConfig['design']>) ?? {}),
    },
    sizePx: typeof data.sizePx === 'number' ? data.sizePx : 1000,
    createdAt: mapTimestamp(data.createdAt),
    updatedAt: mapTimestamp(data.updatedAt) ?? new Date().toISOString(),
  };
}

export async function fetchUserDynamicQrs(uid: string): Promise<QrStudioConfig[]> {
  const path = 'dynamicQrs';
  if (!isBrowserOnline()) {
    return sortDescByUpdated(getVaultSync(uid).dynamicQrs);
  }
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => mapDocToDynamicQr(d.id, d.data() as Record<string, unknown>));
    const merged = applyPendingOpsToCollection(uid, 'dynamicQr', list);
    setCachedCollection(uid, 'dynamicQrs', merged);
    return merged;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      return sortDescByUpdated(getVaultSync(uid).dynamicQrs);
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicDynamicQr(qrId: string): Promise<QrStudioConfig | null> {
  const cleanId = qrId.trim();
  if (!cleanId || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'dynamicQrs', cleanId));
    if (!snap.exists()) return null;
    const mapped = mapDocToDynamicQr(snap.id, snap.data() as Record<string, unknown>);
    return mapped.active ? mapped : null;
  } catch {
    return null;
  }
}

export async function saveDynamicQr(
  uid: string,
  qr: QrStudioConfig,
  isNew: boolean
): Promise<QrStudioConfig> {
  const path = `dynamicQrs/${qr.id}`;
  const ref = doc(db, 'dynamicQrs', qr.id);
  const payload = buildDynamicQrWriteFields(qr);
  const nowIso = new Date().toISOString();

  const savedRecord: QrStudioConfig = {
    ...qr,
    ...payload,
    ownerId: uid,
    isDynamic: true,
    createdAt: qr.createdAt ?? (isNew ? nowIso : undefined),
    updatedAt: nowIso,
  };

  upsertCachedEntity(uid, 'dynamicQrs', savedRecord);

  if (!isBrowserOnline()) {
    enqueuePendingOp(uid, {
      entity: 'dynamicQr',
      action: isNew ? 'create' : 'update',
      docId: savedRecord.id,
      payload: savedRecord,
    });
    return savedRecord;
  }

  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      try {
        await updateDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isNotFoundFirestoreError(err)) {
          await setDoc(ref, {
            ownerId: uid,
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          throw err;
        }
      }
    }

    return savedRecord;
  } catch (error) {
    if (isOfflineOrNetworkError(error)) {
      enqueuePendingOp(uid, {
        entity: 'dynamicQr',
        action: isNew ? 'create' : 'update',
        docId: savedRecord.id,
        payload: savedRecord,
      });
      return savedRecord;
    }
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteDynamicQr(qrId: string, uid?: string): Promise<void> {
  const ownerUid = uid ?? getActiveOfflineUid();
  if (ownerUid) {
    deleteCachedEntity(ownerUid, 'dynamicQrs', qrId);
  }

  if (!isBrowserOnline()) {
    if (ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'dynamicQr',
        action: 'delete',
        docId: qrId,
      });
    }
    return;
  }

  const path = `dynamicQrs/${qrId}`;
  try {
    await deleteDoc(doc(db, 'dynamicQrs', qrId));
  } catch (error) {
    if (isNotFoundFirestoreError(error)) return;
    if (isOfflineOrNetworkError(error) && ownerUid) {
      enqueuePendingOp(ownerUid, {
        entity: 'dynamicQr',
        action: 'delete',
        docId: qrId,
      });
      return;
    }
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// OFFLINE QUEUE SYNCHRONIZATION
// ============================================================================

const ENTITY_SYNC_PRIORITY: Record<OfflineEntityType, number> = {
  preferences: 1,
  client: 2,
  libraryItem: 3,
  quote: 4,
  invoice: 5,
  payment: 6,
  dynamicQr: 7,
};

let activeSyncPromise: Promise<{ synced: number; remaining: number }> | null = null;

export async function syncPendingOfflineChanges(
  uid: string
): Promise<{ synced: number; remaining: number }> {
  if (
    !uid ||
    !isBrowserOnline() ||
    !auth.currentUser ||
    auth.currentUser.uid !== uid ||
    !auth.currentUser.emailVerified
  ) {
    return { synced: 0, remaining: getPendingOps(uid).length };
  }
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const ops = getPendingOps(uid).sort((a, b) => {
      const diff = ENTITY_SYNC_PRIORITY[a.entity] - ENTITY_SYNC_PRIORITY[b.entity];
      return diff !== 0 ? diff : a.queuedAt.localeCompare(b.queuedAt);
    });

    let synced = 0;

    for (const op of ops) {
      if (!isBrowserOnline()) break;

      try {
        if (op.entity === 'preferences') {
          const prefs = op.payload as UserPreferences;
          await updateDoc(doc(db, 'users', uid), {
            preferences: prefs,
            updatedAt: serverTimestamp(),
          });
        } else if (op.entity === 'client') {
          const ref = doc(db, 'clients', op.docId);
          if (op.action === 'delete') {
            await deleteDoc(ref).catch((e) => {
              if (!isNotFoundFirestoreError(e)) throw e;
            });
          } else {
            const client = op.payload as ClientRecord;
            const fields = buildClientWriteFields(client);
            if (op.action === 'create') {
              await setDoc(ref, {
                ownerId: uid,
                ...fields,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              try {
                await updateDoc(ref, { ...fields, updatedAt: serverTimestamp() });
              } catch (e) {
                if (isNotFoundFirestoreError(e)) {
                  await setDoc(ref, {
                    ownerId: uid,
                    ...fields,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  throw e;
                }
              }
            }
          }
        } else if (op.entity === 'libraryItem') {
          const ref = doc(db, 'itemLibrary', op.docId);
          if (op.action === 'delete') {
            await deleteDoc(ref).catch((e) => {
              if (!isNotFoundFirestoreError(e)) throw e;
            });
          } else {
            const item = op.payload as ReusableItem;
            const fields = buildLibraryItemWriteFields(item);
            if (op.action === 'create') {
              await setDoc(ref, {
                ownerId: uid,
                ...fields,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              try {
                await updateDoc(ref, { ...fields, updatedAt: serverTimestamp() });
              } catch (e) {
                if (isNotFoundFirestoreError(e)) {
                  await setDoc(ref, {
                    ownerId: uid,
                    ...fields,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  throw e;
                }
              }
            }
          }
        } else if (op.entity === 'quote') {
          const ref = doc(db, 'quotes', op.docId);
          if (op.action === 'delete') {
            await deleteDoc(ref).catch((e) => {
              if (!isNotFoundFirestoreError(e)) throw e;
            });
          } else {
            const quote = op.payload as QuoteDocument;
            const fields = buildQuoteWriteFields(uid, quote);
            if (op.action === 'create') {
              await setDoc(ref, {
                ownerId: uid,
                ...fields,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              try {
                await updateDoc(ref, { ...fields, updatedAt: serverTimestamp() });
              } catch (e) {
                if (isNotFoundFirestoreError(e)) {
                  await setDoc(ref, {
                    ownerId: uid,
                    ...fields,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  throw e;
                }
              }
            }
          }
        } else if (op.entity === 'invoice') {
          const ref = doc(db, 'invoices', op.docId);
          if (op.action === 'delete') {
            await deleteDoc(ref).catch((e) => {
              if (!isNotFoundFirestoreError(e)) throw e;
            });
          } else {
            const invoice = op.payload as InvoiceDocument;
            const fields = buildInvoiceWriteFields(uid, invoice);
            if (op.action === 'create') {
              await setDoc(ref, {
                ownerId: uid,
                ...fields,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              try {
                await updateDoc(ref, { ...fields, updatedAt: serverTimestamp() });
              } catch (e) {
                if (isNotFoundFirestoreError(e)) {
                  await setDoc(ref, {
                    ownerId: uid,
                    ...fields,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  throw e;
                }
              }
            }
          }
        } else if (op.entity === 'payment') {
          const ref = doc(db, 'payments', op.docId);
          if (op.action === 'delete') {
            await deleteDoc(ref).catch((e) => {
              if (!isNotFoundFirestoreError(e)) throw e;
            });
          } else {
            const payment = op.payload as PaymentRecord;
            const fields = buildPaymentWriteFields(payment);
            if (op.action === 'create') {
              await setDoc(ref, {
                ownerId: uid,
                invoiceId: payment.invoiceId.slice(0, 128),
                ...fields,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              try {
                await updateDoc(ref, { ...fields, updatedAt: serverTimestamp() });
              } catch (e) {
                if (isNotFoundFirestoreError(e)) {
                  await setDoc(ref, {
                    ownerId: uid,
                    invoiceId: payment.invoiceId.slice(0, 128),
                    ...fields,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  throw e;
                }
              }
            }
          }
        } else if (op.entity === 'dynamicQr') {
          const ref = doc(db, 'dynamicQrs', op.docId);
          if (op.action === 'delete') {
            await deleteDoc(ref).catch((e) => {
              if (!isNotFoundFirestoreError(e)) throw e;
            });
          } else {
            const qr = op.payload as QrStudioConfig;
            const fields = buildDynamicQrWriteFields(qr);
            if (op.action === 'create') {
              await setDoc(ref, {
                ownerId: uid,
                ...fields,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              try {
                await updateDoc(ref, { ...fields, updatedAt: serverTimestamp() });
              } catch (e) {
                if (isNotFoundFirestoreError(e)) {
                  await setDoc(ref, {
                    ownerId: uid,
                    ...fields,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  throw e;
                }
              }
            }
          }
        }

        removePendingOp(uid, op.opId);
        synced += 1;
      } catch (err) {
        if (isOfflineOrNetworkError(err)) {
          break;
        }
        console.error('Offline sync op failed:', op.entity, op.docId, err);
        break;
      }
    }

    const remaining = getPendingOps(uid).length;
    if (remaining === 0) {
      markVaultSyncedNow(uid);
    }
    return { synced, remaining };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

async function deleteOwnedCollectionDocs(collectionName: string, uid: string): Promise<void> {
  const colRef = collection(db, collectionName);
  // Delete in bounded batches until no owned documents remain
  for (let pass = 0; pass < 20; pass++) {
    const q = query(colRef, where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    if (snap.empty) break;
    await Promise.all(
      snap.docs.map((docSnap) =>
        deleteDoc(docSnap.ref).catch((err) => {
          if (!isNotFoundFirestoreError(err)) throw err;
        })
      )
    );
    if (snap.docs.length < 100) break;
  }
}

export async function deleteAllUserWorkspaceData(uid: string): Promise<void> {
  if (!uid) return;
  const ownedCollections = [
    'payments',
    'quotes',
    'invoices',
    'clients',
    'itemLibrary',
    'dynamicQrs',
    'factoringDeals',
  ];

  for (const colName of ownedCollections) {
    try {
      await deleteOwnedCollectionDocs(colName, uid);
    } catch (error) {
      if (!isNotFoundFirestoreError(error)) {
        handleFirestoreError(error, OperationType.DELETE, colName);
      }
    }
  }

  // Remove admin role mapping if the deleting user happened to hold one
  await deleteDoc(doc(db, 'admins', uid)).catch(() => undefined);

  // Remove primary user profile document
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    if (!isNotFoundFirestoreError(error)) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  }
}

