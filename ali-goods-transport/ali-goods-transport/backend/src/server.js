import 'dotenv/config';
import app from './app.js';
import prisma from './lib/prisma.js';
import { startAutoBackupScheduler } from './lib/backup.js';

const PORT = Number(process.env.PORT || 5000);

async function start() {
  try {
    await prisma.$connect();
    startAutoBackupScheduler();
    app.listen(PORT, () => {
      console.log(`ALI GOODS TRANSPORT backend running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
