import prisma from './prisma.js';

/**
 * Write an entry to the immutable audit log.
 */
export async function logAudit({
  user = null,
  action,
  entityType,
  entityId = null,
  oldValues = null,
  newValues = null,
  description = null,
}) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: user?.id ?? null,
        username: user?.username ?? 'system',
        action,
        entityType,
        entityId: entityId ? Number(entityId) : null,
        oldValuesJson: oldValues ? JSON.stringify(oldValues) : null,
        newValuesJson: newValues ? JSON.stringify(newValues) : null,
        description,
      },
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

/**
 * Upsert or update a linked central accounting Transaction.
 * Ensures every module stays synchronized with the central ledger.
 */
export async function syncTransaction({
  sourceModule,
  sourceId,
  date,
  type,
  category,
  subCategory = null,
  vehicleId = null,
  labourId = null,
  driverId = null,
  tripId = null,
  amount,
  description = null,
  createdBy = 'system',
}) {
  const existing = await prisma.transaction.findFirst({
    where: { sourceModule, sourceId, isDeleted: false },
  });

  if (existing) {
    return prisma.transaction.update({
      where: { id: existing.id },
      data: {
        date,
        type,
        category,
        subCategory,
        vehicleId: vehicleId ? Number(vehicleId) : null,
        labourId: labourId ? Number(labourId) : null,
        driverId: driverId ? Number(driverId) : null,
        tripId: tripId ? Number(tripId) : null,
        amount: Number(amount),
        description,
      },
    });
  }

  return prisma.transaction.create({
    data: {
      sourceModule,
      sourceId,
      date,
      type,
      category,
      subCategory,
      vehicleId: vehicleId ? Number(vehicleId) : null,
      labourId: labourId ? Number(labourId) : null,
      driverId: driverId ? Number(driverId) : null,
      tripId: tripId ? Number(tripId) : null,
      amount: Number(amount),
      description,
      createdBy,
    },
  });
}

/**
 * Soft-delete linked transactions when a source record is deleted.
 */
export async function softDeleteTransaction(sourceModule, sourceId) {
  await prisma.transaction.updateMany({
    where: { sourceModule, sourceId, isDeleted: false },
    data: { isDeleted: true },
  });
}
