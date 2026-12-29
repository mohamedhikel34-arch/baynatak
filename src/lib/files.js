'use strict';
/**
 * تخزين الملفات الأصلية في مجلد خاص (خارج مجلد الموقع العام).
 * لا يُكتب أي صف من بيانات الملف في السجلات أو رسائل الأخطاء.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const store = require('./store');
const { HttpError } = require('./http');

const UPLOAD_DIR = path.join(config.dataDir, 'uploads');

function ensure() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function saveUpload(buffer, { userId, filename, mime }) {
  ensure();
  const id = store.uid('file');
  const ext = path.extname(filename || '').toLowerCase() || '.bin';
  const storedName = `${id}${ext}`;
  const target = path.join(UPLOAD_DIR, storedName);
  fs.writeFileSync(target, buffer);
  const retention = Number(store.load().settings.retentionDays || config.retentionDays);
  const record = {
    id,
    userId,
    originalName: String(filename || 'ملف').slice(0, 180),
    storedName,
    mime: mime || 'application/octet-stream',
    size: buffer.length,
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    createdAt: new Date().toISOString(),
    deleteAfter: new Date(Date.now() + retention * 86400000).toISOString(),
    deletedAt: null,
  };
  store.update((d) => d.files.push(record));
  return record;
}

function getFile(id) {
  return store.load().files.find((f) => f.id === id) || null;
}

/** تحقق ملكية صارم: الملف يخص صاحبه أو المدير */
function getOwnedFile(id, user) {
  const f = getFile(id);
  if (!f) throw new HttpError(404, 'الملف غير موجود.');
  if (f.userId !== user.id && !user.isAdmin) throw new HttpError(403, 'الملف ده مش بتاع حسابك.');
  return f;
}

function readBuffer(fileRecord) {
  const p = path.join(UPLOAD_DIR, fileRecord.storedName);
  if (!fs.existsSync(p)) throw new HttpError(410, 'الملف الأصلي اتحذف. تقدر ترفعه تاني.');
  return fs.readFileSync(p);
}

function deleteFile(id, { bySystem = false } = {}) {
  const f = getFile(id);
  if (!f) return false;
  const p = path.join(UPLOAD_DIR, f.storedName);
  try {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  } catch (_e) {}
  store.update((d) => {
    const rec = d.files.find((x) => x.id === id);
    if (rec) {
      rec.deletedAt = new Date().toISOString();
      rec.deletedBy = bySystem ? 'system' : 'user';
    }
  });
  return true;
}

/** حذف الملفات الأصلية المنتهية (30 يومًا افتراضيًا) */
function cleanupExpired() {
  const now = Date.now();
  const db = store.load();
  let count = 0;
  for (const f of db.files) {
    if (f.deletedAt) continue;
    if (new Date(f.deleteAfter).getTime() <= now) {
      deleteFile(f.id, { bySystem: true });
      count++;
    }
  }
  return count;
}

function humanSize(bytes) {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
}

module.exports = { saveUpload, getFile, getOwnedFile, readBuffer, deleteFile, cleanupExpired, humanSize, UPLOAD_DIR };
