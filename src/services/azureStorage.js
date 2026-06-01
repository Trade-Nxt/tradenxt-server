const { BlobServiceClient } = require('@azure/storage-blob');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { compressImage } = require('./imageCompressor');

// Check if Azure is configured (support both connection string and account key)
const azureConnectionString = process.env.AZURE_STORAGE_CONNECTION_STRING ||
  (process.env.AZURE_STORAGE_ACCOUNT_NAME && process.env.AZURE_STORAGE_ACCOUNT_KEY
    ? `DefaultEndpointsProtocol=https;AccountName=${process.env.AZURE_STORAGE_ACCOUNT_NAME};AccountKey=${process.env.AZURE_STORAGE_ACCOUNT_KEY};EndpointSuffix=core.windows.net`
    : null);

const useAzure = !!azureConnectionString;

// Configure Azure Blob Storage
let blobServiceClient;
if (useAzure) {
  blobServiceClient = BlobServiceClient.fromConnectionString(azureConnectionString);
}

// Multer configuration for memory storage
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.jpg', '.jpeg', '.png'];
  const fileExt = path.extname(file.originalname).toLowerCase();
  
  if (allowedTypes.includes(fileExt)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPG, JPEG, and PNG images are allowed.'), false);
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
  // Compress image files before upload (1MB target for dashboard uploads)
  file = await compressImage(file, 1024 * 1024);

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
  const containerName = process.env.AZURE_CONTAINER_NAME || process.env.AZURE_STORAGE_CONTAINER_NAME || 'tradenxt-images';
  const containerClient = blobServiceClient.getContainerClient(containerName);
  
  // Create container if it doesn't exist
  await containerClient.createIfNotExists({ access: 'blob' });
  
  const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
  const fileName = `${folder}/${Date.now()}-${safeName}`;
  const blockBlobClient = containerClient.getBlockBlobClient(fileName);
  
  try {
    await blockBlobClient.uploadData(file.buffer, {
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

const deleteFromAzure = async (filePath) => {
  if (!useAzure) {
    // Delete local file
    const fullPath = path.join(__dirname, '../../', filePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    return true;
  }

  const containerName = process.env.AZURE_CONTAINER_NAME || process.env.AZURE_STORAGE_CONTAINER_NAME || 'tradenxt-images';
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const blockBlobClient = containerClient.getBlockBlobClient(filePath);

  try {
    await blockBlobClient.deleteIfExists();
    return true;
  } catch (error) {
    throw new Error(`File deletion failed: ${error.message}`);
  }
};

module.exports = {
  upload,
  uploadToAzure,
  deleteFromAzure
};
