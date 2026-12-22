// CV UPLOAD: accepts ONE PDF up to 5 MB, checks it really is a PDF, extracts its text.
// Untrusted file -> controlled library (pdf-parse) -> plain text. We never run anything from the file.
import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { PDFParse } from "pdf-parse";

const UPLOAD_DIR = path.resolve("uploads");
const MAX_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    // Random file name: the user's file name is never used on disk (avoids path tricks + leaks no identity)
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}.pdf`),
  }),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype === "application/pdf" && file.originalname.toLowerCase().endsWith(".pdf");
    cb(ok ? null : Object.assign(new Error("Only PDF CVs are accepted"), { status: 400, expose: true }), ok);
  },
}).single("cv");

export function cvUpload(req, res, next) {
  // JSON requests (e.g. seeded demo data) skip the upload step
  if (!req.is("multipart/form-data")) return next();

  upload(req, res, async (err) => {
    if (err) {
      const message = err.code === "LIMIT_FILE_SIZE" ? "CV must be 5 MB or smaller" : err.message;
      return res.status(400).json({ error: message });
    }
    if (!req.file) return res.status(400).json({ error: "Please attach your CV as a PDF" });

    // Remove an uploaded file on any later rejection (validation, duplicate, closed job),
    // but keep it once the application has been persisted.
    const discardIfRejected = () => {
      if (!req.cvPersisted) fs.unlink(req.file.path).catch(() => {});
    };
    res.once("finish", discardIfRejected);
    res.once("close", discardIfRejected);
    try {
      const buffer = await fs.readFile(req.file.path);
      // Magic bytes check: a real PDF starts with "%PDF-" (a renamed .exe would fail here)
      if (buffer.subarray(0, 5).toString() !== "%PDF-") throw new Error("File is not a valid PDF");
      const parser = new PDFParse({ data: buffer });
      const { text } = await parser.getText();
      await parser.destroy();
      req.cvUpload = { path: req.file.path, originalName: req.file.originalname, text: text.slice(0, 30000) };
      next();
    } catch (e) {
      await fs.unlink(req.file.path).catch(() => {});
      res.status(400).json({ error: "We could not read this PDF. Please upload a text-based (not scanned) PDF." });
    }
  });
}
