import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { getAccountingSummary, getMonthDateRange } from '../lib/accounting.js';
import { buildInvoicePDFBuffer } from '../lib/pdf.js';
import { logAudit } from '../lib/audit.js';

const router = express.Router();
router.use(authenticate);

async function nextInvoiceNumber(prefix = 'AGT-INV') {
  const count = await prisma.invoice.count();
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  return `${prefix}-${ym}-${String(count + 1).padStart(4, '0')}`;
}

router.get('/', async (req, res) => {
  try {
    const { invoiceType, billingPeriod } = req.query;
    const where = {};
    if (invoiceType) where.invoiceType = invoiceType;
    if (billingPeriod) where.billingPeriod = billingPeriod;

    const invoices = await prisma.invoice.findMany({
      where,
      include: { items: true },
      orderBy: { id: 'desc' },
    });
    res.json(invoices);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: Number(req.params.id) },
      include: { items: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json(invoice);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id/pdf', async (req, res) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: Number(req.params.id) },
      include: { items: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    const company = await prisma.companySetting.findUnique({ where: { id: 1 } });
    const pdfBuffer = await buildInvoicePDFBuffer({ invoice, company });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoiceNumber}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate A. Labour Invoice
router.post('/generate/labour', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { labourId, month, otherDeductions = 0, bonus = 0 } = req.body;
    if (!labourId || !month) {
      return res.status(400).json({ error: 'Labour ID and month (YYYY-MM) are required' });
    }

    const labour = await prisma.labour.findUnique({ where: { id: Number(labourId) } });
    if (!labour) return res.status(404).json({ error: 'Labour not found' });

    const { start, end, daysInMonth } = getMonthDateRange(month);
    const [attendance, expenses, salaryRec, company] = await Promise.all([
      prisma.labourAttendance.findMany({ where: { labourId: labour.id, date: { gte: start, lte: end } } }),
      prisma.labourExpense.findMany({
        where: { labourId: labour.id, date: { gte: start, lte: end }, category: { not: 'ADVANCE' } },
      }),
      prisma.labourSalary.findUnique({ where: { labourId_month: { labourId: labour.id, month } } }),
      prisma.companySetting.findUnique({ where: { id: 1 } }),
    ]);

    const presentDays = salaryRec?.presentDays ?? attendance.filter((a) => a.status === 'PRESENT').length;
    const absentDays = salaryRec?.absentDays ?? attendance.filter((a) => a.status === 'ABSENT').length;
    const leaveDays = salaryRec?.leaveDays ?? attendance.filter((a) => a.status === 'LEAVE').length;

    const dailyRate = labour.dailySalary > 0 ? labour.dailySalary : labour.monthlySalary / daysInMonth;
    const earnedSalary = salaryRec?.earnedSalary ?? Math.round((presentDays + leaveDays) * dailyRate);
    const dailyExpensesTotal = expenses.reduce((s, e) => s + e.amount, 0);
    const advanceDeducted = salaryRec?.advanceDeducted ?? labour.advanceBalance;
    const othDed = salaryRec?.otherDeductions ?? Number(otherDeductions || 0);
    const bonusAmt = salaryRec?.bonus ?? Number(bonus || 0);

    const subtotal = earnedSalary + bonusAmt + dailyExpensesTotal;
    const deductions = advanceDeducted + othDed;
    const netPayable = Math.max(0, earnedSalary + bonusAmt - deductions);

    const items = [
      {
        description: `Basic Monthly Salary (${labour.designation})`,
        category: 'REFERENCE',
        quantity: 1,
        unitAmount: labour.monthlySalary,
        totalAmount: earnedSalary,
      },
      {
        description: `Attendance Earnings (${presentDays} Present, ${leaveDays} Leave / ${daysInMonth} Days)`,
        category: 'EARNING',
        quantity: presentDays + leaveDays,
        unitAmount: Math.round(dailyRate),
        totalAmount: earnedSalary,
      },
    ];

    if (bonusAmt > 0) {
      items.push({
        description: 'Performance / Trip Bonus',
        category: 'BONUS',
        quantity: 1,
        unitAmount: bonusAmt,
        totalAmount: bonusAmt,
      });
    }

    if (dailyExpensesTotal > 0) {
      items.push({
        description: `Daily Expenses Recorded (${expenses.length} entries)`,
        category: 'DAILY_EXPENSE',
        quantity: expenses.length,
        unitAmount: dailyExpensesTotal,
        totalAmount: dailyExpensesTotal,
      });
    }

    if (advanceDeducted > 0) {
      items.push({
        description: 'Advance Salary Deduction',
        category: 'DEDUCTION',
        quantity: 1,
        unitAmount: advanceDeducted,
        totalAmount: -advanceDeducted,
      });
    }

    if (othDed > 0) {
      items.push({
        description: 'Other Deductions',
        category: 'DEDUCTION',
        quantity: 1,
        unitAmount: othDed,
        totalAmount: -othDed,
      });
    }

    const invoiceNumber = await nextInvoiceNumber(company?.invoicePrefix || 'AGT-INV');
    const created = await prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: 'LABOUR',
        billingPeriod: month,
        issueDate: new Date().toISOString().slice(0, 10),
        entityId: labour.id,
        entityName: labour.fullName,
        subtotal: earnedSalary + bonusAmt,
        deductions,
        grandTotal: netPayable,
        status: salaryRec?.status === 'PAID' ? 'PAID' : 'ISSUED',
        metadataJson: JSON.stringify({
          labourName: labour.fullName,
          labourCode: labour.labourCode,
          designation: labour.designation,
          cnicNumber: labour.cnicNumber,
          basicSalary: labour.monthlySalary,
          totalDaysInMonth: daysInMonth,
          presentDays,
          absentDays,
          leaveDays,
          dailyExpensesTotal,
          advanceDeducted,
          otherDeductions: othDed,
          netPayable,
        }),
        createdBy: req.user.username,
        items: { create: items.slice(1) }, // Keep clean additive items matching net payable
      },
      include: { items: true },
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'INVOICE',
      entityId: created.id,
      newValues: created,
      description: `Generated Labour Invoice ${created.invoiceNumber} for ${labour.fullName}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate B. Vehicle Expense Invoice
router.post('/generate/vehicle', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { vehicleId, month } = req.body;
    if (!vehicleId || !month) {
      return res.status(400).json({ error: 'Vehicle ID and month (YYYY-MM) are required' });
    }

    const vehicle = await prisma.vehicle.findUnique({
      where: { id: Number(vehicleId) },
      include: { driver: true },
    });
    if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

    const { start, end } = getMonthDateRange(month);
    const [kmLogs, dailyExp, monthlyExp, maintenance, driverExp, company] = await Promise.all([
      prisma.vehicleKilometerLog.findMany({ where: { vehicleId: vehicle.id, date: { gte: start, lte: end } } }),
      prisma.vehicleExpense.findMany({
        where: { vehicleId: vehicle.id, expenseScope: 'DAILY', date: { gte: start, lte: end } },
      }),
      prisma.vehicleExpense.findMany({
        where: { vehicleId: vehicle.id, expenseScope: 'MONTHLY', billingMonth: month },
      }),
      prisma.vehicleMaintenance.findMany({
        where: { vehicleId: vehicle.id, maintenanceDate: { gte: start, lte: end } },
      }),
      prisma.driverExpense.findMany({
        where: { vehicleId: vehicle.id, category: { not: 'ADVANCE' }, date: { gte: start, lte: end } },
      }),
      prisma.companySetting.findUnique({ where: { id: 1 } }),
    ]);

    const totalKm = kmLogs.reduce((s, k) => s + k.totalKm, 0);
    const fuelExpenses = dailyExp
      .filter((e) => e.category === 'DIESEL_PETROL')
      .reduce((s, e) => s + e.amount, 0);
    const repairingExpenses = dailyExp
      .filter((e) => ['REPAIRING', 'TYRE_EXPENSES'].includes(e.category))
      .reduce((s, e) => s + e.amount, 0);
    const otherDailyExpenses = dailyExp
      .filter((e) => !['DIESEL_PETROL', 'REPAIRING', 'TYRE_EXPENSES'].includes(e.category))
      .reduce((s, e) => s + e.amount, 0);
    const monthlyExpensesTotal = monthlyExp.reduce((s, e) => s + e.amount, 0);
    const maintenanceExpensesTotal = maintenance.reduce((s, m) => s + m.totalCost, 0);
    const driverExpensesTotal = driverExp.reduce((s, d) => s + d.amount, 0);

    const grandTotal =
      fuelExpenses +
      repairingExpenses +
      otherDailyExpenses +
      monthlyExpensesTotal +
      maintenanceExpensesTotal +
      driverExpensesTotal;

    const items = [
      { description: 'Fuel Expenses (Diesel / Petrol)', category: 'FUEL', quantity: 1, unitAmount: fuelExpenses, totalAmount: fuelExpenses },
      { description: 'Maintenance Expenses (Workshop)', category: 'MAINTENANCE', quantity: maintenance.length || 1, unitAmount: maintenanceExpensesTotal, totalAmount: maintenanceExpensesTotal },
      { description: 'Repairing & Tyre Expenses (Daily)', category: 'REPAIRING', quantity: 1, unitAmount: repairingExpenses, totalAmount: repairingExpenses },
      { description: 'Other Daily Expenses (Toll, Food, Oil, etc.)', category: 'DAILY', quantity: 1, unitAmount: otherDailyExpenses, totalAmount: otherDailyExpenses },
      { description: 'Monthly Fixed Expenses (Insurance, Tax, Rent, Salaries)', category: 'MONTHLY', quantity: monthlyExp.length || 1, unitAmount: monthlyExpensesTotal, totalAmount: monthlyExpensesTotal },
      { description: 'Driver Expenses Allocated to Vehicle', category: 'DRIVER', quantity: driverExp.length || 1, unitAmount: driverExpensesTotal, totalAmount: driverExpensesTotal },
    ].filter((i) => i.totalAmount > 0);

    if (items.length === 0) {
      items.push({ description: 'No expenses recorded for this vehicle in selected month', category: 'NONE', quantity: 1, unitAmount: 0, totalAmount: 0 });
    }

    const invoiceNumber = await nextInvoiceNumber(company?.invoicePrefix || 'AGT-INV');
    const created = await prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType: 'VEHICLE',
        billingPeriod: month,
        issueDate: new Date().toISOString().slice(0, 10),
        entityId: vehicle.id,
        entityName: vehicle.registrationNumber,
        subtotal: grandTotal,
        deductions: 0,
        grandTotal,
        status: 'ISSUED',
        metadataJson: JSON.stringify({
          registrationNumber: vehicle.registrationNumber,
          vehicleName: vehicle.vehicleName,
          make: vehicle.make,
          model: vehicle.model,
          driverName: vehicle.driver?.fullName || vehicle.driverName || '-',
          totalKm,
          fuelExpenses,
          maintenanceExpensesTotal,
          repairingExpenses,
          otherDailyExpenses,
          monthlyExpensesTotal,
          driverExpensesTotal,
        }),
        createdBy: req.user.username,
        items: { create: items },
      },
      include: { items: true },
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'INVOICE',
      entityId: created.id,
      newValues: created,
      description: `Generated Vehicle Invoice ${created.invoiceNumber} for ${vehicle.registrationNumber}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generate C. Monthly Company Expense Invoice OR D. Complete Monthly Transport Report
router.post('/generate/company', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { month, invoiceType = 'COMPANY_MONTHLY' } = req.body;
    if (!month) return res.status(400).json({ error: 'Month (YYYY-MM) is required' });

    const [summary, company] = await Promise.all([
      getAccountingSummary({ month }),
      prisma.companySetting.findUnique({ where: { id: 1 } }),
    ]);

    const items = [];
    if (invoiceType === 'MONTHLY_REPORT') {
      items.push({
        description: 'Total Transport Revenue (All Completed & Active Trips)',
        category: 'INCOME',
        quantity: 1,
        unitAmount: summary.totalIncome,
        totalAmount: summary.totalIncome,
      });
    }

    items.push(
      {
        description: 'Labour Expenses (Attendance Salaries + Daily/Other Expenses)',
        category: 'LABOUR',
        quantity: 1,
        unitAmount: summary.totalLabourExpenses,
        totalAmount: summary.totalLabourExpenses,
      },
      {
        description: 'Vehicle Daily Expenses (Fuel, Oil, Toll, Food, Daily Repairs)',
        category: 'VEHICLE_DAILY',
        quantity: 1,
        unitAmount: summary.breakdown.vehicle.dailyExpenses,
        totalAmount: summary.breakdown.vehicle.dailyExpenses,
      },
      {
        description: 'Vehicle Monthly Fixed Expenses (Insurance, Tax, Rent, Fixed Salaries)',
        category: 'VEHICLE_MONTHLY',
        quantity: 1,
        unitAmount: summary.breakdown.vehicle.monthlyExpenses,
        totalAmount: summary.breakdown.vehicle.monthlyExpenses,
      },
      {
        description: 'Vehicle Maintenance Expenses (Workshop & Parts)',
        category: 'MAINTENANCE',
        quantity: 1,
        unitAmount: summary.breakdown.vehicle.maintenanceRecords,
        totalAmount: summary.breakdown.vehicle.maintenanceRecords,
      },
      {
        description: 'Driver Expenses (Salaries + Allowances)',
        category: 'DRIVER',
        quantity: 1,
        unitAmount: summary.totalDriverExpenses,
        totalAmount: summary.totalDriverExpenses,
      },
      {
        description: 'Other Company Operating Expenses',
        category: 'OTHER',
        quantity: 1,
        unitAmount: summary.otherExpenses,
        totalAmount: summary.otherExpenses,
      }
    );

    const subtotal =
      invoiceType === 'MONTHLY_REPORT' ? summary.totalIncome : summary.totalOperatingExpenses;
    const deductions = invoiceType === 'MONTHLY_REPORT' ? summary.totalOperatingExpenses : 0;
    const grandTotal =
      invoiceType === 'MONTHLY_REPORT' ? summary.netProfit : summary.totalOperatingExpenses;

    const invoiceNumber = await nextInvoiceNumber(company?.invoicePrefix || 'AGT-INV');
    const created = await prisma.invoice.create({
      data: {
        invoiceNumber,
        invoiceType,
        billingPeriod: month,
        issueDate: new Date().toISOString().slice(0, 10),
        entityName: company?.companyName || 'ALI GOODS TRANSPORT',
        subtotal,
        deductions,
        grandTotal,
        status: 'ISSUED',
        metadataJson: JSON.stringify(summary),
        createdBy: req.user.username,
        items: { create: items },
      },
      include: { items: true },
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'INVOICE',
      entityId: created.id,
      newValues: created,
      description: `Generated ${invoiceType} invoice ${created.invoiceNumber} for ${month}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', authorizeRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await prisma.invoice.delete({ where: { id } });
    res.json({ message: 'Invoice deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
