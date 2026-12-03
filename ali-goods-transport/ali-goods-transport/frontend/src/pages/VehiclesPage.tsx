import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Gauge, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { api, downloadFile } from '../lib/api';
import { formatKM, formatPKR, todayISO, currentMonthISO } from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

export default function VehiclesPage() {
  const { canWrite } = useAuth();
  const [tab, setTab] = useState<'fleet' | 'km'>('fleet');
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [kmLogs, setKmLogs] = useState<any[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    registrationNumber: '',
    vehicleName: '',
    vehicleType: 'Truck',
    model: '',
    make: '',
    chassisNumber: '',
    engineNumber: '',
    purchaseDate: todayISO(),
    purchasePrice: '',
    driverId: '',
    driverName: '',
    startingOdometer: '0',
    currentOdometer: '0',
    status: 'ACTIVE',
  });

  const [kmModalOpen, setKmModalOpen] = useState(false);
  const [kmForm, setKmForm] = useState({
    vehicleId: '',
    date: todayISO(),
    startingKm: '',
    endingKm: '',
    driverName: '',
    route: '',
    tripDetails: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<{ type: 'vehicle' | 'km'; id: number } | null>(null);

  const loadAll = async () => {
    try {
      const [vRes, dRes, kRes] = await Promise.all([
        api.get('/vehicles'),
        api.get('/drivers'),
        api.get('/vehicles/km-logs/list'),
      ]);
      setVehicles(vRes.data);
      setDrivers(dRes.data);
      setKmLogs(kRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load fleet');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openAdd = () => {
    setEditing(null);
    setForm({
      registrationNumber: '',
      vehicleName: '',
      vehicleType: 'Truck',
      model: '',
      make: '',
      chassisNumber: '',
      engineNumber: '',
      purchaseDate: todayISO(),
      purchasePrice: '',
      driverId: '',
      driverName: '',
      startingOdometer: '0',
      currentOdometer: '0',
      status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEdit = (v: any) => {
    setEditing(v);
    setForm({
      registrationNumber: v.registrationNumber,
      vehicleName: v.vehicleName,
      vehicleType: v.vehicleType,
      model: v.model,
      make: v.make,
      chassisNumber: v.chassisNumber,
      engineNumber: v.engineNumber,
      purchaseDate: v.purchaseDate,
      purchasePrice: String(v.purchasePrice),
      driverId: v.driverId ? String(v.driverId) : '',
      driverName: v.driverName || '',
      startingOdometer: String(v.startingOdometer),
      currentOdometer: String(v.currentOdometer),
      status: v.status,
    });
    setModalOpen(true);
  };

  const saveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.put(`/vehicles/${editing.id}`, form);
        toast.success('Vehicle updated');
      } else {
        await api.post('/vehicles', form);
        toast.success('Vehicle registered');
      }
      setModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save vehicle');
    }
  };

  const saveKmLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/vehicles/km-logs', kmForm);
      toast.success('Kilometer log recorded');
      setKmModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Invalid or overlapping odometer reading');
    }
  };

  const generateVehicleInvoice = async (vehicleId: number) => {
    try {
      const res = await api.post('/invoices/generate/vehicle', {
        vehicleId,
        month: currentMonthISO(),
      });
      toast.success(`Generated ${res.data.invoiceNumber}`);
      await downloadFile(`/invoices/${res.data.id}/pdf`, `${res.data.invoiceNumber}.pdf`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to generate vehicle invoice');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === 'vehicle') {
        await api.delete(`/vehicles/${deleteTarget.id}`);
        toast.success('Vehicle deleted');
      } else {
        await api.delete(`/vehicles/km-logs/${deleteTarget.id}`);
        toast.success('KM log deleted');
      }
      setDeleteTarget(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  const computedTotalKm =
    Number(kmForm.endingKm) > Number(kmForm.startingKm)
      ? Number(kmForm.endingKm) - Number(kmForm.startingKm)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">Vehicle Management</h1>
          <p className="text-sm text-slate-500">
            Fleet specifications, assigned drivers, odometer tracking, and vehicle-wise KM analytics
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                const v = vehicles[0];
                setKmForm({
                  vehicleId: v ? String(v.id) : '',
                  date: todayISO(),
                  startingKm: v ? String(v.currentOdometer) : '0',
                  endingKm: '',
                  driverName: v?.driverName || '',
                  route: '',
                  tripDetails: '',
                });
                setKmModalOpen(true);
              }}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5"
            >
              <Gauge className="w-4 h-4" /> Log Daily KM
            </button>
            <button
              onClick={openAdd}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] hover:bg-[#173259] text-white flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Vehicle
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setTab('fleet')}
          className={`px-4 py-2 text-sm font-medium rounded-lg ${
            tab === 'fleet' ? 'bg-[#0f223d] text-white' : 'bg-white text-slate-600'
          }`}
        >
          Fleet Registry & KM Summary
        </button>
        <button
          onClick={() => setTab('km')}
          className={`px-4 py-2 text-sm font-medium rounded-lg ${
            tab === 'km' ? 'bg-[#0f223d] text-white' : 'bg-white text-slate-600'
          }`}
        >
          Daily Kilometer Logs
        </button>
      </div>

      {tab === 'fleet' && (
        <DataTable
          data={vehicles}
          searchPlaceholder="Search by registration #, vehicle name, make, chassis, or driver..."
          columns={[
            {
              key: 'registrationNumber',
              header: 'Vehicle',
              render: (r) => (
                <div>
                  <div className="font-bold text-[#0f223d]">{r.registrationNumber}</div>
                  <div className="text-xs text-slate-500">
                    {r.vehicleName} ({r.make} {r.model})
                  </div>
                </div>
              ),
            },
            { key: 'driverName', header: 'Driver' },
            {
              key: 'currentOdometer',
              header: 'Odometer',
              align: 'right',
              render: (r) => formatKM(r.currentOdometer),
            },
            {
              key: 'kmStats',
              header: 'KM (Day / Wk / Mo / Yr / Life)',
              render: (r) => (
                <div className="text-xs space-y-0.5">
                  <div>
                    D: <b>{r.kmStats?.dailyKm}</b> | W: <b>{r.kmStats?.weeklyKm}</b> | M: <b>{r.kmStats?.monthlyKm}</b>
                  </div>
                  <div className="text-slate-500">
                    Yr: {r.kmStats?.yearlyKm} | Life: {r.kmStats?.lifetimeKm} KM
                  </div>
                </div>
              ),
            },
            {
              key: 'expenseStats',
              header: 'Total Expenses',
              align: 'right',
              render: (r) => (
                <span className="text-red-700 font-semibold">
                  {formatPKR(
                    (r.expenseStats?.totalDailyExpenses || 0) +
                      (r.expenseStats?.totalMonthlyExpenses || 0) +
                      (r.expenseStats?.totalMaintenanceCost || 0)
                  )}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    r.status === 'ACTIVE'
                      ? 'bg-emerald-100 text-emerald-700'
                      : r.status === 'MAINTENANCE'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-slate-200 text-slate-600'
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
                    onClick={() => generateVehicleInvoice(r.id)}
                    title="Vehicle Expense Invoice PDF"
                    className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-[#0f223d]"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                  {canWrite && (
                    <>
                      <button
                        onClick={() => openEdit(r)}
                        className="p-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget({ type: 'vehicle', id: r.id })}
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

      {tab === 'km' && (
        <DataTable
          data={kmLogs}
          searchPlaceholder="Search kilometer logs by vehicle, route, or driver..."
          columns={[
            { key: 'date', header: 'Date' },
            { key: 'vehicle', header: 'Vehicle', render: (r) => r.vehicle?.registrationNumber || '-' },
            { key: 'driverName', header: 'Driver' },
            { key: 'route', header: 'Route / Destination' },
            { key: 'startingKm', header: 'Starting KM', align: 'right', render: (r) => formatKM(r.startingKm) },
            { key: 'endingKm', header: 'Ending KM', align: 'right', render: (r) => formatKM(r.endingKm) },
            {
              key: 'totalKm',
              header: 'Total Travelled',
              align: 'right',
              render: (r) => <span className="font-bold text-[#0f223d]">{formatKM(r.totalKm)}</span>,
            },
            {
              key: 'actions',
              header: 'Actions',
              align: 'right',
              render: (r) =>
                canWrite && (
                  <button
                    onClick={() => setDeleteTarget({ type: 'km', id: r.id })}
                    className="p-1.5 rounded bg-red-50 hover:bg-red-100 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ),
            },
          ]}
        />
      )}

      {/* Vehicle Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Vehicle' : 'Register New Vehicle'}
      >
        <form onSubmit={saveVehicle} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { key: 'registrationNumber', label: 'Registration Number *', required: true, placeholder: 'KHI-4521' },
            { key: 'vehicleName', label: 'Vehicle Name *', required: true, placeholder: 'Hino 500 10-Wheeler' },
            { key: 'vehicleType', label: 'Vehicle Type *', required: true, placeholder: 'Truck / Trailer / Bedford' },
            { key: 'make', label: 'Make', placeholder: 'Hino / Isuzu' },
            { key: 'model', label: 'Model Year', placeholder: '2023' },
            { key: 'chassisNumber', label: 'Chassis Number *', required: true },
            { key: 'engineNumber', label: 'Engine Number *', required: true },
            { key: 'purchaseDate', label: 'Purchase Date', type: 'date' },
            { key: 'purchasePrice', label: 'Purchase Price (PKR)', type: 'number' },
            { key: 'startingOdometer', label: 'Starting Odometer (KM)', type: 'number' },
            { key: 'currentOdometer', label: 'Current Odometer (KM)', type: 'number' },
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Assigned Driver</label>
            <select
              value={form.driverId}
              onChange={(e) => {
                const drv = drivers.find((d) => String(d.id) === e.target.value);
                setForm({ ...form, driverId: e.target.value, driverName: drv?.fullName || '' });
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="">Unassigned</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.driverCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              {editing ? 'Update Vehicle' : 'Register Vehicle'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Daily KM Modal */}
      <Modal
        open={kmModalOpen}
        onClose={() => setKmModalOpen(false)}
        title="Log Daily Vehicle Kilometers"
        subtitle="Automatically validates against overlapping or regressing odometer readings"
      >
        <form onSubmit={saveKmLog} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vehicle *</label>
              <select
                required
                value={kmForm.vehicleId}
                onChange={(e) => {
                  const v = vehicles.find((x) => String(x.id) === e.target.value);
                  setKmForm({
                    ...kmForm,
                    vehicleId: e.target.value,
                    startingKm: v ? String(v.currentOdometer) : '',
                    driverName: v?.driverName || '',
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="">Select Vehicle</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registrationNumber} ({v.vehicleName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                required
                value={kmForm.date}
                onChange={(e) => setKmForm({ ...kmForm, date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Starting KM *</label>
              <input
                type="number"
                required
                value={kmForm.startingKm}
                onChange={(e) => setKmForm({ ...kmForm, startingKm: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ending KM *</label>
              <input
                type="number"
                required
                value={kmForm.endingKm}
                onChange={(e) => setKmForm({ ...kmForm, endingKm: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-sm">
            <span className="text-slate-600">Calculated Total KM Travelled:</span>
            <span className="font-bold text-[#0f223d]">{formatKM(computedTotalKm)}</span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Driver Name</label>
              <input
                type="text"
                value={kmForm.driverName}
                onChange={(e) => setKmForm({ ...kmForm, driverName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Route / Destination</label>
              <input
                type="text"
                value={kmForm.route}
                onChange={(e) => setKmForm({ ...kmForm, route: e.target.value })}
                placeholder="Karachi -> Lahore"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Trip Details</label>
            <input
              type="text"
              value={kmForm.tripDetails}
              onChange={(e) => setKmForm({ ...kmForm, tripDetails: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setKmModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-700 text-white">
              Save KM Log
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        message="Confirm deletion of this record? Audit history will preserve the action."
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
