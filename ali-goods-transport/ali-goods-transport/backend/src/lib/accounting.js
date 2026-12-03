import prisma from './prisma.js';

export function formatPKR(amount) {
  const num = Number(amount || 0);
  return `PKR ${num.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function getMonthDateRange(monthStr) {
  // monthStr format: YYYY-MM
  const [y, m] = monthStr.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end, daysInMonth: lastDay };
}

/**
 * Compute central accounting metrics strictly following the accounting rules:
 * - Salary advances are deducted from payable salary and NEVER counted twice as expenses.
 * - Daily and monthly vehicle expenses are separated and never duplicated.
 * - Maintenance records are included once under vehicle expenses.
 */
export async function getAccountingSummary({ startDate, endDate, month } = {}) {
  let effectiveStart = startDate;
  let effectiveEnd = endDate;

  if (month && (!startDate || !endDate)) {
    const range = getMonthDateRange(month);
    effectiveStart = range.start;
    effectiveEnd = range.end;
  }

  const dateFilter =
    effectiveStart && effectiveEnd
      ? { gte: effectiveStart, lte: effectiveEnd }
      : effectiveStart
      ? { gte: effectiveStart }
      : effectiveEnd
      ? { lte: effectiveEnd }
      : undefined;

  const monthFilter = month
    ? month
    : effectiveStart && effectiveEnd && effectiveStart.slice(0, 7) === effectiveEnd.slice(0, 7)
    ? effectiveStart.slice(0, 7)
    : undefined;

  // 1. Transport Income (Trips)
  const tripWhere = {
    status: { not: 'CANCELLED' },
    ...(dateFilter ? { tripDate: dateFilter } : {}),
  };
  const trips = await prisma.trip.findMany({ where: tripWhere });
  const tripRevenue = trips.reduce((sum, t) => sum + Number(t.totalRevenue || 0), 0);
  const cashCollectedFromTrips = trips.reduce((sum, t) => sum + Number(t.customerPayment || 0), 0);
  const pendingPayments = trips.reduce((sum, t) => sum + Math.max(0, Number(t.remainingPayment || 0)), 0);

  // Manual Income transactions
  const manualIncomeTx = await prisma.transaction.findMany({
    where: {
      isDeleted: false,
      type: 'INCOME',
      sourceModule: 'MANUAL',
      ...(dateFilter ? { date: dateFilter } : {}),
    },
  });
  const manualIncome = manualIncomeTx.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const totalIncome = tripRevenue + manualIncome;

  // 2. Labour Expenses
  // Salaries: count earnedSalary + bonus - otherDeductions (which equals netPayable + advanceDeducted),
  // avoiding double counting of advance payouts!
  const labourSalaryWhere = monthFilter
    ? { month: monthFilter }
    : effectiveStart && effectiveEnd
    ? { month: { gte: effectiveStart.slice(0, 7), lte: effectiveEnd.slice(0, 7) } }
    : {};
  const labourSalaries = await prisma.labourSalary.findMany({ where: labourSalaryWhere });
  const totalLabourSalaries = labourSalaries.reduce(
    (sum, s) => sum + Math.max(0, Number(s.earnedSalary || 0) + Number(s.bonus || 0) - Number(s.otherDeductions || 0)),
    0
  );

  const labourExpensesList = await prisma.labourExpense.findMany({
    where: {
      category: { not: 'ADVANCE' },
      ...(dateFilter ? { date: dateFilter } : {}),
    },
  });
  const totalLabourDailyAndOther = labourExpensesList.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalLabourExpenses = totalLabourSalaries + totalLabourDailyAndOther;

  // 3. Vehicle Expenses (Daily + Monthly + Maintenance, strictly separated)
  const vehicleDailyList = await prisma.vehicleExpense.findMany({
    where: {
      expenseScope: 'DAILY',
      ...(dateFilter ? { date: dateFilter } : {}),
    },
  });
  const vehicleDailyTotal = vehicleDailyList.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const fuelExpenses = vehicleDailyList
    .filter((e) => e.category === 'DIESEL_PETROL')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const vehicleMonthlyWhere = monthFilter
    ? { expenseScope: 'MONTHLY', billingMonth: monthFilter }
    : effectiveStart && effectiveEnd
    ? {
        expenseScope: 'MONTHLY',
        OR: [
          { billingMonth: { gte: effectiveStart.slice(0, 7), lte: effectiveEnd.slice(0, 7) } },
          { billingMonth: null, date: dateFilter },
        ],
      }
    : { expenseScope: 'MONTHLY' };

  const vehicleMonthlyList = await prisma.vehicleExpense.findMany({ where: vehicleMonthlyWhere });
  const vehicleMonthlyTotal = vehicleMonthlyList.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const maintenanceList = await prisma.vehicleMaintenance.findMany({
    where: {
      ...(dateFilter ? { maintenanceDate: dateFilter } : {}),
    },
  });
  const maintenanceTotal = maintenanceList.reduce((sum, m) => sum + Number(m.totalCost || 0), 0);

  const repairingFromDaily = vehicleDailyList
    .filter((e) => ['REPAIRING', 'MAINTENANCE', 'TYRE_EXPENSES'].includes(e.category))
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const totalVehicleExpenses = vehicleDailyTotal + vehicleMonthlyTotal + maintenanceTotal;

  // 4. Driver Expenses (Salaries excluding advance double count + non-advance expenses)
  const driverSalaryWhere = monthFilter
    ? { month: monthFilter }
    : effectiveStart && effectiveEnd
    ? { month: { gte: effectiveStart.slice(0, 7), lte: effectiveEnd.slice(0, 7) } }
    : {};
  const driverSalaries = await prisma.driverSalary.findMany({ where: driverSalaryWhere });
  const totalDriverSalaries = driverSalaries.reduce(
    (sum, s) => sum + Math.max(0, Number(s.basicSalary || 0) + Number(s.bonus || 0) - Number(s.otherDeductions || 0)),
    0
  );

  const driverExpensesList = await prisma.driverExpense.findMany({
    where: {
      category: { not: 'ADVANCE' },
      ...(dateFilter ? { date: dateFilter } : {}),
    },
  });
  const totalDriverOtherExpenses = driverExpensesList.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const totalDriverExpenses = totalDriverSalaries + totalDriverOtherExpenses;

  // 5. Manual Other Expenses
  const manualExpenseTx = await prisma.transaction.findMany({
    where: {
      isDeleted: false,
      type: 'EXPENSE',
      sourceModule: 'MANUAL',
      ...(dateFilter ? { date: dateFilter } : {}),
    },
  });
  const otherExpenses = manualExpenseTx.reduce((sum, t) => sum + Number(t.amount || 0), 0);

  // Advances tracking (informational receivables, NOT double-counted in operating expenses)
  const allLabour = await prisma.labour.findMany({ select: { advanceBalance: true } });
  const allDrivers = await prisma.driver.findMany({ select: { advanceBalance: true } });
  const outstandingLabourAdvances = allLabour.reduce((s, l) => s + Number(l.advanceBalance || 0), 0);
  const outstandingDriverAdvances = allDrivers.reduce((s, d) => s + Number(d.advanceBalance || 0), 0);

  const totalOperatingExpenses =
    totalLabourExpenses + totalVehicleExpenses + totalDriverExpenses + otherExpenses;
  const netProfit = totalIncome - totalOperatingExpenses;

  return {
    period: { startDate: effectiveStart || null, endDate: effectiveEnd || null, month: monthFilter || null },
    totalIncome,
    tripRevenue,
    manualIncome,
    cashCollectedFromTrips,
    pendingPayments,
    totalLabourExpenses,
    breakdown: {
      labour: {
        salaries: totalLabourSalaries,
        dailyAndOther: totalLabourDailyAndOther,
        outstandingAdvances: outstandingLabourAdvances,
      },
      vehicle: {
        dailyExpenses: vehicleDailyTotal,
        monthlyExpenses: vehicleMonthlyTotal,
        maintenanceRecords: maintenanceTotal,
        fuelExpenses,
        repairingAndParts: repairingFromDaily + maintenanceTotal,
      },
      driver: {
        salaries: totalDriverSalaries,
        otherExpenses: totalDriverOtherExpenses,
        outstandingAdvances: outstandingDriverAdvances,
      },
      otherExpenses,
    },
    totalVehicleExpenses,
    totalDriverExpenses,
    otherExpenses,
    totalOperatingExpenses,
    netProfit,
  };
}
