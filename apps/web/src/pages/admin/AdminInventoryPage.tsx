import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  ACKNOWLEDGE_ALERT,
  ADJUST_INVENTORY,
  GET_ADMIN_INVENTORY,
} from '../../graphql/admin';

interface InventoryResponse {
  adminInventory: Array<{
    id: string;
    variantId: string;
    sku: string;
    productName: string;
    variantName: string;
    sellerName: string;
    quantity: number;
    lowStockThreshold: number;
    isLowStock: boolean;
  }>;
  adminLowStockAlerts: Array<{
    id: string;
    variantId: string;
    threshold: number;
    currentQuantity: number;
    status: string;
    createdAt: string;
  }>;
}

export function AdminInventoryPage() {
  const queryClient = useQueryClient();
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [adjustVariantId, setAdjustVariantId] = useState<string | null>(null);
  const [delta, setDelta] = useState('10');
  const [note, setNote] = useState('Restock adjustment');

  const { data } = useQuery({
    queryKey: ['admin-inventory', lowStockOnly],
    queryFn: () => graphqlRequest<InventoryResponse>(GET_ADMIN_INVENTORY, { lowStockOnly }),
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      graphqlRequest(ADJUST_INVENTORY, {
        variantId: adjustVariantId,
        quantityDelta: Number(delta),
        note,
      }),
    onSuccess: () => {
      setAdjustVariantId(null);
      void queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
    },
  });

  const ackMutation = useMutation({
    mutationFn: (alertId: string) => graphqlRequest(ACKNOWLEDGE_ALERT, { alertId }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-inventory'] }),
  });

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-primary">Inventory &amp; Low-Stock Alerts</h1>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
          />
          Low Stock Only
        </label>
      </div>

      {data && data.adminLowStockAlerts.length > 0 && (
        <div className="rounded-2xl border border-accent bg-secondary p-4 space-y-2">
          <h2 className="font-bold text-primary">Active Low-Stock Alerts</h2>
          {data.adminLowStockAlerts.map((a) => (
            <div key={a.id} className="flex items-center justify-between text-xs bg-white p-2.5 rounded-xl">
              <span>
                Variant {a.variantId.slice(0, 8)} — Qty: <b>{a.currentQuantity}</b> (Threshold:{' '}
                {a.threshold}) • Status: {a.status}
              </span>
              {a.status === 'OPEN' && (
                <button
                  type="button"
                  onClick={() => ackMutation.mutate(a.id)}
                  className="rounded-lg bg-primary px-2.5 py-1 text-white"
                >
                  Acknowledge
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {adjustVariantId && (
        <div className="rounded-2xl border border-primary bg-white p-4 flex flex-wrap gap-3 items-center">
          <input
            type="number"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
            className="w-28 rounded-xl border px-3 py-2 text-sm"
            placeholder="Delta (+/-)"
          />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="flex-1 rounded-xl border px-3 py-2 text-sm"
            placeholder="Audit reason"
          />
          <button
            type="button"
            onClick={() => adjustMutation.mutate()}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white"
          >
            Apply Adjustment
          </button>
          <button
            type="button"
            onClick={() => setAdjustVariantId(null)}
            className="rounded-xl border px-4 py-2 text-xs"
          >
            Cancel
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-secondary-dark bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-secondary/50 text-xs uppercase text-charcoal/70">
            <tr>
              <th className="px-4 py-3">SKU / Product</th>
              <th className="px-4 py-3">Seller</th>
              <th className="px-4 py-3">Quantity</th>
              <th className="px-4 py-3 text-right">Adjust</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data?.adminInventory.map((row) => (
              <tr key={row.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold">{row.productName}</div>
                  <div className="text-xs text-charcoal/60">
                    {row.variantName} • {row.sku}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">{row.sellerName}</td>
                <td className="px-4 py-3">
                  <span className={`font-bold ${row.isLowStock ? 'text-red-600' : 'text-primary'}`}>
                    {row.quantity}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => setAdjustVariantId(row.variantId)}
                    className="rounded-lg border px-3 py-1 text-xs font-semibold"
                  >
                    Adjust Stock
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export default AdminInventoryPage;
