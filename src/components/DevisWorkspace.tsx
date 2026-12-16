import { motion } from 'motion/react';
import {
  ArrowDownCircle,
  FileText,
  Home,
  Package,
  ReceiptText,
  Users,
} from 'lucide-react';
import type {
  ClientRecord,
  DevisSubSection,
  InvoiceDocument,
  PaymentRecord,
  QuoteDocument,
  ReusableItem,
  UserProfile,
} from '../core/types';
import { useI18n } from '../i18n';
import { ArticlesScreen } from '../screens/ArticlesScreen';
import { ClientsScreen } from '../screens/ClientsScreen';
import { DevisOverviewScreen } from '../screens/DevisOverviewScreen';
import { InvoicesScreen } from '../screens/InvoicesScreen';
import { PaymentsScreen } from '../screens/PaymentsScreen';
import { QuoteBuilderScreen } from '../screens/QuoteBuilderScreen';

interface DevisWorkspaceProps {
  user: UserProfile;
  section: DevisSubSection;
  onSelectSection: (section: DevisSubSection) => void;
  dataLoading: boolean;
  quotes: QuoteDocument[];
  invoices: InvoiceDocument[];
  payments: PaymentRecord[];
  clients: ClientRecord[];
  libraryItems: ReusableItem[];
  activeQuoteId: string | null;
  quoteDraftOverride: QuoteDocument | null;
  onClearQuoteDraftOverride: () => void;
  onSelectQuoteId: (id: string | null) => void;
  onSaveQuote: (quote: QuoteDocument, isNew: boolean) => Promise<QuoteDocument>;
  onDeleteQuote: (quoteId: string) => Promise<void>;
  onOpenQuote: (quoteId: string) => void;
  onNewQuote: () => void;
  onConvertToInvoice: (quote: QuoteDocument) => void;
  activeInvoiceId: string | null;
  invoiceDraftOverride: InvoiceDocument | null;
  onClearInvoiceDraftOverride: () => void;
  onSelectInvoiceId: (id: string | null) => void;
  onSaveInvoice: (invoice: InvoiceDocument, isNew: boolean) => Promise<InvoiceDocument>;
  onDeleteInvoice: (invoiceId: string) => Promise<void>;
  onOpenInvoice: (invoiceId: string) => void;
  onNewInvoice: () => void;
  onOpenRecordPayment: (invoice?: InvoiceDocument | null, editing?: PaymentRecord | null) => void;
  onDeletePayment: (paymentId: string) => Promise<void>;
  onSaveClient: (
    client: Omit<ClientRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<ClientRecord>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onCreateQuoteForClient: (client: ClientRecord) => void;
  onCreateInvoiceForClient: (client: ClientRecord) => void;
  onSaveLibraryItem: (
    item: Omit<ReusableItem, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteLibraryItem: (itemId: string) => Promise<void>;
}

export function DevisWorkspace({
  user,
  section,
  onSelectSection,
  dataLoading,
  quotes,
  invoices,
  payments,
  clients,
  libraryItems,
  activeQuoteId,
  quoteDraftOverride,
  onClearQuoteDraftOverride,
  onSelectQuoteId,
  onSaveQuote,
  onDeleteQuote,
  onOpenQuote,
  onNewQuote,
  onConvertToInvoice,
  activeInvoiceId,
  invoiceDraftOverride,
  onClearInvoiceDraftOverride,
  onSelectInvoiceId,
  onSaveInvoice,
  onDeleteInvoice,
  onOpenInvoice,
  onNewInvoice,
  onOpenRecordPayment,
  onDeletePayment,
  onSaveClient,
  onDeleteClient,
  onCreateQuoteForClient,
  onCreateInvoiceForClient,
  onSaveLibraryItem,
  onDeleteLibraryItem,
}: DevisWorkspaceProps) {
  const { t } = useI18n();

  const tabs: { id: DevisSubSection; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: t.devisSuite.subNav.overview, icon: <Home className="w-3.5 h-3.5" /> },
    { id: 'clients', label: t.devisSuite.subNav.clients, icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'articles', label: t.devisSuite.subNav.articles, icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'quotes', label: t.devisSuite.subNav.quotes, icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'invoices', label: t.devisSuite.subNav.invoices, icon: <ReceiptText className="w-3.5 h-3.5" /> },
    {
      id: 'payments',
      label: t.devisSuite.subNav.payments,
      icon: <ArrowDownCircle className="w-3.5 h-3.5" />,
    },
  ];

  const isSplitView = section === 'quotes' || section === 'invoices' || section === 'payments';

  return (
    <div className="flex flex-col min-w-0">
      {/* Compact Horizontal Sub-Nav Strip for Tablet & Mobile (< lg) */}
      <div className="no-print lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 overflow-x-auto">
        <div className="inline-flex items-center gap-1 min-w-full">
          {tabs.map((tab) => {
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSection(tab.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {active && (
                  <motion.span
                    layoutId="devis-mobile-subnav"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-x-2 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-Section */}
      <motion.div
        key={section}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className={
          isSplitView
            ? 'w-full min-w-0'
            : 'p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto print:p-0'
        }
      >
        {section === 'overview' && (
          <DevisOverviewScreen
            currency={user.preferences.currency || 'MAD'}
            quotes={quotes}
            invoices={invoices}
            payments={payments}
            clients={clients}
            libraryItems={libraryItems}
            onSelectSubSection={onSelectSection}
            onOpenQuote={onOpenQuote}
            onOpenInvoice={onOpenInvoice}
            onNewQuote={onNewQuote}
            onNewInvoice={onNewInvoice}
            onOpenRecordPayment={(inv) => onOpenRecordPayment(inv ?? null, null)}
            onConvertToInvoice={onConvertToInvoice}
          />
        )}

        {section === 'clients' && (
          <ClientsScreen
            clients={clients}
            loading={dataLoading}
            onSaveClient={async (c, isNew) => {
              await onSaveClient(c, isNew);
            }}
            onDeleteClient={onDeleteClient}
            onCreateQuoteForClient={onCreateQuoteForClient}
            onCreateInvoiceForClient={onCreateInvoiceForClient}
          />
        )}

        {section === 'articles' && (
          <ArticlesScreen
            items={libraryItems}
            currency={user.preferences.currency || 'MAD'}
            defaultTaxRate={user.preferences.defaultTaxRate ?? 20}
            loading={dataLoading}
            onSaveItem={onSaveLibraryItem}
            onDeleteItem={onDeleteLibraryItem}
          />
        )}

        {section === 'quotes' && (
          <QuoteBuilderScreen
            user={user}
            quotes={quotes}
            clients={clients}
            libraryItems={libraryItems}
            activeQuoteId={activeQuoteId}
            draftOverride={quoteDraftOverride}
            onClearDraftOverride={onClearQuoteDraftOverride}
            onSelectQuoteId={onSelectQuoteId}
            onSaveQuote={onSaveQuote}
            onDeleteQuote={onDeleteQuote}
            onSaveClient={onSaveClient}
            onSaveLibraryItem={onSaveLibraryItem}
            onDeleteLibraryItem={onDeleteLibraryItem}
            onConvertToInvoice={onConvertToInvoice}
          />
        )}

        {section === 'invoices' && (
          <InvoicesScreen
            user={user}
            invoices={invoices}
            payments={payments}
            clients={clients}
            libraryItems={libraryItems}
            activeInvoiceId={activeInvoiceId}
            draftOverride={invoiceDraftOverride}
            onClearDraftOverride={onClearInvoiceDraftOverride}
            onSelectInvoiceId={onSelectInvoiceId}
            onSaveInvoice={onSaveInvoice}
            onDeleteInvoice={onDeleteInvoice}
            onSaveClient={onSaveClient}
            onSaveLibraryItem={onSaveLibraryItem}
            onDeleteLibraryItem={onDeleteLibraryItem}
            onOpenRecordPayment={(inv) => onOpenRecordPayment(inv, null)}
            onOpenQuote={onOpenQuote}
          />
        )}

        {section === 'payments' && (
          <PaymentsScreen
            payments={payments}
            invoices={invoices}
            currency={user.preferences.currency || 'MAD'}
            sellerName={user.preferences.defaultSellerName || user.displayName}
            sellerDetails={user.preferences.defaultSellerDetails}
            onOpenNewPayment={() => onOpenRecordPayment(null, null)}
            onEditPayment={(pay) => onOpenRecordPayment(null, pay)}
            onDeletePayment={onDeletePayment}
            onOpenInvoice={onOpenInvoice}
          />
        )}
      </motion.div>
    </div>
  );
}
