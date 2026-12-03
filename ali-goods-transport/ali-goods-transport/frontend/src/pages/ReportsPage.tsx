import React, { useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile } from '../lib/api';
import DataTable from '../components/ui/DataTable';

const REPORT_TYPES = [
  { id: 'profit-loss', label: 'Profit & Loss Report' },
  { id: 'daily-expense', label: 'Daily Expense Report' },
  { id: 'weekly-expense', label: 'Weekly Expense Report' },
  { id: 'monthly-expense', label: 'Monthly Expense Report' },
  { id: 'yearly-expense', label: 'Yearly Expense Report' },
  { id: 'labour-salary', label: 'Labour Salary Report' },
  { id: 'labour-expense', label: 'Labour Expense Report' },
  { id: 'vehicle-expense', label: 'Vehicle-wise Expense Report' },
  { id: 'vehicle-km', label: 'Vehicle Kilometer Report' },
  { id: 'maintenance', label: 'Maintenance Report' },
  { id: 'driver-salary', label: 'Driver Salary Report' },
  { id: 'income', label: 'Income Report' },
  { id: 'outstanding-payment', label: 'Outstanding Payment Report' },
];

export default function ReportsPage() {
  const [reportType, setReportType] = useState('profit-loss');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [labourId, setLabourId] = useState('');
  const [category, setCategory] = useState('');

  const [vehicles, setVehicles] = useState<any[]>([]);
  const [labours, setLabours] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);

  useEffect(() => {
    Promise.all([api.get('/vehicles'), api.get('/labour')]).then(([vRes, lRes]) => {
      setVehicles(vRes.data);
      setLabours(lRes.data);
    });
  }, []);

  const buildQueryString = () => {
    const p = new URLSearchParams();
    if (startDate) p.set('startDate', startDate);
    if (endDate) p.set('endDate', endDate);
    if (vehicleId) p.set('vehicleId', vehicleId);
    if (labourId) p.set('labourId', labourId);
    if (category) p.set('category', category);
    return p.toString() ? `?${p.toString()}` : '';
  };

  const fetchReport = async () => {
    try {
      const res = await api.get(`/reports/${reportType}${buildQueryString()}`);
      setReport(res.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to generate report');
    }
  };

  useEffect(() => {
    fetchReport();
  }, [reportType, startDate, endDate, vehicleId, labourId, category]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">Reports & Analytics</h1>
          <p className="text-sm text-slate-500">
            Filterable financial, fleet, labour, and outstanding payment reports with PDF & Excel export
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() =>
              downloadFile(
                `/reports/${reportType}/export/pdf${buildQueryString()}`,
                `AGT-${reportType}.pdf`
              )
            }
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] text-white hover:bg-[#173259] flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4" /> Export PDF
          </button>
          <button
            onClick={() =>
              downloadFile(
                `/reports/${reportType}/export/excel${buildQueryString()}`,
                `AGT-${reportType}.xlsx`
              )
            }
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Vehicle</label>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
          >
            <option value="">All Vehicles</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.registrationNumber}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Labour / Category</label>
          <div className="flex gap-2">
            <select
              value={labourId}
              onChange={(e) => setLabourId(e.target.value)}
              className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-lg"
            >
              <option value="">All Labour</option>
              {labours.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.fullName}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Summary Pairs */}
      {report?.summaryPairs?.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {report.summaryPairs.map((sp: any) => (
            <div key={sp.label} className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">{sp.label}</div>
              <div className="text-lg font-bold text-[#0f223d] mt-1">{sp.value}</div>
            </div>
          ))}
        </div>
      )}

      {report && (
        <DataTable
          data={report.rows || []}
          columns={(report.columns || []).map((c: any) => ({
            key: c.key,
            header: c.label,
            align: c.align,
          }))}
        />
      )}
    </div>
  );
}
