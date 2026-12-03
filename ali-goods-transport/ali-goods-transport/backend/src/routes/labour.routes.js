import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { logAudit, syncTransaction, softDeleteTransaction } from '../lib/audit.js';
import { getMonthDateRange } from '../lib/accounting.js';

const router = express.Router();
router.use(authenticate);

// ─── LABOUR CRUD ───────────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  try {
    const { search = '', status = '' } = req.query;
    const where = {};
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { labourCode: { contains: search } },
        { cnicNumber: { contains: search } },
        { mobileNumber: { contains: search } },
        { designation: { contains: search } },
      ];
    }

    const list = await prisma.labour.findMany({
      where,
      include: {
        salaries: { orderBy: { month: 'desc' }, take: 1 },
        expenses: true,
      },
      orderBy: { id: 'desc' },
    });

    const today = new Date().toISOString().slice(0, 10);
    const weekStartDate = new Date();
    weekStartDate.setDate(weekStartDate.getDate() - 6);
    const weekStart = weekStartDate.toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;

    const enriched = list.map((l) => {
      const nonAdv = l.expenses.filter((e) => e.category !== 'ADVANCE');
      const dailyExpenseTotal = nonAdv
        .filter((e) => e.date === today)
        .reduce((s, e) => s + e.amount, 0);
      const weeklyExpenseTotal = nonAdv
        .filter((e) => e.date >= weekStart && e.date <= today)
        .reduce((s, e) => s + e.amount, 0);
      const monthlyExpenseTotal = nonAdv
        .filter((e) => e.date >= monthStart && e.date <= today)
        .reduce((s, e) => s + e.amount, 0);

      const latestSalary = l.salaries[0];
      const remainingSalary = latestSalary
        ? latestSalary.remainingSalary
        : Math.max(0, Number(l.monthlySalary || 0) - Number(l.advanceBalance || 0));

      return {
        ...l,
        expenses: undefined,
        dailyExpenseTotal,
        weeklyExpenseTotal,
        monthlyExpenseTotal,
        remainingSalary,
      };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const b = req.body;
    if (!b.fullName || !b.fatherName || !b.mobileNumber || !b.cnicNumber || !b.designation || !b.joiningDate) {
      return res.status(400).json({ error: 'All mandatory labour fields are required' });
    }

    const dupCnic = await prisma.labour.findUnique({ where: { cnicNumber: b.cnicNumber.trim() } });
    if (dupCnic) return res.status(409).json({ error: 'A labour member with this CNIC already exists' });

    const count = await prisma.labour.count();
    const labourCode = b.labourCode?.trim() || `LBR-${String(count + 1).padStart(3, '0')}`;
    const dupCode = await prisma.labour.findUnique({ where: { labourCode } });
    if (dupCode) return res.status(409).json({ error: 'Labour ID already exists' });

    const created = await prisma.labour.create({
      data: {
        labourCode,
        fullName: b.fullName.trim(),
        fatherName: b.fatherName.trim(),
        mobileNumber: b.mobileNumber.trim(),
        cnicNumber: b.cnicNumber.trim(),
        address: b.address || '',
        designation: b.designation.trim(),
        joiningDate: b.joiningDate,
        monthlySalary: Number(b.monthlySalary || 0),
        dailySalary: Number(b.dailySalary || 0),
        dailyFoodAllowance: Number(b.dailyFoodAllowance || 0),
        dailyOtherAllowance: Number(b.dailyOtherAllowance || 0),
        advanceBalance: Number(b.advanceBalance || 0),
        status: b.status || 'ACTIVE',
      },
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'LABOUR',
      entityId: created.id,
      newValues: created,
      description: `Added labour ${created.fullName} (${created.labourCode})`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.labour.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Labour record not found' });

    const b = req.body;
    const updated = await prisma.labour.update({
      where: { id },
      data: {
        fullName: b.fullName ?? oldVal.fullName,
        fatherName: b.fatherName ?? oldVal.fatherName,
        mobileNumber: b.mobileNumber ?? oldVal.mobileNumber,
        cnicNumber: b.cnicNumber ?? oldVal.cnicNumber,
        address: b.address ?? oldVal.address,
        designation: b.designation ?? oldVal.designation,
        joiningDate: b.joiningDate ?? oldVal.joiningDate,
        monthlySalary: b.monthlySalary !== undefined ? Number(b.monthlySalary) : oldVal.monthlySalary,
        dailySalary: b.dailySalary !== undefined ? Number(b.dailySalary) : oldVal.dailySalary,
        dailyFoodAllowance:
          b.dailyFoodAllowance !== undefined ? Number(b.dailyFoodAllowance) : oldVal.dailyFoodAllowance,
        dailyOtherAllowance:
          b.dailyOtherAllowance !== undefined ? Number(b.dailyOtherAllowance) : oldVal.dailyOtherAllowance,
        advanceBalance: b.advanceBalance !== undefined ? Number(b.advanceBalance) : oldVal.advanceBalance,
        status: b.status ?? oldVal.status,
      },
    });

    await logAudit({
      user: req.user,
      action: 'UPDATE',
      entityType: 'LABOUR',
      entityId: id,
      oldValues: oldVal,
      newValues: updated,
      description: `Updated labour ${updated.fullName}`,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', authorizeRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.labour.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Labour record not found' });

    await prisma.labour.delete({ where: { id } });
    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'LABOUR',
      entityId: id,
      oldValues: oldVal,
      description: `Deleted labour ${oldVal.fullName}`,
    });

    res.json({ message: 'Labour record deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ATTENDANCE ────────────────────────────────────────────────────────────────

router.get('/attendance/records', async (req, res) => {
  try {
    const { date, month, labourId } = req.query;
    const where = {};
    if (labourId) where.labourId = Number(labourId);
    if (date) where.date = date;
    else if (month) {
      const { start, end } = getMonthDateRange(month);
      where.date = { gte: start, lte: end };
    }

    const records = await prisma.labourAttendance.findMany({
      where,
      include: { labour: { select: { id: true, labourCode: true, fullName: true, designation: true } } },
      orderBy: [{ date: 'desc' }, { labourId: 'asc' }],
    });
    res.json(records);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/attendance/monthly-report', async (req, res) => {
  try {
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const { start, end, daysInMonth } = getMonthDateRange(month);

    const labours = await prisma.labour.findMany({
      include: {
        attendance: { where: { date: { gte: start, lte: end } } },
        expenses: { where: { date: { gte: start, lte: end }, category: { not: 'ADVANCE' } } },
        salaries: { where: { month } },
      },
      orderBy: { fullName: 'asc' },
    });

    const report = labours.map((l) => {
      const presentDays = l.attendance.filter((a) => a.status === 'PRESENT').length;
      const absentDays = l.attendance.filter((a) => a.status === 'ABSENT').length;
      const leaveDays = l.attendance.filter((a) => a.status === 'LEAVE').length;
      const dailyRate = l.dailySalary > 0 ? l.dailySalary : l.monthlySalary / daysInMonth;
      const calculatedEarnedSalary = Math.round((presentDays + leaveDays) * dailyRate);
      const dailyExpensesTotal = l.expenses.reduce((s, e) => s + e.amount, 0);

      return {
        labourId: l.id,
        labourCode: l.labourCode,
        fullName: l.fullName,
        designation: l.designation,
        monthlySalary: l.monthlySalary,
        dailySalary: dailyRate,
        daysInMonth,
        presentDays,
        absentDays,
        leaveDays,
        calculatedEarnedSalary,
        dailyExpensesTotal,
        advanceBalance: l.advanceBalance,
        salaryRecord: l.salaries[0] || null,
      };
    });

    res.json({ month, daysInMonth, report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/attendance/mark', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { entries } = req.body; // [{ labourId, date, status, notes }]
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'Attendance entries array is required' });
    }

    const results = [];
    for (const item of entries) {
      const record = await prisma.labourAttendance.upsert({
        where: {
          labourId_date: {
            labourId: Number(item.labourId),
            date: item.date,
          },
        },
        update: {
          status: item.status,
          notes: item.notes || null,
        },
        create: {
          labourId: Number(item.labourId),
          date: item.date,
          status: item.status,
          notes: item.notes || null,
        },
      });
      results.push(record);
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE',
      entityType: 'LABOUR_ATTENDANCE',
      newValues: { count: results.length, date: entries[0]?.date },
      description: `Marked attendance for ${results.length} labour record(s)`,
    });

    res.json({ updated: results.length, records: results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── LABOUR EXPENSES & ADVANCES ────────────────────────────────────────────────

router.get('/expenses/list', async (req, res) => {
  try {
    const { labourId, startDate, endDate, category } = req.query;
    const where = {};
    if (labourId) where.labourId = Number(labourId);
    if (category) where.category = category;
    if (startDate || endDate) {
      where.date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const list = await prisma.labourExpense.findMany({
      where,
      include: { labour: { select: { id: true, labourCode: true, fullName: true } } },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/expenses', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { labourId, date, category, amount, description } = req.body;
    if (!labourId || !date || !category || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Labour, date, category, and positive amount are required' });
    }

    const labour = await prisma.labour.findUnique({ where: { id: Number(labourId) } });
    if (!labour) return res.status(404).json({ error: 'Labour not found' });

    const created = await prisma.labourExpense.create({
      data: {
        labourId: Number(labourId),
        date,
        category,
        amount: Number(amount),
        description: description || null,
      },
      include: { labour: true },
    });

    if (category === 'ADVANCE') {
      // Advance increases advanceBalance and is NOT added as an EXPENSE transaction (prevents double counting!)
      await prisma.labour.update({
        where: { id: labour.id },
        data: { advanceBalance: { increment: Number(amount) } },
      });
    } else {
      await syncTransaction({
        sourceModule: 'LABOUR_EXPENSE',
        sourceId: created.id,
        date,
        type: 'EXPENSE',
        category: `LABOUR_${category}`,
        subCategory: category,
        labourId: labour.id,
        amount: Number(amount),
        description: `${labour.fullName} - ${category}: ${description || ''}`.trim(),
        createdBy: req.user.username,
      });
    }

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'LABOUR_EXPENSE',
      entityId: created.id,
      newValues: created,
      description: `Recorded ${category} of PKR ${amount} for ${labour.fullName}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/expenses/:expenseId', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const expenseId = Number(req.params.expenseId);
    const existing = await prisma.labourExpense.findUnique({ where: { id: expenseId } });
    if (!existing) return res.status(404).json({ error: 'Expense not found' });

    await prisma.labourExpense.delete({ where: { id: expenseId } });
    if (existing.category === 'ADVANCE') {
      await prisma.labour.update({
        where: { id: existing.labourId },
        data: { advanceBalance: { decrement: existing.amount } },
      });
    } else {
      await softDeleteTransaction('LABOUR_EXPENSE', expenseId);
    }

    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'LABOUR_EXPENSE',
      entityId: expenseId,
      oldValues: existing,
      description: `Deleted labour expense #${expenseId}`,
    });

    res.json({ message: 'Expense deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── LABOUR SALARIES (AUTOMATIC ATTENDANCE-BASED CALCULATION) ──────────────────

router.get('/salaries/list', async (req, res) => {
  try {
    const { month, labourId } = req.query;
    const where = {};
    if (month) where.month = month;
    if (labourId) where.labourId = Number(labourId);

    const list = await prisma.labourSalary.findMany({
      where,
      include: { labour: true },
      orderBy: [{ month: 'desc' }, { id: 'desc' }],
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/salaries/calculate', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const {
      labourId,
      month,
      advanceDeducted = 0,
      otherDeductions = 0,
      bonus = 0,
      paidAmount = 0,
      paidDate = null,
      notes = '',
    } = req.body;

    if (!labourId || !month) {
      return res.status(400).json({ error: 'Labour ID and month (YYYY-MM) are required' });
    }

    const labour = await prisma.labour.findUnique({ where: { id: Number(labourId) } });
    if (!labour) return res.status(404).json({ error: 'Labour not found' });

    const { start, end, daysInMonth } = getMonthDateRange(month);
    const attendance = await prisma.labourAttendance.findMany({
      where: { labourId: labour.id, date: { gte: start, lte: end } },
    });

    const presentDays = attendance.filter((a) => a.status === 'PRESENT').length;
    const absentDays = attendance.filter((a) => a.status === 'ABSENT').length;
    const leaveDays = attendance.filter((a) => a.status === 'LEAVE').length;

    const dailyRate = labour.dailySalary > 0 ? labour.dailySalary : labour.monthlySalary / daysInMonth;
    // If attendance records exist for the month, calculate by attendance; otherwise default to 0 present days unless user recorded attendance
    const payableDays = presentDays + leaveDays;
    const earnedSalary = Math.round(payableDays * dailyRate);

    const expenses = await prisma.labourExpense.findMany({
      where: {
        labourId: labour.id,
        date: { gte: start, lte: end },
        category: { not: 'ADVANCE' },
      },
    });
    const dailyExpensesTotal = expenses.reduce((s, e) => s + e.amount, 0);

    const existingSalary = await prisma.labourSalary.findUnique({
      where: { labourId_month: { labourId: labour.id, month } },
    });

    const advDed = Number(advanceDeducted || 0);
    const othDed = Number(otherDeductions || 0);
    const bonusAmt = Number(bonus || 0);
    const paidAmt = Number(paidAmount || 0);

    const netPayable = Math.max(0, earnedSalary + bonusAmt - advDed - othDed);
    const remainingSalary = Math.max(0, netPayable - paidAmt);
    const status = paidAmt >= netPayable && netPayable > 0 ? 'PAID' : paidAmt > 0 ? 'PARTIAL' : 'PENDING';

    // Adjust advanceBalance safely if advanceDeducted changed
    const prevAdvDed = existingSalary ? Number(existingSalary.advanceDeducted || 0) : 0;
    const advDelta = advDed - prevAdvDed;
    if (advDelta !== 0) {
      await prisma.labour.update({
        where: { id: labour.id },
        data: { advanceBalance: Math.max(0, Number(labour.advanceBalance || 0) - advDelta) },
      });
    }

    const saved = await prisma.labourSalary.upsert({
      where: { labourId_month: { labourId: labour.id, month } },
      update: {
        basicSalary: labour.monthlySalary,
        totalDaysInMonth: daysInMonth,
        presentDays,
        absentDays,
        leaveDays,
        earnedSalary,
        dailyExpensesTotal,
        advanceDeducted: advDed,
        otherDeductions: othDed,
        bonus: bonusAmt,
        netPayable,
        paidAmount: paidAmt,
        remainingSalary,
        status,
        paidDate: paidDate || (paidAmt > 0 ? new Date().toISOString().slice(0, 10) : null),
        notes,
      },
      create: {
        labourId: labour.id,
        month,
        basicSalary: labour.monthlySalary,
        totalDaysInMonth: daysInMonth,
        presentDays,
        absentDays,
        leaveDays,
        earnedSalary,
        dailyExpensesTotal,
        advanceDeducted: advDed,
        otherDeductions: othDed,
        bonus: bonusAmt,
        netPayable,
        paidAmount: paidAmt,
        remainingSalary,
        status,
        paidDate: paidDate || (paidAmt > 0 ? new Date().toISOString().slice(0, 10) : null),
        notes,
      },
      include: { labour: true },
    });

    // Record gross earned salary (minus other deductions) in central ledger, NEVER double-counting advance
    const ledgerAmount = Math.max(0, earnedSalary + bonusAmt - othDed);
    await syncTransaction({
      sourceModule: 'LABOUR_SALARY',
      sourceId: saved.id,
      date: saved.paidDate || end,
      type: 'EXPENSE',
      category: 'LABOUR_SALARY',
      labourId: labour.id,
      amount: ledgerAmount,
      description: `Salary for ${labour.fullName} (${month}) - ${presentDays} present days`,
      createdBy: req.user.username,
    });

    await logAudit({
      user: req.user,
      action: existingSalary ? 'UPDATE' : 'CREATE',
      entityType: 'LABOUR_SALARY',
      entityId: saved.id,
      newValues: saved,
      description: `Processed salary for ${labour.fullName} (${month}): Net Payable PKR ${netPayable}`,
    });

    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
