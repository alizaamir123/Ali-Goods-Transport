import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminHash = await bcrypt.hash('Admin@123', 10);

  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@aligoodstransport.pk',
      fullName: 'System Administrator',
      passwordHash: adminHash,
      role: 'ADMIN',
      isActive: true,
    },
  });

  await prisma.companySetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      companyName: 'ALI GOODS TRANSPORT',
      address: 'Plot 14, Truck Stand, Hawksbay Road, Karachi, Pakistan',
      phone: '+92-300-1234567',
      email: 'accounts@aligoodstransport.pk',
      currency: 'PKR',
      invoicePrefix: 'AGT-INV',
      financialYearStart: '2026-07-01',
      financialYearEnd: '2027-06-30',
      autoBackupEnabled: true,
      backupIntervalHours: 24,
    },
  });

  console.log('Seeded default admin user (admin / Admin@123) and company settings.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
