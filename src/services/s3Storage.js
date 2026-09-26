const { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl: s3GetSignedUrl } = require('@aws-sdk/s3-request-presigner');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { compressImage } = require('./imageCompressor');

const bucketName = process.env.AWS_S3_BUCKET_NAME || '';
const region = process.env.AWS_S3_REGION || 'ap-south-1';

// Only use S3 if bucket name is set AND we can verify credentials exist
let useS3 = !!bucketName;
let s3Client;

if (useS3) {
  try {
    s3Client = new S3Client({ region });
  } catch (err) {
    console.warn('[S3] Failed to initialize S3 client, falling back to local storage:', err.message);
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

    return {
      fileName: file.originalname,
      filePath: key,
      url: `https://${bucketName}.s3.${region}.amazonaws.com/${key}`,
      size: file.buffer.length
    };
  } catch (s3Err) {
    // If credentials fail, fall back to local storage
    if (s3Err.name === 'CredentialsProviderError' || s3Err.message?.toLowerCase().includes('credentials') || s3Err.message?.toLowerCase().includes('could not load')) {
      console.warn('[S3] Credentials not available, falling back to local storage');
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
