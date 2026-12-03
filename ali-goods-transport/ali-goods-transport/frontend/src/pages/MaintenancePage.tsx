import React, { useEffect, useState } from 'react';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { formatKM, formatPKR, todayISO } from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

export default function MaintenancePage() {
  const { canWrite } = useAuth();
  const [records, setRecords] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const [form, setForm] = useState({
    vehicleId: '',
    maintenanceDate: todayISO(),
    maintenanceType: 'Engine Service & Oil Change',
    workshopName: '',
    partsDetails: '',
    partsCost: '0',
    labourCharges: '0',
    odometerAtService: '',
    nextServiceDate: '',
    nextServiceKm: '',
    notes: '',
  });

  const loadAll = async () => {
    try {
      const [mRes, vRes] = await Promise.all([
        api.get('/vehicles/maintenance/list'),
        api.get('/vehicles'),
      ]);
      setRecords(mRes.data);
      setVehicles(vRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load maintenance records');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/vehicles/maintenance', form);
      toast.success('Maintenance record saved');
      setModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save maintenance');
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/vehicles/maintenance/${deleteId}`);
      toast.success('Maintenance record deleted');
      setDeleteId(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const alerts = records.filter((r) => {
    const dateDue = r.nextServiceDate && r.nextServiceDate <= in14Days;
    const kmDue =
      r.nextServiceKm != null &&
      r.vehicle &&
      Number(r.vehicle.currentOdometer || 0) >= Number(r.nextServiceKm) - 500;
    return dateDue || kmDue;
  });

  const totalCostPreview = Number(form.partsCost || 0) + Number(form.labourCharges || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">Vehicle Maintenance Management</h1>
          <p className="text-sm text-slate-500">
            Workshop servicing history, parts & labour breakdown, and next-service alerts
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => {
              const v = vehicles[0];
              setForm({
                vehicleId: v ? String(v.id) : '',
                maintenanceDate: todayISO(),
                maintenanceType: 'Engine Service & Oil Change',
                workshopName: '',
                partsDetails: '',
                partsCost: '0',
                labourCharges: '0',
                odometerAtService: v ? String(v.currentOdometer) : '',
                nextServiceDate: '',
                nextServiceKm: '',
                notes: '',
              });
              setModalOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] hover:bg-[#173259] text-white flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Log Maintenance
          </button>
        )}
      </div>

      {alerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center gap-2 font-semibold text-amber-900 text-sm mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" /> Service Due Alerts ({alerts.length})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {alerts.map((a) => (
              <div key={a.id} className="bg-white border border-amber-200 rounded-lg p-3 text-xs">
                <div className="font-bold text-[#0f223d]">{a.vehicle?.registrationNumber}</div>
                <div>{a.maintenanceType}</div>
                <div className="text-slate-500 mt-1">
                  Due Date: {a.nextServiceDate || '-'} | Due KM: {a.nextServiceKm ?? '-'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <DataTable
        data={records}
        searchPlaceholder="Search by vehicle, workshop, or maintenance type..."
        columns={[
          { key: 'maintenanceDate', header: 'Date' },
          {
            key: 'vehicle',
            header: 'Vehicle',
            render: (r) => <span className="font-bold text-[#0f223d]">{r.vehicle?.registrationNumber}</span>,
          },
          { key: 'maintenanceType', header: 'Maintenance Type' },
          { key: 'workshopName', header: 'Workshop' },
          { key: 'partsDetails', header: 'Parts Details' },
          { key: 'partsCost', header: 'Parts', align: 'right', render: (r) => formatPKR(r.partsCost) },
          { key: 'labourCharges', header: 'Labour', align: 'right', render: (r) => formatPKR(r.labourCharges) },
          {
            key: 'totalCost',
            header: 'Total Cost',
            align: 'right',
            render: (r) => <span className="font-bold text-red-700">{formatPKR(r.totalCost)}</span>,
          },
          {
            key: 'nextService',
            header: 'Next Service',
            render: (r) => (
              <div className="text-xs">
                <div>{r.nextServiceDate || '-'}</div>
                <div className="text-slate-500">{r.nextServiceKm ? formatKM(r.nextServiceKm) : '-'}</div>
              </div>
            ),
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Vehicle Maintenance">
        <form onSubmit={saveRecord} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle *</label>
              <select
                required
                value={form.vehicleId}
                onChange={(e) => {
                  const v = vehicles.find((x) => String(x.id) === e.target.value);
                  setForm({
                    ...form,
                    vehicleId: e.target.value,
                    odometerAtService: v ? String(v.currentOdometer) : '',
                  });
                }}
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Maintenance Date *</label>
              <input
                type="date"
                required
                value={form.maintenanceDate}
                onChange={(e) => setForm({ ...form, maintenanceDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Maintenance Type *</label>
              <input
                type="text"
                required
                value={form.maintenanceType}
                onChange={(e) => setForm({ ...form, maintenanceType: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Workshop Name *</label>
              <input
                type="text"
                required
                value={form.workshopName}
                onChange={(e) => setForm({ ...form, workshopName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Parts Cost (PKR)</label>
              <input
                type="number"
                min="0"
                value={form.partsCost}
                onChange={(e) => setForm({ ...form, partsCost: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Labour Charges (PKR)</label>
              <input
                type="number"
                min="0"
                value={form.labourCharges}
                onChange={(e) => setForm({ ...form, labourCharges: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Next Service Date</label>
              <input
                type="date"
                value={form.nextServiceDate}
                onChange={(e) => setForm({ ...form, nextServiceDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Next Service KM</label>
              <input
                type="number"
                value={form.nextServiceKm}
                onChange={(e) => setForm({ ...form, nextServiceKm: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Parts Details</label>
            <input
              type="text"
              value={form.partsDetails}
              onChange={(e) => setForm({ ...form, partsDetails: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex justify-between text-sm">
            <span>Total Maintenance Cost:</span>
            <b className="text-red-700">{formatPKR(totalCostPreview)}</b>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              Save Maintenance
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        message="Delete this maintenance record?"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
