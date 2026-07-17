/**
 * Migration script: fix broken product image URLs
 * Old format: https://cloudfront.net/category/product/filename.png/large.webp
 * New format: https://cloudfront.net/category/product/filename/large.webp
 *
 * Usage:
 *   node scripts/fixBrokenImageUrls.js          # dry run
 *   node scripts/fixBrokenImageUrls.js --apply  # write changes
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env.local') });
const mongoose = require('mongoose');
const Product = require('../src/models/Product');

const APPLY = process.argv.includes('--apply');

const fixUrl = (url) => {
  if (!url) return url;
  return url.replace(/\.(png|jpg|jpeg)(\/large\.webp)$/i, '$2');
};

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  const products = await Product.find({ 'images.0': { $exists: true } }).lean();
  let totalFixed = 0;

  for (const product of products) {
    const fixedImages = product.images.map(img => ({ ...img, url: fixUrl(img.url) }));
    const changed = fixedImages.some((img, i) => img.url !== product.images[i].url);

    if (changed) {
      totalFixed++;
      console.log(`[${APPLY ? 'FIX' : 'DRY'}] Product ${product.sku || product._id}`);
      fixedImages.forEach((img, i) => {
        if (img.url !== product.images[i].url) {
          console.log(`  ${product.images[i].url} → ${img.url}`);
        }
      });
      if (APPLY) {
        await Product.updateOne({ _id: product._id }, { $set: { images: fixedImages } });
      }
    }
  }

  console.log(`\n${APPLY ? 'Fixed' : 'Would fix'} ${totalFixed} products`);
  if (!APPLY) console.log('Run with --apply to write changes');
  await mongoose.disconnect();
})();
