import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { logAudit, syncTransaction, softDeleteTransaction } from '../lib/audit.js';
import { getMonthDateRange } from '../lib/accounting.js';

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    const { search = '', status = '' } = req.query;
    const where = {};
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { driverCode: { contains: search } },
        { cnic: { contains: search } },
        { phoneNumber: { contains: search } },
      ];
    }

    const drivers = await prisma.driver.findMany({
      where,
      include: {
        vehicles: { select: { id: true, registrationNumber: true, vehicleName: true } },
        salaries: { orderBy: { month: 'desc' }, take: 1 },
        expenses: true,
      },
      orderBy: { id: 'desc' },
    });

    const enriched = drivers.map((d) => {
      const totalNonAdvanceExpenses = d.expenses
        .filter((e) => e.category !== 'ADVANCE')
        .reduce((s, e) => s + e.amount, 0);
      const latestSalary = d.salaries[0];
      return {
        ...d,
        expenses: undefined,
        assignedVehicle: d.vehicles[0] || null,
        totalExpenses: totalNonAdvanceExpenses,
        latestSalaryStatus: latestSalary?.status || 'PENDING',
        latestRemainingSalary:
          latestSalary?.remainingSalary ?? Math.max(0, d.monthlySalary - d.advanceBalance),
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
    if (!b.fullName || !b.phoneNumber || !b.cnic || !b.joiningDate) {
      return res.status(400).json({ error: 'Driver name, phone, CNIC, and joining date are required' });
    }

    const dup = await prisma.driver.findUnique({ where: { cnic: b.cnic.trim() } });
    if (dup) return res.status(409).json({ error: 'Driver with this CNIC already exists' });

    const count = await prisma.driver.count();
    const driverCode = b.driverCode?.trim() || `DRV-${String(count + 1).padStart(3, '0')}`;

    const created = await prisma.driver.create({
      data: {
        driverCode,
        fullName: b.fullName.trim(),
        phoneNumber: b.phoneNumber.trim(),
        cnic: b.cnic.trim(),
        licenseNumber: b.licenseNumber || null,
        address: b.address || '',
        monthlySalary: Number(b.monthlySalary || 0),
        joiningDate: b.joiningDate,
        advanceBalance: Number(b.advanceBalance || 0),
        status: b.status || 'ACTIVE',
      },
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'DRIVER',
      entityId: created.id,
      newValues: created,
      description: `Added driver ${created.fullName} (${created.driverCode})`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.driver.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Driver not found' });

    const b = req.body;
    const updated = await prisma.driver.update({
      where: { id },
      data: {
        fullName: b.fullName ?? oldVal.fullName,
        phoneNumber: b.phoneNumber ?? oldVal.phoneNumber,
        cnic: b.cnic ?? oldVal.cnic,
        licenseNumber: b.licenseNumber !== undefined ? b.licenseNumber : oldVal.licenseNumber,
        address: b.address ?? oldVal.address,
        monthlySalary: b.monthlySalary !== undefined ? Number(b.monthlySalary) : oldVal.monthlySalary,
        joiningDate: b.joiningDate ?? oldVal.joiningDate,
        advanceBalance: b.advanceBalance !== undefined ? Number(b.advanceBalance) : oldVal.advanceBalance,
        status: b.status ?? oldVal.status,
      },
    });

    await logAudit({
      user: req.user,
      action: 'UPDATE',
      entityType: 'DRIVER',
      entityId: id,
      oldValues: oldVal,
      newValues: updated,
      description: `Updated driver ${updated.fullName}`,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', authorizeRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.driver.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Driver not found' });

    await prisma.driver.delete({ where: { id } });
    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'DRIVER',
      entityId: id,
      oldValues: oldVal,
      description: `Deleted driver ${oldVal.fullName}`,
    });

    res.json({ message: 'Driver deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Driver Expenses & Advances
router.get('/expenses/list', async (req, res) => {
  try {
    const { driverId, startDate, endDate } = req.query;
    const where = {};
    if (driverId) where.driverId = Number(driverId);
    if (startDate || endDate) {
      where.date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const list = await prisma.driverExpense.findMany({
      where,
      include: {
        driver: { select: { id: true, driverCode: true, fullName: true } },
        vehicle: { select: { id: true, registrationNumber: true } },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/expenses', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { driverId, vehicleId, date, category, amount, description } = req.body;
    if (!driverId || !date || !category || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Driver, date, category, and positive amount are required' });
    }

    const driver = await prisma.driver.findUnique({ where: { id: Number(driverId) } });
    if (!driver) return res.status(404).json({ error: 'Driver not found' });

    const created = await prisma.driverExpense.create({
      data: {
        driverId: driver.id,
        vehicleId: vehicleId ? Number(vehicleId) : null,
        date,
        category,
        amount: Number(amount),
        description: description || null,
      },
      include: { driver: true, vehicle: true },
    });

    if (category === 'ADVANCE') {
      await prisma.driver.update({
        where: { id: driver.id },
        data: { advanceBalance: { increment: Number(amount) } },
      });
    } else {
      await syncTransaction({
        sourceModule: 'DRIVER_EXPENSE',
        sourceId: created.id,
        date,
        type: 'EXPENSE',
        category: `DRIVER_${category}`,
        driverId: driver.id,
        vehicleId: vehicleId ? Number(vehicleId) : null,
        amount: Number(amount),
        description: `Driver ${driver.fullName} - ${category}: ${description || ''}`.trim(),
        createdBy: req.user.username,
      });
    }

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'DRIVER_EXPENSE',
      entityId: created.id,
      newValues: created,
      description: `Recorded driver ${category} PKR ${amount} for ${driver.fullName}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/expenses/:expenseId', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const expenseId = Number(req.params.expenseId);
    const existing = await prisma.driverExpense.findUnique({ where: { id: expenseId } });
    if (!existing) return res.status(404).json({ error: 'Driver expense not found' });

    await prisma.driverExpense.delete({ where: { id: expenseId } });
    if (existing.category === 'ADVANCE') {
      await prisma.driver.update({
        where: { id: existing.driverId },
        data: { advanceBalance: { decrement: existing.amount } },
      });
    } else {
      await softDeleteTransaction('DRIVER_EXPENSE', expenseId);
    }

    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'DRIVER_EXPENSE',
      entityId: expenseId,
      oldValues: existing,
      description: `Deleted driver expense #${expenseId}`,
    });

    res.json({ message: 'Deleted driver expense' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Driver Salaries
router.get('/salaries/list', async (req, res) => {
  try {
    const { month, driverId } = req.query;
    const where = {};
    if (month) where.month = month;
    if (driverId) where.driverId = Number(driverId);

    const list = await prisma.driverSalary.findMany({
      where,
      include: { driver: { include: { vehicles: true } } },
      orderBy: [{ month: 'desc' }, { id: 'desc' }],
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/salaries/process', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const {
      driverId,
      month,
      advanceDeducted = 0,
      otherDeductions = 0,
      bonus = 0,
      paidAmount = 0,
      paidDate = null,
      notes = '',
    } = req.body;

    if (!driverId || !month) {
      return res.status(400).json({ error: 'Driver ID and month (YYYY-MM) are required' });
    }

    const driver = await prisma.driver.findUnique({ where: { id: Number(driverId) } });
    if (!driver) return res.status(404).json({ error: 'Driver not found' });

    const existing = await prisma.driverSalary.findUnique({
      where: { driverId_month: { driverId: driver.id, month } },
    });

    const advDed = Number(advanceDeducted || 0);
    const othDed = Number(otherDeductions || 0);
    const bonusAmt = Number(bonus || 0);
    const paidAmt = Number(paidAmount || 0);
    const basicSalary = Number(driver.monthlySalary || 0);

    const netPayable = Math.max(0, basicSalary + bonusAmt - advDed - othDed);
    const remainingSalary = Math.max(0, netPayable - paidAmt);
    const status = paidAmt >= netPayable && netPayable > 0 ? 'PAID' : paidAmt > 0 ? 'PARTIAL' : 'PENDING';

    const prevAdvDed = existing ? Number(existing.advanceDeducted || 0) : 0;
    const advDelta = advDed - prevAdvDed;
    if (advDelta !== 0) {
      await prisma.driver.update({
        where: { id: driver.id },
        data: { advanceBalance: Math.max(0, Number(driver.advanceBalance || 0) - advDelta) },
      });
    }

    const { end } = getMonthDateRange(month);
    const saved = await prisma.driverSalary.upsert({
      where: { driverId_month: { driverId: driver.id, month } },
      update: {
        basicSalary,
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
        driverId: driver.id,
        month,
        basicSalary,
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
      include: { driver: true },
    });

    const ledgerAmount = Math.max(0, basicSalary + bonusAmt - othDed);
    await syncTransaction({
      sourceModule: 'DRIVER_SALARY',
      sourceId: saved.id,
      date: saved.paidDate || end,
      type: 'EXPENSE',
      category: 'DRIVER_SALARY',
      driverId: driver.id,
      amount: ledgerAmount,
      description: `Driver salary for ${driver.fullName} (${month})`,
      createdBy: req.user.username,
    });

    await logAudit({
      user: req.user,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'DRIVER_SALARY',
      entityId: saved.id,
      newValues: saved,
      description: `Processed driver salary for ${driver.fullName} (${month})`,
    });

    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
