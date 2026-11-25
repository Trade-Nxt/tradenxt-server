const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const TaskAttachment = require('../../models/tasks/Attachment');
const { checkProjectAccess } = require('./projectController');

const safeId = (user) => user._id === 'admin' ? null : user._id;

// Allowed MIME types — no executables
const ALLOWED_MIME = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain', 'text/csv', 'text/markdown',
  'application/zip', 'application/x-zip-compressed',
  'application/json',
  'video/mp4', 'video/webm',
]);

const ALLOWED_EXT = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.txt', '.csv', '.md', '.json', '.zip', '.mp4', '.webm',
]);

const MAX_SIZE = parseInt(process.env.MAX_UPLOAD_SIZE) || 20 * 1024 * 1024; // 20MB default

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'tasks');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safe = crypto.randomBytes(16).toString('hex') + ext;
    cb(null, safe);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXT.has(ext) || !ALLOWED_MIME.has(file.mimetype)) {
    return cb(new Error(`File type not allowed: ${file.mimetype}`), false);
  }
  cb(null, true);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } });

// ── Upload attachment ─────────────────────────────────────────────────────────
const uploadAttachment = [
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
      await checkProjectAccess(req.user, req.params.projectId);

      const attachment = await TaskAttachment.create({
        project: req.params.projectId,
        workItem: req.params.itemId || null,
        storageProvider: 'local',
        storageKey: req.file.filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        uploadedBy: safeId(req.user),
      });

      const populated = await TaskAttachment.findById(attachment._id)
        .populate('uploadedBy', 'firstName lastName email');
      res.status(201).json({ attachment: populated });
    } catch (err) {
      // Clean up uploaded file on error
      if (req.file) fs.unlink(req.file.path, () => {});
      if (err.status) return res.status(err.status).json({ error: err.message });
      res.status(500).json({ error: err.message || 'Upload failed' });
    }
  },
];

// ── List attachments ──────────────────────────────────────────────────────────
const listAttachments = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const filter = { project: req.params.projectId };
    if (req.params.itemId) filter.workItem = req.params.itemId;

    const attachments = await TaskAttachment.find(filter)
      .populate('uploadedBy', 'firstName lastName email')
      .sort({ createdAt: -1 });
    res.json({ attachments });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to fetch attachments' });
  }
};

// ── Download attachment ───────────────────────────────────────────────────────
const downloadAttachment = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const attachment = await TaskAttachment.findOne({
      _id: req.params.attachmentId,
      project: req.params.projectId,
    });
    if (!attachment) return res.status(404).json({ error: 'Attachment not found' });

    const filePath = path.join(UPLOAD_DIR, attachment.storageKey);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found on storage' });

    // Prevent path traversal — ensure resolved path is within UPLOAD_DIR
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(path.resolve(UPLOAD_DIR))) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(attachment.originalName)}"`);
    res.setHeader('Content-Type', attachment.mimeType);
    res.sendFile(resolved);
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Download failed' });
  }
};

// ── Delete attachment ─────────────────────────────────────────────────────────
const deleteAttachment = async (req, res) => {
  try {
    await checkProjectAccess(req.user, req.params.projectId);
    const attachment = await TaskAttachment.findOne({
      _id: req.params.attachmentId,
      project: req.params.projectId,
    });
    if (!attachment) return res.status(404).json({ error: 'Attachment not found' });

    const uid = safeId(req.user);
    const isOwner = uid && attachment.uploadedBy?.toString() === uid.toString();
    const isAdmin = req.user.role === 'super_admin';
    if (!isOwner && !isAdmin) return res.status(403).json({ error: 'Cannot delete another user\'s attachment' });

    // Remove file from storage
    const filePath = path.join(UPLOAD_DIR, attachment.storageKey);
    if (fs.existsSync(filePath)) fs.unlink(filePath, () => {});

    await TaskAttachment.deleteOne({ _id: attachment._id });
    res.json({ message: 'Attachment deleted' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    res.status(500).json({ error: 'Failed to delete attachment' });
  }
};

module.exports = { uploadAttachment, listAttachments, downloadAttachment, deleteAttachment };
