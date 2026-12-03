import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Paperclip } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import {
  formatPKR,
  todayISO,
  currentMonthISO,
  VEHICLE_DAILY_CATEGORIES,
  VEHICLE_MONTHLY_CATEGORIES,
  labelForCategory,
} from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

export default function ExpensesPage({ scope }: { scope: 'DAILY' | 'MONTHLY' }) {
  const { canWrite } = useAuth();
  const isMonthly = scope === 'MONTHLY';
  const categories = isMonthly ? VEHICLE_MONTHLY_CATEGORIES : VEHICLE_DAILY_CATEGORIES;

  const [expenses, setExpenses] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [filterVehicle, setFilterVehicle] = useState('');
  const [filterMonth, setFilterMonth] = useState(isMonthly ? currentMonthISO() : '');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    vehicleId: '',
    date: todayISO(),
    category: categories[0].value,
    amount: '',
    description: '',
    billingMonth: currentMonthISO(),
    isRecurringAllocated: isMonthly,
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const loadAll = async () => {
    try {
      const params = new URLSearchParams({ expenseScope: scope });
      if (filterVehicle) params.set('vehicleId', filterVehicle);
      if (isMonthly && filterMonth) params.set('billingMonth', filterMonth);

      const [eRes, vRes] = await Promise.all([
        api.get(`/vehicles/expenses/list?${params.toString()}`),
        api.get('/vehicles'),
      ]);
      setExpenses(eRes.data);
      setVehicles(vRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load expenses');
    }
  };

  useEffect(() => {
    loadAll();
  }, [scope, filterVehicle, filterMonth]);

  const saveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('vehicleId', form.vehicleId);
      fd.append('date', form.date);
      fd.append('expenseScope', scope);
      fd.append('category', form.category);
      fd.append('amount', form.amount);
      fd.append('description', form.description);
      if (isMonthly) {
        fd.append('billingMonth', form.billingMonth);
        fd.append('isRecurringAllocated', String(form.isRecurringAllocated));
      }
      if (receiptFile) fd.append('receipt', receiptFile);

      await api.post('/vehicles/expenses', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(`${isMonthly ? 'Monthly' : 'Daily'} vehicle expense recorded`);
      setModalOpen(false);
      setReceiptFile(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save expense');
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/vehicles/expenses/${deleteId}`);
      toast.success('Expense deleted');
      setDeleteId(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  // Vehicle-wise summary cards
  const vehicleTotals = vehicles.map((v) => {
    const sum = expenses
      .filter((e) => e.vehicleId === v.id)
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    return { id: v.id, reg: v.registrationNumber, name: v.vehicleName, total: sum };
  });

  const grandTotal = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">
            {isMonthly ? 'Vehicle Monthly Fixed Expenses' : 'Vehicle Daily Expenses'}
          </h1>
          <p className="text-sm text-slate-500">
            {isMonthly
              ? 'Separate monthly fixed costs (Insurance, Token Tax, Salaries, Rent) — duplicate prevention enabled'
              : 'Track daily fuel, oil, toll, parking, food, repairing & washing per vehicle with receipts'}
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => {
              setForm({
                vehicleId: vehicles[0]?.id ? String(vehicles[0].id) : '',
                date: todayISO(),
                category: categories[0].value,
                amount: '',
                description: '',
                billingMonth: currentMonthISO(),
                isRecurringAllocated: isMonthly,
              });
              setReceiptFile(null);
              setModalOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] hover:bg-[#173259] text-white flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add {isMonthly ? 'Monthly' : 'Daily'} Expense
          </button>
        )}
      </div>

      {/* Vehicle-wise summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0f223d] text-white rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-300">
            Total {isMonthly ? 'Monthly' : 'Daily'} Expenses
          </div>
          <div className="text-xl font-bold mt-1">{formatPKR(grandTotal)}</div>
        </div>
        {vehicleTotals.slice(0, 3).map((vt) => (
          <div key={vt.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="text-xs font-semibold text-slate-500">{vt.reg}</div>
            <div className="text-lg font-bold text-red-700 mt-1">{formatPKR(vt.total)}</div>
          </div>
        ))}
      </div>

      <DataTable
        data={expenses}
        searchPlaceholder="Search by vehicle, category, or description..."
        extraFilters={
          <>
            <select
              value={filterVehicle}
              onChange={(e) => setFilterVehicle(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Vehicles</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber}
                </option>
              ))}
            </select>
            {isMonthly && (
              <input
                type="month"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              />
            )}
          </>
        }
        columns={[
          { key: 'date', header: 'Date' },
          ...(isMonthly ? [{ key: 'billingMonth', header: 'Billing Month' }] : []),
          {
            key: 'vehicle',
            header: 'Vehicle',
            render: (r) => <span className="font-semibold text-[#0f223d]">{r.vehicle?.registrationNumber}</span>,
          },
          { key: 'category', header: 'Category', render: (r) => labelForCategory(r.category) },
          { key: 'description', header: 'Description' },
          {
            key: 'receiptPath',
            header: 'Receipt',
            render: (r) =>
              r.receiptPath ? (
                <a
                  href={r.receiptPath}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline"
                >
                  <Paperclip className="w-3.5 h-3.5" /> View
                </a>
              ) : (
                '-'
              ),
          },
          {
            key: 'amount',
            header: 'Amount',
            align: 'right',
            render: (r) => <span className="font-semibold text-red-700">{formatPKR(r.amount)}</span>,
          },
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            render: (r) =>
              canWrite && (
                <button
                  onClick={() => setDeleteId(r.id)}
                  className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ),
          },
        ]}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Record Vehicle ${isMonthly ? 'Monthly' : 'Daily'} Expense`}
      >
        <form onSubmit={saveExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle *</label>
              <select
                required
                value={form.vehicleId}
                onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">Select Vehicle</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} - {v.vehicleName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (PKR) *</label>
              <input
                type="number"
                min="1"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {isMonthly && (
            <div className="grid grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Billing Month *</label>
                <input
                  type="month"
                  required
                  value={form.billingMonth}
                  onChange={(e) => setForm({ ...form, billingMonth: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-5">
                <input
                  type="checkbox"
                  checked={form.isRecurringAllocated}
                  onChange={(e) => setForm({ ...form, isRecurringAllocated: e.target.checked })}
                />
                Allocate as recurring monthly expense
              </label>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Receipt / Bill Attachment (Optional)
            </label>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              Save Expense
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        message="Delete this expense and update the central ledger?"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
