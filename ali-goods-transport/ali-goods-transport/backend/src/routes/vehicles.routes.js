import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { logAudit, syncTransaction, softDeleteTransaction } from '../lib/audit.js';

const router = express.Router();
router.use(authenticate);

// ─── VEHICLES CRUD ─────────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  try {
    const { search = '', status = '' } = req.query;
    const where = {};
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { registrationNumber: { contains: search } },
        { vehicleName: { contains: search } },
        { vehicleCode: { contains: search } },
        { make: { contains: search } },
        { model: { contains: search } },
        { driverName: { contains: search } },
      ];
    }

    const today = new Date().toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const yearStart = `${today.slice(0, 4)}-01-01`;

    const vehicles = await prisma.vehicle.findMany({
      where,
      include: {
        driver: { select: { id: true, fullName: true, phoneNumber: true } },
        kilometerLogs: true,
        expenses: true,
        maintenance: true,
      },
      orderBy: { id: 'desc' },
    });

    const enriched = vehicles.map((v) => {
      const dailyKm = v.kilometerLogs
        .filter((k) => k.date === today)
        .reduce((s, k) => s + k.totalKm, 0);
      const weeklyKm = v.kilometerLogs
        .filter((k) => k.date >= weekAgo && k.date <= today)
        .reduce((s, k) => s + k.totalKm, 0);
      const monthlyKm = v.kilometerLogs
        .filter((k) => k.date >= monthStart && k.date <= today)
        .reduce((s, k) => s + k.totalKm, 0);
      const yearlyKm = v.kilometerLogs
        .filter((k) => k.date >= yearStart && k.date <= today)
        .reduce((s, k) => s + k.totalKm, 0);
      const lifetimeKm = v.kilometerLogs.reduce((s, k) => s + k.totalKm, 0);

      const totalDailyExpenses = v.expenses
        .filter((e) => e.expenseScope === 'DAILY')
        .reduce((s, e) => s + e.amount, 0);
      const totalMonthlyExpenses = v.expenses
        .filter((e) => e.expenseScope === 'MONTHLY')
        .reduce((s, e) => s + e.amount, 0);
      const totalMaintenanceCost = v.maintenance.reduce((s, m) => s + m.totalCost, 0);

      return {
        ...v,
        kilometerLogs: undefined,
        expenses: undefined,
        maintenance: undefined,
        driverName: v.driver?.fullName || v.driverName || '-',
        kmStats: { dailyKm, weeklyKm, monthlyKm, yearlyKm, lifetimeKm },
        expenseStats: { totalDailyExpenses, totalMonthlyExpenses, totalMaintenanceCost },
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
    if (!b.registrationNumber || !b.vehicleName || !b.vehicleType || !b.chassisNumber || !b.engineNumber) {
      return res.status(400).json({
        error: 'Registration number, vehicle name, type, chassis number, and engine number are required',
      });
    }

    const reg = b.registrationNumber.trim().toUpperCase();
    const dupReg = await prisma.vehicle.findUnique({ where: { registrationNumber: reg } });
    if (dupReg) return res.status(409).json({ error: 'Vehicle registration number already exists' });

    const count = await prisma.vehicle.count();
    const vehicleCode = b.vehicleCode?.trim() || `VEH-${String(count + 1).padStart(3, '0')}`;

    let resolvedDriverName = b.driverName || null;
    if (b.driverId) {
      const drv = await prisma.driver.findUnique({ where: { id: Number(b.driverId) } });
      if (drv) resolvedDriverName = drv.fullName;
    }

    const startOdo = Number(b.startingOdometer || 0);
    const currOdo = Number(b.currentOdometer ?? startOdo);
    if (currOdo < startOdo) {
      return res.status(400).json({ error: 'Current odometer cannot be less than starting odometer' });
    }

    const created = await prisma.vehicle.create({
      data: {
        vehicleCode,
        registrationNumber: reg,
        vehicleName: b.vehicleName.trim(),
        vehicleType: b.vehicleType.trim(),
        model: b.model || '',
        make: b.make || '',
        chassisNumber: b.chassisNumber.trim(),
        engineNumber: b.engineNumber.trim(),
        purchaseDate: b.purchaseDate || new Date().toISOString().slice(0, 10),
        purchasePrice: Number(b.purchasePrice || 0),
        driverId: b.driverId ? Number(b.driverId) : null,
        driverName: resolvedDriverName,
        startingOdometer: startOdo,
        currentOdometer: currOdo,
        status: b.status || 'ACTIVE',
      },
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'VEHICLE',
      entityId: created.id,
      newValues: created,
      description: `Added vehicle ${created.registrationNumber} (${created.vehicleName})`,
    });

    res.status(201).json(created);
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Duplicate registration, chassis, or engine number' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.vehicle.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Vehicle not found' });

    const b = req.body;
    let resolvedDriverName = b.driverName !== undefined ? b.driverName : oldVal.driverName;
    if (b.driverId) {
      const drv = await prisma.driver.findUnique({ where: { id: Number(b.driverId) } });
      if (drv) resolvedDriverName = drv.fullName;
    }

    const updated = await prisma.vehicle.update({
      where: { id },
      data: {
        registrationNumber: b.registrationNumber ? b.registrationNumber.trim().toUpperCase() : oldVal.registrationNumber,
        vehicleName: b.vehicleName ?? oldVal.vehicleName,
        vehicleType: b.vehicleType ?? oldVal.vehicleType,
        model: b.model ?? oldVal.model,
        make: b.make ?? oldVal.make,
        chassisNumber: b.chassisNumber ?? oldVal.chassisNumber,
        engineNumber: b.engineNumber ?? oldVal.engineNumber,
        purchaseDate: b.purchaseDate ?? oldVal.purchaseDate,
        purchasePrice: b.purchasePrice !== undefined ? Number(b.purchasePrice) : oldVal.purchasePrice,
        driverId: b.driverId !== undefined ? (b.driverId ? Number(b.driverId) : null) : oldVal.driverId,
        driverName: resolvedDriverName,
        startingOdometer:
          b.startingOdometer !== undefined ? Number(b.startingOdometer) : oldVal.startingOdometer,
        currentOdometer:
          b.currentOdometer !== undefined ? Number(b.currentOdometer) : oldVal.currentOdometer,
        status: b.status ?? oldVal.status,
      },
    });

    await logAudit({
      user: req.user,
      action: 'UPDATE',
      entityType: 'VEHICLE',
      entityId: id,
      oldValues: oldVal,
      newValues: updated,
      description: `Updated vehicle ${updated.registrationNumber}`,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', authorizeRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.vehicle.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Vehicle not found' });

    await prisma.vehicle.delete({ where: { id } });
    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'VEHICLE',
      entityId: id,
      oldValues: oldVal,
      description: `Deleted vehicle ${oldVal.registrationNumber}`,
    });
    res.json({ message: 'Vehicle deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Cannot delete vehicle linked to trips; mark it INACTIVE instead.' });
  }
});

