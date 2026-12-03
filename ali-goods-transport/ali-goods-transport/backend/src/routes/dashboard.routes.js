import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { getAccountingSummary, getMonthDateRange } from '../lib/accounting.js';

const router = express.Router();
router.use(authenticate);

router.get('/summary', async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const currentMonth = today.slice(0, 7);
    const currentYear = today.slice(0, 4);

    const [
      totalVehicles,
      activeVehicles,
      totalLabour,
      activeLabourList,
      kmLogs,
      todayAccounting,
      monthlyAccounting,
      overallAccounting,
      vehicles,
      upcomingMaintenance,
      recentTrips,
    ] = await Promise.all([
      prisma.vehicle.count(),
      prisma.vehicle.count({ where: { status: 'ACTIVE' } }),
      prisma.labour.count(),
      prisma.labour.findMany({ where: { status: 'ACTIVE' }, select: { monthlySalary: true } }),
      prisma.vehicleKilometerLog.findMany({ select: { totalKm: true } }),
      getAccountingSummary({ startDate: today, endDate: today }),
      getAccountingSummary({ month: currentMonth }),
      getAccountingSummary({}),
      prisma.vehicle.findMany({
        include: {
          kilometerLogs: true,
          expenses: true,
          maintenance: true,
          trips: { where: { status: { not: 'CANCELLED' } } },
        },
      }),
      prisma.vehicleMaintenance.findMany({
        include: { vehicle: true },
        orderBy: { nextServiceDate: 'asc' },
      }),
      prisma.trip.findMany({
        include: { vehicle: true },
        orderBy: { tripDate: 'desc' },
        take: 6,
      }),
    ]);

    const totalMonthlyLabourSalaries = activeLabourList.reduce(
      (sum, l) => sum + Number(l.monthlySalary || 0),
      0
    );

    const totalDistanceTravelled = kmLogs.reduce((sum, k) => sum + Number(k.totalKm || 0), 0);

    // Monthly series for last 6 months (income vs expenses)
    const monthlySeries = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const summary = await getAccountingSummary({ month: mStr });
      monthlySeries.push({
        month: mStr,
        label,
        income: summary.totalIncome,
        expenses: summary.totalOperatingExpenses,
        profit: summary.netProfit,
        fuel: summary.breakdown.vehicle.fuelExpenses,
        maintenance: summary.breakdown.vehicle.maintenanceRecords,
        labour: summary.totalLabourExpenses,
        driver: summary.totalDriverExpenses,
      });
    }

    // Vehicle performance chart data
    const vehiclePerformance = vehicles.map((v) => {
      const totalKm = v.kilometerLogs.reduce((s, k) => s + Number(k.totalKm || 0), 0);
      const revenue = v.trips.reduce((s, t) => s + Number(t.totalRevenue || 0), 0);
      const exp =
        v.expenses.reduce((s, e) => s + Number(e.amount || 0), 0) +
        v.maintenance.reduce((s, m) => s + Number(m.totalCost || 0), 0);
      return {
        id: v.id,
        registrationNumber: v.registrationNumber,
        vehicleName: v.vehicleName,
        totalKm,
        revenue,
        expenses: exp,
        profit: revenue - exp,
      };
    });

    // Maintenance alerts: due within 14 days OR within 500 KM
    const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const maintenanceAlerts = [];
    const seenVehicle = new Set();
    for (const m of upcomingMaintenance) {
      if (seenVehicle.has(m.vehicleId)) continue;
      const dateDue = m.nextServiceDate && m.nextServiceDate <= in14Days;
      const kmDue =
        m.nextServiceKm != null &&
        m.vehicle &&
        Number(m.vehicle.currentOdometer || 0) >= Number(m.nextServiceKm) - 500;
      if (dateDue || kmDue) {
        seenVehicle.add(m.vehicleId);
        maintenanceAlerts.push({
          id: m.id,
          vehicleId: m.vehicleId,
          registrationNumber: m.vehicle?.registrationNumber,
          vehicleName: m.vehicle?.vehicleName,
          maintenanceType: m.maintenanceType,
          nextServiceDate: m.nextServiceDate,
          nextServiceKm: m.nextServiceKm,
          currentOdometer: m.vehicle?.currentOdometer,
          reason: dateDue && kmDue ? 'Date & KM Due' : dateDue ? 'Service Date Approaching' : 'Odometer KM Due',
        });
      }
    }

    // Expense category breakdown for current year
    const yearStart = `${currentYear}-01-01`;
    const yearEnd = `${currentYear}-12-31`;
    const yearSummary = await getAccountingSummary({ startDate: yearStart, endDate: yearEnd });

    res.json({
      kpis: {
        totalVehicles,
        activeVehicles,
        totalLabour,
        totalMonthlyLabourSalaries,
        todaysTotalExpenses: todayAccounting.totalOperatingExpenses,
        monthlyTotalExpenses: monthlyAccounting.totalOperatingExpenses,
        totalVehicleMaintenanceExpenses: overallAccounting.breakdown.vehicle.maintenanceRecords,
        totalFuelExpenses: overallAccounting.breakdown.vehicle.fuelExpenses,
        totalDistanceTravelled,
        totalRevenue: overallAccounting.totalIncome,
        totalProfit: overallAccounting.netProfit,
        pendingPayments: overallAccounting.pendingPayments,
      },
      monthlySeries,
      vehiclePerformance,
      expenseComposition: [
        { name: 'Vehicle Daily & Fuel', value: yearSummary.breakdown.vehicle.dailyExpenses },
        { name: 'Vehicle Monthly Fixed', value: yearSummary.breakdown.vehicle.monthlyExpenses },
        { name: 'Vehicle Maintenance', value: yearSummary.breakdown.vehicle.maintenanceRecords },
        { name: 'Labour', value: yearSummary.totalLabourExpenses },
        { name: 'Driver', value: yearSummary.totalDriverExpenses },
        { name: 'Other', value: yearSummary.otherExpenses },
      ].filter((x) => x.value > 0),
      maintenanceAlerts,
      recentTrips,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
