import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { graphqlRequest } from '../../services/graphqlClient';
import { GET_ADMIN_OVERVIEW } from '../../graphql/admin';

type Granularity = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';

interface OverviewResponse {
  adminDashboardOverview: {
    totalRevenue: number;
    totalOrders: number;
    pendingOrders: number;
    totalCustomers: number;
    totalSellers: number;
    approvedSellers: number;
    pendingSellerApplications: number;
    totalProducts: number;
    activePetListings: number;
    totalLivePetSalesCount: number;
    totalLivePetSalesAmount: number;
    lowStockProducts: number;
    pendingWelfareReviews: number;
  };
  adminRevenueAnalytics: Array<{
    period: string;
    revenue: number;
    orders: number;
    commissions: number;
    sellerEarnings: number;
  }>;
  adminStatusDistributions: {
    orderStatuses: Array<{ status: string; count: number }>;
    paymentStatuses: Array<{ status: string; count: number }>;
  };
  adminCatalogPerformance: {
    topProducts: Array<{ id: string; name: string; soldCount: number; estimatedRevenue: number }>;
    categorySales: Array<{ category: string; sales: number; units: number }>;
    topSellers: Array<{ id: string; businessName: string; totalSales: number; orderCount: number }>;
  };
}

const PIE_COLORS = ['#1B4332', '#2D6A4F', '#E07A5F', '#4B5563', '#D97706', '#059669'];

export function AdminDashboardPage() {
  const [granularity, setGranularity] = useState<Granularity>('MONTH');

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['admin-overview', granularity],
    queryFn: () => graphqlRequest<OverviewResponse>(GET_ADMIN_OVERVIEW, { granularity }),
    refetchInterval: 60_000, // Configurable polling (1 min)
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl bg-secondary" />
          ))}
        </div>
      </div>
    );
  }

  const kpi = data.adminDashboardOverview;

  const kpiCards = [
    { label: 'Product Revenue', value: `$${kpi.totalRevenue.toFixed(2)}` },
    { label: 'Total Orders', value: kpi.totalOrders },
    { label: 'Pending Orders', value: kpi.pendingOrders },
    { label: 'Customers', value: kpi.totalCustomers },
    { label: 'Approved Sellers', value: `${kpi.approvedSellers} / ${kpi.totalSellers}` },
    { label: 'Pending Sellers', value: kpi.pendingSellerApplications },
    { label: 'Catalog Products', value: kpi.totalProducts },
    { label: 'Active Pet Listings', value: kpi.activePetListings },
    { label: 'Live Pet Sales', value: `${kpi.totalLivePetSalesCount} ($${kpi.totalLivePetSalesAmount.toFixed(0)})` },
    { label: 'Low-Stock SKUs', value: kpi.lowStockProducts },
    { label: 'Pending Welfare Reviews', value: kpi.pendingWelfareReviews },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-primary">Platform Analytics Overview</h1>
          <p className="text-xs text-charcoal/60">
            Database-backed KPIs • Auto-refreshes every 60s
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as Granularity)}
            className="rounded-xl border border-secondary-dark bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="DAY">Daily</option>
            <option value="WEEK">Weekly</option>
            <option value="MONTH">Monthly</option>
            <option value="YEAR">Yearly</option>
          </select>
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-secondary-dark bg-white p-5 shadow-sm"
          >
            <div className="text-xs font-medium text-charcoal/60">{card.label}</div>
            <div className="mt-1.5 text-2xl font-extrabold text-primary">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Revenue & Commissions Over Time */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-secondary-dark bg-white p-5">
          <h2 className="font-bold text-primary">Revenue &amp; Platform Commissions</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.adminRevenueAnalytics}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" stroke="#1B4332" fill="#2D6A4F" fillOpacity={0.25} name="Revenue ($)" />
                <Area type="monotone" dataKey="commissions" stroke="#E07A5F" fill="#E07A5F" fillOpacity={0.3} name="Commissions ($)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Sales */}
        <div className="rounded-2xl border border-secondary-dark bg-white p-5">
          <h2 className="font-bold text-primary">Sales by Category</h2>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.adminCatalogPerformance.categorySales.slice(0, 6)}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="sales" fill="#1B4332" radius={[6, 6, 0, 0]} name="Est. Sales ($)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Order Status Distribution & Top Products */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-secondary-dark bg-white p-5">
          <h2 className="font-bold text-primary">Order Status Distribution</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.adminStatusDistributions.orderStatuses}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  outerRadius={85}
                  label
                >
                  {data.adminStatusDistributions.orderStatuses.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-secondary-dark bg-white p-5">
          <h2 className="font-bold text-primary">Top-Selling Products</h2>
          <div className="mt-4 divide-y divide-secondary-dark text-sm">
            {data.adminCatalogPerformance.topProducts.map((p) => (
              <div key={p.id} className="flex justify-between py-2.5">
                <span className="font-medium text-charcoal">{p.name}</span>
                <span className="font-bold text-primary">{p.soldCount} sold</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
export default AdminDashboardPage;
