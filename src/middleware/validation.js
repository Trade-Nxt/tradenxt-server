const { z } = require('zod');

// ── Reusable sub-schemas ──
const addressSchema = z.object({
  addressLine1: z.string().min(1, 'Address line 1 is required'),
  addressLine2: z.string().optional().default(''),
  city:         z.string().min(1, 'City is required'),
  state:        z.string().min(1, 'State is required'),
  pincode:      z.string().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit pincode'),
  country:      z.string().default('India')
});

const gstinSchema = z.string()
  .regex(
    /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
    'Invalid GSTIN — must be 15 characters in standard format'
  );

const shippingAddressOverrideSchema = z.object({
  addressLine1: z.string().min(1),
  addressLine2: z.string().optional().default(''),
  city:         z.string().min(1),
  state:        z.string().min(1),
  pincode:      z.string().regex(/^[1-9][0-9]{5}$/),
  country:      z.string().default('India'),
  label:        z.string().optional()
}).optional();

const savedAddressSchema = z.object({
  addressLine1: z.string().min(1, 'Address line 1 is required'),
  addressLine2: z.string().optional().default(''),
  city:         z.string().min(1, 'City is required'),
  state:        z.string().min(1, 'State is required'),
  pincode:      z.string().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit pincode'),
  country:      z.string().default('India'),
  label:        z.string().optional()
});

const branchCreateSchema = z.object({
  branchName:    z.string().min(1, 'Branch name is required'),
  gstin:         gstinSchema,
  gstTradeName:  z.string().optional(),
  billToAddress: addressSchema,
  shipToAddress: addressSchema,
  contactDetails: z.object({
    primaryContact: z.string().min(1),
    email:          z.string().email(),
    phone:          z.string().min(10)
  }),
  initialBudget: z.number().min(0).optional()
});

const branchUpdateSchema = z.object({
  branchName:    z.string().min(1).optional(),
  gstin:         gstinSchema.optional(),
  gstTradeName:  z.string().optional(),
  billToAddress: addressSchema.partial().optional(),
  shipToAddress: addressSchema.partial().optional(),
  contactDetails: z.object({
    primaryContact: z.string().min(1).optional(),
    email:          z.string().email().optional(),
    phone:          z.string().min(10).optional()
  }).optional()
});

const validate = (schema) => {
  return (req, res, next) => {
    try {
      schema.parse(req.body);
      next();
    } catch (error) {
      const errors = error.errors.map(err => ({
        field: err.path.join('.'),
        message: err.message
      }));
      
      res.status(400).json({
        error: 'Validation failed',
        details: errors
      });
    }
  };
};

const loginSchema = z.object({
  email: z.string().email('Invalid email format').optional(),
  username: z.string().min(1).optional(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  loginType: z.string().optional()
}).refine(data => data.email || data.username, {
  message: 'Email or username is required',
  path: ['email']
});

const userCreateSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  role: z.enum(['super_admin', 'ops_admin', 'central_admin', 'branch_admin']),
  customerId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional()
});

const customerCreateSchema = z.object({
  companyName: z.string().min(1, 'Company name is required'),
  gstNumber: z.string().optional(),
  panNumber: z.string().optional(),
  contactDetails: z.object({
    primaryContact: z.string().min(1),
    email: z.string().email(),
    phone: z.string().min(10),
    alternatePhone: z.string().optional()
  }),
  addresses: z.object({
    billing: z.object({
      street: z.string().min(1),
      city: z.string().min(1),
      state: z.string().min(1),
      pincode: z.string().regex(/^[0-9]{6}$/, 'Invalid pincode'),
      country: z.string().default('India')
    }),
    shipping: z.array(z.object({
      name: z.string().min(1),
      street: z.string().min(1),
      city: z.string().min(1),
      state: z.string().min(1),
      pincode: z.string().regex(/^[0-9]{6}$/),
      isDefault: z.boolean().default(false)
    })).optional()
  }),
  settings: z.object({
    accessModes: z.array(z.enum(['web', 'mobile'])).default(['web']),
    paymentTerms: z.enum(['net_15', 'net_30', 'net_45', 'advance']).default('net_30'),
    approvalRequired: z.boolean().default(true),
    maxOrderValue: z.number().positive().optional(),
    autoApprovalLimit: z.number().positive().optional()
  }).optional()
});

const locationSchema = z.object({
  name: z.string().min(1, 'Location name is required'),
  type: z.enum(['plant', 'warehouse', 'office']),
  address: z.object({
    street: z.string().min(1),
    city: z.string().min(1),
    state: z.string().min(1),
    pincode: z.string().regex(/^[0-9]{6}$/)
  }),
  monthlyBudget: z.number().min(0).optional(),
  budgetPeriod: z.enum(['monthly', 'quarterly']).default('monthly')
});

