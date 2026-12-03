# ALI GOODS TRANSPORT — Management & Accounting System

A full-stack Transport Management & Accounting Software built with **React.js, Tailwind CSS, Recharts, Node.js, Express.js, Prisma ORM, SQLite, PDFKit, and SheetJS (XLSX)**.

## Project Structure

```
ali-goods-transport/
├── package.json                 # Root scripts (install:all, dev, build, db:migrate, db:seed)
├── README.md
├── backend/
│   ├── .env                     # Server port, SQLite DATABASE_URL, JWT_SECRET
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma        # Complete 22-table SQLite relational schema
│   │   ├── migrations/          # Prisma SQLite migrations
│   │   ├── ali_goods.db         # Permanent local SQLite database file
│   │   └── seed.js              # Default admin user & company settings seeder
│   ├── backups/                 # Automatic & manual SQLite .db backups
│   ├── uploads/                 # Uploaded receipts & company logo
│   └── src/
│       ├── app.js               # Express app configuration
│       ├── server.js            # Server entry point + cron backup scheduler
│       ├── lib/
│       │   ├── prisma.js        # Prisma Client singleton
│       │   ├── audit.js         # Audit trail & central ledger synchronization
│       │   ├── accounting.js    # Anti-double-counting financial calculation engine
│       │   ├── backup.js        # SQLite backup, restore, and daily cron scheduler
│       │   └── pdf.js           # PDFKit invoice & report buffer generators
│       ├── middleware/
│       │   ├── auth.js          # JWT authentication & role authorization
│       │   └── upload.js        # Multer file uploads for receipts, logos, backups
│       └── routes/
│           ├── auth.routes.js
│           ├── dashboard.routes.js
│           ├── labour.routes.js
│           ├── drivers.routes.js
│           ├── vehicles.routes.js
│           ├── trips.routes.js
│           ├── accounting.routes.js
│           ├── invoices.routes.js
│           ├── reports.routes.js
│           └── settings.routes.js
└── frontend/
    ├── index.html
    ├── vite.config.ts           # Vite + Tailwind v4 + /api proxy to Express
    └── src/
        ├── App.tsx
        ├── context/AuthContext.tsx
        ├── lib/
        │   ├── api.ts           # Axios client + authenticated PDF/Excel downloaders
        │   └── format.ts        # PKR currency, KM formatting, category enums
        ├── components/
        │   ├── Layout.tsx       # Responsive Dark Navy sidebar & top bar
        │   └── ui/              # DataTable, Modal, ConfirmDialog
        └── pages/               # Dashboard, Labour, Vehicles, Drivers, Trips,
                                 # Daily/Monthly Expenses, Maintenance, Accounting,
                                 # Invoices, Reports, Settings, Login
```

## Installation & Setup

1. Install all dependencies:
   ```bash
   cd ali-goods-transport
   npm run install:all
   ```

2. Generate Prisma Client, apply SQLite migrations, and seed the default admin account:
   ```bash
   cd backend
   npx prisma generate
   npx prisma migrate deploy
   npm run db:seed
   ```

## Running the Application

Start both backend (port `5000`) and frontend (port `5173`) concurrently from `ali-goods-transport/`:
```bash
npm run dev
```
Open **http://localhost:5173** in your browser.

### Production Build
```bash
npm run build
npm start
```
The Express server serves the compiled `frontend/dist` bundle alongside `/api/*` on `http://localhost:5000`.

### Default Login Credentials
- **Username:** `admin`
- **Password:** `Admin@123`
*(Change the password immediately after logging in under **Settings → Change Password**.)*

## Database Backup & Restore

- **Automatic Backups:** Scheduled daily at `23:55` via `node-cron` when enabled in Settings, stored in `backend/backups/`.
- **Manual Backup (UI):** Go to **Settings → SQLite Backup & Restore → Create Backup Now**, or click the download icon to save the `.db` file externally.
- **Manual Backup (CLI):** Simply copy `backend/prisma/ali_goods.db` while idle, or trigger `POST /api/settings/backups/create`.
- **Database Restore:** Go to **Settings → SQLite Backup & Restore**, either click **Restore** on an existing backup or upload any valid `.db` backup via **Restore .db**. A safety `pre-restore-*.db` snapshot is automatically created before overwriting.

## Key Accounting Guarantees

- **Zero Advance Double-Counting:** Salary advances given to labour or drivers increase their `advanceBalance` and are deducted from `netPayable` during monthly salary processing—they are never expensed twice.
- **Separated Daily & Monthly Vehicle Expenses:** Daily expenses and Monthly Fixed expenses use distinct `expenseScope` flags, and duplicate monthly fixed entries per `(vehicleId, category, billingMonth)` are blocked.
- **Full Audit Trail:** All creations, updates, soft-deletions, logins, backups, and restores are logged in `audit_logs`.
