import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { graphqlRequest } from '../../services/graphqlClient';
import {
  GET_ADMIN_CUSTOMERS,
  REACTIVATE_CUSTOMER,
  SUSPEND_CUSTOMER,
} from '../../graphql/admin';

interface CustomersResponse {
  adminCustomers: {
    total: number;
    page: number;
    totalPages: number;
    items: Array<{
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      phone?: string | null;
      isActive: boolean;
      isSuspended: boolean;
      createdAt: string;
      totalOrders: number;
      totalSpending: number;
    }>;
  };
}

export function AdminCustomersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data } = useQuery({
    queryKey: ['admin-customers', search, status, page],
    queryFn: () =>
      graphqlRequest<CustomersResponse>(GET_ADMIN_CUSTOMERS, {
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(status ? { status } : {}),
        page,
      }),
  });

  const suspendMutation = useMutation({
    mutationFn: (customerId: string) =>
      graphqlRequest(SUSPEND_CUSTOMER, { customerId, reason: 'Suspended by administrator' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
  });

  const reactivateMutation = useMutation({
    mutationFn: (customerId: string) => graphqlRequest(REACTIVATE_CUSTOMER, { customerId }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-primary">Customer Management</h1>
        <div className="flex gap-2">
          <input
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-secondary-dark bg-white px-3.5 py-2 text-sm"
          />
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-sm"
          >
            <option value="">All</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-secondary-dark bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-secondary/50 text-xs uppercase text-charcoal/70">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Orders</th>
              <th className="px-4 py-3">Spending</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data?.adminCustomers.items.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3">
                  <div className="font-semibold">
                    {c.firstName} {c.lastName}
                  </div>
                  <div className="text-xs text-charcoal/60">{c.email}</div>
                </td>
                <td className="px-4 py-3">{c.totalOrders}</td>
                <td className="px-4 py-3 font-semibold text-primary">
                  ${c.totalSpending.toFixed(2)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      c.isSuspended ? 'bg-red-100 text-red-700' : 'bg-primary/10 text-primary'
                    }`}
                  >
                    {c.isSuspended ? 'SUSPENDED' : 'ACTIVE'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {c.isSuspended ? (
                    <button
                      type="button"
                      onClick={() => reactivateMutation.mutate(c.id)}
                      className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-white"
                    >
                      Reactivate
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => suspendMutation.mutate(c.id)}
                      className="rounded-lg border border-red-200 px-3 py-1 text-xs font-semibold text-red-700"
                    >
                      Suspend
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export default AdminCustomersPage;
