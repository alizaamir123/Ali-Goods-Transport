-- CreateTable
CREATE TABLE "users" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "full_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'ADMIN',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "company_settings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "company_name" TEXT NOT NULL DEFAULT 'ALI GOODS TRANSPORT',
    "logo_path" TEXT,
    "address" TEXT NOT NULL DEFAULT 'Plot 14, Truck Stand, Hawksbay Road, Karachi, Pakistan',
    "phone" TEXT NOT NULL DEFAULT '+92-300-1234567',
    "email" TEXT DEFAULT 'accounts@aligoodstransport.pk',
    "currency" TEXT NOT NULL DEFAULT 'PKR',
    "invoice_prefix" TEXT NOT NULL DEFAULT 'AGT-INV',
    "financial_year_start" TEXT NOT NULL DEFAULT '2026-07-01',
    "financial_year_end" TEXT NOT NULL DEFAULT '2027-06-30',
    "auto_backup_enabled" BOOLEAN NOT NULL DEFAULT true,
    "backup_interval_hours" INTEGER NOT NULL DEFAULT 24,
    "last_backup_at" DATETIME,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "labour" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "labour_code" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "father_name" TEXT NOT NULL,
    "mobile_number" TEXT NOT NULL,
    "cnic_number" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "joining_date" TEXT NOT NULL,
    "monthly_salary" REAL NOT NULL DEFAULT 0,
    "daily_salary" REAL NOT NULL DEFAULT 0,
    "daily_food_allowance" REAL NOT NULL DEFAULT 0,
    "daily_other_allowance" REAL NOT NULL DEFAULT 0,
    "advance_balance" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "labour_attendance" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "labour_id" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "labour_attendance_labour_id_fkey" FOREIGN KEY ("labour_id") REFERENCES "labour" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "labour_salaries" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "labour_id" INTEGER NOT NULL,
    "month" TEXT NOT NULL,
    "basic_salary" REAL NOT NULL,
    "total_days_in_month" INTEGER NOT NULL,
    "present_days" INTEGER NOT NULL DEFAULT 0,
    "absent_days" INTEGER NOT NULL DEFAULT 0,
    "leave_days" INTEGER NOT NULL DEFAULT 0,
    "earned_salary" REAL NOT NULL,
    "daily_expenses_total" REAL NOT NULL DEFAULT 0,
    "advance_deducted" REAL NOT NULL DEFAULT 0,
    "other_deductions" REAL NOT NULL DEFAULT 0,
    "bonus" REAL NOT NULL DEFAULT 0,
    "net_payable" REAL NOT NULL,
    "paid_amount" REAL NOT NULL DEFAULT 0,
    "remaining_salary" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paid_date" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "labour_salaries_labour_id_fkey" FOREIGN KEY ("labour_id") REFERENCES "labour" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "labour_expenses" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "labour_id" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "description" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "labour_expenses_labour_id_fkey" FOREIGN KEY ("labour_id") REFERENCES "labour" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "drivers" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "driver_code" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone_number" TEXT NOT NULL,
    "cnic" TEXT NOT NULL,
    "license_number" TEXT,
    "address" TEXT NOT NULL,
    "monthly_salary" REAL NOT NULL DEFAULT 0,
    "joining_date" TEXT NOT NULL,
    "advance_balance" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "driver_salaries" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "driver_id" INTEGER NOT NULL,
    "month" TEXT NOT NULL,
    "basic_salary" REAL NOT NULL,
    "advance_deducted" REAL NOT NULL DEFAULT 0,
    "other_deductions" REAL NOT NULL DEFAULT 0,
    "bonus" REAL NOT NULL DEFAULT 0,
    "net_payable" REAL NOT NULL,
    "paid_amount" REAL NOT NULL DEFAULT 0,
    "remaining_salary" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "paid_date" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "driver_salaries_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "driver_expenses" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "driver_id" INTEGER NOT NULL,
    "vehicle_id" INTEGER,
    "date" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "description" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "driver_expenses_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "driver_expenses_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "vehicle_code" TEXT NOT NULL,
    "registration_number" TEXT NOT NULL,
    "vehicle_name" TEXT NOT NULL,
    "vehicle_type" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "make" TEXT NOT NULL,
    "chassis_number" TEXT NOT NULL,
    "engine_number" TEXT NOT NULL,
    "purchase_date" TEXT NOT NULL,
    "purchase_price" REAL NOT NULL DEFAULT 0,
    "driver_id" INTEGER,
    "driver_name" TEXT,
    "starting_odometer" REAL NOT NULL DEFAULT 0,
    "current_odometer" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "vehicles_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "vehicle_kilometer_logs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "vehicle_id" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "starting_km" REAL NOT NULL,
    "ending_km" REAL NOT NULL,
    "total_km" REAL NOT NULL,
    "driver_id" INTEGER,
    "driver_name" TEXT,
    "route" TEXT,
    "trip_details" TEXT,
    "trip_id" INTEGER,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "vehicle_kilometer_logs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "vehicle_kilometer_logs_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "vehicle_kilometer_logs_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "vehicle_expenses" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "vehicle_id" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "expense_scope" TEXT NOT NULL DEFAULT 'DAILY',
    "category" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "description" TEXT,
    "receipt_path" TEXT,
    "is_recurring_allocated" BOOLEAN NOT NULL DEFAULT false,
    "billing_month" TEXT,
    "trip_id" INTEGER,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "vehicle_expenses_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "vehicle_expenses_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "vehicle_maintenance" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "vehicle_id" INTEGER NOT NULL,
    "maintenance_date" TEXT NOT NULL,
    "maintenance_type" TEXT NOT NULL,
    "workshop_name" TEXT NOT NULL,
    "parts_details" TEXT,
    "parts_cost" REAL NOT NULL DEFAULT 0,
    "labour_charges" REAL NOT NULL DEFAULT 0,
    "total_cost" REAL NOT NULL,
    "odometer_at_service" REAL,
    "next_service_date" TEXT,
    "next_service_km" REAL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "vehicle_maintenance_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "customers" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "company" TEXT,
    "address" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "trips" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "trip_code" TEXT NOT NULL,
    "customer_id" INTEGER,
    "customer_name" TEXT NOT NULL,
    "vehicle_id" INTEGER NOT NULL,
    "driver_id" INTEGER,
    "driver_name" TEXT,
    "starting_location" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "trip_date" TEXT NOT NULL,
    "starting_km" REAL NOT NULL DEFAULT 0,
    "ending_km" REAL NOT NULL DEFAULT 0,
    "total_km" REAL NOT NULL DEFAULT 0,
    "freight_charges" REAL NOT NULL DEFAULT 0,
    "additional_charges" REAL NOT NULL DEFAULT 0,
    "total_revenue" REAL NOT NULL DEFAULT 0,
    "customer_payment" REAL NOT NULL DEFAULT 0,
    "remaining_payment" REAL NOT NULL DEFAULT 0,
    "trip_expenses_total" REAL NOT NULL DEFAULT 0,
    "net_trip_profit" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "trips_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "trips_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "trips_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trip_labour" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "trip_id" INTEGER NOT NULL,
    "labour_id" INTEGER NOT NULL,
    "wage_amount" REAL NOT NULL DEFAULT 0,
    "notes" TEXT,
    CONSTRAINT "trip_labour_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "trip_labour_labour_id_fkey" FOREIGN KEY ("labour_id") REFERENCES "labour" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "trip_income" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "trip_id" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "payment_method" TEXT NOT NULL DEFAULT 'CASH',
    "reference_no" TEXT,
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trip_income_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "payments" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "party_type" TEXT NOT NULL,
    "party_id" INTEGER,
    "party_name" TEXT,
    "reference_type" TEXT NOT NULL,
    "reference_id" INTEGER,
    "date" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "direction" TEXT NOT NULL,
    "payment_method" TEXT NOT NULL DEFAULT 'CASH',
    "notes" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "sub_category" TEXT,
    "source_module" TEXT NOT NULL,
    "source_id" INTEGER,
    "vehicle_id" INTEGER,
    "labour_id" INTEGER,
    "driver_id" INTEGER,
    "trip_id" INTEGER,
    "amount" REAL NOT NULL,
    "description" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoice_number" TEXT NOT NULL,
    "invoice_type" TEXT NOT NULL,
    "billing_period" TEXT NOT NULL,
    "issue_date" TEXT NOT NULL,
    "entity_id" INTEGER,
    "entity_name" TEXT,
    "subtotal" REAL NOT NULL DEFAULT 0,
    "deductions" REAL NOT NULL DEFAULT 0,
    "grand_total" REAL NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "metadata_json" TEXT,
    "created_by" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "invoice_items" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "invoice_id" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT,
    "quantity" REAL NOT NULL DEFAULT 1,
    "unit_amount" REAL NOT NULL,
    "total_amount" REAL NOT NULL,
    CONSTRAINT "invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "user_id" INTEGER,
    "username" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" INTEGER,
    "old_values_json" TEXT,
    "new_values_json" TEXT,
    "description" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "labour_labour_code_key" ON "labour"("labour_code");

