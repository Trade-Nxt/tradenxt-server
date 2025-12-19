const express = require('express');
const {
  createCatalogEntry,
  getCatalogEntries,
  getCatalogEntry,
  updateCatalogEntry,
  deleteCatalogEntry,
  toggleActivation
} = require('../controllers/pricingController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.post('/', createCatalogEntry);
router.get('/', getCatalogEntries);
router.get('/:id', getCatalogEntry);
router.put('/:id', updateCatalogEntry);
router.patch('/:id/toggle', toggleActivation);
router.delete('/:id', deleteCatalogEntry);

module.exports = router;