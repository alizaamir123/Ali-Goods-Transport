import React, { useEffect, useState } from 'react';
import { FileText, Download, Printer, Eye, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile } from '../lib/api';
import { formatPKR, currentMonthISO } from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import { useAuth } from '../context/AuthContext';

export default function InvoicesPage() {
  const { canWrite, company } = useAuth();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [labours, setLabours] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);

  const [month, setMonth] = useState(currentMonthISO());
  const [selectedLabour, setSelectedLabour] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState<any>(null);

  const loadAll = async () => {
    try {
      const [iRes, lRes, vRes] = await Promise.all([
        api.get('/invoices'),
        api.get('/labour'),
        api.get('/vehicles'),
      ]);
      setInvoices(iRes.data);
      setLabours(lRes.data);
      setVehicles(vRes.data);
      if (lRes.data.length > 0 && !selectedLabour) setSelectedLabour(String(lRes.data[0].id));
      if (vRes.data.length > 0 && !selectedVehicle) setSelectedVehicle(String(vRes.data[0].id));
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load invoices');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const generateInvoice = async (mode: 'LABOUR' | 'VEHICLE' | 'COMPANY_MONTHLY' | 'MONTHLY_REPORT') => {
    try {
      let res;
      if (mode === 'LABOUR') {
        if (!selectedLabour) return toast.error('Select a labour member');
        res = await api.post('/invoices/generate/labour', { labourId: selectedLabour, month });
      } else if (mode === 'VEHICLE') {
        if (!selectedVehicle) return toast.error('Select a vehicle');
        res = await api.post('/invoices/generate/vehicle', { vehicleId: selectedVehicle, month });
      } else {
        res = await api.post('/invoices/generate/company', { month, invoiceType: mode });
      }
      toast.success(`Invoice ${res.data.invoiceNumber} generated`);
      setPreviewInvoice(res.data);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to generate invoice');
    }
  };

  const deleteInvoice = async (id: number) => {
    try {
      await api.delete(`/invoices/${id}`);
      toast.success('Invoice deleted');
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0f223d]">Invoice & Statement Generation</h1>
        <p className="text-sm text-slate-500">
          Generate separate Labour Invoices, Vehicle Invoices, Monthly Company Expense Invoices & Transport Reports
        </p>
      </div>

      {/* Generator Cards */}
      {canWrite && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="font-bold text-sm text-[#0f223d]">A. Labour Invoice</div>
            <select
              value={selectedLabour}
              onChange={(e) => setSelectedLabour(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            >
              <option value="">Select Labour</option>
              {labours.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.labourCode} - {l.fullName}
                </option>
              ))}
            </select>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              onClick={() => generateInvoice('LABOUR')}
              className="w-full py-2 rounded-lg bg-[#0f223d] text-white text-xs font-semibold hover:bg-[#173259]"
            >
              Generate Labour Invoice
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="font-bold text-sm text-[#0f223d]">B. Vehicle Expense Invoice</div>
            <select
              value={selectedVehicle}
              onChange={(e) => setSelectedVehicle(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            >
              <option value="">Select Vehicle</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.registrationNumber} - {v.vehicleName}
                </option>
              ))}
            </select>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
            <button
              onClick={() => generateInvoice('VEHICLE')}
              className="w-full py-2 rounded-lg bg-[#0f223d] text-white text-xs font-semibold hover:bg-[#173259]"
            >
              Generate Vehicle Invoice
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between">
            <div>
              <div className="font-bold text-sm text-[#0f223d]">C. Monthly Company Expenses</div>
              <p className="text-xs text-slate-500 mt-1">
                Combines all company operating expenses for the selected month.
              </p>
            </div>
            <div className="space-y-2">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                onClick={() => generateInvoice('COMPANY_MONTHLY')}
                className="w-full py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800"
              >
                Generate Expense Invoice
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between">
            <div>
              <div className="font-bold text-sm text-[#0f223d]">D. Monthly Transport Report</div>
              <p className="text-xs text-slate-500 mt-1">
                Complete statement of Revenue, Expenses, and Net Profit.
              </p>
            </div>
            <div className="space-y-2">
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                onClick={() => generateInvoice('MONTHLY_REPORT')}
                className="w-full py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
              >
                Generate Transport Report
              </button>
            </div>
          </div>
        </div>
      )}

      <DataTable
        data={invoices}
        searchPlaceholder="Search invoices by number, entity, or billing period..."
        columns={[
          { key: 'invoiceNumber', header: 'Invoice #', render: (r) => <b className="text-[#0f223d]">{r.invoiceNumber}</b> },
          { key: 'invoiceType', header: 'Type' },
          { key: 'billingPeriod', header: 'Period' },
          { key: 'issueDate', header: 'Issue Date' },
          { key: 'entityName', header: 'Entity' },
          { key: 'grandTotal', header: 'Grand Total', align: 'right', render: (r) => <b>{formatPKR(r.grandTotal)}</b> },
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            render: (r) => (
              <div className="flex justify-end gap-1.5">
                <button
                  onClick={() => setPreviewInvoice(r)}
                  className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                  title="Preview & Print"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  onClick={() => downloadFile(`/invoices/${r.id}/pdf`, `${r.invoiceNumber}.pdf`)}
                  className="p-1.5 rounded bg-[#0f223d] hover:bg-[#173259] text-white"
                  title="Download PDF"
                >
                  <Download className="w-4 h-4" />
                </button>
                {canWrite && (
                  <button
                    onClick={() => deleteInvoice(r.id)}
                    className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <Modal
        open={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
        title={`Invoice Preview — ${previewInvoice?.invoiceNumber || ''}`}
        maxWidth="max-w-3xl"
      >
        {previewInvoice && (
          <div className="space-y-5">
            <div className="flex justify-end gap-2 no-print">
              <button
                onClick={() => window.print()}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 flex items-center gap-1.5 hover:bg-slate-50"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
              <button
                onClick={() =>
                  downloadFile(`/invoices/${previewInvoice.id}/pdf`, `${previewInvoice.invoiceNumber}.pdf`)
                }
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0f223d] text-white flex items-center gap-1.5 hover:bg-[#173259]"
              >
                <Download className="w-4 h-4" /> Download PDF
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-[#0f223d] text-white p-6 flex justify-between items-start">
                <div>
                  <h2 className="text-xl font-bold">{company?.companyName || 'ALI GOODS TRANSPORT'}</h2>
                  <p className="text-xs text-slate-300 mt-1">{company?.address}</p>
                  <p className="text-xs text-slate-300">Phone: {company?.phone}</p>
                </div>
                <div className="text-right text-xs space-y-1">
                  <div className="text-sm font-bold">{previewInvoice.invoiceType.replace('_', ' ')}</div>
                  <div>Invoice #: {previewInvoice.invoiceNumber}</div>
                  <div>Date: {previewInvoice.issueDate}</div>
                  <div>Period: {previewInvoice.billingPeriod}</div>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="text-sm">
                  <span className="text-slate-500">Billed / Prepared For:</span>{' '}
                  <b className="text-[#0f223d]">{previewInvoice.entityName}</b>
                </div>

                <table className="w-full text-sm border border-slate-200">
                  <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2 text-left">Description</th>
                      <th className="px-3 py-2 text-left">Category</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(previewInvoice.items || []).map((it: any, i: number) => (
                      <tr key={i}>
                        <td className="px-3 py-2">{it.description}</td>
                        <td className="px-3 py-2 text-xs text-slate-500">{it.category}</td>
                        <td className="px-3 py-2 text-right">{it.quantity}</td>
                        <td className="px-3 py-2 text-right font-medium">{formatPKR(it.totalAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex justify-end">
                  <div className="w-64 space-y-1.5 text-sm bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Subtotal:</span>
                      <span>{formatPKR(previewInvoice.subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-red-700">
                      <span>Deductions:</span>
                      <span>- {formatPKR(previewInvoice.deductions)}</span>
                    </div>
                    <div className="border-t border-slate-300 pt-1.5 flex justify-between font-bold text-[#0f223d] text-base">
                      <span>Grand Total:</span>
                      <span>{formatPKR(previewInvoice.grandTotal)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-10 flex justify-between text-xs text-slate-500">
                  <div className="border-t border-slate-400 pt-1 w-44">Accounts Department</div>
                  <div className="border-t border-slate-400 pt-1 w-44 text-center font-semibold text-[#0f223d]">
                    Authorized Signature
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