-- CreateIndex
CREATE UNIQUE INDEX "labour_cnic_number_key" ON "labour"("cnic_number");

-- CreateIndex
CREATE INDEX "labour_status_idx" ON "labour"("status");

-- CreateIndex
CREATE INDEX "labour_full_name_idx" ON "labour"("full_name");

-- CreateIndex
CREATE INDEX "labour_attendance_date_idx" ON "labour_attendance"("date");

-- CreateIndex
CREATE UNIQUE INDEX "labour_attendance_labour_id_date_key" ON "labour_attendance"("labour_id", "date");

-- CreateIndex
CREATE INDEX "labour_salaries_month_idx" ON "labour_salaries"("month");

-- CreateIndex
CREATE UNIQUE INDEX "labour_salaries_labour_id_month_key" ON "labour_salaries"("labour_id", "month");

-- CreateIndex
CREATE INDEX "labour_expenses_labour_id_date_idx" ON "labour_expenses"("labour_id", "date");

-- CreateIndex
CREATE INDEX "labour_expenses_date_idx" ON "labour_expenses"("date");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_driver_code_key" ON "drivers"("driver_code");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_cnic_key" ON "drivers"("cnic");

-- CreateIndex
CREATE INDEX "drivers_status_idx" ON "drivers"("status");

