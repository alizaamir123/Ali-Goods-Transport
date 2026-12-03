import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, DollarSign, CheckSquare, FileDown } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile } from '../lib/api';
import { formatPKR, todayISO, currentMonthISO, DRIVER_EXPENSE_CATEGORIES, labelForCategory } from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

export default function DriversPage() {
  const { canWrite } = useAuth();
  const [tab, setTab] = useState<'drivers' | 'expenses' | 'salaries'>('drivers');
  const [drivers, setDrivers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [salaries, setSalaries] = useState<any[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    fullName: '',
    phoneNumber: '',
    cnic: '',
    licenseNumber: '',
    address: '',
    monthlySalary: '',
    joiningDate: todayISO(),
    advanceBalance: '0',
    status: 'ACTIVE',
  });

  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expForm, setExpForm] = useState({
    driverId: '',
    vehicleId: '',
    date: todayISO(),
    category: 'ALLOWANCE',
    amount: '',
    description: '',
  });

  const [salModalOpen, setSalModalOpen] = useState(false);
  const [salForm, setSalForm] = useState({
    driverId: '',
    month: currentMonthISO(),
    advanceDeducted: '0',
    otherDeductions: '0',
    bonus: '0',
    paidAmount: '0',
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'driver' | 'expense'; id: number } | null>(null);

  const loadAll = async () => {
    try {
      const [dRes, vRes, eRes, sRes] = await Promise.all([
        api.get('/drivers'),
        api.get('/vehicles'),
        api.get('/drivers/expenses/list'),
        api.get('/drivers/salaries/list'),
      ]);
      setDrivers(dRes.data);
      setVehicles(vRes.data);
      setExpenses(eRes.data);
      setSalaries(sRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load drivers');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/drivers/${editing.id}`, form);
        toast.success('Driver updated');
      } else {
        await api.post('/drivers', form);
        toast.success('Driver added');
      }
      setModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save driver');
    }
  };

  const saveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/drivers/expenses', expForm);
      toast.success('Driver expense recorded');
      setExpModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to record expense');
    }
  };

  const processSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/drivers/salaries/process', salForm);
      toast.success('Driver salary processed');
      setSalModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to process salary');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === 'driver') {
        await api.delete(`/drivers/${deleteTarget.id}`);
      } else {
        await api.delete(`/drivers/expenses/${deleteTarget.id}`);
      }
      toast.success('Deleted successfully');
      setDeleteTarget(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">Driver Management</h1>
          <p className="text-sm text-slate-500">
            Drivers directory, assigned vehicles, advances, expenses, and salary reports
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setExpForm({
                  driverId: drivers[0]?.id ? String(drivers[0].id) : '',
                  vehicleId: '',
                  date: todayISO(),
                  category: 'ALLOWANCE',
                  amount: '',
                  description: '',
                });
                setExpModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 flex items-center gap-1.5"
            >
              <DollarSign className="w-4 h-4 text-red-600" /> Record Expense / Advance
            </button>
            <button
              onClick={() => {
                setSalForm({
                  driverId: drivers[0]?.id ? String(drivers[0].id) : '',
                  month: currentMonthISO(),
                  advanceDeducted: '0',
                  otherDeductions: '0',
                  bonus: '0',
                  paidAmount: '0',
                  notes: '',
                });
                setSalModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5"
            >
              <CheckSquare className="w-4 h-4" /> Process Salary
            </button>
            <button
              onClick={() => {
                setEditing(null);
                setForm({
                  fullName: '',
                  phoneNumber: '',
                  cnic: '',
                  licenseNumber: '',
                  address: '',
                  monthlySalary: '',
                  joiningDate: todayISO(),
                  advanceBalance: '0',
                  status: 'ACTIVE',
                });
                setModalOpen(true);
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] hover:bg-[#173259] text-white flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Driver
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex gap-2">
          {[
            { id: 'drivers', label: 'Drivers List' },
            { id: 'expenses', label: 'Driver Expenses & Advances' },
            { id: 'salaries', label: 'Driver Salary Reports' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 text-sm font-medium rounded-lg ${
                tab === t.id ? 'bg-[#0f223d] text-white' : 'bg-white text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => downloadFile('/reports/driver-salary/export/pdf', 'AGT-driver-salary-report.pdf')}
          className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-white hover:bg-slate-900 flex items-center gap-1.5"
        >
          <FileDown className="w-4 h-4" /> Export Salary Report PDF
        </button>
      </div>

      {tab === 'drivers' && (
        <DataTable
          data={drivers}
          searchPlaceholder="Search driver by name, CNIC, or phone..."
          columns={[
            { key: 'driverCode', header: 'Code' },
            { key: 'fullName', header: 'Driver Name', render: (r) => <span className="font-semibold">{r.fullName}</span> },
            {
              key: 'phoneNumber',
              header: 'Phone / CNIC',
              render: (r) => (
                <div className="text-xs">
                  <div>{r.phoneNumber}</div>
                  <div className="text-slate-500">{r.cnic}</div>
                </div>
              ),
            },
            {
              key: 'assignedVehicle',
              header: 'Assigned Vehicle',
              render: (r) => r.assignedVehicle?.registrationNumber || '-',
            },
            { key: 'monthlySalary', header: 'Monthly Salary', align: 'right', render: (r) => formatPKR(r.monthlySalary) },
            {
              key: 'advanceBalance',
              header: 'Advance Bal.',
              align: 'right',
              render: (r) => <span className="text-red-700 font-medium">{formatPKR(r.advanceBalance)}</span>,
            },
            { key: 'totalExpenses', header: 'Expenses', align: 'right', render: (r) => formatPKR(r.totalExpenses) },
            {
              key: 'latestSalaryStatus',
              header: 'Salary Status',
              render: (r) => (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                  {r.latestSalaryStatus}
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
                          fullName: r.fullName,
                          phoneNumber: r.phoneNumber,
                          cnic: r.cnic,
                          licenseNumber: r.licenseNumber || '',
                          address: r.address,
                          monthlySalary: String(r.monthlySalary),
                          joiningDate: r.joiningDate,
                          advanceBalance: String(r.advanceBalance),
                          status: r.status,
                        });
                        setModalOpen(true);
                      }}
                      className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget({ type: 'driver', id: r.id })}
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

      {tab === 'expenses' && (
        <DataTable
          data={expenses}
          columns={[
            { key: 'date', header: 'Date' },
            { key: 'driver', header: 'Driver', render: (r) => r.driver?.fullName || '-' },
            { key: 'vehicle', header: 'Vehicle', render: (r) => r.vehicle?.registrationNumber || '-' },
            { key: 'category', header: 'Category', render: (r) => labelForCategory(r.category) },
            { key: 'description', header: 'Description' },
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
                    onClick={() => setDeleteTarget({ type: 'expense', id: r.id })}
                    className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ),
            },
          ]}
        />
      )}

      {tab === 'salaries' && (
        <DataTable
          data={salaries}
          columns={[
            { key: 'month', header: 'Month' },
            { key: 'driver', header: 'Driver Name', render: (r) => r.driver?.fullName || '-' },
            { key: 'basicSalary', header: 'Basic Salary', align: 'right', render: (r) => formatPKR(r.basicSalary) },
            { key: 'advanceDeducted', header: 'Advance Ded.', align: 'right', render: (r) => formatPKR(r.advanceDeducted) },
            { key: 'bonus', header: 'Bonus', align: 'right', render: (r) => formatPKR(r.bonus) },
            { key: 'netPayable', header: 'Net Payable', align: 'right', render: (r) => <b>{formatPKR(r.netPayable)}</b> },
            { key: 'paidAmount', header: 'Paid', align: 'right', render: (r) => formatPKR(r.paidAmount) },
            { key: 'status', header: 'Status' },
          ]}
        />
      )}

      {/* Driver Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Driver' : 'Add Driver'}>
        <form onSubmit={saveDriver} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { key: 'fullName', label: 'Driver Name *', required: true },
            { key: 'phoneNumber', label: 'Phone Number *', required: true },
            { key: 'cnic', label: 'CNIC *', required: true },
            { key: 'licenseNumber', label: 'License Number' },
            { key: 'joiningDate', label: 'Joining Date *', type: 'date', required: true },
            { key: 'monthlySalary', label: 'Monthly Salary (PKR)', type: 'number' },
            { key: 'advanceBalance', label: 'Advance Balance', type: 'number' },
          ].map((f) => (
            <div key={f.key}>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{f.label}</label>
              <input
                type={f.type || 'text'}
                required={f.required}
                value={(form as any)[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          ))}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              Save Driver
            </button>
          </div>
        </form>
      </Modal>

      {/* Driver Expense Modal */}
      <Modal open={expModalOpen} onClose={() => setExpModalOpen(false)} title="Record Driver Expense / Advance">
        <form onSubmit={saveExpense} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Driver *</label>
              <select
                required
                value={expForm.driverId}
                onChange={(e) => setExpForm({ ...expForm, driverId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">Select Driver</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle (Optional)</label>
              <select
                value={expForm.vehicleId}
                onChange={(e) => setExpForm({ ...expForm, vehicleId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">None</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                required
                value={expForm.date}
                onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
              <select
                value={expForm.category}
                onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {DRIVER_EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (PKR) *</label>
            <input
              type="number"
              min="1"
              required
              value={expForm.amount}
              onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Description</label>
            <input
              type="text"
              value={expForm.description}
              onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExpModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              Save
            </button>
          </div>
        </form>
      </Modal>

      {/* Driver Salary Modal */}
      <Modal open={salModalOpen} onClose={() => setSalModalOpen(false)} title="Process Driver Monthly Salary">
        <form onSubmit={processSalary} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Driver *</label>
              <select
                required
                value={salForm.driverId}
                onChange={(e) => setSalForm({ ...salForm, driverId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">Select Driver</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} (Sal: {formatPKR(d.monthlySalary)}, Adv: {formatPKR(d.advanceBalance)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Month *</label>
              <input
                type="month"
                required
                value={salForm.month}
                onChange={(e) => setSalForm({ ...salForm, month: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Advance Deducted</label>
              <input
                type="number"
                min="0"
                value={salForm.advanceDeducted}
                onChange={(e) => setSalForm({ ...salForm, advanceDeducted: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Other Deductions</label>
              <input
                type="number"
                min="0"
                value={salForm.otherDeductions}
                onChange={(e) => setSalForm({ ...salForm, otherDeductions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Bonus</label>
              <input
                type="number"
                min="0"
                value={salForm.bonus}
                onChange={(e) => setSalForm({ ...salForm, bonus: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Paid Amount</label>
              <input
                type="number"
                min="0"
                value={salForm.paidAmount}
                onChange={(e) => setSalForm({ ...salForm, paidAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSalModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-700 text-white">
              Save Salary
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        message="Delete this driver record?"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
