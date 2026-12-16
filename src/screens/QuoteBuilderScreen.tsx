import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  BookmarkPlus,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  ImagePlus,
  Link2,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  compressLogoToDataUrl,
  createHttpsAttachment,
  createSessionAttachment,
  getDisplayHostFromUrl,
  isSafeLegacyDataUrl,
  validateHttpsUrl,
} from '../core/documentMedia';
import {
  calculateQuoteTotals,
  CURRENCIES,
  formatBytes,
  formatCurrency,
  formatNumber,
  recalculateQuoteItem,
} from '../core/money';
import { exportDocumentToPdf, printDocumentSheet } from '../core/pdfExport';
import { isElectronRuntime } from '../core/platform';
import {
  createBlankQuote,
  createEmptyQuoteItem,
  generateId,
  generateQuoteNumber,
} from '../core/quoteUtils';
import {
  FIELD_LIMITS,
  type AdjustmentType,
  type ClientRecord,
  type CurrencyCode,
  type QuoteDocument,
  type QuoteItem,
  type QuoteStatus,
  type ReusableItem,
  type SessionAttachment,
  type TaxMode,
  type UserProfile,
} from '../core/types';
import { useI18n } from '../i18n';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { QuotePreviewSheet } from '../components/QuotePreviewSheet';

interface QuoteBuilderScreenProps {
  user: UserProfile;
  quotes: QuoteDocument[];
  clients: ClientRecord[];
  libraryItems: ReusableItem[];
  activeQuoteId: string | null;
  draftOverride: QuoteDocument | null;
  onClearDraftOverride: () => void;
  onSelectQuoteId: (id: string | null) => void;
  onSaveQuote: (quote: QuoteDocument, isNew: boolean) => Promise<QuoteDocument>;
  onDeleteQuote: (quoteId: string) => Promise<void>;
  onSaveClient: (
    client: Omit<ClientRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<ClientRecord>;
  onSaveLibraryItem: (
    item: Omit<ReusableItem, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteLibraryItem: (itemId: string) => Promise<void>;
  onConvertToInvoice?: (quote: QuoteDocument) => void;
}

type DetailViewMode = 'preview' | 'edit';

const STATUS_TEXT_CLASS: Record<QuoteStatus, string> = {
  draft: 'text-slate-500 dark:text-slate-400',
  sent: 'text-blue-600 dark:text-blue-400',
  accepted: 'text-emerald-600 dark:text-emerald-400',
  declined: 'text-red-600 dark:text-red-400',
  expired: 'text-amber-600 dark:text-amber-400',
};

export function QuoteBuilderScreen({
  user,
  quotes,
  clients,
  libraryItems,
  activeQuoteId,
  draftOverride,
  onClearDraftOverride,
  onSelectQuoteId,
  onSaveQuote,
  onDeleteQuote,
  onSaveClient,
  onSaveLibraryItem,
  onDeleteLibraryItem,
  onConvertToInvoice,
}: QuoteBuilderScreenProps) {
  const { t, language } = useI18n();

  const [viewMode, setViewMode] = useState<DetailViewMode>(() =>
    draftOverride ? 'edit' : activeQuoteId || quotes.length > 0 ? 'preview' : 'edit'
  );
  const [mobilePane, setMobilePane] = useState<'list' | 'detail'>(() =>
    draftOverride ? 'detail' : 'list'
  );

  const [quote, setQuote] = useState<QuoteDocument>(() => {
    if (draftOverride) return draftOverride;
    if (activeQuoteId) {
      const found = quotes.find((q) => q.id === activeQuoteId);
      if (found) return found;
    }
    if (quotes.length > 0) return quotes[0];
    return createBlankQuote({
      ownerId: user.uid,
      currency: user.preferences.currency || 'MAD',
      sellerName: user.preferences.defaultSellerName || user.displayName || '',
      sellerDetails: user.preferences.defaultSellerDetails || '',
      defaultTaxRate: user.preferences.defaultTaxRate ?? 20,
      defaultTerms: user.preferences.defaultTerms || '',
    });
  });

  const [isNewRecord, setIsNewRecord] = useState<boolean>(
    () => Boolean(draftOverride) || (!activeQuoteId && quotes.length === 0)
  );
  const [dirty, setDirty] = useState<boolean>(() => Boolean(draftOverride));
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [lastSavedLabel, setLastSavedLabel] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Master list filtering
  const [savedSearch, setSavedSearch] = useState('');
  const [savedStatusFilter, setSavedStatusFilter] = useState<'all' | QuoteStatus>('all');

  // Client picker & inline new client
  const [clientSearch, setClientSearch] = useState('');
  const [clientPickerOpen, setClientPickerOpen] = useState(false);
  const [quickClientOpen, setQuickClientOpen] = useState(false);
  const [quickClientForm, setQuickClientForm] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    taxId: '',
    billingAddress: '',
    shippingAddress: '',
  });
  const [savingQuickClient, setSavingQuickClient] = useState(false);

  // Item library modal
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');

