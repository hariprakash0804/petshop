import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Plus, Search, Truck, Percent } from 'lucide-react';
import { formatINR } from '@petshop/shared';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  CREATE_TAX_CATEGORY,
  CREATE_TAX_RULE_VERSION,
  GET_SHIPPING_ZONES,
  GET_TAX_CATEGORIES,
  PREVIEW_PIN_SHIPPING,
  UPDATE_TAX_CATEGORY,
  UPSERT_SHIPPING_ZONE,
} from '../../graphql/india';

interface TaxRuleDTO {
  id: string;
  version: number;
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
  isInclusive: boolean;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
  createdAt: string;
}

interface TaxCategoryDTO {
  id: string;
  code: string;
  name: string;
  hsnCode?: string | null;
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  rules: TaxRuleDTO[];
}

interface ShippingZoneDTO {
  id: string;
  name: string;
  state?: string | null;
  pinPrefixes: string[];
  isServiceable: boolean;
  codAllowed: boolean;
  baseFee: number;
  freeShippingThreshold: number;
  handlingFee: number;
  perKgFee: number;
  estimatedDays: string;
  isActive: boolean;
}

export function AdminTaxPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [editingCat, setEditingCat] = useState<TaxCategoryDTO | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [hsnCode, setHsnCode] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [ruleTargetCat, setRuleTargetCat] = useState<TaxCategoryDTO | null>(null);
  const [cgst, setCgst] = useState('9');
  const [sgst, setSgst] = useState('9');
  const [igst, setIgst] = useState('18');
  const [isInclusive, setIsInclusive] = useState(false);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [confirmPublishRule, setConfirmPublishRule] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-tax-categories'],
    queryFn: () => graphqlRequest<{ taxCategories: TaxCategoryDTO[] }>(GET_TAX_CATEGORIES),
  });

  const saveCategoryMutation = useMutation({
    mutationFn: async () => {
      if (editingCat) {
        return graphqlRequest(UPDATE_TAX_CATEGORY, {
          id: editingCat.id,
          input: {
            name: name.trim(),
            hsnCode: hsnCode.trim() || null,
            description: description.trim() || null,
            isActive,
          },
        });
      }
      return graphqlRequest(CREATE_TAX_CATEGORY, {
        input: {
          code: code.trim().toUpperCase(),
          name: name.trim(),
          hsnCode: hsnCode.trim() || null,
          description: description.trim() || null,
          isActive,
        },
      });
    },
    onSuccess: () => {
      setFeedback({
        kind: 'ok',
        text: editingCat ? 'Tax category updated and audited.' : 'Tax category created.',
      });
      setEditingCat(null);
      setCode('');
      setName('');
      setHsnCode('');
      setDescription('');
      setIsActive(true);
      void queryClient.invalidateQueries({ queryKey: ['admin-tax-categories'] });
    },
    onError: (err: Error) => setFeedback({ kind: 'err', text: err.message }),
  });

  const publishRuleMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(CREATE_TAX_RULE_VERSION, {
        input: {
          taxCategoryId: ruleTargetCat!.id,
          cgstPercent: Number(cgst),
          sgstPercent: Number(sgst),
          igstPercent: Number(igst),
          isInclusive,
          ...(effectiveFrom ? { effectiveFrom: new Date(effectiveFrom).toISOString() } : {}),
          ...(effectiveTo ? { effectiveTo: new Date(effectiveTo).toISOString() } : {}),
        },
      }),
    onSuccess: () => {
      setFeedback({ kind: 'ok', text: 'New immutable GST rule version published.' });
      setConfirmPublishRule(false);
      setRuleTargetCat(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-tax-categories'] });
    },
    onError: (err: Error) => {
      setConfirmPublishRule(false);
      setFeedback({ kind: 'err', text: err.message });
    },
  });

  const filtered = useMemo(() => {
    const rows = data?.taxCategories ?? [];
    return rows.filter((c) => {
      if (statusFilter === 'ACTIVE' && !c.isActive) return false;
      if (statusFilter === 'INACTIVE' && c.isActive) return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.hsnCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-primary">
            <Percent className="h-6 w-6" />
            GST Tax Categories &amp; Versioned Rules
          </h1>
          <p className="text-sm text-charcoal/70">
            Configure HSN/SAC classifications and immutable GST rule versions (CGST/SGST/IGST).
          </p>
        </div>
      </div>

      <div
        role="alert"
        className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
        <div>
          <strong>Chartered Accountant Review Required:</strong> Tax categories, HSN/SAC codes, and
          GST rates require validation by a qualified Indian CA before production use. Historical
          rule versions remain immutable so past orders and invoices are never altered.
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm ${
            feedback.kind === 'ok' ? 'bg-secondary text-primary' : 'bg-red-50 text-red-700'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {feedback.text}
        </div>
      )}

      {/* Create / Edit Tax Category */}
      <div className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-4">
        <h2 className="font-bold text-primary">
          {editingCat ? `Edit Tax Category (${editingCat.code})` : 'Create Tax Category'}
        </h2>
        <div className="grid gap-3 sm:grid-cols-4">
          <input
            aria-label="Category code"
            disabled={Boolean(editingCat)}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Code (e.g. PET_FOOD_18)"
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm disabled:opacity-60"
          />
          <input
            aria-label="Category name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category Name"
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <input
            aria-label="HSN or SAC code"
            value={hsnCode}
            onChange={(e) => setHsnCode(e.target.value)}
            placeholder="HSN / SAC Code (e.g. 2309)"
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            aria-label="Category description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description / Statutory notes"
            className="flex-1 rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={saveCategoryMutation.isPending || !name.trim() || (!editingCat && !code.trim())}
            onClick={() => saveCategoryMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {editingCat ? 'Save Changes' : 'Create Category'}
          </button>
          {editingCat && (
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setCode('');
                setName('');
                setHsnCode('');
                setDescription('');
              }}
              className="rounded-xl border border-secondary-dark px-4 py-2 text-sm"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* Filter & List */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-charcoal/50" />
          <input
            aria-label="Search tax categories"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name, or HSN..."
            className="w-full rounded-xl border border-secondary-dark bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="Filter tax category status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active Only</option>
          <option value="INACTIVE">Inactive Only</option>
        </select>
      </div>

      {isLoading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-secondary" />
      ) : error ? (
        <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">
          Failed to load tax categories: {(error as Error).message}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-secondary-dark bg-white p-8 text-center text-sm text-charcoal/70">
          No tax categories match your filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((cat) => (
            <div key={cat.id} className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-primary">{cat.name}</span>
                    <span className="rounded-lg bg-secondary px-2 py-0.5 text-xs font-mono">
                      {cat.code}
                    </span>
                    {cat.hsnCode && (
                      <span className="rounded-lg bg-surface px-2 py-0.5 text-xs">
                        HSN: {cat.hsnCode}
                      </span>
                    )}
                    <span
                      className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                        cat.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {cat.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  {cat.description && <p className="mt-1 text-xs text-charcoal/70">{cat.description}</p>}
                  <p className="mt-1 text-[11px] text-charcoal/50">
                    Created: {new Date(cat.createdAt).toLocaleString('en-IN')} • Updated:{' '}
                    {new Date(cat.updatedAt).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCat(cat);
                      setCode(cat.code);
                      setName(cat.name);
                      setHsnCode(cat.hsnCode ?? '');
                      setDescription(cat.description ?? '');
                      setIsActive(cat.isActive);
                    }}
                    className="rounded-xl border border-secondary-dark px-3 py-1.5 text-xs font-semibold hover:bg-surface"
                  >
                    Edit Category
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRuleTargetCat(cat);
                      setConfirmPublishRule(false);
                    }}
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    + New GST Rule Version
                  </button>
                </div>
              </div>

              {cat.rules.length > 0 && (
                <div className="overflow-x-auto border-t border-secondary-dark pt-3">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-charcoal/60">
                        <th className="py-1">Version</th>
                        <th>CGST %</th>
                        <th>SGST %</th>
                        <th>IGST %</th>
                        <th>Pricing</th>
                        <th>Effective Window</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cat.rules.map((r) => (
                        <tr key={r.id} className="border-t border-secondary-dark/50">
                          <td className="py-1.5 font-semibold">v{r.version}</td>
                          <td>{r.cgstPercent}%</td>
                          <td>{r.sgstPercent}%</td>
                          <td>{r.igstPercent}%</td>
                          <td>{r.isInclusive ? 'Inclusive' : 'Exclusive'}</td>
                          <td>
                            {new Date(r.effectiveFrom).toLocaleDateString('en-IN')}
                            {r.effectiveTo ? ` → ${new Date(r.effectiveTo).toLocaleDateString('en-IN')}` : ' → Present'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* New Versioned Rule Modal */}
      {ruleTargetCat && (
        <div
          role="dialog"
          aria-label="Publish new GST rule version"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4">
            <h3 className="text-lg font-bold text-primary">
              Publish New GST Rule Version — {ruleTargetCat.code}
            </h3>
            <p className="text-xs text-charcoal/70">
              Previous rule versions remain immutable for historical order and invoice integrity.
            </p>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs font-medium">
                CGST %
                <input
                  type="number"
                  value={cgst}
                  onChange={(e) => setCgst(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium">
                SGST %
                <input
                  type="number"
                  value={sgst}
                  onChange={(e) => setSgst(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium">
                IGST %
                <input
                  type="number"
                  value={igst}
                  onChange={(e) => setIgst(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-medium">
                Effective From
                <input
                  type="datetime-local"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                />
              </label>
              <label className="text-xs font-medium">
                Effective To (Optional)
                <input
                  type="datetime-local"
                  value={effectiveTo}
                  onChange={(e) => setEffectiveTo(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-secondary-dark px-3 py-2 text-sm"
                />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isInclusive}
                onChange={(e) => setIsInclusive(e.target.checked)}
              />
              Tax-inclusive pricing
            </label>

            {confirmPublishRule ? (
              <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                <p>
                  Confirm publishing immutable version v{(ruleTargetCat.rules[0]?.version ?? 0) + 1} (CGST {cgst}% + SGST {sgst}% / IGST {igst}%)?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={publishRuleMutation.isPending}
                    onClick={() => publishRuleMutation.mutate()}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
                  >
                    Confirm &amp; Publish
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPublishRule(false)}
                    className="rounded-xl border px-3 py-2 text-xs"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRuleTargetCat(null)}
                  className="rounded-xl border border-secondary-dark px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPublishRule(true)}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white"
                >
                  Review &amp; Publish
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminShippingZonesPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [name, setName] = useState('');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [pinPrefixesText, setPinPrefixesText] = useState('600,601');
  const [baseFee, setBaseFee] = useState('49');
  const [freeThreshold, setFreeThreshold] = useState('499');
  const [handlingFee, setHandlingFee] = useState('0');
  const [perKgFee, setPerKgFee] = useState('20');
  const [estimatedDays, setEstimatedDays] = useState('2-4 business days');
  const [isServiceable, setIsServiceable] = useState(true);
  const [codAllowed, setCodAllowed] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const [samplePin, setSamplePin] = useState('600001');
  const [sampleWeight, setSampleWeight] = useState('500');
  const [sampleQuote, setSampleQuote] = useState<{
    label: string;
    fee: number;
    codAllowed?: boolean;
    zoneName?: string | null;
    estimatedDays: string;
  } | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-shipping-zones'],
    queryFn: () => graphqlRequest<{ shippingZones: ShippingZoneDTO[] }>(GET_SHIPPING_ZONES),
  });

  const conflicts = useMemo(() => {
    const activeZones = (data?.shippingZones ?? []).filter((z) => z.isActive);
    const prefixMap = new Map<string, string[]>();
    for (const z of activeZones) {
      for (const p of z.pinPrefixes) {
        prefixMap.set(p, [...(prefixMap.get(p) ?? []), z.name]);
      }
    }
    return Array.from(prefixMap.entries()).filter(([, names]) => names.length > 1);
  }, [data]);

  const upsertMutation = useMutation({
    mutationFn: () => {
      const prefixes = pinPrefixesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return graphqlRequest(UPSERT_SHIPPING_ZONE, {
        input: {
          name: name.trim(),
          state: stateName.trim() || null,
          pinPrefixes: prefixes,
          isServiceable,
          codAllowed,
          baseFee: Number(baseFee),
          freeShippingThreshold: Number(freeThreshold),
          handlingFee: Number(handlingFee),
          perKgFee: Number(perKgFee),
          estimatedDays: estimatedDays.trim(),
          isActive,
        },
      });
    },
    onSuccess: () => {
      setFeedback({ kind: 'ok', text: 'Shipping zone saved and audited.' });
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['admin-shipping-zones'] });
    },
    onError: (err: Error) => setFeedback({ kind: 'err', text: err.message }),
  });

  const testPin = async () => {
    setSampleError(null);
    setSampleQuote(null);
    try {
      const res = await graphqlRequest<{
        previewPinShipping: {
          label: string;
          fee: number;
          codAllowed?: boolean;
          zoneName?: string | null;
          estimatedDays: string;
        };
      }>(PREVIEW_PIN_SHIPPING, {
        postalCode: samplePin,
        totalWeightGrams: Number(sampleWeight) || 500,
      });
      setSampleQuote(res.previewPinShipping);
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Unable to evaluate PIN code');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-primary">
          <Truck className="h-6 w-6" />
          India Shipping Zones &amp; PIN-Code Serviceability
        </h1>
        <p className="text-sm text-charcoal/70">
          Manage PIN-code prefixes, weight charges, handling fees, free-shipping thresholds, and COD eligibility.
        </p>
      </div>

      {conflicts.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <strong>Conflicting PIN-Code Prefixes Detected:</strong>{' '}
          {conflicts.map(([p, names]) => `Prefix "${p}" (${names.join(' & ')})`).join('; ')}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm ${
            feedback.kind === 'ok' ? 'bg-secondary text-primary' : 'bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Upsert Zone Form */}
      <div className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-4">
        <h2 className="font-bold text-primary">Create or Update Shipping Zone</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            aria-label="Zone name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Zone Name (e.g. Chennai Metro)"
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <input
            aria-label="State"
            value={stateName}
            onChange={(e) => setStateName(e.target.value)}
            placeholder="State"
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <input
            aria-label="PIN prefixes"
            value={pinPrefixesText}
            onChange={(e) => setPinPrefixesText(e.target.value)}
            placeholder="PIN Prefixes (comma-separated, e.g. 600,601)"
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-5">
          <label className="text-xs font-medium">
            Base Fee (INR)
            <input
              type="number"
              value={baseFee}
              onChange={(e) => setBaseFee(e.target.value)}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium">
            Free Threshold (INR)
            <input
              type="number"
              value={freeThreshold}
              onChange={(e) => setFreeThreshold(e.target.value)}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium">
            Handling Fee (INR)
            <input
              type="number"
              value={handlingFee}
              onChange={(e) => setHandlingFee(e.target.value)}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium">
            Per-Kg Fee (INR)
            <input
              type="number"
              value={perKgFee}
              onChange={(e) => setPerKgFee(e.target.value)}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs font-medium">
            Estimated Window
            <input
              value={estimatedDays}
              onChange={(e) => setEstimatedDays(e.target.value)}
              className="mt-1 w-full rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-5 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isServiceable}
              onChange={(e) => setIsServiceable(e.target.checked)}
            />
            Serviceable
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={codAllowed}
              onChange={(e) => setCodAllowed(e.target.checked)}
            />
            COD Eligible
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Zone Active
          </label>
          <button
            type="button"
            disabled={upsertMutation.isPending || !name.trim()}
            onClick={() => upsertMutation.mutate()}
            className="ml-auto rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Save Shipping Zone
          </button>
        </div>
      </div>

      {/* Sample PIN Serviceability Tester */}
      <div className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-3">
        <h2 className="font-bold text-primary">Test Sample PIN Code</h2>
        <div className="flex flex-wrap items-center gap-3">
          <input
            aria-label="Sample PIN code"
            value={samplePin}
            onChange={(e) => setSamplePin(e.target.value)}
            placeholder="6-digit PIN (e.g. 600001)"
            className="rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <input
            aria-label="Sample weight in grams"
            type="number"
            value={sampleWeight}
            onChange={(e) => setSampleWeight(e.target.value)}
            placeholder="Weight (g)"
            className="w-32 rounded-xl border border-secondary-dark bg-surface px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => void testPin()}
            className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white"
          >
            Check Rule
          </button>
        </div>
        {sampleError && <p className="text-sm text-red-700">{sampleError}</p>}
        {sampleQuote && (
          <div className="rounded-xl bg-secondary/40 p-3 text-sm text-primary">
            <strong>Matched Rule:</strong> {sampleQuote.label} • <strong>Fee:</strong>{' '}
            {formatINR(sampleQuote.fee)} • <strong>COD:</strong>{' '}
            {sampleQuote.codAllowed ? 'Allowed' : 'Disabled'} • <strong>ETA:</strong>{' '}
            {sampleQuote.estimatedDays}
          </div>
        )}
      </div>

      {/* Zones List */}
      {isLoading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-secondary" />
      ) : error ? (
        <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">
          Failed to load shipping zones: {(error as Error).message}
        </div>
      ) : (data?.shippingZones.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-secondary-dark bg-white p-8 text-center text-sm text-charcoal/70">
          No shipping zones configured yet. Default fallback policy applies.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {data?.shippingZones.map((z) => (
            <div key={z.id} className="rounded-2xl border border-secondary-dark bg-white p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-primary">{z.name}</span>
                <span
                  className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                    z.isServiceable && z.isActive
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {!z.isActive ? 'Disabled' : z.isServiceable ? 'Serviceable' : 'Non-Serviceable'}
                </span>
              </div>
              <p className="text-xs text-charcoal/70">
                Prefixes: <span className="font-mono">{z.pinPrefixes.join(', ')}</span> • COD:{' '}
                {z.codAllowed ? 'Yes' : 'No'}
              </p>
              <p className="text-xs text-charcoal/70">
                Base: {formatINR(z.baseFee)} • Free ≥ {formatINR(z.freeShippingThreshold)} • Handling:{' '}
                {formatINR(z.handlingFee)} • Per Kg: {formatINR(z.perKgFee)}
              </p>
              <button
                type="button"
                onClick={() => {
                  setName(z.name);
                  setStateName(z.state ?? '');
                  setPinPrefixesText(z.pinPrefixes.join(','));
                  setBaseFee(String(z.baseFee));
                  setFreeThreshold(String(z.freeShippingThreshold));
                  setHandlingFee(String(z.handlingFee));
                  setPerKgFee(String(z.perKgFee));
                  setEstimatedDays(z.estimatedDays);
                  setIsServiceable(z.isServiceable);
                  setCodAllowed(z.codAllowed);
                  setIsActive(z.isActive);
                }}
                className="rounded-xl border border-secondary-dark px-3 py-1 text-xs font-semibold hover:bg-surface"
              >
                Load into Editor
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
