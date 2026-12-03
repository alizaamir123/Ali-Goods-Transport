export function formatPKR(value: number | string | null | undefined): string {
  const num = Number(value || 0);
  return `PKR ${num.toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatKM(value: number | string | null | undefined): string {
  return `${Number(value || 0).toLocaleString('en-PK')} KM`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonthISO(): string {
  return new Date().toISOString().slice(0, 7);
}

export const VEHICLE_DAILY_CATEGORIES = [
  { value: 'DIESEL_PETROL', label: 'Diesel / Petrol' },
  { value: 'ENGINE_OIL', label: 'Engine Oil' },
  { value: 'FOOD_EXPENSES', label: 'Food Expenses' },
  { value: 'DRIVER_EXPENSES', label: 'Driver Expenses' },
  { value: 'HELPER_EXPENSES', label: 'Helper Expenses' },
  { value: 'TOLL_TAX', label: 'Toll Tax' },
  { value: 'PARKING', label: 'Parking' },
  { value: 'TYRE_EXPENSES', label: 'Tyre Expenses' },
  { value: 'REPAIRING', label: 'Repairing' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'WASHING', label: 'Washing' },
  { value: 'OTHER_EXPENSES', label: 'Other Expenses' },
];

export const VEHICLE_MONTHLY_CATEGORIES = [
  { value: 'MONTHLY_MAINTENANCE', label: 'Monthly Maintenance' },
  { value: 'ENGINE_OIL', label: 'Engine Oil' },
  { value: 'TYRE_REPLACEMENT', label: 'Tyre Replacement' },
  { value: 'INSURANCE', label: 'Insurance' },
  { value: 'TOKEN_TAX', label: 'Token Tax' },
  { value: 'VEHICLE_RENT', label: 'Vehicle Rent' },
  { value: 'DRIVER_SALARY', label: 'Driver Salary' },
  { value: 'HELPER_SALARY', label: 'Helper Salary' },
  { value: 'OTHER_FIXED_EXPENSES', label: 'Other Fixed Expenses' },
];

export const LABOUR_EXPENSE_CATEGORIES = [
  { value: 'FOOD', label: 'Food' },
  { value: 'TEA', label: 'Tea' },
  { value: 'TRAVELLING', label: 'Travelling' },
  { value: 'ACCOMMODATION', label: 'Accommodation' },
  { value: 'OTHER', label: 'Other Expenses' },
  { value: 'ADVANCE', label: 'Salary Advance' },
];

export const DRIVER_EXPENSE_CATEGORIES = [
  { value: 'ADVANCE', label: 'Salary Advance' },
  { value: 'FOOD', label: 'Food' },
  { value: 'ALLOWANCE', label: 'Route Allowance' },
  { value: 'TRAVELLING', label: 'Travelling' },
  { value: 'OTHER', label: 'Other' },
];

export function labelForCategory(val: string): string {
  const all = [
    ...VEHICLE_DAILY_CATEGORIES,
    ...VEHICLE_MONTHLY_CATEGORIES,
    ...LABOUR_EXPENSE_CATEGORIES,
    ...DRIVER_EXPENSE_CATEGORIES,
  ];
  return all.find((c) => c.value === val)?.label || val.replace(/_/g, ' ');
}
