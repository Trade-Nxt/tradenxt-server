const sharp = require('sharp');
const path = require('path');

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff'];
const TARGET_SIZE = 10 * 1024; // 10KB

const isImage = (filename) => {
  const ext = path.extname(filename).toLowerCase();
  return IMAGE_EXTENSIONS.includes(ext);
};

/**
 * Compress an image buffer to approximately 10KB.
 * Iteratively lowers JPEG quality until the target is reached.
 * Non-image files are returned unchanged.
 */
const compressImage = async (file) => {
  if (!isImage(file.originalname)) return file;
  if (file.buffer.length <= TARGET_SIZE) return file;

  let quality = 80;
  let compressed = await sharp(file.buffer)
    .jpeg({ quality })
    .toBuffer();

  // Iteratively reduce quality until we hit ~10KB or quality floor
  while (compressed.length > TARGET_SIZE && quality > 5) {
    quality -= 10;
    if (quality < 5) quality = 5;
    compressed = await sharp(file.buffer)
      .jpeg({ quality })
      .toBuffer();
  }

  // If still too large at minimum quality, resize down
  if (compressed.length > TARGET_SIZE) {
    const metadata = await sharp(file.buffer).metadata();
    let width = metadata.width || 800;
    while (compressed.length > TARGET_SIZE && width > 100) {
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
