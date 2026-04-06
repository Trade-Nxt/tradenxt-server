const sharp = require('sharp');
const path = require('path');

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png'];
const DEFAULT_TARGET_SIZE = 10 * 1024; // 10KB

const isImage = (filename) => {
  const ext = path.extname(filename).toLowerCase();
  return IMAGE_EXTENSIONS.includes(ext);
};

/**
 * Compress an image buffer to the given target size.
 * Iteratively lowers JPEG quality until the target is reached.
 * Non-image files are returned unchanged.
 * @param {Object} file - multer file object
 * @param {number} [targetSize] - target size in bytes (default 10KB)
 */
const compressImage = async (file, targetSize = DEFAULT_TARGET_SIZE) => {
  if (!isImage(file.originalname)) return file;
  if (file.buffer.length <= targetSize) return file;

  let quality = 80;
  let compressed = await sharp(file.buffer)
    .jpeg({ quality })
    .toBuffer();

  // Iteratively reduce quality until we hit target or quality floor
  while (compressed.length > targetSize && quality > 5) {
    quality -= 10;
    if (quality < 5) quality = 5;
    compressed = await sharp(file.buffer)
      .jpeg({ quality })
      .toBuffer();
  }

  // If still too large at minimum quality, resize down
  if (compressed.length > targetSize) {
    const metadata = await sharp(file.buffer).metadata();
    let width = metadata.width || 800;
    while (compressed.length > targetSize && width > 100) {
      width = Math.floor(width * 0.7);
      compressed = await sharp(file.buffer)
        .resize({ width })
        .jpeg({ quality: 5 })
        .toBuffer();
    }
  }

  // Replace extension with .jpg since we convert to JPEG
  const baseName = path.basename(file.originalname, path.extname(file.originalname));

  return {
    ...file,
    buffer: compressed,
    mimetype: 'image/jpeg',
    originalname: `${baseName}.jpg`,
    size: compressed.length,
  };
};

module.exports = { compressImage, isImage };
