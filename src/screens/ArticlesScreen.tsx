import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Package, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatCurrency } from '../core/money';
import { generateId } from '../core/quoteUtils';
import {
  FIELD_LIMITS,
  type CurrencyCode,
  type ReusableItem,
  type TaxMode,
} from '../core/types';
import { useI18n } from '../i18n';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ArticlesScreenProps {
  items: ReusableItem[];
  currency: CurrencyCode;
  defaultTaxRate?: number;
  loading: boolean;
  onSaveItem: (
    item: Omit<ReusableItem, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

interface ArticleFormState {
  id: string;
  details: string;
  description: string;
  unit: string;
  unitPrice: number;
  taxRate: number;
  taxMode: TaxMode;
  defaultQuantity: number;
}

export function ArticlesScreen({
  items,
  currency,
  defaultTaxRate = 20,
  loading,
  onSaveItem,
  onDeleteItem,
}: ArticlesScreenProps) {
  const { t, language } = useI18n();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [form, setForm] = useState<ArticleFormState>({
    id: '',
    details: '',
    description: '',
    unit: 'unit',
    unitPrice: 0,
    taxRate: defaultTaxRate,
    taxMode: 'exclusive',
    defaultQuantity: 1,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReusableItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.details, item.description, item.unit]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q))
    );
  }, [items, search]);

  const openAddModal = () => {
    setIsNew(true);
    setForm({
      id: generateId('lib'),
      details: '',
      description: '',
      unit: 'unit',
      unitPrice: 0,
      taxRate: defaultTaxRate,
      taxMode: 'exclusive',
      defaultQuantity: 1,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: ReusableItem) => {
    setIsNew(false);
    setForm({
      id: item.id,
      details: item.details,
      description: item.description ?? '',
      unit: item.unit ?? 'unit',
      unitPrice: item.unitPrice,
      taxRate: item.taxRate,
      taxMode: item.taxMode,
      defaultQuantity: item.defaultQuantity ?? 1,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.details.trim()) {
      setFormError(t.devisSuite.articles.nameRequired);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await onSaveItem(form, isNew);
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
      await onDeleteItem(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1 text-start">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {t.devisSuite.articles.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t.devisSuite.articles.subtitle}
          </p>
        </div>
        <motion.button
          whileTap={{ scale: 0.98 }}
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.devisSuite.articles.addArticle}</span>
        </motion.button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.devisSuite.articles.searchPlaceholder}
          className="w-full ps-10 pe-4 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-slate-100 dark:bg-slate-800/70 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-10 h-10 mx-auto rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400">
              <Package className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t.devisSuite.articles.emptyTitle}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {t.devisSuite.articles.emptySubtitle}
              </p>
            </div>
            {items.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.devisSuite.articles.addArticle}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3 text-start">{t.quote.items.details}</th>
                  <th className="px-5 py-3 text-start">{t.quote.items.unit}</th>
                  <th className="px-5 py-3 text-end">{t.quote.items.unitPrice}</th>
                  <th className="px-5 py-3 text-end">{t.quote.items.taxRate}</th>
                  <th className="px-5 py-3 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {item.details}
                      </p>
                      {item.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {item.description}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">
                      {item.unit || 'unit'}
                    </td>
                    <td className="px-5 py-3.5 text-end font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(item.unitPrice, currency, language)}
                    </td>
                    <td className="px-5 py-3.5 text-end font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {item.taxRate}%{' '}
                      <span className="text-xs text-slate-400">
                        ({item.taxMode === 'inclusive' ? t.quote.items.inclusive : t.quote.items.exclusive})
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={t.common.edit}
                          className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={t.common.delete}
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
          <motion.form
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleSubmit}
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-start shadow-lg"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isNew ? t.devisSuite.articles.addArticle : t.devisSuite.articles.editArticle}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label={t.common.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.quote.items.details} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.itemDetails}
                  value={form.details}
                  onChange={(e) => setForm({ ...form, details: e.target.value })}
                  placeholder={t.quote.items.itemDetailsPlaceholder}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.quote.items.description}
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.itemDescription}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder={t.quote.items.itemDescPlaceholder}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.quote.items.unitPrice} ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.unitPrice}
                  onChange={(e) =>
                    setForm({ ...form, unitPrice: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.quote.items.unit}
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.itemUnit}
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.quote.items.taxRate}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={form.taxRate}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      taxRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.quote.items.taxMode}
                </label>
                <select
                  value={form.taxMode}
                  onChange={(e) => setForm({ ...form, taxMode: e.target.value as TaxMode })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="exclusive">{t.quote.items.exclusive}</option>
                  <option value="inclusive">{t.quote.items.inclusive}</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {saving ? t.quote.actions.saving : t.common.save}
              </button>
            </div>
          </motion.form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.devisSuite.articles.confirmDeleteTitle}
        description={t.devisSuite.articles.confirmDeleteBody}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
