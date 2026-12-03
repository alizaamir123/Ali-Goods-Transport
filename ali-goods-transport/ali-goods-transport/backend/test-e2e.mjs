import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

// Use a separate SQLite test database so production ali_goods.db stays clean (no dummy data)
const testDbPath = path.resolve('./prisma/test_e2e.db');
if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
fs.copyFileSync(path.resolve('./prisma/ali_goods.db'), testDbPath);
process.env.DATABASE_URL = 'file:./test_e2e.db';

const { default: app } = await import('./src/app.js');
const { default: prisma } = await import('./src/lib/prisma.js');

const server = app.listen(0);
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/api`;

let token = '';

async function req(method, url, body = null, expectStatus = null) {
  const res = await fetch(`${baseUrl}${url}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (expectStatus !== null) {
    assert.equal(res.status, expectStatus, `Expected ${expectStatus} on ${method} ${url}, got ${res.status}: ${text}`);
  } else {
    assert.ok(res.ok, `Request ${method} ${url} failed (${res.status}): ${text}`);
  }
  return { status: res.status, data, headers: res.headers };
}

try {
  console.log('1. Testing Health & Authentication...');
  const health = await req('GET', '/health');
  assert.equal(health.data.status, 'ok');

  const login = await req('POST', '/auth/login', { username: 'admin', password: 'Admin@123' });
  token = login.data.token;
  assert.ok(token);

  console.log('2. Testing Labour, Attendance, Advance (anti-double-counting), and Salary...');
  const labour = (
    await req('POST', '/labour', {
      fullName: 'Muhammad Bilal',
      fatherName: 'Abdul Karim',
      mobileNumber: '0300-1112233',
      cnicNumber: '42101-9988776-1',
      address: 'Karachi',
      designation: 'Senior Loader',
      joiningDate: '2026-01-01',
      monthlySalary: 30000,
    })
  ).data;

  // Mark 20 present days in 2026-12 (31 days -> daily rate = 30000/31)
  const attEntries = Array.from({ length: 20 }, (_, i) => ({
    labourId: labour.id,
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    status: 'PRESENT',
  }));
  await req('POST', '/labour/attendance/mark', { entries: attEntries });

  // Give PKR 5,000 advance (must NOT count as expense!) and PKR 500 food expense (MUST count)
  await req('POST', '/labour/expenses', {
    labourId: labour.id,
    date: '2026-12-05',
    category: 'ADVANCE',
    amount: 5000,
    description: 'Salary advance',
  });
  await req('POST', '/labour/expenses', {
    labourId: labour.id,
    date: '2026-12-06',
    category: 'FOOD',
    amount: 500,
    description: 'Lunch',
  });

  // Process salary deducting PKR 5000 advance
  const sal = (
    await req('POST', '/labour/salaries/calculate', {
      labourId: labour.id,
      month: '2026-12',
      advanceDeducted: 5000,
      paidAmount: 10000,
    })
  ).data;
  const expectedEarned = Math.round((20 * 30000) / 31);
  assert.equal(sal.earnedSalary, expectedEarned);
  assert.equal(sal.netPayable, expectedEarned - 5000);

  console.log('3. Testing Driver & Vehicle + Odometer Validation + Daily/Monthly Expenses...');
  const driver = (
    await req('POST', '/drivers', {
      fullName: 'Imran Khan',
      phoneNumber: '0321-5554433',
      cnic: '42101-3344556-7',
      address: 'Lahore',
      monthlySalary: 45000,
      joiningDate: '2026-01-01',
    })
  ).data;

  const vehicle = (
    await req('POST', '/vehicles', {
      registrationNumber: 'KHI-9080',
      vehicleName: 'Hino 500',
      vehicleType: 'Truck',
      make: 'Hino',
      model: '2024',
      chassisNumber: 'CHS-9080',
      engineNumber: 'ENG-9080',
      driverId: driver.id,
      startingOdometer: 10000,
      currentOdometer: 10000,
    })
  ).data;

  await req('POST', '/vehicles/km-logs', {
    vehicleId: vehicle.id,
    date: '2026-12-01',
    startingKm: 10000,
    endingKm: 10500,
    route: 'Karachi -> Sukkur',
  });

  // Overlapping odometer reading must fail with 409
  await req(
    'POST',
    '/vehicles/km-logs',
    {
      vehicleId: vehicle.id,
      date: '2026-12-02',
      startingKm: 10400,
      endingKm: 10800,
    },
    409
  );

  await req('POST', '/vehicles/expenses', {
    vehicleId: vehicle.id,
    date: '2026-12-01',
    expenseScope: 'DAILY',
    category: 'DIESEL_PETROL',
    amount: 25000,
    description: 'Diesel tank',
  });

  await req('POST', '/vehicles/expenses', {
    vehicleId: vehicle.id,
    date: '2026-12-01',
    expenseScope: 'MONTHLY',
    billingMonth: '2026-12',
    category: 'INSURANCE',
    amount: 12000,
    description: 'Monthly insurance',
  });

  // Duplicate monthly fixed expense must fail with 409
  await req(
    'POST',
    '/vehicles/expenses',
    {
      vehicleId: vehicle.id,
      date: '2026-12-10',
      expenseScope: 'MONTHLY',
      billingMonth: '2026-12',
      category: 'INSURANCE',
      amount: 12000,
    },
    409
  );

  await req('POST', '/vehicles/maintenance', {
    vehicleId: vehicle.id,
    maintenanceDate: '2026-12-03',
    maintenanceType: 'Oil & Filter Service',
    workshopName: 'Al-Madina Motors',
    partsCost: 8000,
    labourCharges: 2000,
    nextServiceDate: '2026-12-10',
    nextServiceKm: 15000,
  });

  console.log('4. Testing Trips & Customer Payment...');
  const trip = (
    await req('POST', '/trips', {
      customerName: 'Lucky Cement',
      vehicleId: vehicle.id,
      driverId: driver.id,
      startingLocation: 'Karachi',
      destination: 'Lahore',
      tripDate: '2026-12-03',
      startingKm: 10500,
      endingKm: 11700,
      freightCharges: 140000,
      additionalCharges: 10000,
      customerPayment: 100000,
      labourIds: [labour.id],
    })
  ).data;
  assert.equal(trip.totalRevenue, 150000);
  assert.equal(trip.remainingPayment, 50000);
  assert.equal(trip.totalKm, 1200);

  await req('POST', `/trips/${trip.id}/payments`, {
    amount: 20000,
    date: '2026-12-03',
    paymentMethod: 'BANK_TRANSFER',
  });

  console.log('5. Verifying Central Accounting Totals (No Double Counting)...');
  const acct = (await req('GET', '/accounting/summary?month=2026-12')).data;
  assert.equal(acct.totalIncome, 150000);
  assert.equal(acct.pendingPayments, 30000);
  // Labour expenses = earnedSalary (includes the 5000 advance portion once, NOT twice!) + 500 food
  assert.equal(acct.totalLabourExpenses, expectedEarned + 500);
  // Vehicle expenses = 25000 (daily) + 12000 (monthly) + 10000 (maintenance) = 47000
  assert.equal(acct.totalVehicleExpenses, 47000);
  assert.equal(acct.netProfit, 150000 - (expectedEarned + 500 + 47000));

  console.log('6. Testing All 4 Invoice Types & PDFKit Generation...');
  const invLabour = (await req('POST', '/invoices/generate/labour', { labourId: labour.id, month: '2026-12' })).data;
  const invVehicle = (await req('POST', '/invoices/generate/vehicle', { vehicleId: vehicle.id, month: '2026-12' })).data;
  const invComp = (await req('POST', '/invoices/generate/company', { month: '2026-12', invoiceType: 'COMPANY_MONTHLY' })).data;
  const invReport = (await req('POST', '/invoices/generate/company', { month: '2026-12', invoiceType: 'MONTHLY_REPORT' })).data;

  for (const inv of [invLabour, invVehicle, invComp, invReport]) {
    const pdfRes = await fetch(`${baseUrl}/invoices/${inv.id}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(pdfRes.status, 200);
    const buf = Buffer.from(await pdfRes.arrayBuffer());
    assert.equal(buf.toString('utf8', 0, 5), '%PDF-', `Invoice ${inv.invoiceNumber} is not valid PDF`);
  }

  console.log('7. Testing Reports, PDF, Excel, Dashboard, and SQLite Backup...');
  const dash = (await req('GET', '/dashboard/summary')).data;
  assert.equal(dash.kpis.totalVehicles, 1);
  assert.equal(dash.kpis.totalDistanceTravelled, 1700); // 500 + 1200

  const pl = (await req('GET', '/reports/profit-loss')).data;
  assert.ok(pl.rows.length >= 6);

  const xlsxRes = await fetch(`${baseUrl}/reports/vehicle-expense/export/excel`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(xlsxRes.status, 200);
  const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
  assert.ok(xlsxBuf.length > 500);

  const backup = (await req('POST', '/settings/backups/create')).data;
  assert.ok(backup.filename.endsWith('.db'));

  console.log('ALL E2E TESTS PASSED SUCCESSFULLY!');
} finally {
  await prisma.$disconnect();
  server.close();
  if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
}
