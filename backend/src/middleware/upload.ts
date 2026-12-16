import { Request } from 'express';
import multer, { FileFilterCallback } from 'multer';
import { app_ka_error } from '../utils/errors';

const memoryinstance = multer.memoryStorage();

const docmime = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

const csvmime = ['text/csv', 'application/vnd.ms-excel', 'text/plain'];

const upload_doc_middleware = multer({
  storage: memoryinstance,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (
    _req: Request,
    file: Express.Multer.File,
    cb: FileFilterCallback
  ) => {
    if (!docmime.includes(file.mimetype)) {
      cb(new app_ka_error('Only PDF, JPEG, PNG, or WEBP files are allowed', 400));
      return;
    }
    cb(null, true);
  },
}).single('document');

const upload_csv_middleware = multer({
  storage: memoryinstance,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (
    _req: Request,
    file: Express.Multer.File,
    cb: FileFilterCallback
  ) => {
    if (
      !csvmime.includes(file.mimetype) &&
      !file.originalname.toLowerCase().endsWith('.csv')
    ) {
      cb(new app_ka_error('Only CSV files are allowed', 400));
      return;
    }
    cb(null, true);
  },
}).single('file');

export { upload_doc_middleware, upload_csv_middleware };
export default upload_doc_middleware;
