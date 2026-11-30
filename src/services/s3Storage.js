const { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl: s3GetSignedUrl } = require('@aws-sdk/s3-request-presigner');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { compressImage } = require('./imageCompressor');

// ---------------------------------------------------------------------------
// Storage backend selection
//
// Priority order:
//   1. Cloudflare R2  — set STORAGE_BACKEND=r2 (or R2_ACCOUNT_ID + R2_BUCKET_NAME)
//   2. AWS S3         — set STORAGE_BACKEND=s3 (or AWS_S3_BUCKET_NAME, legacy)
//   3. Local disk     — fallback for local dev when no cloud creds are present
//
// R2 is S3-compatible, so we reuse the same @aws-sdk/client-s3 package.
// The only difference is the endpoint URL and credential env var names.
// ---------------------------------------------------------------------------

const storageBackend = process.env.STORAGE_BACKEND || (process.env.R2_ACCOUNT_ID ? 'r2' : 's3');

// R2 config
const r2AccountId   = process.env.R2_ACCOUNT_ID || '';
const r2BucketName  = process.env.R2_BUCKET_NAME || '';
const r2AccessKeyId = process.env.R2_ACCESS_KEY_ID || '';
const r2SecretKey   = process.env.R2_SECRET_ACCESS_KEY || '';
const r2PublicUrl   = process.env.R2_PUBLIC_URL || ''; // e.g. https://pub-xxx.r2.dev

// Legacy AWS S3 config (kept for backward compat / AWS shutdown period)
const awsBucketName = process.env.AWS_S3_BUCKET_NAME || '';
const awsRegion     = process.env.AWS_S3_REGION || 'ap-south-1';

// Resolve active bucket name and whether cloud storage is available
const bucketName = storageBackend === 'r2' ? r2BucketName : awsBucketName;
const region     = storageBackend === 'r2' ? 'auto' : awsRegion;

let useS3 = !!bucketName;
let s3Client;

if (useS3) {
  try {
    const clientConfig = { region };

    if (storageBackend === 'r2') {
      // R2 requires an explicit endpoint and its own credentials
      clientConfig.endpoint = `https://${r2AccountId}.r2.cloudflarestorage.com`;
      clientConfig.credentials = {
        accessKeyId: r2AccessKeyId,
        secretAccessKey: r2SecretKey,
      };
    }
    // For AWS S3, credentials come from the environment automatically
    // (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY or IAM role)

    s3Client = new S3Client(clientConfig);
  } catch (err) {
    console.warn('[Storage] Failed to initialize storage client, falling back to local storage:', err.message);
    useS3 = false;
  }
}

// Multer configuration
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.jpg', '.jpeg', '.png', '.svg', '.webp', '.pdf', '.xlsx', '.xls', '.csv', '.doc', '.docx'];
  const fileExt = path.extname(file.originalname).toLowerCase();
  if (allowedTypes.includes(fileExt)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPG, JPEG, PNG, PDF, Excel, CSV, and Word files are allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }
});

const uploadToS3 = async (file, folder = 'documents') => {
  const isImage = ['.jpg', '.jpeg', '.png', '.webp'].includes(path.extname(file.originalname).toLowerCase());
  if (isImage) {
    file = await compressImage(file, 1024 * 1024);
  }

  // Fallback to local storage if S3 not configured
  if (!useS3) {
    return saveLocally(file, folder);
  }

  const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
  const key = `${folder}/${Date.now()}-${safeName}`;

  try {
    await s3Client.send(new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
      ACL: 'public-read'
    }));

    // Build public URL based on active storage backend
    let url;
    if (storageBackend === 'r2') {
      url = r2PublicUrl
        ? `${r2PublicUrl.replace(/\/$/, '')}/${key}`
        : `https://${r2AccountId}.r2.cloudflarestorage.com/${bucketName}/${key}`;
    } else {
      url = `https://${bucketName}.s3.${awsRegion}.amazonaws.com/${key}`;
    }

    return {
      fileName: file.originalname,
      filePath: key,
      url,
      size: file.buffer.length
    };
  } catch (s3Err) {
    if (s3Err.name === 'CredentialsProviderError' || s3Err.message?.toLowerCase().includes('credentials') || s3Err.message?.toLowerCase().includes('could not load')) {
      console.warn('[Storage] Credentials not available, falling back to local storage');
      useS3 = false;
      return saveLocally(file, folder);
    }
    throw s3Err;
  }
};

const saveLocally = (file, folder) => {
  const uploadDir = path.join(__dirname, '../../uploads', folder);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `${Date.now()}-${safeName}`;
  const filePath = path.join(uploadDir, fileName);
  if (!filePath.startsWith(uploadDir)) throw new Error('Invalid file path');
  fs.writeFileSync(filePath, file.buffer);
  const serverBase = process.env.SERVER_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
  return {
    fileName: file.originalname,
    filePath: `uploads/${folder}/${fileName}`,
    url: `${serverBase}/uploads/${folder}/${fileName}`,
    size: file.buffer.length
  };
};

const getSignedUrl = async (filePath, expiresIn = 3600) => {
  if (!useS3) {
    const serverBase = process.env.SERVER_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
    return `${serverBase}/${filePath}`;
  }

  return s3GetSignedUrl(s3Client, new GetObjectCommand({
    Bucket: bucketName,
    Key: filePath
  }), { expiresIn });
};

const deleteFile = async (filePath) => {
  if (!useS3) {
    const fullPath = path.join(__dirname, '../../', filePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    return true;
  }

  await s3Client.send(new DeleteObjectCommand({
    Bucket: bucketName,
    Key: filePath
  }));
  return true;
};

module.exports = {
  upload,
  uploadToS3,
  getSignedUrl,
  deleteFile
};
