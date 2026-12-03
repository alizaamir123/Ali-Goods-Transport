import express from 'express';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { getAccountingSummary } from '../lib/accounting.js';
import { logAudit } from '../lib/audit.js';

const router = express.Router();
router.use(authenticate);

router.get('/summary', async (req, res) => {
  try {
    const { startDate, endDate, month } = req.query;
    const summary = await getAccountingSummary({ startDate, endDate, month });
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/transactions', async (req, res) => {
  try {
    const { startDate, endDate, type, category, sourceModule, search = '' } = req.query;
    const where = { isDeleted: false };
    if (type) where.type = type;
    if (category) where.category = category;
    if (sourceModule) where.sourceModule = sourceModule;
    if (startDate || endDate) {
      where.date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }
    if (search) {
      where.OR = [
        { description: { contains: search } },
        { category: { contains: search } },
        { sourceModule: { contains: search } },
      ];
    }

    const list = await prisma.transaction.findMany({
      where,
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
    });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/transactions', authorizeRoles('ADMIN', 'ACCOUNTANT', 'MANAGER'), async (req, res) => {
  try {
    const { date, type, category, amount, description, vehicleId, labourId, driverId } = req.body;
    if (!date || !type || !category || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Date, type, category, and positive amount are required' });
    }

    const created = await prisma.transaction.create({
      data: {
        date,
        type,
        category: category.trim().toUpperCase(),
        sourceModule: 'MANUAL',
        vehicleId: vehicleId ? Number(vehicleId) : null,
        labourId: labourId ? Number(labourId) : null,
        driverId: driverId ? Number(driverId) : null,
        amount: Number(amount),
        description: description || null,
        createdBy: req.user.username,
      },
    });

    await logAudit({
      user: req.user,
      action: 'CREATE',
      entityType: 'TRANSACTION',
      entityId: created.id,
      newValues: created,
      description: `Added manual ${type} transaction (${category}): PKR ${amount}`,
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/transactions/:id', authorizeRoles('ADMIN', 'ACCOUNTANT'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.transaction.findUnique({ where: { id } });
    if (!oldVal || oldVal.isDeleted) return res.status(404).json({ error: 'Transaction not found' });

    const { date, type, category, amount, description } = req.body;
    const updated = await prisma.transaction.update({
      where: { id },
      data: {
        date: date ?? oldVal.date,
        type: type ?? oldVal.type,
        category: category ?? oldVal.category,
        amount: amount !== undefined ? Number(amount) : oldVal.amount,
        description: description !== undefined ? description : oldVal.description,
      },
    });

    await logAudit({
      user: req.user,
      action: 'UPDATE',
      entityType: 'TRANSACTION',
      entityId: id,
      oldValues: oldVal,
      newValues: updated,
      description: `Edited transaction #${id}`,
    });

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/transactions/:id', authorizeRoles('ADMIN', 'ACCOUNTANT'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldVal = await prisma.transaction.findUnique({ where: { id } });
    if (!oldVal || oldVal.isDeleted) return res.status(404).json({ error: 'Transaction not found' });

    await prisma.transaction.update({ where: { id }, data: { isDeleted: true } });

    await logAudit({
      user: req.user,
      action: 'DELETE',
      entityType: 'TRANSACTION',
      entityId: id,
      oldValues: oldVal,
      description: `Soft-deleted transaction #${id} (${oldVal.category} PKR ${oldVal.amount})`,
    });

    res.json({ message: 'Transaction deleted with audit trail' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/audit-logs', async (req, res) => {
  try {
    const { entityType, limit = 100 } = req.query;
    const where = entityType ? { entityType } : {};
    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Number(limit),
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
