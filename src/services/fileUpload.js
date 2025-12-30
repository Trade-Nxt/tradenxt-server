const AWS = require('aws-sdk');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Check if AWS is configured
const useS3 = process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY;

// Configure AWS S3
const s3 = useS3 ? new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION
}) : null;

// Multer configuration for memory storage
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.pdf', '.jpg', '.jpeg', '.png', '.doc', '.docx'];
  const fileExt = path.extname(file.originalname).toLowerCase();
  
  if (allowedTypes.includes(fileExt)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PDF, images, and documents allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

const uploadToS3 = async (file, folder = 'documents') => {
  // Use local storage if S3 not configured
  if (!useS3) {
    const uploadDir = path.join(__dirname, '../../uploads', folder);
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    
    const fileName = `${Date.now()}-${file.originalname}`;
    const filePath = path.join(uploadDir, fileName);
    
    fs.writeFileSync(filePath, file.buffer);
    
    return {
      fileName: file.originalname,
      filePath: `uploads/${folder}/${fileName}`,
      url: `/uploads/${folder}/${fileName}`
    };
  }

  // Use S3 if configured
  const fileName = `${folder}/${Date.now()}-${file.originalname}`;
  
  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: fileName,
    Body: file.buffer,
    ContentType: file.mimetype,
    ACL: 'private'
  };

  try {
    const result = await s3.upload(params).promise();
    return {
      fileName: file.originalname,
      filePath: result.Key,
      url: result.Location
    };
  } catch (error) {
    throw new Error(`File upload failed: ${error.message}`);
  }
};

const getSignedUrl = (filePath, expiresIn = 3600) => {
  if (!useS3) {
    // Return local file path
    return `/${filePath}`;
  }

  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: filePath,
    Expires: expiresIn
  };

  return s3.getSignedUrl('getObject', params);
};

const deleteFile = async (filePath) => {
  if (!useS3) {
    // Delete local file
    const fullPath = path.join(__dirname, '../../', filePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    return true;
  }

  const params = {
    Bucket: process.env.AWS_S3_BUCKET,
    Key: filePath
  };

  try {
    await s3.deleteObject(params).promise();
    return true;
  } catch (error) {
    throw new Error(`File deletion failed: ${error.message}`);
  }
};

module.exports = {
  upload,
  uploadToS3,
  getSignedUrl,
  deleteFile
};