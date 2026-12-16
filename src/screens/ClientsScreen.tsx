import { useMemo, useState } from 'react';
import { FilePlus2, Pencil, Plus, ReceiptText, Search, Trash2, Users } from 'lucide-react';
import { generateId } from '../core/quoteUtils';
import { FIELD_LIMITS, type ClientRecord } from '../core/types';
import { useI18n } from '../i18n';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ClientsScreenProps {
  clients: ClientRecord[];
  loading: boolean;
  onSaveClient: (client: Omit<ClientRecord, 'ownerId' | 'createdAt' | 'updatedAt'>, isNew: boolean) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onCreateQuoteForClient: (client: ClientRecord) => void;
  onCreateInvoiceForClient?: (client: ClientRecord) => void;
}

interface ClientFormState {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  taxId: string;
  billingAddress: string;
  shippingAddress: string;
  notes: string;
}

const EMPTY_FORM: ClientFormState = {
  id: '',
  name: '',
  company: '',
  email: '',
  phone: '',
  taxId: '',
  billingAddress: '',
  shippingAddress: '',
  notes: '',
};

export function ClientsScreen({
  clients,
  loading,
  onSaveClient,
  onDeleteClient,
  onCreateQuoteForClient,
  onCreateInvoiceForClient,
}: ClientsScreenProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [form, setForm] = useState<ClientFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClientRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.company, c.email, c.phone, c.taxId]
        .filter(Boolean)
        .some((val) => val!.toLowerCase().includes(q))
    );
  }, [clients, search]);

  const openAddModal = () => {
    setIsNew(true);
    setForm({ ...EMPTY_FORM, id: generateId('client') });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (client: ClientRecord) => {
    setIsNew(false);
    setForm({
      id: client.id,
      name: client.name,
      company: client.company ?? '',
      email: client.email ?? '',
      phone: client.phone ?? '',
      taxId: client.taxId ?? '',
      billingAddress: client.billingAddress ?? '',
      shippingAddress: client.shippingAddress ?? '',
      notes: client.notes ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError(t.clients.nameRequired);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await onSaveClient(form, isNew);
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteClient(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <p className="text-sm text-slate-600 dark:text-slate-400 text-start">
          {t.clients.subtitle}
        </p>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.clients.addClient}</span>
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.clients.searchPlaceholder}
          className="w-full ps-10 pe-4 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      {/* Table / Empty */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-slate-100 dark:bg-slate-800/70 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
              <Users className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t.clients.emptyTitle}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {t.clients.emptySubtitle}
              </p>
            </div>
            {clients.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.clients.addClient}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3 text-start">{t.clients.fields.name}</th>
                  <th className="px-5 py-3 text-start">{t.clients.fields.company}</th>
                  <th className="px-5 py-3 text-start">{t.clients.fields.email}</th>
                  <th className="px-5 py-3 text-start">{t.clients.fields.taxId}</th>
                  <th className="px-5 py-3 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredClients.map((client) => (
                  <tr
                    key={client.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      <div>{client.name}</div>
                      {client.phone && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {client.phone}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                      {client.company || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                      {client.email || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                      {client.taxId || '—'}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => onCreateQuoteForClient(client)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-md transition-colors whitespace-nowrap"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                          <span>{t.clients.actions.createQuoteForClient}</span>
                        </button>
                        {onCreateInvoiceForClient && (
                          <button
                            type="button"
                            onClick={() => onCreateInvoiceForClient(client)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md transition-colors whitespace-nowrap"
                          >
                            <ReceiptText className="w-3.5 h-3.5" />
                            <span>{t.devisSuite.invoices.newInvoice}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(client)}
                          aria-label={t.clients.actions.edit}
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(client)}
                          aria-label={t.clients.actions.delete}
                          className="p-1.5 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 text-start">
              {isNew ? t.clients.addClient : t.clients.editClient}
            </h3>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-start">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.name} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.clientName}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.company}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.company}
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.email}
                </label>
                <input
                  type="email"
                  maxLength={FIELD_LIMITS.email}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.phone}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.phone}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.taxId}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.taxId}
                  value={form.taxId}
                  onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.billingAddress}
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.address}
                  value={form.billingAddress}
                  onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.shippingAddress}
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.address}
                  value={form.shippingAddress}
                  onChange={(e) => setForm({ ...form, shippingAddress: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.clients.fields.notes}
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.notes}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                {t.clients.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {saving ? t.quote.actions.saving : t.clients.actions.save}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.clients.confirmDeleteTitle}
        description={t.clients.confirmDeleteBody}
        confirmLabel={t.clients.actions.delete}
        cancelLabel={t.clients.actions.cancel}
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
