import fs from 'fs';
import path from 'path';
import cron from 'node-cron';
import { fileURLToPath } from 'url';
import prisma from './prisma.js';
import { logAudit } from './audit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const dbPath = path.resolve(__dirname, '../../prisma/ali_goods.db');
export const backupDir = process.env.VERCEL ? '/tmp/backups' : path.resolve(__dirname, '../../backups');

fs.mkdirSync(backupDir, { recursive: true });

export async function createDatabaseBackup(label = 'manual', user = null) {
  if (!fs.existsSync(dbPath)) {
    throw new Error('SQLite database file not found');
  }

  // Ensure WAL is checkpointed before copying
  try {
    await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(FULL);');
  } catch {
    // Ignore if journal mode is DELETE
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `ali-goods-backup-${label}-${timestamp}.db`;
  const targetPath = path.join(backupDir, filename);

  fs.copyFileSync(dbPath, targetPath);

  await prisma.companySetting.updateMany({
    where: { id: 1 },
    data: { lastBackupAt: new Date() },
  });

  await logAudit({
    user,
    action: 'BACKUP',
    entityType: 'DATABASE',
    description: `Database backup created: ${filename}`,
  });

  const stats = fs.statSync(targetPath);
  return {
    filename,
    sizeBytes: stats.size,
    createdAt: stats.birthtime,
  };
}

export function listDatabaseBackups() {
  fs.mkdirSync(backupDir, { recursive: true });
  return fs
    .readdirSync(backupDir)
    .filter((f) => f.endsWith('.db'))
    .map((filename) => {
      const fullPath = path.join(backupDir, filename);
      const stats = fs.statSync(fullPath);
      return {
        filename,
        sizeBytes: stats.size,
        createdAt: stats.mtime,
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function restoreDatabaseFromFile(sourceFilePath, user = null) {
  if (!fs.existsSync(sourceFilePath)) {
    throw new Error('Backup file does not exist');
  }

  // Validate SQLite file header ("SQLite format 3\0")
  const fd = fs.openSync(sourceFilePath, 'r');
  const headerBuf = Buffer.alloc(16);
  fs.readSync(fd, headerBuf, 0, 16, 0);
  fs.closeSync(fd);
  if (!headerBuf.toString('utf8', 0, 15).startsWith('SQLite format 3')) {
    throw new Error('Invalid SQLite database backup file');
  }

  // Create safety backup before restoring
  if (fs.existsSync(dbPath)) {
    const safetyName = `pre-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
    fs.copyFileSync(dbPath, path.join(backupDir, safetyName));
  }

  await prisma.$disconnect();
  fs.copyFileSync(sourceFilePath, dbPath);
  await prisma.$connect();

  await logAudit({
    user,
    action: 'RESTORE',
    entityType: 'DATABASE',
    description: `Database restored from ${path.basename(sourceFilePath)}`,
  });

  return { restored: true };
}

let scheduledTask = null;

export function startAutoBackupScheduler() {
  if (scheduledTask) scheduledTask.stop();

  // Run daily at 23:55 local time if autoBackupEnabled is true
  scheduledTask = cron.schedule('55 23 * * *', async () => {
    try {
      const settings = await prisma.companySetting.findUnique({ where: { id: 1 } });
      if (settings?.autoBackupEnabled) {
        await createDatabaseBackup('auto');
        console.log('[Backup] Automatic daily SQLite backup completed.');
      }
    } catch (err) {
      console.error('[Backup] Automatic backup failed:', err.message);
    }
  });
}

