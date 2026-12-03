import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Banknote } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import { formatKM, formatPKR, todayISO } from '../lib/format';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useAuth } from '../context/AuthContext';

export default function TripsPage() {
  const { canWrite } = useAuth();
  const [trips, setTrips] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [labours, setLabours] = useState<any[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    customerName: '',
    vehicleId: '',
    driverId: '',
    startingLocation: '',
    destination: '',
    tripDate: todayISO(),
    startingKm: '',
    endingKm: '',
    freightCharges: '',
    additionalCharges: '0',
    customerPayment: '0',
    tripExpensesTotal: '0',
    status: 'COMPLETED',
    labourIds: [] as number[],
    notes: '',
  });

  const [payModal, setPayModal] = useState<any>(null);
  const [payForm, setPayForm] = useState({ amount: '', date: todayISO(), paymentMethod: 'CASH', notes: '' });
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const loadAll = async () => {
    try {
      const [tRes, vRes, dRes, lRes] = await Promise.all([
        api.get('/trips'),
        api.get('/vehicles'),
        api.get('/drivers'),
        api.get('/labour'),
      ]);
      setTrips(tRes.data);
      setVehicles(vRes.data);
      setDrivers(dRes.data);
      setLabours(lRes.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load trips');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/trips', form);
      toast.success('Trip recorded & synced with central accounting');
      setModalOpen(false);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create trip');
    }
  };

  const receivePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal) return;
    try {
      await api.post(`/trips/${payModal.id}/payments`, payForm);
      toast.success('Customer payment recorded');
      setPayModal(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to record payment');
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await api.delete(`/trips/${deleteId}`);
      toast.success('Trip deleted');
      setDeleteId(null);
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  const totalRevenuePreview = Number(form.freightCharges || 0) + Number(form.additionalCharges || 0);
  const remainingPreview = Math.max(0, totalRevenuePreview - Number(form.customerPayment || 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0f223d]">Transport Income & Trips</h1>
          <p className="text-sm text-slate-500">
            Track shipments, freight revenue, customer receivables, KM travelled, and trip profit
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => {
              const v = vehicles[0];
              setForm({
                customerName: '',
                vehicleId: v ? String(v.id) : '',
                driverId: v?.driverId ? String(v.driverId) : '',
                startingLocation: '',
                destination: '',
                tripDate: todayISO(),
                startingKm: v ? String(v.currentOdometer) : '0',
                endingKm: '',
                freightCharges: '',
                additionalCharges: '0',
                customerPayment: '0',
                tripExpensesTotal: '0',
                status: 'COMPLETED',
                labourIds: [],
                notes: '',
              });
              setModalOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f223d] hover:bg-[#173259] text-white flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> New Trip
          </button>
        )}
      </div>

      <DataTable
        data={trips}
        searchPlaceholder="Search trip ID, customer, location, or destination..."
        columns={[
          { key: 'tripCode', header: 'Trip ID', render: (r) => <span className="font-bold text-[#0f223d]">{r.tripCode}</span> },
          { key: 'tripDate', header: 'Date' },
          { key: 'customerName', header: 'Customer' },
          {
            key: 'vehicle',
            header: 'Vehicle / Driver',
            render: (r) => (
              <div className="text-xs">
                <div className="font-semibold">{r.vehicle?.registrationNumber || '-'}</div>
                <div className="text-slate-500">{r.driverName || '-'}</div>
              </div>
            ),
          },
          {
            key: 'route',
            header: 'Route / KM',
            render: (r) => (
              <div className="text-xs">
                <div>
                  {r.startingLocation} → {r.destination}
                </div>
                <div className="text-slate-500">{formatKM(r.totalKm)}</div>
              </div>
            ),
          },
          {
            key: 'totalRevenue',
            header: 'Total Revenue',
            align: 'right',
            render: (r) => <span className="font-semibold text-emerald-700">{formatPKR(r.totalRevenue)}</span>,
          },
          {
            key: 'customerPayment',
            header: 'Paid',
            align: 'right',
            render: (r) => formatPKR(r.customerPayment),
          },
          {
            key: 'remainingPayment',
            header: 'Remaining',
            align: 'right',
            render: (r) => (
              <span className={`font-semibold ${r.remainingPayment > 0 ? 'text-amber-700' : 'text-slate-400'}`}>
                {formatPKR(r.remainingPayment)}
              </span>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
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
                {canWrite && r.remainingPayment > 0 && (
                  <button
                    onClick={() => {
                      setPayModal(r);
                      setPayForm({
                        amount: String(r.remainingPayment),
                        date: todayISO(),
                        paymentMethod: 'CASH',
                        notes: '',
                      });
                    }}
                    title="Receive Customer Payment"
                    className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                  >
                    <Banknote className="w-4 h-4" />
                  </button>
                )}
                {canWrite && (
                  <button
                    onClick={() => setDeleteId(r.id)}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create New Transport Trip" maxWidth="max-w-3xl">
        <form onSubmit={saveTrip} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Name *</label>
              <input
                type="text"
                required
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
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
                    driverId: v?.driverId ? String(v.driverId) : form.driverId,
                    startingKm: v ? String(v.currentOdometer) : form.startingKm,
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Driver</label>
              <select
                value={form.driverId}
                onChange={(e) => setForm({ ...form, driverId: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Starting Location *</label>
              <input
                type="text"
                required
                value={form.startingLocation}
                onChange={(e) => setForm({ ...form, startingLocation: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Destination *</label>
              <input
                type="text"
                required
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Trip Date *</label>
              <input
                type="date"
                required
                value={form.tripDate}
                onChange={(e) => setForm({ ...form, tripDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Starting KM</label>
              <input
                type="number"
                value={form.startingKm}
                onChange={(e) => setForm({ ...form, startingKm: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ending KM</label>
              <input
                type="number"
                value={form.endingKm}
                onChange={(e) => setForm({ ...form, endingKm: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="COMPLETED">COMPLETED</option>
                <option value="IN_TRANSIT">IN_TRANSIT</option>
                <option value="SCHEDULED">SCHEDULED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Freight Charges (PKR) *</label>
              <input
                type="number"
                min="0"
                required
                value={form.freightCharges}
                onChange={(e) => setForm({ ...form, freightCharges: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Additional Charges (PKR)</label>
              <input
                type="number"
                min="0"
                value={form.additionalCharges}
                onChange={(e) => setForm({ ...form, additionalCharges: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Paid (PKR)</label>
              <input
                type="number"
                min="0"
                value={form.customerPayment}
                onChange={(e) => setForm({ ...form, customerPayment: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap gap-6 text-xs">
            <div>
              Total Revenue: <b className="text-emerald-700">{formatPKR(totalRevenuePreview)}</b>
            </div>
            <div>
              Remaining Balance: <b className="text-amber-700">{formatPKR(remainingPreview)}</b>
            </div>
          </div>

          {labours.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Assign Labour</label>
              <div className="flex flex-wrap gap-2">
                {labours.map((l) => {
                  const checked = form.labourIds.includes(l.id);
                  return (
                    <button
                      type="button"
                      key={l.id}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          labourIds: checked
                            ? prev.labourIds.filter((id) => id !== l.id)
                            : [...prev.labourIds, l.id],
                        }))
                      }
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                        checked ? 'bg-[#0f223d] text-white border-[#0f223d]' : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {l.fullName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f223d] text-white">
              Save Trip
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title="Record Customer Payment">
        <form onSubmit={receivePayment} className="space-y-4">
          <div className="text-xs text-slate-600">
            Trip <b>{payModal?.tripCode}</b> — Remaining Due:{' '}
            <b className="text-amber-700">{formatPKR(payModal?.remainingPayment)}</b>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (PKR) *</label>
              <input
                type="number"
                min="1"
                required
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                required
                value={payForm.date}
                onChange={(e) => setPayForm({ ...payForm, date: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayModal(null)} className="px-4 py-2 text-sm border rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-700 text-white">
              Receive Payment
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        message="Delete this trip and remove its linked revenue entry?"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
}
