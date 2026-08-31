const axios = require('axios');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const ProductImage = require('../models/ProductImage');
const Category = require('../models/Category');

const LAMBDA_URL = 'https://fn8itwhw3f.execute-api.ap-south-1.amazonaws.com/Prod/upload-url';

const POLL_RETRIES = 5;
const POLL_DELAY_MS = 2000;
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Lambda still expects XX-XXXX (4-digit) format — strip leading zeros from 8-digit categoryId
const toLambdaCategoryId = (id) => id.replace(/^([A-Z]{2}-)0+(\d{4})$/, '$1$2');

const getPresignedUploadUrl = async ({ categoryId, productId, fileName, contentType }) => {
  const response = await axios.post(LAMBDA_URL, { categoryId: toLambdaCategoryId(categoryId), productId, fileName, contentType });
  return response.data; // { uploadUrl, key, imageUrls: { thumb, medium, large }, maxSize }
};

const confirmProductImage = async ({ productId, imagePrefix, imageUrls, isPrimary, uploadedBy }) => {
  // ── Timing safety net (protects both single-image and bulk paths) ─────────
  // imageUrls.large is the exact URL from Lambda — used verbatim as poll target
  // and as the stored URL. No string concatenation.
  const pollTarget = imageUrls.large; // ← single source of truth
  let ready = false;
  for (let attempt = 1; attempt <= POLL_RETRIES; attempt++) {
    try {
      const { status } = await axios.head(pollTarget, { timeout: 3000 });
      if (status === 200) { ready = true; break; }
    } catch { /* 403/404 — not ready yet */ }
    if (attempt < POLL_RETRIES) await sleep(POLL_DELAY_MS);
  }
  if (!ready) {
    throw new Error('Image processing timed out after 10s — CloudFront variants not available.');
  }
  // ─────────────────────────────────────────────────────────────────────────

  const imageUrl = imageUrls.large; // verbatim — same value as pollTarget above

  // Defense-in-depth: if caller requests isPrimary=true, check whether the product
  // already has a primary image in the DB. If it does, downgrade this new image to
  // non-primary — first existing primary always wins, matching the single-upload convention.
  let resolvedIsPrimary = isPrimary || false;
  if (resolvedIsPrimary) {
    const existing = await Product.findById(productId).select('images').lean();
    const alreadyHasPrimary = existing?.images?.some(img => img.isPrimary);
    if (alreadyHasPrimary) resolvedIsPrimary = false;
  }

  await Product.findByIdAndUpdate(productId, {
    $push: {
      images: {
        url: imageUrl,
        alt: '',
        isPrimary: resolvedIsPrimary,
        source: 'cloudfront',
        imagePrefix
      }
    }
  });

  const uploadedByValue = mongoose.Types.ObjectId.isValid(uploadedBy) ? uploadedBy : undefined;
  await ProductImage.findOneAndUpdate(
    { productId, imagePrefix },
    { productId, imagePrefix, status: 'confirmed', ...(uploadedByValue && { uploadedBy: uploadedByValue }) },
    { upsert: true }
  );

  return imageUrl;
};

const getUploadUrl = async (req, res) => {
  try {
    const { categoryId, productId, fileName, contentType } = req.body;
    if (!categoryId || !productId || !fileName || !contentType) {
      return res.status(400).json({ error: 'categoryId, productId, fileName, contentType are required' });
    }
    // categoryId from frontend is a MongoDB _id — resolve to the string categoryId (e.g. IT-00000001)
    const category = await Category.findById(categoryId).select('categoryId').lean();
    if (!category) return res.status(400).json({ error: 'Category not found' });
    const data = await getPresignedUploadUrl({ categoryId: category.categoryId, productId, fileName, contentType });
    console.log('[ImageController] AWS response:', JSON.stringify(data));
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

const confirmUpload = async (req, res) => {
  try {
    const { productId, imagePrefix, imageUrls, isPrimary } = req.body;
    if (!productId || !imagePrefix || !imageUrls?.large) {
      return res.status(400).json({ error: 'productId, imagePrefix, imageUrls are required' });
    }
    try {
      const imageUrl = await confirmProductImage({
        productId, imagePrefix, imageUrls, isPrimary, uploadedBy: req.user?._id
      });
      res.json({ message: 'Image confirmed', url: imageUrl });
    } catch (err) {
      if (err.message.includes('timed out')) {
        return res.status(425).json({
          error: 'Image processing still in progress. Please retry confirmation in a few seconds.',
          retryAfterMs: POLL_DELAY_MS
        });
      }
      throw err;
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

module.exports = { getUploadUrl, confirmUpload, getPresignedUploadUrl, confirmProductImage };
