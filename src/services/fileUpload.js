const { BlobServiceClient } = require('@azure/storage-blob');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { compressImage } = require('./imageCompressor');

// Check if Azure Storage is configured (support both connection string and account key)
const azureConnectionString = process.env.AZURE_STORAGE_CONNECTION_STRING ||
  (process.env.AZURE_STORAGE_ACCOUNT_NAME && process.env.AZURE_STORAGE_ACCOUNT_KEY
    ? `DefaultEndpointsProtocol=https;AccountName=${process.env.AZURE_STORAGE_ACCOUNT_NAME};AccountKey=${process.env.AZURE_STORAGE_ACCOUNT_KEY};EndpointSuffix=core.windows.net`
    : null);

const useAzure = !!azureConnectionString;

// Configure Azure Blob Storage
const blobServiceClient = useAzure
  ? BlobServiceClient.fromConnectionString(azureConnectionString)
  : null;

const containerName = process.env.AZURE_CONTAINER_NAME || process.env.AZURE_STORAGE_CONTAINER_NAME || 'tradenxt-images';

// Multer configuration for memory storage
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.jpg', '.jpeg', '.png', '.pdf', '.xlsx', '.xls', '.csv', '.doc', '.docx'];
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
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  }
});

const uploadToAzure = async (file, folder = 'documents') => {
  // Only compress image files before upload (1MB target)
  const isImage = ['.jpg', '.jpeg', '.png'].includes(path.extname(file.originalname).toLowerCase());
  if (isImage) {
    file = await compressImage(file, 1024 * 1024);
  }

  // Use local storage if Azure not configured
  if (!useAzure) {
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
  }

  // Use Azure Blob Storage if configured
  const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `${folder}/${Date.now()}-${safeName}`;
  
  try {
    const containerClient = blobServiceClient.getContainerClient(containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(fileName);
    
    await blockBlobClient.upload(file.buffer, file.buffer.length, {
      blobHTTPHeaders: {
        blobContentType: file.mimetype
      }
    });
    
    return {
      fileName: file.originalname,
      filePath: fileName,
      url: blockBlobClient.url,
      size: file.buffer.length
    };
  } catch (error) {
    throw new Error(`File upload failed: ${error.message}`);
  }
};

const getSignedUrl = (filePath, expiresIn = 3600) => {
  if (!useAzure) {
    const serverBase = process.env.SERVER_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
    return `${serverBase}/${filePath}`;
  }

  try {
    const containerClient = blobServiceClient.getContainerClient(containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(filePath);
    
    // Generate SAS URL with read permissions
    const sasUrl = blockBlobClient.generateSasUrl({
      permissions: 'r',
      expiresOn: new Date(Date.now() + expiresIn * 1000)
    });
    
    return sasUrl;
  } catch (error) {
    return `https://${process.env.AZURE_STORAGE_ACCOUNT_NAME}.blob.core.windows.net/${containerName}/${filePath}`;
  }
};

const deleteFile = async (filePath) => {
  if (!useAzure) {
    // Delete local file
    const fullPath = path.join(__dirname, '../../', filePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    return true;
  }

  try {
    const containerClient = blobServiceClient.getContainerClient(containerName);
    const blockBlobClient = containerClient.getBlockBlobClient(filePath);
    await blockBlobClient.delete();
    return true;
  } catch (error) {
    throw new Error(`File deletion failed: ${error.message}`);
  }
};

module.exports = {
  upload,
  uploadToAzure,
  uploadToS3: uploadToAzure, // Keep same function name for compatibility
  getSignedUrl,
  deleteFile
};