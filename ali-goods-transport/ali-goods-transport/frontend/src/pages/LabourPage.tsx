import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, CheckSquare, DollarSign, FileText, Download } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile } from '../lib/api';
import {
  formatPKR,
  todayISO,
  currentMonthISO,
  LABOUR_EXPENSE_CATEGORIES,
  labelForCategory,
} from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

export default function LabourPage() {
  const { canWrite } = useAuth();
  const [tab, setTab] = useState<'directory' | 'attendance' | 'expenses' | 'salaries'>('directory');
  const [labours, setLabours] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [salaries, setSalaries] = useState<any[]>([]);
  const [attendanceDate, setAttendanceDate] = useState(todayISO());
  const [attendanceMap, setAttendanceMap] = useState<Record<number, string>>({});
  const [attMonth, setAttMonth] = useState(currentMonthISO());
  const [monthlyReport, setMonthlyReport] = useState<any[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    fullName: '',
    fatherName: '',
    mobileNumber: '',
    cnicNumber: '',
    address: '',
    designation: 'Loader',
    joiningDate: todayISO(),
    monthlySalary: '',
    dailySalary: '',
    dailyFoodAllowance: '',
    dailyOtherAllowance: '',
    advanceBalance: '0',
    status: 'ACTIVE',
  });

  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expForm, setExpForm] = useState({
    labourId: '',
    date: todayISO(),
    category: 'FOOD',
    amount: '',
    description: '',
  });

  const [salModalOpen, setSalModalOpen] = useState(false);
  const [salForm, setSalForm] = useState({
    labourId: '',
    month: currentMonthISO(),
    advanceDeducted: '0',
    otherDeductions: '0',
    bonus: '0',
    paidAmount: '0',
    notes: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'labour' | 'expense'; id: number } | null>(null);

  const loadAll = async () => {
    try {
      const [lRes, eRes, sRes] = await Promise.all([
        api.get('/labour'),
        api.get('/labour/expenses/list'),
        api.get('/labour/salaries/list'),
      ]);
      setLabours(lRes.data);
      setExpenses(eRes.data);
      setSalaries(sRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load labour data');
    }
  };

  const loadAttendanceForDate = async (date: string) => {
    try {
      const res = await api.get(`/labour/attendance/records?date=${date}`);
      const map: Record<number, string> = {};
      for (const r of res.data) map[r.labourId] = r.status;
      setAttendanceMap(map);
    } catch {
      // Ignore
    }
  };

  const loadMonthlyAttendance = async (month: string) => {
    try {
      const res = await api.get(`/labour/attendance/monthly-report?month=${month}`);
      setMonthlyReport(res.data.report || []);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (tab === 'attendance') {
      loadAttendanceForDate(attendanceDate);
      loadMonthlyAttendance(attMonth);
    }
  }, [tab, attendanceDate, attMonth]);

  const openAddLabour = () => {
    setEditing(null);
    setForm({
      fullName: '',
      fatherName: '',
      mobileNumber: '',
      cnicNumber: '',
      address: '',
      designation: 'Loader',
      joiningDate: todayISO(),
      monthlySalary: '',
      dailySalary: '',
      dailyFoodAllowance: '',
      dailyOtherAllowance: '',
      advanceBalance: '0',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEditLabour = (row: any) => {
    setEditing(row);
    setForm({
      fullName: row.fullName,
      fatherName: row.fatherName,
      mobileNumber: row.mobileNumber,
      cnicNumber: row.cnicNumber,
      address: row.address,
      designation: row.designation,
      joiningDate: row.joiningDate,
      monthlySalary: String(row.monthlySalary),
      dailySalary: String(row.dailySalary || ''),
      dailyFoodAllowance: String(row.dailyFoodAllowance || ''),
      dailyOtherAllowance: String(row.dailyOtherAllowance || ''),
      advanceBalance: String(row.advanceBalance || 0),
      status: row.status,
    });
    setModalOpen(true);
  };

  const saveLabour = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/labour/${editing.id}`, form);
        toast.success('Labour record updated');
      } else {
        await api.post('/labour', form);
        toast.success('Labour member added');
      }
      setModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save labour record');
    }
  };

  const saveAttendance = async () => {
    const entries = labours
      .filter((l) => l.status === 'ACTIVE')
      .map((l) => ({
        labourId: l.id,
        date: attendanceDate,
        status: attendanceMap[l.id] || 'PRESENT',
      }));
    if (entries.length === 0) return toast.error('No active labour members found');
    try {
      await api.post('/labour/attendance/mark', { entries });
      toast.success(`Saved attendance for ${attendanceDate}`);
      loadMonthlyAttendance(attMonth);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save attendance');
    }
  };

  const saveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/labour/expenses', expForm);
      toast.success('Labour expense recorded');
      setExpModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to record expense');
    }
  };

  const processSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/labour/salaries/calculate', salForm);
      toast.success('Labour salary calculated and recorded');
      setSalModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to process salary');
    }
  };

  const generateLabourInvoicePDF = async (labourId: number, month: string) => {
    try {
      const res = await api.post('/invoices/generate/labour', { labourId, month });
      toast.success(`Generated Invoice ${res.data.invoiceNumber}`);
      await downloadFile(`/invoices/${res.data.id}/pdf`, `${res.data.invoiceNumber}.pdf`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to generate invoice');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === 'labour') {
        await api.delete(`/labour/${deleteTarget.id}`);
        toast.success('Labour deleted');
      } else {
        await api.delete(`/labour/expenses/${deleteTarget.id}`);
        toast.success('Expense deleted');
      }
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
          <h1 className="text-2xl font-bold text-[#0f223d]">Labour Management</h1>
          <p className="text-sm text-slate-500">
            Manage labour profiles, daily attendance, expenses, automatic salaries, and PDF invoices
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setExpForm({
                  labourId: labours[0]?.id ? String(labours[0].id) : '',
                  date: todayISO(),
                  category: 'FOOD',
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
                  labourId: labours[0]?.id ? String(labours[0].id) : '',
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
              <CheckSquare className="w-4 h-4" /> Process Monthly Salary
            </button>
            <button
              onClick={openAddLabour}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] hover:bg-[#173259] text-white flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Labour
            </button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'directory', label: 'Labour Directory' },
          { id: 'attendance', label: 'Attendance & Monthly Report' },
          { id: 'expenses', label: 'Daily / Weekly / Monthly Expenses' },
          { id: 'salaries', label: 'Salaries & PDF Invoices' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition ${
              tab === t.id ? 'bg-[#0f223d] text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'directory' && (
        <DataTable
          data={labours}
          searchPlaceholder="Search by name, Labour ID, CNIC, or designation..."
          columns={[
            { key: 'labourCode', header: 'ID' },
            {
              key: 'fullName',
              header: 'Full Name / Father',
              render: (r) => (
                <div>
                  <div className="font-semibold text-slate-900">{r.fullName}</div>
                  <div className="text-xs text-slate-500">S/O {r.fatherName}</div>
                </div>
              ),
            },
            { key: 'designation', header: 'Designation' },
            {
              key: 'mobileNumber',
              header: 'Mobile / CNIC',
              render: (r) => (
                <div className="text-xs">
                  <div>{r.mobileNumber}</div>
                  <div className="text-slate-500">{r.cnicNumber}</div>
                </div>
              ),
            },
            {
              key: 'monthlySalary',
              header: 'Monthly Salary',
              align: 'right',
              render: (r) => formatPKR(r.monthlySalary),
            },
            {
              key: 'advanceBalance',
              header: 'Advance Bal.',
              align: 'right',
              render: (r) => <span className="text-red-700 font-medium">{formatPKR(r.advanceBalance)}</span>,
            },
            {
              key: 'monthlyExpenseTotal',
              header: 'Month Exp.',
              align: 'right',
              render: (r) => formatPKR(r.monthlyExpenseTotal),
            },
            {
              key: 'remainingSalary',
              header: 'Remaining Sal.',
              align: 'right',
              render: (r) => (
                <span className="text-emerald-700 font-semibold">{formatPKR(r.remainingSalary)}</span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    r.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {r.status}
                </span>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (r) => (
                <div className="flex justify-end gap-1.5">
                  <button
                    onClick={() => generateLabourInvoicePDF(r.id, currentMonthISO())}
                    title="Generate Monthly PDF Invoice"
                    className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-[#0f223d]"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                  {canWrite && (
                    <>
                      <button
                        onClick={() => openEditLabour(r)}
                        className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget({ type: 'labour', id: r.id })}
                        className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'attendance' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[#0f223d]">Daily Attendance Sheet</h3>
                <p className="text-xs text-slate-500">Mark Present, Absent, or Leave per active labour member</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
                {canWrite && (
                  <button
                    onClick={saveAttendance}
                    className="px-4 py-1.5 text-sm font-semibold rounded-lg bg-[#0f223d] text-white hover:bg-[#173259]"
                  >
                    Save Attendance
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">ID</th>
                    <th className="px-4 py-2.5 text-left">Full Name</th>
                    <th className="px-4 py-2.5 text-left">Designation</th>
                    <th className="px-4 py-2.5 text-left">Status ({attendanceDate})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {labours
                    .filter((l) => l.status === 'ACTIVE')
                    .map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 font-medium">{l.labourCode}</td>
                        <td className="px-4 py-2.5 font-semibold">{l.fullName}</td>
                        <td className="px-4 py-2.5 text-slate-500">{l.designation}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex gap-2">
                            {['PRESENT', 'ABSENT', 'LEAVE'].map((st) => {
                              const current = attendanceMap[l.id] || 'PRESENT';
                              const active = current === st;
                              const colors: Record<string, string> = {
                                PRESENT: active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700',
                                ABSENT: active ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-700',
                                LEAVE: active ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-700',
                              };
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => setAttendanceMap((prev) => ({ ...prev, [l.id]: st }))}
                                  className={`px-3 py-1 rounded-md text-xs font-semibold transition ${colors[st]}`}
                                >
                                  {st}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[#0f223d]">Monthly Attendance & Auto-Salary Preview</h3>
                <p className="text-xs text-slate-500">Attendance totals and automatic salary calculation</p>
              </div>
              <input
                type="month"
                value={attMonth}
                onChange={(e) => setAttMonth(e.target.value)}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#0f223d] text-white text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Labour</th>
                    <th className="px-4 py-2.5 text-right">Present</th>
                    <th className="px-4 py-2.5 text-right">Absent</th>
                    <th className="px-4 py-2.5 text-right">Leave</th>
                    <th className="px-4 py-2.5 text-right">Basic Salary</th>
                    <th className="px-4 py-2.5 text-right">Auto Earned</th>
                    <th className="px-4 py-2.5 text-right">Month Expenses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyReport.map((r) => (
                    <tr key={r.labourId}>
                      <td className="px-4 py-2.5 font-semibold">{r.fullName}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">{r.presentDays}</td>
                      <td className="px-4 py-2.5 text-right text-red-700 font-semibold">{r.absentDays}</td>
                      <td className="px-4 py-2.5 text-right text-amber-700">{r.leaveDays}</td>
                      <td className="px-4 py-2.5 text-right">{formatPKR(r.monthlySalary)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#0f223d]">
                        {formatPKR(r.calculatedEarnedSalary)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-red-700">{formatPKR(r.dailyExpensesTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {labours.slice(0, 6).map((l) => (
              <div key={l.id} className="bg-white rounded-xl border border-slate-200 p-4 text-xs">
                <div className="font-bold text-sm text-[#0f223d]">{l.fullName}</div>
                <div className="grid grid-cols-3 gap-2 mt-2">
                  <div>
                    <div className="text-slate-500">Today</div>
                    <div className="font-semibold text-red-700">{formatPKR(l.dailyExpenseTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">7 Days</div>
                    <div className="font-semibold text-red-700">{formatPKR(l.weeklyExpenseTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Month</div>
                    <div className="font-semibold text-red-700">{formatPKR(l.monthlyExpenseTotal)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <DataTable
            data={expenses}
            searchPlaceholder="Search labour expenses..."
            columns={[
              { key: 'date', header: 'Date' },
              { key: 'labour', header: 'Labour', render: (r) => r.labour?.fullName || '-' },
              {
                key: 'category',
                header: 'Category',
                render: (r) => (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      r.category === 'ADVANCE' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {labelForCategory(r.category)}
                  </span>
                ),
              },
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
        </div>
      )}

      {tab === 'salaries' && (
        <DataTable
          data={salaries}
          searchPlaceholder="Search salary records..."
          columns={[
            { key: 'month', header: 'Month' },
            { key: 'labour', header: 'Labour Name', render: (r) => r.labour?.fullName || '-' },
            { key: 'presentDays', header: 'Present / Absent', render: (r) => `${r.presentDays}P / ${r.absentDays}A` },
            { key: 'earnedSalary', header: 'Earned Salary', align: 'right', render: (r) => formatPKR(r.earnedSalary) },
            { key: 'advanceDeducted', header: 'Advance Ded.', align: 'right', render: (r) => formatPKR(r.advanceDeducted) },
            { key: 'dailyExpensesTotal', header: 'Daily Exp.', align: 'right', render: (r) => formatPKR(r.dailyExpensesTotal) },
            {
              key: 'netPayable',
              header: 'Net Payable',
              align: 'right',
              render: (r) => <span className="font-bold text-[#0f223d]">{formatPKR(r.netPayable)}</span>,
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    r.status === 'PAID'
                      ? 'bg-emerald-100 text-emerald-700'
                      : r.status === 'PARTIAL'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {r.status}
                </span>
              ),
            },
            {
              key: 'pdf',
              header: 'Invoice PDF',
              align: 'right',
              render: (r) => (
                <button
                  onClick={() => generateLabourInvoicePDF(r.labourId, r.month)}
                  className="px-2.5 py-1 rounded bg-[#0f223d] text-white text-xs font-medium inline-flex items-center gap-1 hover:bg-[#173259]"
                >
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
              ),
            },
          ]}
        />
      )}

      {/* Add/Edit Labour Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Labour Member' : 'Add New Labour Member'}
      >
        <form onSubmit={saveLabour} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { key: 'fullName', label: 'Full Name *', required: true },
            { key: 'fatherName', label: 'Father Name *', required: true },
            { key: 'mobileNumber', label: 'Mobile Number *', required: true },
            { key: 'cnicNumber', label: 'CNIC Number *', required: true, placeholder: '42101-1234567-1' },
            { key: 'designation', label: 'Designation *', required: true },
            { key: 'joiningDate', label: 'Joining Date *', type: 'date', required: true },
            { key: 'monthlySalary', label: 'Monthly Salary (PKR)', type: 'number' },
            { key: 'dailySalary', label: 'Daily Salary (Optional)', type: 'number' },
            { key: 'dailyFoodAllowance', label: 'Daily Food Allowance', type: 'number' },
            { key: 'dailyOtherAllowance', label: 'Daily Other Allowance', type: 'number' },
            { key: 'advanceBalance', label: 'Advance Salary Balance', type: 'number' },
          ].map((f) => (
            <div key={f.key}>
              <label className="block text-xs font-semibold text-slate-600 mb-1">{f.label}</label>
              <input
                type={f.type || 'text'}
                required={f.required}
                placeholder={f.placeholder}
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
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              {editing ? 'Save Changes' : 'Create Labour'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Labour Expense Modal */}
      <Modal open={expModalOpen} onClose={() => setExpModalOpen(false)} title="Record Labour Expense / Advance">
        <form onSubmit={saveExpense} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Labour Member *</label>
            <select
              required
              value={expForm.labourId}
              onChange={(e) => setExpForm({ ...expForm, labourId: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="">Select Labour</option>
              {labours.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.labourCode} - {l.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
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
                {LABOUR_EXPENSE_CATEGORIES.map((c) => (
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
              Save Expense
            </button>
          </div>
        </form>
      </Modal>

      {/* Process Labour Salary Modal */}
      <Modal
        open={salModalOpen}
        onClose={() => setSalModalOpen(false)}
        title="Process Attendance-Based Labour Salary"
        subtitle="Automatically computes earned salary from attendance & deducts advance without double-counting"
      >
        <form onSubmit={processSalary} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Labour Member *</label>
              <select
                required
                value={salForm.labourId}
                onChange={(e) => setSalForm({ ...salForm, labourId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">Select Labour</option>
                {labours.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullName} (Adv: {formatPKR(l.advanceBalance)})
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Advance Deducted (PKR)</label>
              <input
                type="number"
                min="0"
                value={salForm.advanceDeducted}
                onChange={(e) => setSalForm({ ...salForm, advanceDeducted: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Other Deductions (PKR)</label>
              <input
                type="number"
                min="0"
                value={salForm.otherDeductions}
                onChange={(e) => setSalForm({ ...salForm, otherDeductions: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Bonus (PKR)</label>
              <input
                type="number"
                min="0"
                value={salForm.bonus}
                onChange={(e) => setSalForm({ ...salForm, bonus: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Paid Amount (PKR)</label>
              <input
                type="number"
                min="0"
                value={salForm.paidAmount}
                onChange={(e) => setSalForm({ ...salForm, paidAmount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
            <input
              type="text"
              value={salForm.notes}
              onChange={(e) => setSalForm({ ...salForm, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSalModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-700 text-white">
              Calculate & Save Salary
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        message="Are you sure you want to delete this record? This action is logged in the audit trail."
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
