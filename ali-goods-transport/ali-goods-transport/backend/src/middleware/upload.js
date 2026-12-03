import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadRoot = path.resolve(__dirname, '../../uploads');

fs.mkdirSync(path.join(uploadRoot, 'receipts'), { recursive: true });
fs.mkdirSync(path.join(uploadRoot, 'logos'), { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const subDir = file.fieldname === 'logo' ? 'logos' : 'receipts';
    cb(null, path.join(uploadRoot, subDir));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.bin';
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

export const backupUpload = multer({
  dest: path.resolve(__dirname, '../../backups/temp'),
  limits: { fileSize: 100 * 1024 * 1024 },
});
