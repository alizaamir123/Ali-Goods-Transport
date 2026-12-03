import express from 'express';
import * as XLSX from 'xlsx';
import prisma from '../lib/prisma.js';
import { authenticate } from '../middleware/auth.js';
import { getAccountingSummary, formatPKR } from '../lib/accounting.js';
import { buildReportPDFBuffer } from '../lib/pdf.js';

const router = express.Router();
router.use(authenticate);

async function buildReportData(type, query) {
  const { startDate, endDate, vehicleId, labourId, category } = query;
  const dateFilter =
    startDate && endDate
      ? { gte: startDate, lte: endDate }
      : startDate
      ? { gte: startDate }
      : endDate
      ? { lte: endDate }
      : undefined;

  switch (type) {
    case 'daily-expense':
    case 'weekly-expense':
    case 'monthly-expense':
    case 'yearly-expense': {
      const where = { isDeleted: false, type: 'EXPENSE' };
      if (dateFilter) where.date = dateFilter;
      if (vehicleId) where.vehicleId = Number(vehicleId);
      if (labourId) where.labourId = Number(labourId);
      if (category) where.category = category;
      const rows = await prisma.transaction.findMany({ where, orderBy: { date: 'desc' } });
      const total = rows.reduce((s, r) => s + r.amount, 0);
      return {
        title: `${type.replace('-', ' ').toUpperCase()} REPORT`,
        columns: [
          { key: 'date', label: 'Date', width: 75 },
          { key: 'sourceModule', label: 'Module', width: 115 },
          { key: 'category', label: 'Category', width: 105 },
          { key: 'description', label: 'Description', width: 145 },
          { key: 'amountFmt', label: 'Amount', width: 75, align: 'right' },
        ],
        rows: rows.map((r) => ({ ...r, amountFmt: formatPKR(r.amount) })),
        summaryPairs: [
          { label: 'Total Entries', value: rows.length },
          { label: 'Total Expenses', value: formatPKR(total) },
        ],
      };
    }

    case 'labour-salary': {
      const where = {};
      if (labourId) where.labourId = Number(labourId);
      const rows = await prisma.labourSalary.findMany({
        where,
        include: { labour: true },
        orderBy: { month: 'desc' },
      });
      const totalNet = rows.reduce((s, r) => s + r.netPayable, 0);
      return {
        title: 'LABOUR SALARY REPORT',
        columns: [
          { key: 'month', label: 'Month', width: 65 },
          { key: 'labourName', label: 'Labour Name', width: 135 },
          { key: 'presentDays', label: 'Present', width: 55, align: 'right' },
          { key: 'earnedFmt', label: 'Earned', width: 85, align: 'right' },
          { key: 'advanceFmt', label: 'Advance Ded.', width: 85, align: 'right' },
          { key: 'netFmt', label: 'Net Payable', width: 90, align: 'right' },
        ],
        rows: rows.map((r) => ({
          ...r,
          labourName: r.labour?.fullName || '-',
          earnedFmt: formatPKR(r.earnedSalary),
          advanceFmt: formatPKR(r.advanceDeducted),
          netFmt: formatPKR(r.netPayable),
        })),
        summaryPairs: [
          { label: 'Records', value: rows.length },
          { label: 'Total Net Payable', value: formatPKR(totalNet) },
        ],
      };
    }

    case 'labour-expense': {
      const where = {};
      if (labourId) where.labourId = Number(labourId);
      if (category) where.category = category;
      if (dateFilter) where.date = dateFilter;
      const rows = await prisma.labourExpense.findMany({
        where,
        include: { labour: true },
        orderBy: { date: 'desc' },
      });
      const total = rows.reduce((s, r) => s + r.amount, 0);
      return {
        title: 'LABOUR EXPENSE REPORT',
        columns: [
          { key: 'date', label: 'Date', width: 75 },
          { key: 'labourName', label: 'Labour', width: 135 },
          { key: 'category', label: 'Category', width: 95 },
          { key: 'description', label: 'Description', width: 130 },
          { key: 'amountFmt', label: 'Amount', width: 80, align: 'right' },
        ],
        rows: rows.map((r) => ({
          ...r,
          labourName: r.labour?.fullName || '-',
          description: r.description || '-',
          amountFmt: formatPKR(r.amount),
        })),
        summaryPairs: [
          { label: 'Entries', value: rows.length },
          { label: 'Total Amount', value: formatPKR(total) },
        ],
      };
    }

    case 'vehicle-expense': {
      const where = {};
      if (vehicleId) where.vehicleId = Number(vehicleId);
      if (category) where.category = category;
      if (dateFilter) where.date = dateFilter;
      const rows = await prisma.vehicleExpense.findMany({
        where,
        include: { vehicle: true },
        orderBy: { date: 'desc' },
      });
      const total = rows.reduce((s, r) => s + r.amount, 0);
      return {
        title: 'VEHICLE-WISE EXPENSE REPORT',
        columns: [
          { key: 'date', label: 'Date', width: 70 },
          { key: 'reg', label: 'Vehicle #', width: 90 },
          { key: 'expenseScope', label: 'Scope', width: 65 },
          { key: 'category', label: 'Category', width: 105 },
          { key: 'description', label: 'Description', width: 105 },
          { key: 'amountFmt', label: 'Amount', width: 80, align: 'right' },
        ],
        rows: rows.map((r) => ({
          ...r,
          reg: r.vehicle?.registrationNumber || '-',
          description: r.description || '-',
          amountFmt: formatPKR(r.amount),
        })),
        summaryPairs: [
          { label: 'Entries', value: rows.length },
          { label: 'Total Vehicle Expenses', value: formatPKR(total) },
        ],
      };
    }

    case 'vehicle-km': {
      const where = {};
      if (vehicleId) where.vehicleId = Number(vehicleId);
      if (dateFilter) where.date = dateFilter;
      const rows = await prisma.vehicleKilometerLog.findMany({
        where,
        include: { vehicle: true },
        orderBy: { date: 'desc' },
      });
      const totalKm = rows.reduce((s, r) => s + r.totalKm, 0);
      return {
        title: 'VEHICLE KILOMETER REPORT',
        columns: [
          { key: 'date', label: 'Date', width: 75 },
          { key: 'reg', label: 'Vehicle #', width: 90 },
          { key: 'route', label: 'Route', width: 135 },
          { key: 'startingKm', label: 'Start KM', width: 70, align: 'right' },
          { key: 'endingKm', label: 'End KM', width: 70, align: 'right' },
          { key: 'totalKm', label: 'Total KM', width: 75, align: 'right' },
        ],
        rows: rows.map((r) => ({
          ...r,
          reg: r.vehicle?.registrationNumber || '-',
          route: r.route || '-',
        })),
        summaryPairs: [
          { label: 'Logs', value: rows.length },
          { label: 'Total Distance', value: `${totalKm.toLocaleString()} KM` },
        ],
      };
    }

    case 'maintenance': {
      const where = {};
      if (vehicleId) where.vehicleId = Number(vehicleId);
      if (dateFilter) where.maintenanceDate = dateFilter;
      const rows = await prisma.vehicleMaintenance.findMany({
        where,
        include: { vehicle: true },
        orderBy: { maintenanceDate: 'desc' },
      });
      const total = rows.reduce((s, r) => s + r.totalCost, 0);
      return {
        title: 'VEHICLE MAINTENANCE REPORT',
        columns: [
          { key: 'maintenanceDate', label: 'Date', width: 72 },
          { key: 'reg', label: 'Vehicle #', width: 88 },
          { key: 'maintenanceType', label: 'Type', width: 105 },
          { key: 'workshopName', label: 'Workshop', width: 105 },
          { key: 'nextServiceDate', label: 'Next Due', width: 65 },
          { key: 'costFmt', label: 'Cost', width: 80, align: 'right' },
        ],
        rows: rows.map((r) => ({
          ...r,
          reg: r.vehicle?.registrationNumber || '-',
          nextServiceDate: r.nextServiceDate || '-',
          costFmt: formatPKR(r.totalCost),
        })),
        summaryPairs: [
          { label: 'Records', value: rows.length },
          { label: 'Total Maintenance Cost', value: formatPKR(total) },
        ],
      };
    }

    case 'driver-salary': {
      const rows = await prisma.driverSalary.findMany({
        include: { driver: true },
        orderBy: { month: 'desc' },
      });
      const totalNet = rows.reduce((s, r) => s + r.netPayable, 0);
      return {
        title: 'DRIVER SALARY REPORT',
        columns: [
          { key: 'month', label: 'Month', width: 70 },
          { key: 'driverName', label: 'Driver Name', width: 145 },
          { key: 'basicFmt', label: 'Basic', width: 85, align: 'right' },
          { key: 'advFmt', label: 'Adv. Ded.', width: 80, align: 'right' },
          { key: 'netFmt', label: 'Net Payable', width: 85, align: 'right' },
          { key: 'status', label: 'Status', width: 50 },
        ],
        rows: rows.map((r) => ({
          ...r,
          driverName: r.driver?.fullName || '-',
          basicFmt: formatPKR(r.basicSalary),
          advFmt: formatPKR(r.advanceDeducted),
          netFmt: formatPKR(r.netPayable),
        })),
        summaryPairs: [
          { label: 'Records', value: rows.length },
          { label: 'Total Driver Salaries', value: formatPKR(totalNet) },
        ],
      };
    }

    case 'income': {
      const where = { status: { not: 'CANCELLED' } };
      if (vehicleId) where.vehicleId = Number(vehicleId);
      if (dateFilter) where.tripDate = dateFilter;
      const rows = await prisma.trip.findMany({
        where,
        include: { vehicle: true },
        orderBy: { tripDate: 'desc' },
      });
      const totalRev = rows.reduce((s, r) => s + r.totalRevenue, 0);
      const totalRec = rows.reduce((s, r) => s + r.customerPayment, 0);
      return {
        title: 'TRANSPORT INCOME REPORT',
        columns: [
          { key: 'tripDate', label: 'Date', width: 70 },
          { key: 'tripCode', label: 'Trip ID', width: 75 },
          { key: 'customerName', label: 'Customer', width: 115 },
          { key: 'route', label: 'Route', width: 115 },
          { key: 'revFmt', label: 'Revenue', width: 70, align: 'right' },
          { key: 'paidFmt', label: 'Received', width: 70, align: 'right' },
        ],
        rows: rows.map((r) => ({
          ...r,
          route: `${r.startingLocation} -> ${r.destination}`,
          revFmt: formatPKR(r.totalRevenue),
          paidFmt: formatPKR(r.customerPayment),
        })),
        summaryPairs: [
          { label: 'Total Revenue', value: formatPKR(totalRev) },
          { label: 'Total Received', value: formatPKR(totalRec) },
        ],
      };
    }

    case 'outstanding-payment': {
      const where = { status: { not: 'CANCELLED' }, remainingPayment: { gt: 0 } };
      if (vehicleId) where.vehicleId = Number(vehicleId);
      if (dateFilter) where.tripDate = dateFilter;
      const rows = await prisma.trip.findMany({
        where,
        include: { vehicle: true },
        orderBy: { tripDate: 'desc' },
      });
      const totalPending = rows.reduce((s, r) => s + r.remainingPayment, 0);
      return {
        title: 'OUTSTANDING PAYMENT REPORT',
        columns: [
          { key: 'tripDate', label: 'Date', width: 70 },
          { key: 'tripCode', label: 'Trip ID', width: 75 },
          { key: 'customerName', label: 'Customer', width: 120 },
          { key: 'revFmt', label: 'Total Bill', width: 85, align: 'right' },
          { key: 'paidFmt', label: 'Paid', width: 80, align: 'right' },
          { key: 'remFmt', label: 'Remaining', width: 85, align: 'right' },
        ],
        rows: rows.map((r) => ({
          ...r,
          revFmt: formatPKR(r.totalRevenue),
          paidFmt: formatPKR(r.customerPayment),
          remFmt: formatPKR(r.remainingPayment),
        })),
        summaryPairs: [
          { label: 'Pending Invoices', value: rows.length },
          { label: 'Total Outstanding', value: formatPKR(totalPending) },
        ],
      };
    }

    case 'profit-loss':
    default: {
      const summary = await getAccountingSummary({ startDate, endDate });
      const rows = [
        { item: 'Transport Revenue (Trips)', type: 'INCOME', amountFmt: formatPKR(summary.tripRevenue), amount: summary.tripRevenue },
        { item: 'Manual / Other Income', type: 'INCOME', amountFmt: formatPKR(summary.manualIncome), amount: summary.manualIncome },
        { item: 'Labour Salaries & Expenses', type: 'EXPENSE', amountFmt: formatPKR(summary.totalLabourExpenses), amount: summary.totalLabourExpenses },
        { item: 'Vehicle Daily Expenses (Fuel, Oil, Toll, etc.)', type: 'EXPENSE', amountFmt: formatPKR(summary.breakdown.vehicle.dailyExpenses), amount: summary.breakdown.vehicle.dailyExpenses },
        { item: 'Vehicle Monthly Fixed Expenses', type: 'EXPENSE', amountFmt: formatPKR(summary.breakdown.vehicle.monthlyExpenses), amount: summary.breakdown.vehicle.monthlyExpenses },
        { item: 'Vehicle Maintenance & Workshop', type: 'EXPENSE', amountFmt: formatPKR(summary.breakdown.vehicle.maintenanceRecords), amount: summary.breakdown.vehicle.maintenanceRecords },
        { item: 'Driver Salaries & Expenses', type: 'EXPENSE', amountFmt: formatPKR(summary.totalDriverExpenses), amount: summary.totalDriverExpenses },
        { item: 'Other Operating Expenses', type: 'EXPENSE', amountFmt: formatPKR(summary.otherExpenses), amount: summary.otherExpenses },
      ];
      return {
        title: 'PROFIT & LOSS REPORT',
        columns: [
          { key: 'item', label: 'Account Head', width: 295 },
          { key: 'type', label: 'Type', width: 100 },
          { key: 'amountFmt', label: 'Amount (PKR)', width: 120, align: 'right' },
        ],
        rows,
        summaryPairs: [
          { label: 'Total Income', value: formatPKR(summary.totalIncome) },
          { label: 'Total Operating Expenses', value: formatPKR(summary.totalOperatingExpenses) },
          { label: 'Net Profit / (Loss)', value: formatPKR(summary.netProfit) },
          { label: 'Pending Receivables', value: formatPKR(summary.pendingPayments) },
        ],
      };
    }
  }
}

router.get('/:type', async (req, res) => {
  try {
    const data = await buildReportData(req.params.type, req.query);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:type/export/pdf', async (req, res) => {
  try {
    const data = await buildReportData(req.params.type, req.query);
    const company = await prisma.companySetting.findUnique({ where: { id: 1 } });
    const subtitle =
      req.query.startDate || req.query.endDate
        ? `${req.query.startDate || '...'} to ${req.query.endDate || '...'}`
        : 'All Dates';
    const pdfBuf = await buildReportPDFBuffer({
      title: data.title,
      subtitle,
      company,
      columns: data.columns,
      rows: data.rows,
      summaryPairs: data.summaryPairs,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="AGT-${req.params.type}-report.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:type/export/excel', async (req, res) => {
  try {
    const data = await buildReportData(req.params.type, req.query);
    const cleanRows = data.rows.map((row) => {
      const obj = {};
      for (const col of data.columns) {
        obj[col.label] = row[col.key];
      }
      return obj;
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(cleanRows);
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="AGT-${req.params.type}-report.xlsx"`);
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