// ─── KILOMETER TRACKING ────────────────────────────────────────────────────────

router.get('/km-logs/list', async (req, res) => {
  try {
    const { vehicleId, startDate, endDate } = req.query;
    const where = {};
    if (vehicleId) where.vehicleId = Number(vehicleId);
    if (startDate || endDate) {
      where.date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const logs = await prisma.vehicleKilometerLog.findMany({
      where,
      include: { vehicle: { select: { id: true, registrationNumber: true, vehicleName: true } } },
      orderBy: [{ date: 'desc' }, { endingKm: 'desc' }],
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/km-logs', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { vehicleId, date, startingKm, endingKm, driverId, driverName, route, tripDetails } = req.body;
    if (!vehicleId || !date || startingKm === undefined || endingKm === undefined) {
      return res.status(400).json({ error: 'Vehicle, date, starting KM, and ending KM are required' });
    }

    const sKm = Number(startingKm);
    const eKm = Number(endingKm);
    if (eKm <= sKm) {
      return res.status(400).json({ error: 'Ending kilometer must be greater than starting kilometer' });
    }

    const vehicle = await prisma.vehicle.findUnique({ where: { id: Number(vehicleId) } });
    if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

    if (sKm < vehicle.startingOdometer) {
      return res.status(400).json({
        error: `Starting KM (${sKm}) cannot be lower than vehicle starting odometer (${vehicle.startingOdometer})`,
      });
    }

    // Prevent overlapping or duplicate odometer ranges for the same vehicle
    const overlapping = await prisma.vehicleKilometerLog.findFirst({
      where: {
        vehicleId: vehicle.id,
        OR: [
          { startingKm: sKm, endingKm: eKm, date },
          { AND: [{ startingKm: { lt: eKm } }, { endingKm: { gt: sKm } }] },
        ],
      },
    });
    if (overlapping) {
      return res.status(409).json({
        error: `Odometer reading (${sKm} - ${eKm}) overlaps or duplicates an existing log (${overlapping.startingKm} - ${overlapping.endingKm} on ${overlapping.date})`,
      });
    }

    const totalKm = eKm - sKm;
    const created = await prisma.vehicleKilometerLog.create({
      data: {
        vehicleId: vehicle.id,
        date,
        startingKm: sKm,
        endingKm: eKm,
        totalKm,
        driverId: driverId ? Number(driverId) : vehicle.driverId,
        driverName: driverName || vehicle.driverName,
        route: route || null,
        tripDetails: tripDetails || null,
      },
      include: { vehicle: true },
    });

    if (eKm > vehicle.currentOdometer) {
      await prisma.vehicle.update({
        where: { id: vehicle.id },
        data: { currentOdometer: eKm },
      });
    }

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'VEHICLE_KM_LOG',
      entityId: created.id,
      newValues: created,
      description: `Logged ${totalKm} KM for ${vehicle.registrationNumber}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/km-logs/:logId', authorizeRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const logId = Number(req.params.logId);
    const existing = await prisma.vehicleKilometerLog.findUnique({ where: { id: logId } });
    if (!existing) return res.status(404).json({ error: 'KM log not found' });

    await prisma.vehicleKilometerLog.delete({ where: { id: logId } });
    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'VEHICLE_KM_LOG',
      entityId: logId,
      oldValues: existing,
      description: `Deleted KM log #${logId}`,
    });
    res.json({ message: 'KM log deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── VEHICLE DAILY & MONTHLY EXPENSES ──────────────────────────────────────────

router.get('/expenses/list', async (req, res) => {
  try {
    const { vehicleId, expenseScope, category, startDate, endDate, billingMonth } = req.query;
    const where = {};
    if (vehicleId) where.vehicleId = Number(vehicleId);
    if (expenseScope) where.expenseScope = expenseScope;
    if (category) where.category = category;
    if (billingMonth) where.billingMonth = billingMonth;
    if (startDate || endDate) {
      where.date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const expenses = await prisma.vehicleExpense.findMany({
      where,
      include: {
        vehicle: { select: { id: true, registrationNumber: true, vehicleName: true } },
        trip: { select: { id: true, tripCode: true } },
      },
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });
    res.json(expenses);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post(
  '/expenses',
  authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'),
  upload.single('receipt'),
  async (req, res) => {
    try {
      const {
        vehicleId,
        date,
        expenseScope = 'DAILY',
        category,
        amount,
        description,
        isRecurringAllocated = 'false',
        billingMonth,
        tripId,
      } = req.body;

      if (!vehicleId || !date || !category || Number(amount) <= 0) {
        return res.status(400).json({ error: 'Vehicle, date, category, and positive amount are required' });
      }

      const vehicle = await prisma.vehicle.findUnique({ where: { id: Number(vehicleId) } });
      if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

      const effectiveMonth = expenseScope === 'MONTHLY' ? billingMonth || date.slice(0, 7) : null;

      // Prevent duplicate monthly fixed expenses for the same vehicle, category, and billingMonth
      if (expenseScope === 'MONTHLY') {
        const dup = await prisma.vehicleExpense.findFirst({
          where: {
            vehicleId: vehicle.id,
            expenseScope: 'MONTHLY',
            category,
            billingMonth: effectiveMonth,
          },
        });
        if (dup) {
          return res.status(409).json({
            error: `Monthly expense "${category}" for ${vehicle.registrationNumber} in ${effectiveMonth} is already recorded (preventing duplicate fixed expenses).`,
          });
        }
      }

      const receiptPath = req.file ? `/uploads/receipts/${req.file.filename}` : null;

      const created = await prisma.vehicleExpense.create({
        data: {
          vehicleId: vehicle.id,
          date,
          expenseScope,
          category,
          amount: Number(amount),
          description: description || null,
          receiptPath,
          isRecurringAllocated: isRecurringAllocated === true || isRecurringAllocated === 'true',
          billingMonth: effectiveMonth,
          tripId: tripId ? Number(tripId) : null,
        },
        include: { vehicle: true },
      });

      const sourceModule =
        expenseScope === 'MONTHLY' ? 'VEHICLE_MONTHLY_EXPENSE' : 'VEHICLE_DAILY_EXPENSE';

      await syncTransaction({
        sourceModule,
        sourceId: created.id,
        date,
        type: 'EXPENSE',
        category,
        subCategory: expenseScope,
        vehicleId: vehicle.id,
        tripId: tripId ? Number(tripId) : null,
        amount: Number(amount),
        description: `${vehicle.registrationNumber} (${expenseScope}) - ${category}: ${description || ''}`.trim(),
        createdBy: req.user.username,
      });

      await logAudit({
        user: req.user,
        action: 'CREATE',
        entityType: sourceModule,
        entityId: created.id,
        newValues: created,
        description: `Recorded ${expenseScope} expense ${category} PKR ${amount} for ${vehicle.registrationNumber}`,
      });

      res.status(201).json(created);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

router.put(
  '/expenses/:expenseId',
  authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'),
  upload.single('receipt'),
  async (req, res) => {
    try {
      const expenseId = Number(req.params.expenseId);
      const oldVal = await prisma.vehicleExpense.findUnique({
        where: { id: expenseId },
        include: { vehicle: true },
      });
      if (!oldVal) return res.status(404).json({ error: 'Vehicle expense not found' });

      const b = req.body;
      const receiptPath = req.file ? `/uploads/receipts/${req.file.filename}` : oldVal.receiptPath;
      const updated = await prisma.vehicleExpense.update({
        where: { id: expenseId },
        data: {
          date: b.date ?? oldVal.date,
          category: b.category ?? oldVal.category,
          amount: b.amount !== undefined ? Number(b.amount) : oldVal.amount,
          description: b.description !== undefined ? b.description : oldVal.description,
          receiptPath,
          billingMonth: b.billingMonth !== undefined ? b.billingMonth : oldVal.billingMonth,
        },
        include: { vehicle: true },
      });

      const sourceModule =
        updated.expenseScope === 'MONTHLY' ? 'VEHICLE_MONTHLY_EXPENSE' : 'VEHICLE_DAILY_EXPENSE';
      await syncTransaction({
        sourceModule,
        sourceId: updated.id,
        date: updated.date,
        type: 'EXPENSE',
        category: updated.category,
        subCategory: updated.expenseScope,
        vehicleId: updated.vehicleId,
        tripId: updated.tripId,
        amount: updated.amount,
        description: `${updated.vehicle.registrationNumber} (${updated.expenseScope}) - ${updated.category}: ${updated.description || ''}`.trim(),
        createdBy: req.user.username,
      });

      await logAudit({
        user: req.user,
        action: 'UPDATE',
        entityType: sourceModule,
        entityId: expenseId,
        oldValues: oldVal,
        newValues: updated,
        description: `Updated vehicle expense #${expenseId}`,
      });

      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

router.delete('/expenses/:expenseId', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const expenseId = Number(req.params.expenseId);
    const existing = await prisma.vehicleExpense.findUnique({ where: { id: expenseId } });
    if (!existing) return res.status(404).json({ error: 'Vehicle expense not found' });

    await prisma.vehicleExpense.delete({ where: { id: expenseId } });
    const sourceModule =
      existing.expenseScope === 'MONTHLY' ? 'VEHICLE_MONTHLY_EXPENSE' : 'VEHICLE_DAILY_EXPENSE';
    await softDeleteTransaction(sourceModule, expenseId);

    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: sourceModule,
      entityId: expenseId,
      oldValues: existing,
      description: `Deleted vehicle expense #${expenseId}`,
    });

    res.json({ message: 'Vehicle expense deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── VEHICLE MAINTENANCE ───────────────────────────────────────────────────────

router.get('/maintenance/list', async (req, res) => {
  try {
    const { vehicleId, startDate, endDate } = req.query;
    const where = {};
    if (vehicleId) where.vehicleId = Number(vehicleId);
    if (startDate || endDate) {
      where.maintenanceDate = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const list = await prisma.vehicleMaintenance.findMany({
      where,
      include: { vehicle: { select: { id: true, registrationNumber: true, vehicleName: true, currentOdometer: true } } },
      orderBy: [{ maintenanceDate: 'desc' }, { id: 'desc' }],
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/maintenance', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const b = req.body;
    if (!b.vehicleId || !b.maintenanceDate || !b.maintenanceType || !b.workshopName) {
      return res.status(400).json({
        error: 'Vehicle, maintenance date, type, and workshop name are required',
      });
    }

    const vehicle = await prisma.vehicle.findUnique({ where: { id: Number(b.vehicleId) } });
    if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

    const partsCost = Number(b.partsCost || 0);
    const labourCharges = Number(b.labourCharges || 0);
    const totalCost = b.totalCost !== undefined && b.totalCost !== '' ? Number(b.totalCost) : partsCost + labourCharges;

    const created = await prisma.vehicleMaintenance.create({
      data: {
        vehicleId: vehicle.id,
        maintenanceDate: b.maintenanceDate,
        maintenanceType: b.maintenanceType.trim(),
        workshopName: b.workshopName.trim(),
        partsDetails: b.partsDetails || null,
        partsCost,
        labourCharges,
        totalCost,
        odometerAtService: b.odometerAtService ? Number(b.odometerAtService) : vehicle.currentOdometer,
        nextServiceDate: b.nextServiceDate || null,
        nextServiceKm: b.nextServiceKm ? Number(b.nextServiceKm) : null,
        status: b.status || 'COMPLETED',
        notes: b.notes || null,
      },
      include: { vehicle: true },
    });

    await syncTransaction({
      sourceModule: 'MAINTENANCE',
      sourceId: created.id,
      date: b.maintenanceDate,
      type: 'EXPENSE',
      category: 'VEHICLE_MAINTENANCE',
      vehicleId: vehicle.id,
      amount: totalCost,
      description: `${vehicle.registrationNumber} - ${b.maintenanceType} at ${b.workshopName}`,
      createdBy: req.user.username,
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'VEHICLE_MAINTENANCE',
      entityId: created.id,
      newValues: created,
      description: `Recorded maintenance for ${vehicle.registrationNumber}: PKR ${totalCost}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/maintenance/:id', authorizeRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.vehicleMaintenance.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Maintenance record not found' });

    await prisma.vehicleMaintenance.delete({ where: { id } });
    await softDeleteTransaction('MAINTENANCE', id);

    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'VEHICLE_MAINTENANCE',
      entityId: id,
      oldValues: existing,
      description: `Deleted maintenance record #${id}`,
    });
    res.json({ message: 'Maintenance record deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
