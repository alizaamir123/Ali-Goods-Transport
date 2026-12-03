import express from 'express';
import path from 'path';
import fs from 'fs';
import prisma from '../lib/prisma.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { upload, backupUpload } from '../middleware/upload.js';
import {
  backupDir,
  createDatabaseBackup,
  listDatabaseBackups,
  restoreDatabaseFromFile,
} from '../lib/backup.js';
import { logAudit } from '../lib/audit.js';

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    let settings = await prisma.companySetting.findUnique({ where: { id: 1 } });
    if (!settings) {
      settings = await prisma.companySetting.create({ data: { id: 1 } });
    }
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put(
  '/',
  authorizeRoles('ADMIN'),
  upload.single('logo'),
  async (req, res) => {
    try {
      const b = req.body;
      const existing = await prisma.companySetting.findUnique({ where: { id: 1 } });
      const logoPath = req.file ? `/uploads/logos/${req.file.filename}` : existing?.logoPath;

      const updated = await prisma.companySetting.upsert({
        where: { id: 1 },
        update: {
          companyName: b.companyName ?? existing?.companyName,
          logoPath,
          address: b.address ?? existing?.address,
          phone: b.phone ?? existing?.phone,
          email: b.email ?? existing?.email,
          currency: b.currency ?? existing?.currency,
          invoicePrefix: b.invoicePrefix ?? existing?.invoicePrefix,
          financialYearStart: b.financialYearStart ?? existing?.financialYearStart,
          financialYearEnd: b.financialYearEnd ?? existing?.financialYearEnd,
          autoBackupEnabled:
            b.autoBackupEnabled !== undefined
              ? b.autoBackupEnabled === true || b.autoBackupEnabled === 'true'
              : existing?.autoBackupEnabled,
        },
        create: {
          id: 1,
          companyName: b.companyName || 'ALI GOODS TRANSPORT',
          logoPath,
          address: b.address || '',
          phone: b.phone || '',
          email: b.email || '',
          currency: b.currency || 'PKR',
          invoicePrefix: b.invoicePrefix || 'AGT-INV',
        },
      });

      await logAudit({
        user: req.user,
        action: 'UPDATE',
        entityType: 'COMPANY_SETTINGS',
        entityId: 1,
        newValues: updated,
        description: 'Updated company settings',
      });

      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

// Database Backup & Restore
router.get('/backups/list', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    res.json(listDatabaseBackups());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/backups/create', authorizeRoles('ADMIN'), async (req, res) => {
  try {
    const result = await createDatabaseBackup('manual', req.user);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/backups/download/:filename', authorizeRoles('ADMIN'), (req, res) => {
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(backupDir, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'Backup file not found' });
  }
  res.download(fullPath, safeName);
});

router.post(
  '/backups/restore',
  authorizeRoles('ADMIN'),
  backupUpload.single('backup'),
  async (req, res) => {
    try {
      let targetPath = null;
      if (req.file) {
        targetPath = req.file.path;
      } else if (req.body.filename) {
        const safeName = path.basename(req.body.filename);
        targetPath = path.join(backupDir, safeName);
      }

      if (!targetPath) {
        return res.status(400).json({ error: 'Please select a backup file or upload a .db file' });
      }

      await restoreDatabaseFromFile(targetPath, req.user);
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      res.json({ message: 'Database restored successfully' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  }
);

export default router;
