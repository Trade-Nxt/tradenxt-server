const ClientRateCard = require('../models/ClientRateCard');

/**
 * Returns the effective rate card for a product, checking branch-specific
 * pricing first and falling back to the HQ rate card if none exists.
 *
 * @param {ObjectId|string} hqCustomerId  - The main_admin Customer._id
 * @param {ObjectId|string|null} branchId - The branch Customer._id (or null)
 * @param {ObjectId|string} productId
 */
async function getEffectiveRateCard(hqCustomerId, branchId, productId) {
  const now = new Date();

  if (branchId) {
    const branchRateCard = await ClientRateCard.findOne({
      customerId: branchId,
      productId,
      isActive: true,
      validFrom: { $lte: now },
      validTo:   { $gte: now }
    }).sort({ createdAt: -1 });

    if (branchRateCard) return branchRateCard;
  }

  return ClientRateCard.findOne({
    customerId: hqCustomerId,
    productId,
    isActive: true,
    validFrom: { $lte: now },
    validTo:   { $gte: now }
  }).sort({ createdAt: -1 });
}

module.exports = { getEffectiveRateCard };
