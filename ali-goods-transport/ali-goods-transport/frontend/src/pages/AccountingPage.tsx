import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, History } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { formatPKR, todayISO } from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

export default function AccountingPage() {
  const { canWrite } = useAuth();
  const [tab, setTab] = useState<'ledger' | 'audit'>('ledger');
  const [summary, setSummary] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    date: todayISO(),
    type: 'EXPENSE',
    category: 'OFFICE_RENT',
    amount: '',
    description: '',
  });
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const loadAll = async () => {
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const q = params.toString() ? `?${params.toString()}` : '';

      const [sRes, tRes, aRes] = await Promise.all([
        api.get(`/accounting/summary${q}`),
        api.get(`/accounting/transactions${q}`),
        api.get('/accounting/audit-logs'),
      ]);
      setSummary(sRes.data);
      setTransactions(tRes.data);
      setAuditLogs(aRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load accounting');
    }
  };

  useEffect(() => {
    loadAll();
  }, [startDate, endDate]);

  const saveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/accounting/transactions/${editing.id}`, form);
        toast.success('Transaction updated with audit trail');
      } else {
        await api.post('/accounting/transactions', form);
        toast.success('Manual transaction recorded');
      }
      setModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save transaction');
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/accounting/transactions/${deleteId}`);
      toast.success('Transaction deleted with audit trail');
      setDeleteId(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">Central Accounting System</h1>
          <p className="text-sm text-slate-500">
            Unified profit & loss ledger — zero double-counting on advances or fixed monthly costs
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          />
          <span className="text-xs text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          />
          {canWrite && (
            <button
              onClick={() => {
                setEditing(null);
                setForm({ date: todayISO(), type: 'EXPENSE', category: 'OFFICE_EXPENSE', amount: '', description: '' });
                setModalOpen(true);
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] text-white hover:bg-[#173259] flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Manual Entry
            </button>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Total Income</div>
            <div className="text-lg font-bold text-emerald-700 mt-1">{formatPKR(summary.totalIncome)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Labour Expenses</div>
            <div className="text-lg font-bold text-red-700 mt-1">{formatPKR(summary.totalLabourExpenses)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Vehicle Expenses</div>
            <div className="text-lg font-bold text-red-700 mt-1">{formatPKR(summary.totalVehicleExpenses)}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Driver Expenses</div>
            <div className="text-lg font-bold text-red-700 mt-1">{formatPKR(summary.totalDriverExpenses)}</div>
          </div>
          <div className="bg-[#0f223d] text-white rounded-xl p-4">
            <div className="text-xs text-slate-300">Net Profit</div>
            <div className={`text-lg font-bold mt-1 ${summary.netProfit >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
              {formatPKR(summary.netProfit)}
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setTab('ledger')}
          className={`px-4 py-2 text-sm font-medium rounded-lg ${
            tab === 'ledger' ? 'bg-[#0f223d] text-white' : 'bg-white text-slate-600'
          }`}
        >
          Transaction History
        </button>
        <button
          onClick={() => setTab('audit')}
          className={`px-4 py-2 text-sm font-medium rounded-lg flex items-center gap-1.5 ${
            tab === 'audit' ? 'bg-[#0f223d] text-white' : 'bg-white text-slate-600'
          }`}
        >
          <History className="w-4 h-4" /> Audit History
        </button>
      </div>

      {tab === 'ledger' && (
        <DataTable
          data={transactions}
          searchPlaceholder="Search transactions by category, module, or description..."
          columns={[
            { key: 'date', header: 'Date' },
            {
              key: 'type',
              header: 'Type',
              render: (r) => (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    r.type === 'INCOME' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                  }`}
                >
                  {r.type}
                </span>
              ),
            },
            { key: 'sourceModule', header: 'Source Module' },
            { key: 'category', header: 'Category' },
            { key: 'description', header: 'Description' },
            {
              key: 'amount',
              header: 'Amount',
              align: 'right',
              render: (r) => (
                <span className={`font-bold ${r.type === 'INCOME' ? 'text-emerald-700' : 'text-red-700'}`}>
                  {formatPKR(r.amount)}
                </span>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (r) =>
                canWrite && (
                  <div className="flex justify-end gap-1.5">
                    <button
                      onClick={() => {
                        setEditing(r);
                        setForm({
                          date: r.date,
                          type: r.type,
                          category: r.category,
                          amount: String(r.amount),
                          description: r.description || '',
                        });
                        setModalOpen(true);
                      }}
                      className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteId(r.id)}
                      className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ),
            },
          ]}
        />
      )}

      {tab === 'audit' && (
        <DataTable
          data={auditLogs}
          searchPlaceholder="Search audit logs by user, action, or entity..."
          columns={[
            {
              key: 'createdAt',
              header: 'Timestamp',
              render: (r) => new Date(r.createdAt).toLocaleString('en-PK'),
            },
            { key: 'username', header: 'User' },
            {
              key: 'action',
              header: 'Action',
              render: (r) => (
                <span className="px-2 py-0.5 rounded bg-slate-100 text-xs font-semibold text-[#0f223d]">
                  {r.action}
                </span>
              ),
            },
            { key: 'entityType', header: 'Entity' },
            { key: 'description', header: 'Details' },
          ]}
        />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Ledger Transaction' : 'Add Manual Ledger Transaction'}
      >
        <form onSubmit={saveTx} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Type *</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="EXPENSE">EXPENSE</option>
                <option value="INCOME">INCOME</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
              <input
                type="text"
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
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
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              Save Transaction
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        message="Soft-delete this transaction? The action will be recorded in Audit History."
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