  // Logo & attachment states
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [linkNameInput, setLinkNameInput] = useState('');
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [copiedAttachmentId, setCopiedAttachmentId] = useState<string | null>(null);
  const [sessionAttachments, setSessionAttachments] = useState<SessionAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteQuoteConfirmOpen, setDeleteQuoteConfirmOpen] = useState(false);
  const [deletingQuote, setDeletingQuote] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const sessionUrlsRef = useRef<Set<string>>(new Set());
  const isDesktop = isElectronRuntime();

  const clearSessionAttachments = useCallback(() => {
    for (const url of sessionUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    sessionUrlsRef.current.clear();
    setSessionAttachments([]);
  }, []);

  useEffect(() => {
    return () => {
      for (const url of sessionUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      sessionUrlsRef.current.clear();
    };
  }, []);

  // Sync active quote / draft override / default selection
  useEffect(() => {
    if (draftOverride) {
      clearSessionAttachments();
      setQuote(draftOverride);
      setIsNewRecord(true);
      setDirty(true);
      setViewMode('edit');
      setMobilePane('detail');
      onClearDraftOverride();
      return;
    }

    if (activeQuoteId) {
      const found = quotes.find((q) => q.id === activeQuoteId);
      if (found) {
        setQuote(found);
        setIsNewRecord(false);
        setDirty(false);
        setLastSavedLabel(found.updatedAt ? new Date(found.updatedAt).toLocaleTimeString() : null);
      }
    } else if (quotes.length > 0 && !isNewRecord) {
      const first = quotes[0];
      onSelectQuoteId(first.id);
      setQuote(first);
      setIsNewRecord(false);
      setDirty(false);
      setViewMode('preview');
    }
  }, [
    activeQuoteId,
    draftOverride,
    quotes,
    isNewRecord,
    onClearDraftOverride,
    onSelectQuoteId,
    clearSessionAttachments,
  ]);

  const totals = useMemo(
    () =>
      calculateQuoteTotals({
        items: quote.items,
        discountType: quote.discountType,
        discountValue: quote.discountValue,
        shippingFee: quote.shippingFee,
        adjustmentType: quote.adjustmentType,
        adjustmentValue: quote.adjustmentValue,
      }),
    [
      quote.items,
      quote.discountType,
      quote.discountValue,
      quote.shippingFee,
      quote.adjustmentType,
      quote.adjustmentValue,
    ]
  );

  const previewQuote = useMemo<QuoteDocument>(
    () => ({
      ...quote,
      items: totals.items,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxTotal: totals.taxTotal,
      adjustmentAmount: totals.adjustmentAmount,
      grandTotal: totals.grandTotal,
    }),
    [quote, totals]
  );

  const updateQuote = (updater: (prev: QuoteDocument) => QuoteDocument) => {
    setQuote((prev) => updater(prev));
    setDirty(true);
    setFeedback(null);
  };

  const handleStartNewQuote = () => {
    clearSessionAttachments();
    const fresh = createBlankQuote({
      ownerId: user.uid,
      currency: user.preferences.currency || 'MAD',
      sellerName: user.preferences.defaultSellerName || user.displayName || '',
      sellerDetails: user.preferences.defaultSellerDetails || '',
      defaultTaxRate: user.preferences.defaultTaxRate ?? 20,
      defaultTerms: user.preferences.defaultTerms || '',
    });
    onSelectQuoteId(null);
    setQuote(fresh);
    setIsNewRecord(true);
    setDirty(false);
    setLastSavedLabel(null);
    setFeedback(null);
    setAttachmentError(null);
    setLinkNameInput('');
    setLinkUrlInput('');
    setViewMode('edit');
    setMobilePane('detail');
  };

  const handleDuplicateQuote = () => {
    clearSessionAttachments();
    const copy: QuoteDocument = {
      ...quote,
      id: generateId('quote'),
      quoteNumber: generateQuoteNumber(),
      status: 'draft',
      attachments: [],
      createdAt: undefined,
      updatedAt: undefined,
    };
    onSelectQuoteId(null);
    setQuote(copy);
    setIsNewRecord(true);
    setDirty(true);
    setLastSavedLabel(null);
    setAttachmentError(null);
    setViewMode('edit');
    setMobilePane('detail');
  };

  const handleSave = async (overrideStatus?: QuoteStatus) => {
    if (!quote.quoteNumber.trim()) {
      setFeedback({ type: 'error', text: t.quote.validation.quoteNumberRequired });
      return;
    }
    if (!quote.clientName.trim()) {
      setFeedback({ type: 'error', text: t.quote.validation.clientRequired });
      return;
    }
    if (quote.items.length === 0) {
      setFeedback({ type: 'error', text: t.quote.validation.itemsRequired });
      return;
    }
    if (quote.items.some((item) => !item.details.trim())) {
      setFeedback({ type: 'error', text: t.quote.validation.itemDetailsRequired });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const payload: QuoteDocument = {
        ...quote,
        status: overrideStatus ?? quote.status,
        items: totals.items,
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        taxTotal: totals.taxTotal,
        adjustmentAmount: totals.adjustmentAmount,
        grandTotal: totals.grandTotal,
      };
      const saved = await onSaveQuote(payload, isNewRecord);
      setQuote(saved);
      setIsNewRecord(false);
      onSelectQuoteId(saved.id);
      setDirty(false);
      setLastSavedLabel(new Date().toLocaleTimeString());
      setViewMode('preview');
      setFeedback({ type: 'success', text: `${t.quote.actions.savedAt} (${saved.quoteNumber})` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setFeedback({
        type: 'error',
        text:
          msg === 'FIRESTORE_DOC_TOO_LARGE'
            ? t.quote.attachments.docTooLargeError
            : msg || t.common.error,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCurrentQuote = async () => {
    setDeletingQuote(true);
    try {
      clearSessionAttachments();
      if (!isNewRecord) {
        await onDeleteQuote(quote.id);
      }
      setDeleteQuoteConfirmOpen(false);
      if (quotes.length > 1) {
        const next = quotes.find((q) => q.id !== quote.id);
        if (next) {
          onSelectQuoteId(next.id);
          setQuote(next);
          setIsNewRecord(false);
          setDirty(false);
          setViewMode('preview');
          setMobilePane('list');
          return;
        }
      }
      handleStartNewQuote();
      setMobilePane('list');
    } finally {
      setDeletingQuote(false);
    }
  };

  // Items Manipulation
  const updateItemRow = (index: number, patch: Partial<QuoteItem>) => {
    updateQuote((prev) => {
      const nextItems = prev.items.map((item, i) => {
        if (i !== index) return item;
        return recalculateQuoteItem({ ...item, ...patch });
      });
      return { ...prev, items: nextItems };
    });
  };

  const addItemRow = () => {
    if (quote.items.length >= FIELD_LIMITS.maxItems) return;
    updateQuote((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyQuoteItem(user.preferences.defaultTaxRate ?? 20)],
    }));
  };

  const removeItemRow = (index: number) => {
    updateQuote((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const moveItemRow = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= quote.items.length) return;
    updateQuote((prev) => {
      const copy = [...prev.items];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return { ...prev, items: copy };
    });
  };

  const handleSaveRowToLibrary = async (item: QuoteItem) => {
    if (!item.details.trim()) {
      setFeedback({ type: 'error', text: t.quote.validation.itemDetailsRequired });
      return;
    }
    try {
      await onSaveLibraryItem(
        {
          id: generateId('lib'),
          details: item.details.trim(),
          description: item.description ?? '',
          unit: item.unit ?? 'unit',
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
          taxMode: item.taxMode,
          defaultQuantity: item.quantity > 0 ? item.quantity : 1,
        },
        true
      );
      setFeedback({ type: 'success', text: t.quote.items.savedToLibrary });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : t.common.error });
    }
  };

  const handleAddFromLibrary = (lib: ReusableItem) => {
    if (quote.items.length >= FIELD_LIMITS.maxItems) return;
    const newItem = recalculateQuoteItem({
      id: generateId('item'),
      details: lib.details,
      description: lib.description ?? '',
      unit: lib.unit ?? 'unit',
      quantity: lib.defaultQuantity ?? 1,
      unitPrice: lib.unitPrice,
      taxRate: lib.taxRate,
      taxMode: lib.taxMode,
    });
    updateQuote((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));
    setLibraryModalOpen(false);
  };

  // Logo compression (client-side JPEG/WebP <= 200 KB) or validated HTTPS image URL
  const handleLogoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLogoUploading(true);
    setFeedback(null);
    try {
      const dataUrl = await compressLogoToDataUrl(file);
      updateQuote((prev) => ({
        ...prev,
        companyLogoUrl: dataUrl,
        companyLogoPath: '',
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setFeedback({
        type: 'error',
        text:
          msg === 'INVALID_IMAGE_TYPE'
            ? t.quote.fields.logoInvalidType
            : t.quote.fields.logoTooLarge,
      });
    } finally {
      setLogoUploading(false);
    }
  };

  const handleApplyLogoUrl = () => {
    const trimmed = logoUrlInput.trim();
    if (!trimmed) return;
    const validUrl = validateHttpsUrl(trimmed, FIELD_LIMITS.maxLogoChars);
    if (!validUrl) {
      setFeedback({
        type: 'error',
        text: t.quote.fields.logoInvalidUrl,
      });
      return;
    }
    updateQuote((prev) => ({
      ...prev,
      companyLogoUrl: validUrl,
      companyLogoPath: '',
    }));
    setLogoUrlInput('');
  };

  // Saved HTTPS link attachments (max 3) & temporary session-only local files
  const handleAddHttpsLink = () => {
    setAttachmentError(null);
    if (quote.attachments.length >= FIELD_LIMITS.maxAttachments) {
      setAttachmentError(t.quote.attachments.maxCountError);
      return;
    }
    try {
      const created = createHttpsAttachment({
        name: linkNameInput,
        url: linkUrlInput,
      });
      updateQuote((prev) => ({
        ...prev,
        attachments: [...prev.attachments, created],
      }));
      setLinkNameInput('');
      setLinkUrlInput('');
    } catch {
      setAttachmentError(t.quote.attachments.invalidUrlError);
    }
  };

  const handleRemoveAttachment = (attId: string) => {
    updateQuote((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.id !== attId),
    }));
  };

  const handleSessionFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachmentError(null);
    const created = createSessionAttachment(file);
    sessionUrlsRef.current.add(created.objectUrl);
    setSessionAttachments((prev) => [...prev, created]);
  };

  const handleRemoveSessionAttachment = (tempId: string) => {
    setSessionAttachments((prev) => {
      const target = prev.find((item) => item.id === tempId);
      if (target) {
        URL.revokeObjectURL(target.objectUrl);
        sessionUrlsRef.current.delete(target.objectUrl);
      }
      return prev.filter((item) => item.id !== tempId);
    });
  };

  const handleCopyAttachmentLink = async (id: string, url: string) => {
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedAttachmentId(id);
      setTimeout(() => {
        setCopiedAttachmentId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  // Client Picker & Quick Add
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.company, c.email, c.taxId].some((v) => v?.toLowerCase().includes(q))
    );
  }, [clients, clientSearch]);

  const handlePickClient = (client: ClientRecord) => {
    updateQuote((prev) => ({
      ...prev,
      clientId: client.id,
      clientName: client.company ? `${client.name} — ${client.company}` : client.name,
      billingAddress: client.billingAddress || prev.billingAddress || '',
      shippingAddress: client.shippingAddress || client.billingAddress || prev.shippingAddress || '',
    }));
    setClientPickerOpen(false);
    setClientSearch('');
  };

  const handleCreateQuickClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickClientForm.name.trim()) return;
    setSavingQuickClient(true);
    try {
      const created = await onSaveClient(
        {
          id: generateId('client'),
          ...quickClientForm,
        },
        true
      );
      handlePickClient(created);
      setQuickClientOpen(false);
      setQuickClientForm({
        name: '',
        company: '',
        email: '',
        phone: '',
        taxId: '',
        billingAddress: '',
        shippingAddress: '',
      });
    } finally {
      setSavingQuickClient(false);
    }
  };

  const filteredSavedQuotes = useMemo(() => {
    const q = savedSearch.trim().toLowerCase();
    return quotes.filter((item) => {
      if (savedStatusFilter !== 'all' && item.status !== savedStatusFilter) return false;
      if (!q) return true;
      return [item.quoteNumber, item.clientName, item.projectName, item.referenceNumber]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q));
    });
  }, [quotes, savedSearch, savedStatusFilter]);

  const filteredLibraryItems = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return libraryItems;
    return libraryItems.filter((item) =>
      [item.details, item.description, item.unit].some((v) => v?.toLowerCase().includes(q))
    );
  }, [libraryItems, librarySearch]);

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportDocumentToPdf({
        documentData: previewQuote,
        documentType: 'quote',
        language,
        t,
      });
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    void printDocumentSheet({
      documentData: previewQuote,
      documentType: 'quote',
      language,
      t,
    }).then((res) => {
      if (res.method === 'pdf-fallback') {
        setFeedback({ type: 'success', text: t.quote.actions.printFallbackNotice });
      } else if (res.method === 'canceled' && res.error) {
        setFeedback({ type: 'error', text: res.error });
      }
    });
  };

  const showNextStepBanner =
    !isNewRecord &&
    viewMode === 'preview' &&
    (quote.status === 'draft' || quote.status === 'sent' || quote.status === 'accepted');

  const nextStepCopy =
    quote.status === 'draft'
      ? t.devisSuite.masterList.nextStepDraftQuote
      : quote.status === 'sent'
        ? t.devisSuite.masterList.nextStepSentQuote
        : t.devisSuite.masterList.nextStepAcceptedQuote;

  return (
    <div className="flex flex-col lg:flex-row lg:h-[calc(100vh-4rem)] min-h-[calc(100vh-7rem)] bg-white dark:bg-slate-950 print:block print:h-auto print:min-h-0">
      {/* LEFT MASTER LIST (Matches commercial screenshot layout) */}
      <aside
        className={`no-print w-full lg:w-[340px] xl:w-[370px] shrink-0 border-e border-slate-200 dark:border-slate-800 flex flex-col bg-white dark:bg-slate-900 ${
          mobilePane === 'detail' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <select
              value={savedStatusFilter}
              onChange={(e) => setSavedStatusFilter(e.target.value as 'all' | QuoteStatus)}
              aria-label={t.quote.fields.status}
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-600 min-w-0 flex-1"
            >
              <option value="all">{t.quote.allQuotes}</option>
              {(['draft', 'sent', 'accepted', 'declined', 'expired'] as const).map((st) => (
                <option key={st} value={st}>
                  {t.quote.status[st]}
                </option>
              ))}
            </select>

            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={handleStartNewQuote}
              title={t.quote.actions.newQuote}
              aria-label={t.quote.actions.newQuote}
              className="p-2 text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
            </motion.button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={savedSearch}
              onChange={(e) => setSavedSearch(e.target.value)}
              placeholder={t.quote.searchQuotes}
              className="w-full ps-8 pe-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredSavedQuotes.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.quote.noQuotesFound}
              </p>
              <button
                type="button"
                onClick={handleStartNewQuote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.quote.actions.newQuote}</span>
              </button>
            </div>
          ) : (
            filteredSavedQuotes.map((q) => {
              const selected = !isNewRecord && q.id === quote.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    if (q.id !== quote.id || isNewRecord) {
                      clearSessionAttachments();
                    }
                    onSelectQuoteId(q.id);
                    setQuote(q);
                    setIsNewRecord(false);
                    setDirty(false);
                    setAttachmentError(null);
                    setViewMode('preview');
                    setMobilePane('detail');
                    setFeedback(null);
                  }}
                  className={`w-full px-4 py-3 text-start transition-colors space-y-1 ${
                    selected
                      ? 'bg-blue-50/70 dark:bg-slate-800/90'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {q.clientName || '—'}
                    </span>
                    <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                      {formatCurrency(q.grandTotal, q.currency, language)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>{q.quoteNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.quoteDate}</span>
                  </div>
                  <div
                    className={`text-[11px] font-semibold uppercase tracking-wide ${STATUS_TEXT_CLASS[q.status]}`}
                  >
                    {t.quote.status[q.status]}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT DETAIL PANE */}
      <div
        className={`flex-1 min-w-0 flex flex-col bg-slate-50 dark:bg-slate-950 overflow-y-auto print:flex! print:overflow-visible print:h-auto print:bg-white ${
          mobilePane === 'list' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {/* Document Header & Action Toolbar */}
        <div className="no-print bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 space-y-3 sticky top-0 z-20">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobilePane('list')}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                <span>{t.devisSuite.masterList.backToList}</span>
              </button>

              <h2 className="text-base sm:text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                {quote.quoteNumber}
              </h2>

              {dirty ? (
                <span className="text-xs text-amber-600 dark:text-amber-400">
                  · {t.quote.actions.unsavedChanges}
                </span>
              ) : lastSavedLabel ? (
                <span className="text-xs text-emerald-700 dark:text-emerald-400 hidden sm:inline">
                  · {t.quote.actions.savedAt} {lastSavedLabel}
                </span>
              ) : null}
            </div>

            {(quote.attachments.length > 0 || sessionAttachments.length > 0) && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                <Paperclip className="w-3.5 h-3.5" />
                <span>{quote.attachments.length + sessionAttachments.length}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'preview' ? 'edit' : 'preview'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              {viewMode === 'preview' ? (
                <>
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{t.quote.tabs.edit}</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t.quote.tabs.preview}</span>
                </>
              )}
            </button>

            {!isNewRecord && quote.status === 'draft' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('sent')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.devisSuite.masterList.markAsSent}</span>
              </button>
            )}

            {!isNewRecord && quote.status === 'sent' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('accepted')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t.devisSuite.masterList.markAsAccepted}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.quote.actions.print}</span>
            </button>

            <button
              type="button"
              disabled={exporting}
              aria-busy={exporting}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.quote.actions.exportPdf}</span>
            </button>

            {onConvertToInvoice && (
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => onConvertToInvoice(previewQuote)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors whitespace-nowrap"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>{t.devisSuite.masterList.convertToInvoice}</span>
              </motion.button>
            )}

            <button
              type="button"
              onClick={handleDuplicateQuote}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{t.quote.actions.duplicate}</span>
            </button>

            {!isNewRecord && (
              <button
                type="button"
                onClick={() => setDeleteQuoteConfirmOpen(true)}
                aria-label={t.quote.actions.deleteQuote}
                className="p-1.5 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            {(viewMode === 'edit' || dirty || isNewRecord) && (
              <button
                type="button"
                disabled={saving}
                aria-busy={saving}
                onClick={() => handleSave()}
                className="ms-auto inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? t.quote.actions.saving
                    : quote.status === 'draft'
                      ? t.quote.actions.saveDraft
                      : t.quote.actions.saveQuote}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Main Content Area */}
        <div className="p-4 sm:p-6 space-y-5 print:p-0">
          {feedback && (
            <div
              className={`no-print p-3.5 rounded-lg border text-sm flex items-center gap-2.5 text-start ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Contextual Next Step Card */}
          {showNextStepBanner && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="no-print max-w-4xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-start shadow-2xs"
            >
              <div className="space-y-1">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t.devisSuite.masterList.nextStepLabel}</span>
                </p>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {nextStepCopy}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {quote.status === 'draft' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('sent')}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                  >
                    {t.devisSuite.masterList.markAsSent}
                  </button>
                )}
                {quote.status === 'sent' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('accepted')}
                    className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    {t.devisSuite.masterList.markAsAccepted}
                  </button>
                )}
                {onConvertToInvoice && (
                  <button
                    type="button"
                    onClick={() => onConvertToInvoice(previewQuote)}
                    className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    {t.devisSuite.masterList.convertToInvoice}
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {/* Always-mounted Preview Sheet for Electron printToPDF & Print */}
          <div
            className={
              viewMode === 'preview'
                ? 'print-sheet-wrapper'
                : 'print-sheet-wrapper sr-only pointer-events-none print:not-sr-only'
            }
            aria-hidden={viewMode !== 'preview'}
          >
            <QuotePreviewSheet
              quote={previewQuote}
              documentType="quote"
              showRibbon
              sessionAttachments={sessionAttachments}
            />
          </div>

          {/* EDITOR FORM */}
          {viewMode === 'edit' && (
            <div className="no-print space-y-6 max-w-5xl mx-auto">
              {/* Section 1: Metadata & Branding */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 text-start">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.quoteNumber} *
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.quoteNumber}
                        value={quote.quoteNumber}
                        onChange={(e) =>
                          updateQuote((prev) => ({ ...prev, quoteNumber: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateQuote((prev) => ({ ...prev, quoteNumber: generateQuoteNumber() }))
                        }
                        title={t.quote.fields.regenerateNumber}
                        className="p-2 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.referenceNumber}
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.referenceNumber}
                      value={quote.referenceNumber ?? ''}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, referenceNumber: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.status}
                    </label>
                    <select
                      value={quote.status}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, status: e.target.value as QuoteStatus }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {(['draft', 'sent', 'accepted', 'declined', 'expired'] as const).map((st) => (
                        <option key={st} value={st}>
                          {t.quote.status[st]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.currency}
                    </label>
                    <select
                      value={quote.currency}
                      onChange={(e) =>
                        updateQuote((prev) => ({
                          ...prev,
                          currency: e.target.value as CurrencyCode,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.quoteDate}
                    </label>
                    <input
                      type="date"
                      value={quote.quoteDate}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, quoteDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.expirationDate}
                    </label>
                    <input
                      type="date"
                      value={quote.expirationDate ?? ''}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, expirationDate: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.sellerName}
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.sellerName}
                      value={quote.sellerName ?? ''}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, sellerName: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.projectName}
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.projectName}
                      value={quote.projectName ?? ''}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, projectName: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.sellerDetails}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={FIELD_LIMITS.sellerDetails}
                      value={quote.sellerDetails ?? ''}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, sellerDetails: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.companyLogo}
                    </label>
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileSelected}
                      className="hidden"
                    />
                    <div className="space-y-2">
                      {quote.companyLogoUrl ? (
                        <div className="flex items-center gap-3">
                          <img
                            src={quote.companyLogoUrl}
                            alt="Company Logo"
                            referrerPolicy="no-referrer"
                            className="h-11 w-24 object-contain bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-1"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateQuote((prev) => ({
                                ...prev,
                                companyLogoUrl: '',
                                companyLogoPath: '',
                              }))
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors"
                          >
                            {t.quote.fields.removeLogo}
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <button
                            type="button"
                            disabled={logoUploading}
                            onClick={() => logoInputRef.current?.click()}
                            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors shrink-0"
                          >
                            <ImagePlus className="w-4 h-4" />
                            <span>
                              {logoUploading
                                ? t.quote.fields.logoProcessing
                                : t.quote.fields.uploadLogo}
                            </span>
                          </button>
                          <input
                            type="url"
                            value={logoUrlInput}
                            onChange={(e) => setLogoUrlInput(e.target.value)}
                            onBlur={handleApplyLogoUrl}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleApplyLogoUrl();
                              }
                            }}
                            placeholder={t.quote.fields.logoUrlPlaceholder}
                            className="flex-1 min-w-0 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 2: Client Picker & Addresses */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-start">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.clientPicker}
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                      <input
                        type="text"
                        value={clientSearch}
                        onFocus={() => setClientPickerOpen(true)}
                        onChange={(e) => {
                          setClientSearch(e.target.value);
                          setClientPickerOpen(true);
                        }}
                        placeholder={t.quote.fields.selectClientPlaceholder}
                        className="w-full ps-9 pe-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>

                    {clientPickerOpen && (
                      <div className="absolute z-20 mt-1 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredClients.length === 0 ? (
                          <div className="p-3 text-xs text-slate-500 dark:text-slate-400">
                            {t.clients.emptyTitle}
                          </div>
                        ) : (
                          filteredClients.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => handlePickClient(c)}
                              className="w-full px-3 py-2.5 text-start hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                {c.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {[c.company, c.email, c.taxId].filter(Boolean).join(' · ') || '—'}
                              </p>
                            </button>
                          ))
                        )}
                        <button
                          type="button"
                          onClick={() => setClientPickerOpen(false)}
                          className="w-full px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 text-center"
                        >
                          {t.common.close}
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setQuickClientOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-lg transition-colors self-start sm:self-end whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{t.quote.fields.quickAddClient}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.clientName} *
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.clientName}
                      value={quote.clientName}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, clientName: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t.quote.fields.billingAddress}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={FIELD_LIMITS.address}
                      value={quote.billingAddress ?? ''}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, billingAddress: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t.quote.fields.shippingAddress}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuote((prev) => ({
                            ...prev,
                            shippingAddress: prev.billingAddress ?? '',
                          }))
                        }
                        className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {t.quote.fields.copyBillingToShipping}
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={FIELD_LIMITS.address}
                      value={quote.shippingAddress ?? ''}
                      onChange={(e) =>
                        updateQuote((prev) => ({ ...prev, shippingAddress: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </section>

              {/* Section 3: Line Items Table */}
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.quote.items.sectionTitle}
                  </h3>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLibraryModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{t.quote.items.addFromLibrary}</span>
                    </button>
                    <button
                      type="button"
                      onClick={addItemRow}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t.quote.items.addItem}</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse text-start">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="px-4 py-3 text-start min-w-[230px]">
                          {t.quote.items.details}
                        </th>
                        <th className="px-3 py-3 text-start w-24">{t.quote.items.quantity}</th>
                        <th className="px-3 py-3 text-start w-24">{t.quote.items.unit}</th>
                        <th className="px-3 py-3 text-start w-32">{t.quote.items.unitPrice}</th>
                        <th className="px-3 py-3 text-start w-24">{t.quote.items.taxRate}</th>
                        <th className="px-3 py-3 text-start w-32">{t.quote.items.taxMode}</th>
                        <th className="px-3 py-3 text-end w-36">{t.quote.items.lineAmount}</th>
                        <th className="px-4 py-3 text-end w-32">{t.common.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {totals.items.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="px-4 py-3 space-y-1.5">
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.itemDetails}
                              value={item.details}
                              onChange={(e) => updateItemRow(idx, { details: e.target.value })}
                              placeholder={t.quote.items.itemDetailsPlaceholder}
                              className="w-full px-2.5 py-1.5 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.itemDescription}
                              value={item.description ?? ''}
                              onChange={(e) => updateItemRow(idx, { description: e.target.value })}
                              placeholder={t.quote.items.itemDescPlaceholder}
                              className="w-full px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItemRow(idx, {
                                  quantity: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.itemUnit}
                              value={item.unit ?? ''}
                              onChange={(e) => updateItemRow(idx, { unit: e.target.value })}
                              className="w-full px-2.5 py-1.5 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={item.unitPrice}
                              onChange={(e) =>
                                updateItemRow(idx, {
                                  unitPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.1"
                              value={item.taxRate}
                              onChange={(e) =>
                                updateItemRow(idx, {
                                  taxRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                                })
                              }
                              className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                          </td>
                          <td className="px-3 py-3">
                            <select
                              value={item.taxMode}
                              onChange={(e) =>
                                updateItemRow(idx, { taxMode: e.target.value as TaxMode })
                              }
                              className="w-full px-2 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                            >
                              <option value="exclusive">{t.quote.items.exclusive}</option>
                              <option value="inclusive">{t.quote.items.inclusive}</option>
                            </select>
                          </td>
                          <td className="px-3 py-3 text-end">
                            <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {formatCurrency(item.lineTotal, quote.currency, language)}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {formatCurrency(item.lineSubtotal, quote.currency, language)} +{' '}
                              {formatCurrency(item.lineTax, quote.currency, language)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => moveItemRow(idx, -1)}
                                disabled={idx === 0}
                                title={t.quote.items.moveUp}
                                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 disabled:opacity-30 rounded"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveItemRow(idx, 1)}
                                disabled={idx === totals.items.length - 1}
                                title={t.quote.items.moveDown}
                                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 disabled:opacity-30 rounded"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveRowToLibrary(item)}
                                title={t.quote.items.saveToLibrary}
                                className="p-1 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 rounded"
                              >
                                <BookmarkPlus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeItemRow(idx)}
                                disabled={totals.items.length <= 1}
                                title={t.quote.items.removeRow}
                                className="p-1 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 disabled:opacity-30 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Section 4: Totals + Terms + Attachments */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-start">
                <div className="lg:col-span-7 space-y-6">
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        {t.quote.fields.termsAndConditions}
                      </label>
                      <textarea
                        rows={3}
                        maxLength={FIELD_LIMITS.terms}
                        value={quote.termsAndConditions ?? ''}
                        onChange={(e) =>
                          updateQuote((prev) => ({ ...prev, termsAndConditions: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        {t.quote.fields.notes}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={FIELD_LIMITS.quoteNotes}
                        value={quote.notes ?? ''}
                        onChange={(e) =>
                          updateQuote((prev) => ({ ...prev, notes: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </section>

                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {t.quote.attachments.sectionTitle} ({quote.attachments.length}/
                          {FIELD_LIMITS.maxAttachments})
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t.quote.attachments.subtitle}
                        </p>
                      </div>

                      <input
                        ref={attachmentInputRef}
                        type="file"
                        onChange={handleSessionFileSelected}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => attachmentInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{t.quote.attachments.uploadButton}</span>
                      </button>
                    </div>

                    {/* Add Saved HTTPS Reference Link (max 3) */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        maxLength={200}
                        value={linkNameInput}
                        onChange={(e) => setLinkNameInput(e.target.value)}
                        placeholder={t.quote.attachments.linkNamePlaceholder}
                        className="sm:col-span-4 px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <input
                        type="url"
                        maxLength={FIELD_LIMITS.maxAttachmentUrlChars}
                        value={linkUrlInput}
                        onChange={(e) => setLinkUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddHttpsLink();
                          }
                        }}
                        placeholder={t.quote.attachments.linkUrlPlaceholder}
                        className="sm:col-span-5 px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        disabled={
                          !linkUrlInput.trim() ||
                          quote.attachments.length >= FIELD_LIMITS.maxAttachments
                        }
                        onClick={handleAddHttpsLink}
                        className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>{t.quote.attachments.addLinkButton}</span>
                      </button>
                    </div>

                    {attachmentError && (
                      <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                        {attachmentError}
                      </div>
                    )}

                    {/* Saved HTTPS Links & Legacy Inline Attachments */}
                    {quote.attachments.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {t.quote.attachments.empty}
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                        {quote.attachments.map((att) => {
                          const safeHttps = validateHttpsUrl(att.downloadUrl);
                          const isLegacyData = !safeHttps && isSafeLegacyDataUrl(att.downloadUrl);
                          const host = safeHttps ? getDisplayHostFromUrl(safeHttps) : null;

                          return (
                            <li
                              key={att.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {safeHttps ? (
                                  <Link2 className="w-4 h-4 text-blue-500 shrink-0" />
                                ) : (
                                  <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                                )}
                                <div className="min-w-0">
                                  {safeHttps && !isDesktop ? (
                                    <a
                                      href={safeHttps}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline truncate max-w-full"
                                    >
                                      <span className="truncate">{att.name}</span>
                                      <ExternalLink className="w-3 h-3 shrink-0" />
                                    </a>
                                  ) : isLegacyData ? (
                                    <a
                                      href={att.downloadUrl}
                                      download={att.name}
                                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline truncate block"
                                    >
                                      {att.name}
                                    </a>
                                  ) : (
                                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate block">
                                      {att.name}
                                    </span>
                                  )}
                                  {host && (
                                    <p className="text-[11px] font-mono text-slate-400 truncate">
                                      {safeHttps}
                                    </p>
                                  )}
                                  {isLegacyData && (
                                    <p className="text-[11px] font-mono text-slate-400">
                                      {formatBytes(att.size)} · {t.quote.attachments.legacyInlineBadge}
                                    </p>
                                  )}
                                  {!safeHttps && !isLegacyData && (
                                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                      {t.quote.attachments.invalidLinkBadge}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {safeHttps && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyAttachmentLink(att.id, safeHttps)}
                                    className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors"
                                  >
                                    {copiedAttachmentId === att.id
                                      ? t.quote.attachments.copied
                                      : t.quote.attachments.copyLink}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAttachment(att.id)}
                                  aria-label={t.quote.attachments.remove}
                                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Temporary Session-Only Local Files */}
                    {sessionAttachments.length > 0 && (
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">
                          {t.quote.attachments.tempHelper}
                        </p>
                        <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 rounded-lg">
                          {sessionAttachments.map((tmp) => (
                            <li
                              key={tmp.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Paperclip className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                <div className="min-w-0">
                                  <a
                                    href={tmp.objectUrl}
                                    download={tmp.name}
                                    className="text-xs font-medium text-slate-800 dark:text-slate-100 hover:underline truncate block"
                                  >
                                    {tmp.name}
                                  </a>
                                  <p className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                                    {formatBytes(tmp.size)} · {t.quote.attachments.tempBadge}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveSessionAttachment(tmp.id)}
                                aria-label={t.quote.attachments.remove}
                                className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>
                </div>

                <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 h-fit">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {t.quote.totals.sectionTitle}
                  </h3>

                  <div className="space-y-3 text-sm">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <label className="col-span-4 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t.quote.totals.discount}
                      </label>
                      <select
                        value={quote.discountType}
                        onChange={(e) =>
                          updateQuote((prev) => ({
                            ...prev,
                            discountType: e.target.value as AdjustmentType,
                          }))
                        }
                        className="col-span-3 px-2 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                      >
                        <option value="fixed">{t.quote.totals.fixed}</option>
                        <option value="percent">{t.quote.totals.percent}</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={quote.discountValue}
                        onChange={(e) =>
                          updateQuote((prev) => ({
                            ...prev,
                            discountValue: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="col-span-5 px-2.5 py-1.5 text-sm font-mono tabular-nums text-end bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                      />
                    </div>

                    <div className="grid grid-cols-12 gap-2 items-center">
                      <label className="col-span-7 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {t.quote.totals.shippingFee}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={quote.shippingFee}
                        onChange={(e) =>
                          updateQuote((prev) => ({
                            ...prev,
                            shippingFee: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="col-span-5 px-2.5 py-1.5 text-sm font-mono tabular-nums text-end bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                      />
                    </div>

                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.adjustmentLabel}
                        value={quote.adjustmentLabel ?? ''}
                        onChange={(e) =>
                          updateQuote((prev) => ({ ...prev, adjustmentLabel: e.target.value }))
                        }
                        placeholder={t.quote.totals.adjustmentLabelPlaceholder}
                        className="col-span-4 px-2 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                      />
                      <select
                        value={quote.adjustmentType}
                        onChange={(e) =>
                          updateQuote((prev) => ({
                            ...prev,
                            adjustmentType: e.target.value as AdjustmentType,
                          }))
                        }
                        className="col-span-3 px-2 py-1.5 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                      >
                        <option value="fixed">{t.quote.totals.fixed}</option>
                        <option value="percent">{t.quote.totals.percent}</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        value={quote.adjustmentValue}
                        onChange={(e) =>
                          updateQuote((prev) => ({
                            ...prev,
                            adjustmentValue: Number(e.target.value) || 0,
                          }))
                        }
                        className="col-span-5 px-2.5 py-1.5 text-sm font-mono tabular-nums text-end bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md"
                      />
                    </div>
                  </div>

                  <dl className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-slate-600 dark:text-slate-400">{t.quote.totals.subtotal}</dt>
                      <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(totals.subtotal, quote.currency, language)}
                      </dd>
                    </div>

                    {totals.discountAmount > 0 && (
                      <>
                        <div className="flex justify-between">
                          <dt className="text-slate-600 dark:text-slate-400">
                            {t.quote.totals.discount}
                          </dt>
                          <dd className="font-mono tabular-nums text-red-600 dark:text-red-400">
                            -{formatCurrency(totals.discountAmount, quote.currency, language)}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-600 dark:text-slate-400">
                            {t.quote.totals.taxableSubtotal}
                          </dt>
                          <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrency(totals.taxableSubtotal, quote.currency, language)}
                          </dd>
                        </div>
                      </>
                    )}

                    <div className="flex justify-between">
                      <dt className="text-slate-600 dark:text-slate-400">{t.quote.totals.taxTotal}</dt>
                      <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCurrency(totals.taxTotal, quote.currency, language)}
                      </dd>
                    </div>

                    {totals.shippingFee > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-slate-600 dark:text-slate-400">
                          {t.quote.totals.shippingFee}
                        </dt>
                        <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatCurrency(totals.shippingFee, quote.currency, language)}
                        </dd>
                      </div>
                    )}

                    {totals.adjustmentAmount !== 0 && (
                      <div className="flex justify-between">
                        <dt className="text-slate-600 dark:text-slate-400">
                          {quote.adjustmentLabel || t.quote.totals.adjustment}
                        </dt>
                        <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatCurrency(totals.adjustmentAmount, quote.currency, language)}
                        </dd>
                      </div>
                    )}

                    <div className="flex justify-between pt-3 border-t border-slate-200 dark:border-slate-800 text-base font-bold">
                      <dt className="text-slate-900 dark:text-slate-100">
                        {t.quote.totals.grandTotal}
                      </dt>
                      <dd className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                        {formatCurrency(totals.grandTotal, quote.currency, language)}
                      </dd>
                    </div>
                  </dl>

                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {t.quote.totals.calculationBreakdown}
                    </p>
                    {totals.taxBreakdown.map((tb) => (
                      <p key={`${tb.rate}-${tb.taxMode}`} className="font-mono tabular-nums">
                        {formatNumber(tb.rate, language)}% (
                        {tb.taxMode === 'inclusive'
                          ? t.quote.items.inclusive
                          : t.quote.items.exclusive}
                        ): {formatCurrency(tb.taxAmount, quote.currency, language)} /{' '}
                        {formatCurrency(tb.netBase, quote.currency, language)}
                      </p>
                    ))}
                    <p className="pt-1 leading-relaxed">{t.quote.totals.taxModeNoteExclusive}</p>
                    <p className="leading-relaxed">{t.quote.totals.taxModeNoteInclusive}</p>
                    {totals.discountAmount > 0 && (
                      <p className="leading-relaxed">{t.quote.totals.discountAppliedNote}</p>
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Add Client Modal */}
      {quickClientOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateQuickClient}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-start"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.clients.addClient}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.name} *
                </label>
                <input
                  type="text"
                  required
                  value={quickClientForm.name}
                  onChange={(e) => setQuickClientForm({ ...quickClientForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.company}
                </label>
                <input
                  type="text"
                  value={quickClientForm.company}
                  onChange={(e) =>
                    setQuickClientForm({ ...quickClientForm, company: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.email}
                </label>
                <input
                  type="email"
                  value={quickClientForm.email}
                  onChange={(e) =>
                    setQuickClientForm({ ...quickClientForm, email: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.taxId}
                </label>
                <input
                  type="text"
                  value={quickClientForm.taxId}
                  onChange={(e) =>
                    setQuickClientForm({ ...quickClientForm, taxId: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.billingAddress}
                </label>
                <textarea
                  rows={2}
                  value={quickClientForm.billingAddress}
                  onChange={(e) =>
                    setQuickClientForm({ ...quickClientForm, billingAddress: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickClientOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={savingQuickClient}
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {t.clients.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reusable Item Library Modal */}
      {libraryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-h-[85vh] flex flex-col text-start">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.quote.items.libraryModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setLibraryModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="search"
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder={t.quote.items.searchLibrary}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg"
            />

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {filteredLibraryItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t.quote.items.libraryEmpty}
                </div>
              ) : (
                filteredLibraryItems.map((lib) => (
                  <div
                    key={lib.id}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <button
                      type="button"
                      onClick={() => handleAddFromLibrary(lib)}
                      className="flex-1 text-start min-w-0"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {lib.details}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {formatCurrency(lib.unitPrice, quote.currency, language)} · {lib.taxRate}%{' '}
                        ({lib.taxMode === 'inclusive' ? t.quote.items.inclusive : t.quote.items.exclusive})
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLibraryItem(lib.id)}
                      aria-label={t.quote.items.deleteLibraryItem}
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteQuoteConfirmOpen}
        title={t.quote.actions.confirmDeleteTitle}
        description={t.quote.actions.confirmDeleteBody}
        confirmLabel={t.quote.actions.deleteQuote}
        cancelLabel={t.common.cancel}
        busy={deletingQuote}
        onConfirm={handleDeleteCurrentQuote}
        onCancel={() => setDeleteQuoteConfirmOpen(false)}
      />
    </div>
  );
}