-- CreateIndex
CREATE INDEX "driver_salaries_month_idx" ON "driver_salaries"("month");

-- CreateIndex
CREATE UNIQUE INDEX "driver_salaries_driver_id_month_key" ON "driver_salaries"("driver_id", "month");

-- CreateIndex
CREATE INDEX "driver_expenses_driver_id_date_idx" ON "driver_expenses"("driver_id", "date");

-- CreateIndex
CREATE INDEX "driver_expenses_date_idx" ON "driver_expenses"("date");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_vehicle_code_key" ON "vehicles"("vehicle_code");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_registration_number_key" ON "vehicles"("registration_number");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_chassis_number_key" ON "vehicles"("chassis_number");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_engine_number_key" ON "vehicles"("engine_number");

-- CreateIndex
CREATE INDEX "vehicles_status_idx" ON "vehicles"("status");

-- CreateIndex
CREATE INDEX "vehicles_registration_number_idx" ON "vehicles"("registration_number");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_kilometer_logs_trip_id_key" ON "vehicle_kilometer_logs"("trip_id");

-- CreateIndex
CREATE INDEX "vehicle_kilometer_logs_vehicle_id_date_idx" ON "vehicle_kilometer_logs"("vehicle_id", "date");

-- CreateIndex
CREATE INDEX "vehicle_kilometer_logs_date_idx" ON "vehicle_kilometer_logs"("date");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_kilometer_logs_vehicle_id_date_starting_km_ending_km_key" ON "vehicle_kilometer_logs"("vehicle_id", "date", "starting_km", "ending_km");

-- CreateIndex
CREATE INDEX "vehicle_expenses_vehicle_id_date_idx" ON "vehicle_expenses"("vehicle_id", "date");

-- CreateIndex
CREATE INDEX "vehicle_expenses_expense_scope_billing_month_idx" ON "vehicle_expenses"("expense_scope", "billing_month");

-- CreateIndex
CREATE INDEX "vehicle_expenses_category_idx" ON "vehicle_expenses"("category");

-- CreateIndex
CREATE INDEX "vehicle_maintenance_vehicle_id_maintenance_date_idx" ON "vehicle_maintenance"("vehicle_id", "maintenance_date");

-- CreateIndex
CREATE INDEX "vehicle_maintenance_next_service_date_idx" ON "vehicle_maintenance"("next_service_date");

-- CreateIndex
CREATE INDEX "customers_name_idx" ON "customers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "trips_trip_code_key" ON "trips"("trip_code");

-- CreateIndex
CREATE INDEX "trips_trip_date_idx" ON "trips"("trip_date");

-- CreateIndex
CREATE INDEX "trips_vehicle_id_idx" ON "trips"("vehicle_id");

-- CreateIndex
CREATE INDEX "trips_status_idx" ON "trips"("status");

-- CreateIndex
CREATE UNIQUE INDEX "trip_labour_trip_id_labour_id_key" ON "trip_labour"("trip_id", "labour_id");

-- CreateIndex
CREATE INDEX "trip_income_trip_id_idx" ON "trip_income"("trip_id");

-- CreateIndex
CREATE INDEX "trip_income_date_idx" ON "trip_income"("date");

-- CreateIndex
CREATE INDEX "payments_date_idx" ON "payments"("date");

-- CreateIndex
CREATE INDEX "payments_party_type_party_id_idx" ON "payments"("party_type", "party_id");

-- CreateIndex
CREATE INDEX "transactions_date_idx" ON "transactions"("date");

-- CreateIndex
CREATE INDEX "transactions_type_category_idx" ON "transactions"("type", "category");

-- CreateIndex
CREATE INDEX "transactions_source_module_source_id_idx" ON "transactions"("source_module", "source_id");

-- CreateIndex
CREATE INDEX "transactions_vehicle_id_idx" ON "transactions"("vehicle_id");

-- CreateIndex
CREATE INDEX "transactions_labour_id_idx" ON "transactions"("labour_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE INDEX "invoices_invoice_type_billing_period_idx" ON "invoices"("invoice_type", "billing_period");

-- CreateIndex
CREATE INDEX "invoice_items_invoice_id_idx" ON "invoice_items"("invoice_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
