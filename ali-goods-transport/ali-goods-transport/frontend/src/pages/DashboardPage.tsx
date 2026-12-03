import React, { useEffect, useState } from 'react';
import {
  Truck,
  Activity,
  Users,
  Wallet,
  Calendar,
  TrendingDown,
  Wrench,
  Fuel,
  Gauge,
  TrendingUp,
  BadgeDollarSign,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { api } from '../lib/api';
import { formatKM, formatPKR } from '../lib/format';

const PIE_COLORS = ['#0f223d', '#1d4ed8', '#d97706', '#15803d', '#b91c1c', '#64748b'];

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const res = await api.get('/dashboard/summary');
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500 text-sm">
        Loading live fleet & accounting metrics...
      </div>
    );
  }

  const k = data.kpis;
  const cards = [
    { label: 'Total Vehicles', value: k.totalVehicles, icon: Truck, tone: 'navy' },
    { label: 'Active Vehicles', value: k.activeVehicles, icon: Activity, tone: 'green' },
    { label: 'Total Labour', value: k.totalLabour, icon: Users, tone: 'navy' },
    {
      label: 'Total Monthly Labour Salaries',
      value: formatPKR(k.totalMonthlyLabourSalaries),
      icon: Wallet,
      tone: 'red',
    },
    { label: "Today's Total Expenses", value: formatPKR(k.todaysTotalExpenses), icon: Calendar, tone: 'red' },
    {
      label: 'Monthly Total Expenses',
      value: formatPKR(k.monthlyTotalExpenses),
      icon: TrendingDown,
      tone: 'red',
    },
    {
      label: 'Vehicle Maintenance Expenses',
      value: formatPKR(k.totalVehicleMaintenanceExpenses),
      icon: Wrench,
      tone: 'red',
    },
    { label: 'Total Fuel Expenses', value: formatPKR(k.totalFuelExpenses), icon: Fuel, tone: 'red' },
    {
      label: 'Total Distance Travelled',
      value: formatKM(k.totalDistanceTravelled),
      icon: Gauge,
      tone: 'navy',
    },
    { label: 'Total Revenue', value: formatPKR(k.totalRevenue), icon: TrendingUp, tone: 'green' },
    {
      label: 'Total Profit',
      value: formatPKR(k.totalProfit),
      icon: BadgeDollarSign,
      tone: k.totalProfit >= 0 ? 'green' : 'red',
    },
    { label: 'Pending Payments', value: formatPKR(k.pendingPayments), icon: Clock, tone: 'amber' },
  ];

  const toneClasses: Record<string, string> = {
    navy: 'bg-[#0f223d]/10 text-[#0f223d]',
    green: 'bg-emerald-100 text-emerald-700',
    red: 'bg-red-100 text-red-700',
    amber: 'bg-amber-100 text-amber-700',
  };

  const valueColor: Record<string, string> = {
    navy: 'text-[#0f223d]',
    green: 'text-emerald-700',
    red: 'text-red-700',
    amber: 'text-amber-700',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">Executive Dashboard</h1>
          <p className="text-sm text-slate-500">
            Real-time fleet operations, expenses, revenue, and profit overview
          </p>
        </div>
        <button
          onClick={loadSummary}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] text-white hover:bg-[#173259] self-start sm:self-auto"
        >
          Refresh Metrics
        </button>
      </div>

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 truncate">{c.label}</div>
              <div className={`text-lg font-bold mt-1 truncate ${valueColor[c.tone]}`}>{c.value}</div>
            </div>
            <div className={`p-2.5 rounded-lg shrink-0 ${toneClasses[c.tone]}`}>
              <c.icon className="w-5 h-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Maintenance Alerts Banner */}
      {data.maintenanceAlerts?.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center gap-2 font-semibold text-amber-900 text-sm mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Upcoming Maintenance Alerts ({data.maintenanceAlerts.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {data.maintenanceAlerts.map((a: any) => (
              <div key={a.id} className="bg-white border border-amber-200 rounded-lg px-3 py-2 text-xs">
                <div className="font-semibold text-slate-900">
                  {a.registrationNumber} — {a.maintenanceType}
                </div>
                <div className="text-slate-600 mt-0.5">
                  {a.reason} | Due Date: {a.nextServiceDate || '-'} | Due KM: {a.nextServiceKm ?? '-'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0f223d] mb-1">
            Income vs Expenses Report (Last 6 Months)
          </h3>
          <p className="text-xs text-slate-500 mb-4">Monthly transport revenue against operating expenses</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: any) => formatPKR(val)} />
                <Legend />
                <Bar dataKey="income" name="Revenue (Income)" fill="#15803d" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Operating Expenses" fill="#b91c1c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0f223d] mb-1">Monthly Expense Trend</h3>
          <p className="text-xs text-slate-500 mb-4">Fuel, Maintenance, Labour & Driver cost breakdown</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: any) => formatPKR(val)} />
                <Legend />
                <Area type="monotone" dataKey="fuel" name="Fuel" stackId="1" stroke="#b91c1c" fill="#fca5a5" />
                <Area type="monotone" dataKey="maintenance" name="Maintenance" stackId="1" stroke="#d97706" fill="#fde68a" />
                <Area type="monotone" dataKey="labour" name="Labour" stackId="1" stroke="#0f223d" fill="#93c5fd" />
                <Area type="monotone" dataKey="driver" name="Driver" stackId="1" stroke="#475569" fill="#cbd5e1" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0f223d] mb-1">Vehicle Performance Chart</h3>
          <p className="text-xs text-slate-500 mb-4">Revenue vs Expenses per fleet vehicle</p>
          <div className="h-72">
            {data.vehiclePerformance?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.vehiclePerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="registrationNumber" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: any) => formatPKR(val)} />
                  <Legend />
                  <Bar dataKey="revenue" name="Trip Revenue" fill="#15803d" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expenses" name="Vehicle Expenses" fill="#b91c1c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                Add vehicles and trips to visualize fleet performance.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-base font-semibold text-[#0f223d] mb-1">Yearly Expense Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Cost share by department</p>
          <div className="h-72">
            {data.expenseComposition?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.expenseComposition}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    outerRadius={80}
                    label
                  >
                    {data.expenseComposition.map((_: any, i: number) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any) => formatPKR(val)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No expenses recorded for current year yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Trips Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#0f223d]">Recent Transport Trips</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="px-4 py-2.5">Trip ID</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Vehicle</th>
                <th className="px-4 py-2.5">Route</th>
                <th className="px-4 py-2.5 text-right">Revenue</th>
                <th className="px-4 py-2.5 text-right">Remaining</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.recentTrips?.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No trips recorded yet.
                  </td>
                </tr>
              ) : (
                data.recentTrips.map((t: any) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2.5 font-medium text-[#0f223d]">{t.tripCode}</td>
                    <td className="px-4 py-2.5">{t.tripDate}</td>
                    <td className="px-4 py-2.5">{t.customerName}</td>
                    <td className="px-4 py-2.5">{t.vehicle?.registrationNumber || '-'}</td>
                    <td className="px-4 py-2.5">
                      {t.startingLocation} → {t.destination}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                      {formatPKR(t.totalRevenue)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-amber-700">
                      {formatPKR(t.remainingPayment)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
