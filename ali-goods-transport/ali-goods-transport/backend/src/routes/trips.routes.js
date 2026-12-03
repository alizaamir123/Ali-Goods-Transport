import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { logAudit, syncTransaction, softDeleteTransaction } from '../lib/audit.js';

const router = express.Router();
router.use(authenticate);

// Customers helper endpoints
router.get('/customers', async (req, res) => {
  try {
    const customers = await prisma.customer.findMany({ orderBy: { name: 'asc' } });
    res.json(customers);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/customers', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const { name, phone, company, address } = req.body;
    if (!name) return res.status(400).json({ error: 'Customer name is required' });
    const created = await prisma.customer.create({ data: { name, phone, company, address } });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── TRIPS CRUD ────────────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  try {
    const { search = '', vehicleId, status, startDate, endDate } = req.query;
    const where = {};
    if (vehicleId) where.vehicleId = Number(vehicleId);
    if (status) where.status = status;
    if (startDate || endDate) {
      where.tripDate = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (search) {
      where.OR = [
        { tripCode: { contains: search } },
        { customerName: { contains: search } },
        { startingLocation: { contains: search } },
        { destination: { contains: search } },
      ];
    }

    const trips = await prisma.trip.findMany({
      where,
      include: {
        vehicle: { select: { id: true, registrationNumber: true, vehicleName: true } },
        driver: { select: { id: true, fullName: true } },
        tripLabour: { include: { labour: { select: { id: true, fullName: true, labourCode: true } } } },
        tripIncome: true,
        vehicleExpenses: true,
      },
      orderBy: [{ tripDate: 'desc' }, { id: 'desc' }],
    });

    res.json(trips);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const b = req.body;
    if (!b.customerName || !b.vehicleId || !b.startingLocation || !b.destination || !b.tripDate) {
      return res.status(400).json({
        error: 'Customer name, vehicle, starting location, destination, and trip date are required',
      });
    }

    const vehicle = await prisma.vehicle.findUnique({ where: { id: Number(b.vehicleId) } });
    if (!vehicle) return res.status(404).json({ error: 'Vehicle not found' });

    const sKm = Number(b.startingKm || 0);
    const eKm = Number(b.endingKm || 0);
    if (eKm > 0 && eKm < sKm) {
      return res.status(400).json({ error: 'Ending KM cannot be less than starting KM' });
    }
    const totalKm = eKm > sKm ? eKm - sKm : 0;

    const freight = Number(b.freightCharges || 0);
    const additional = Number(b.additionalCharges || 0);
    const totalRevenue = freight + additional;
    const customerPayment = Number(b.customerPayment || 0);
    const remainingPayment = Math.max(0, totalRevenue - customerPayment);

    const labourIds = Array.isArray(b.labourIds) ? b.labourIds.map(Number) : [];
    const tripExpensesTotal = Number(b.tripExpensesTotal || 0);
    const netTripProfit = totalRevenue - tripExpensesTotal;

    let customerId = b.customerId ? Number(b.customerId) : null;
    if (!customerId) {
      const existingCust = await prisma.customer.findFirst({ where: { name: b.customerName.trim() } });
      if (existingCust) customerId = existingCust.id;
      else {
        const newCust = await prisma.customer.create({ data: { name: b.customerName.trim() } });
        customerId = newCust.id;
      }
    }

    let driverName = b.driverName || vehicle.driverName || null;
    if (b.driverId) {
      const drv = await prisma.driver.findUnique({ where: { id: Number(b.driverId) } });
      if (drv) driverName = drv.fullName;
    }

    const count = await prisma.trip.count();
    const tripCode = b.tripCode?.trim() || `TRP-${String(count + 1).padStart(4, '0')}`;

    const created = await prisma.trip.create({
      data: {
        tripCode,
        customerId,
        customerName: b.customerName.trim(),
        vehicleId: vehicle.id,
        driverId: b.driverId ? Number(b.driverId) : vehicle.driverId,
        driverName,
        startingLocation: b.startingLocation.trim(),
        destination: b.destination.trim(),
        tripDate: b.tripDate,
        startingKm: sKm,
        endingKm: eKm,
        totalKm,
        freightCharges: freight,
        additionalCharges: additional,
        totalRevenue,
        customerPayment,
        remainingPayment,
        tripExpensesTotal,
        netTripProfit,
        status: b.status || 'COMPLETED',
        notes: b.notes || null,
        tripLabour: {
          create: labourIds.map((lid) => ({ labourId: lid, wageAmount: 0 })),
        },
        ...(customerPayment > 0
          ? {
              tripIncome: {
                create: {
                  date: b.tripDate,
                  amount: customerPayment,
                  paymentMethod: b.paymentMethod || 'CASH',
                  notes: 'Initial trip payment',
                },
              },
            }
          : {}),
      },
      include: {
        vehicle: true,
        driver: true,
        tripLabour: { include: { labour: true } },
        tripIncome: true,
      },
    });

    // Auto-create KM log if valid KM range provided and not overlapping
    if (totalKm > 0) {
      const overlap = await prisma.vehicleKilometerLog.findFirst({
        where: {
          vehicleId: vehicle.id,
          AND: [{ startingKm: { lt: eKm } }, { endingKm: { gt: sKm } }],
        },
      });
      if (!overlap) {
        await prisma.vehicleKilometerLog.create({
          data: {
            vehicleId: vehicle.id,
            date: b.tripDate,
            startingKm: sKm,
            endingKm: eKm,
            totalKm,
            driverId: created.driverId,
            driverName: created.driverName,
            route: `${created.startingLocation} -> ${created.destination}`,
            tripDetails: `Trip ${created.tripCode} (${created.customerName})`,
            tripId: created.id,
          },
        });
        if (eKm > vehicle.currentOdometer) {
          await prisma.vehicle.update({ where: { id: vehicle.id }, data: { currentOdometer: eKm } });
        }
      }
    }

    if (created.status !== 'CANCELLED') {
      await syncTransaction({
        sourceModule: 'TRIP',
        sourceId: created.id,
        date: created.tripDate,
        type: 'INCOME',
        category: 'TRANSPORT_FREIGHT',
        vehicleId: vehicle.id,
        driverId: created.driverId,
        tripId: created.id,
        amount: totalRevenue,
        description: `Trip ${created.tripCode}: ${created.startingLocation} to ${created.destination} (${created.customerName})`,
        createdBy: req.user.username,
      });
    }

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'TRIP',
      entityId: created.id,
      newValues: created,
      description: `Created trip ${created.tripCode} for ${created.customerName} (PKR ${totalRevenue})`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/payments', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const tripId = Number(req.params.id);
    const { amount, date, paymentMethod = 'CASH', referenceNo, notes } = req.body;
    if (Number(amount) <= 0) {
      return res.status(400).json({ error: 'Payment amount must be greater than zero' });
    }

    const trip = await prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) return res.status(404).json({ error: 'Trip not found' });

    const payAmount = Number(amount);
    const newPaid = Number(trip.customerPayment) + payAmount;
    const newRemaining = Math.max(0, Number(trip.totalRevenue) - newPaid);

    const payment = await prisma.tripIncome.create({
      data: {
        tripId,
        date: date || new Date().toISOString().slice(0, 10),
        amount: payAmount,
        paymentMethod,
        referenceNo: referenceNo || null,
        notes: notes || null,
      },
    });

    await prisma.payment.create({
      data: {
        partyType: 'CUSTOMER',
        partyId: trip.customerId,
        partyName: trip.customerName,
        referenceType: 'TRIP',
        referenceId: tripId,
        date: payment.date,
        amount: payAmount,
        direction: 'INFLOW',
        paymentMethod,
        notes: `Trip ${trip.tripCode} payment`,
      },
    });

    const updatedTrip = await prisma.trip.update({
      where: { id: tripId },
      data: {
        customerPayment: newPaid,
        remainingPayment: newRemaining,
      },
      include: { vehicle: true, tripIncome: true },
    });

    await logAudit({
      user: req.user,
      action: 'UPDATE',
      entityType: 'TRIP_PAYMENT',
      entityId: tripId,
      newValues: payment,
      description: `Received PKR ${payAmount} for Trip ${trip.tripCode}`,
    });

    res.json({ payment, trip: updatedTrip });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', authorizeRoles('ADMIN', 'MANAGER', 'ACCOUNTANT'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.trip.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Trip not found' });

    const b = req.body;
    const freight = b.freightCharges !== undefined ? Number(b.freightCharges) : oldVal.freightCharges;
    const additional =
      b.additionalCharges !== undefined ? Number(b.additionalCharges) : oldVal.additionalCharges;
    const totalRevenue = freight + additional;
    const customerPayment =
      b.customerPayment !== undefined ? Number(b.customerPayment) : oldVal.customerPayment;
    const remainingPayment = Math.max(0, totalRevenue - customerPayment);

    const sKm = b.startingKm !== undefined ? Number(b.startingKm) : oldVal.startingKm;
    const eKm = b.endingKm !== undefined ? Number(b.endingKm) : oldVal.endingKm;
    const totalKm = eKm > sKm ? eKm - sKm : 0;

    const tripExpensesTotal =
      b.tripExpensesTotal !== undefined ? Number(b.tripExpensesTotal) : oldVal.tripExpensesTotal;

    const updated = await prisma.trip.update({
      where: { id },
      data: {
        customerName: b.customerName ?? oldVal.customerName,
        startingLocation: b.startingLocation ?? oldVal.startingLocation,
        destination: b.destination ?? oldVal.destination,
        tripDate: b.tripDate ?? oldVal.tripDate,
        startingKm: sKm,
        endingKm: eKm,
        totalKm,
        freightCharges: freight,
        additionalCharges: additional,
        totalRevenue,
        customerPayment,
        remainingPayment,
        tripExpensesTotal,
        netTripProfit: totalRevenue - tripExpensesTotal,
        status: b.status ?? oldVal.status,
        notes: b.notes !== undefined ? b.notes : oldVal.notes,
      },
      include: { vehicle: true, tripIncome: true },
    });

    if (updated.status === 'CANCELLED') {
      await softDeleteTransaction('TRIP', id);
    } else {
      await syncTransaction({
        sourceModule: 'TRIP',
        sourceId: id,
        date: updated.tripDate,
        type: 'INCOME',
        category: 'TRANSPORT_FREIGHT',
        vehicleId: updated.vehicleId,
        driverId: updated.driverId,
        tripId: id,
        amount: updated.totalRevenue,
        description: `Trip ${updated.tripCode}: ${updated.startingLocation} to ${updated.destination}`,
        createdBy: req.user.username,
      });
    }

    await logAudit({
      user: req.user,
      action: 'UPDATE',
      entityType: 'TRIP',
      entityId: id,
      oldValues: oldVal,
      newValues: updated,
      description: `Updated trip ${updated.tripCode}`,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', authorizeRoles('ADMIN', 'MANAGER'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.trip.findUnique({ where: { id } });
    if (!oldVal) return res.status(404).json({ error: 'Trip not found' });

    await prisma.trip.delete({ where: { id } });
    await softDeleteTransaction('TRIP', id);

    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'TRIP',
      entityId: id,
      oldValues: oldVal,
      description: `Deleted trip ${oldVal.tripCode}`,
    });

    res.json({ message: 'Trip deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
