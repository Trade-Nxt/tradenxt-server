const express = require('express');
const {
  createCatalogEntry,
  getCatalogEntries,
  getCatalogEntry,
  updateCatalogEntry,
  deleteCatalogEntry,
  toggleActivation
} = require('../controllers/pricingController');
const { authenticate, restrictBranchAdminAccess } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// Restrict all pricing routes from branch admins
router.use(restrictBranchAdminAccess);

router.post('/', createCatalogEntry);
router.get('/', getCatalogEntries);
router.get('/:id', getCatalogEntry);
router.put('/:id', updateCatalogEntry);
router.patch('/:id/toggle', toggleActivation);
router.delete('/:id', deleteCatalogEntry);

module.exports = router;