const userCreateForCustomerSchema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  role: z.enum(['central_admin', 'branch_admin']),
  locationAccess: z.array(z.object({
    locationId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    permissions: z.array(z.enum(['view', 'order', 'approve']))
  })).optional(),
  approvalLimits: z.object({
    maxOrderValue: z.number().positive().optional(),
    requiresSecondaryApproval: z.boolean().default(false)
  }).optional()
});

const onboardingStepSchema = z.object({
  stepNumber: z.number().min(1).max(6)
});

const categoryCreateSchema = z.object({
  name: z.string().min(1, 'Category name is required'),
  parentId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  description: z.string().optional()
});

const productCreateSchema = z.object({
  name: z.string().min(1, 'Product name is required'),
  description: z.string().optional(),
  shortDescription: z.string().max(200).optional(),
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Valid category ID required'),
  brand: z.string().optional(),
  specifications: z.array(z.object({
    name: z.string().min(1),
    value: z.string().min(1),
    unit: z.string().optional()
  })).optional(),
  pricing: z.object({
    basePrice: z.number().min(0, 'Base price must be positive'),
    mrp: z.number().min(0).optional(),
    gstRate: z.number().min(0).max(100, 'GST rate must be between 0-100'),
    hsnCode: z.string().min(1, 'HSN code is required')
  }),
  inventory: z.object({
    unit: z.enum([
      'mg', 'gram', 'kg', 'quintal', 'ton',
      'ml', 'cl', 'liter', 'gallon', 'barrel', 'cubic_meter',
      'mm', 'cm', 'meter', 'foot', 'yard', 'inch', 'sqft', 'sqmeter',
      'piece', 'dozen', 'gross', 'pair', 'set', 'kit',
      'box', 'carton', 'bundle', 'roll', 'bag', 'sack',
      'tin', 'can', 'bottle', 'drum', 'pallet', 'strip', 'pack',
      'kwh', 'unit'
    ]),
    minOrderQty: z.number().min(1).default(1),
    maxOrderQty: z.number().min(1).optional(),
    packSize: z.number().min(0.001).optional(),
    packLabel: z.string().max(50).optional(),
    packUom: z.string().optional(),
    stockStatus: z.enum(['in_stock', 'low_stock', 'out_of_stock']).default('in_stock')
  }),
  tags: z.array(z.string()).optional()
});

const catalogCreateSchema = z.object({
  name: z.string().min(1, 'Catalog name is required'),
  customerId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Valid customer ID required'),
  type: z.enum(['full_catalog', 'restricted', 'custom']).default('custom'),
  settings: z.object({
    showPrices: z.boolean().default(true),
    allowOrdering: z.boolean().default(true),
    showStock: z.boolean().default(true)
  }).optional()
});

const addProductsToCatalogSchema = z.object({
  productIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).min(1, 'At least one product ID required'),
  locationIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional()
});

const priceListCreateSchema = z.object({
  name: z.string().min(1, 'Price list name is required'),
  customerId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Valid customer ID required'),
  type: z.enum(['customer_specific', 'location_specific', 'volume_based']).default('customer_specific'),
  priority: z.number().min(1).max(10).default(1),
  prices: z.array(z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    customPrice: z.number().min(0, 'Price must be positive'),
    minQty: z.number().min(1).default(1),
    maxQty: z.number().min(1).optional(),
    validFrom: z.string().datetime().optional(),
    validTo: z.string().datetime().optional(),
    locationIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional()
  })).optional(),
  categoryPricing: z.array(z.object({
    categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    discountPercent: z.number().min(0).max(100).default(0),
    markupPercent: z.number().min(0).default(0),
    minQty: z.number().min(1).default(1)
  })).optional(),
  volumeSlabs: z.array(z.object({
    minValue: z.number().min(0),
    maxValue: z.number().min(0).optional(),
    discountPercent: z.number().min(0).max(100)
  })).optional()
});

const calculatePricingSchema = z.object({
  items: z.array(z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    quantity: z.number().min(1)
  })).min(1, 'At least one item required'),
  locationId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  customerId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional()
});

const bulkPricingUploadSchema = z.object({
  priceListId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Valid price list ID required'),
  prices: z.array(z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    customPrice: z.number().min(0),
    minQty: z.number().min(1).default(1),
    maxQty: z.number().min(1).optional(),
    validFrom: z.string().datetime().optional(),
    validTo: z.string().datetime().optional()
  })).min(1, 'At least one price entry required')
});

const orderCreateSchema = z.discriminatedUnion('orderType', [
  // Catalogue order — orderType is 'catalogue' or omitted
  z.object({
    orderType: z.literal('catalogue'),
    items: z.array(z.object({
      productId: z.string().regex(/^[0-9a-fA-F]{24}$/),
      quantity: z.number().min(1)
    })).min(1, 'At least one item required'),
    locationId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
    deliveryAddress: z.object({
      street: z.string().min(1),
      city: z.string().min(1),
      state: z.string().min(1),
      pincode: z.string().regex(/^[0-9]{6}$/)
    }).optional(),
    purchaseOrderNumber: z.string().optional(),
    expectedDeliveryDate: z.string().datetime().optional()
  }),
  // Ad-hoc order
  z.object({
    orderType: z.literal('adhoc'),
    adhocDetails: z.object({
      itemName:        z.string().min(1, 'Item name is required'),
      itemDescription: z.string().min(1, 'Description is required'),
      quantity:        z.number().positive('Quantity must be greater than 0'),
      unit:            z.string().min(1, 'Unit is required'),
      estimatedPrice:  z.number().positive('Estimated price must be greater than 0').optional().nullable(),
      justification:   z.string().min(20, 'Justification must be at least 20 characters'),
      urgency:         z.enum(['normal', 'urgent'], { errorMap: () => ({ message: 'Urgency must be normal or urgent' }) })
    })
  })
]);

// Separate schema for catalogue orders that don't send orderType at all
const catalogueOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.string().regex(/^[0-9a-fA-F]{24}$/),
    quantity: z.number().min(1)
  })).min(1, 'At least one item required'),
  locationId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  deliveryAddress: z.object({
    street: z.string().min(1),
    city: z.string().min(1),
    state: z.string().min(1),
    pincode: z.string().regex(/^[0-9]{6}$/)
  }).optional(),
  shippingAddressOverride: shippingAddressOverrideSchema,
  purchaseOrderNumber: z.string().optional(),
  expectedDeliveryDate: z.string().datetime().optional()
});

const adhocOrderSchema = z.object({
  orderType: z.literal('adhoc'),
  shippingAddressOverride: shippingAddressOverrideSchema,
  adhocDetails: z.object({
    itemName:        z.string().min(1, 'Item name is required'),
    itemDescription: z.string().min(1, 'Description is required'),
    quantity:        z.number().positive('Quantity must be greater than 0'),
    unit:            z.string().min(1, 'Unit is required'),
    estimatedPrice:  z.number().positive('Estimated price must be greater than 0').optional().nullable(),
    justification:   z.string().min(20, 'Justification must be at least 20 characters'),
    urgency:         z.enum(['normal', 'urgent'], { errorMap: () => ({ message: 'Urgency must be normal or urgent' }) })
  })
});

const orderApprovalSchema = z.object({
  comments:    z.string().optional(),
  targetPrice: z.number().positive('Target price must be greater than 0').optional()
});

const orderStatusUpdateSchema = z.object({
  status: z.enum(['processing', 'partially_shipped', 'shipped', 'delivered']),
  comments: z.string().optional()
});

const vendorAssignmentSchema = z.object({
  vendorId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  vendorName: z.string().min(1, 'Vendor name is required'),
  itemIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).min(1, 'At least one item ID required'),
  expectedDelivery: z.string().datetime().optional()
});

const orderCancelSchema = z.object({
  reason: z.string().min(1, 'Cancellation reason is required')
});

const quotePriceSchema = z.object({
  quotedPrice: z.number().positive('Quoted price must be greater than 0'),
  hsnCode: z.string().regex(/^\d{4}(\d{2}(\d{2})?)?$/, 'HSN code must be 4, 6, or 8 digits')
});

const approveQuoteSchema = z.object({
  approved: z.boolean(),
  rejectionReason: z.string().min(10, 'Rejection reason must be at least 10 characters').optional()
}).refine(
  data => data.approved === true || (data.rejectionReason && data.rejectionReason.trim().length >= 10),
  { message: 'Rejection reason is required (min 10 chars) when rejecting a quote', path: ['rejectionReason'] }
);

module.exports = {
  validate,
  loginSchema,
  userCreateSchema,
  customerCreateSchema,
  locationSchema,
  userCreateForCustomerSchema,
  onboardingStepSchema,
  categoryCreateSchema,
  productCreateSchema,
  catalogCreateSchema,
  addProductsToCatalogSchema,
  priceListCreateSchema,
  calculatePricingSchema,
  bulkPricingUploadSchema,
  orderCreateSchema,
  catalogueOrderSchema,
  adhocOrderSchema,
  orderApprovalSchema,
  orderStatusUpdateSchema,
  vendorAssignmentSchema,
  orderCancelSchema,
  quotePriceSchema,
  approveQuoteSchema,
  addressSchema,
  gstinSchema,
  branchCreateSchema,
  branchUpdateSchema,
  shippingAddressOverrideSchema,
  savedAddressSchema
};