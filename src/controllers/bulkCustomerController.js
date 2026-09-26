const Customer = require('../models/Customer');
const User = require('../models/User');
const Product = require('../models/Product');
const CustomerProductCatalog = require('../models/CustomerProductCatalog');
const Budget = require('../models/Budget');

const bulkCreateCustomers = async (req, res) => {
  const { customers } = req.body;

  if (!customers || !Array.isArray(customers)) {
    return res.status(400).json({ error: 'customers array is required' });
  }
  if (customers.length === 0) {
    return res.status(400).json({ error: 'customers array cannot be empty' });
  }
  if (customers.length > 500) {
    return res.status(400).json({ error: 'Maximum 500 customers per upload' });
  }

  // Pre-resolve parentCompanyName → parentCustomerId for branch entries
  // Build a map of companyName → _id from both existing DB records and entries in this batch
  const branchEntries = customers.filter(e => e.customerType === 'branch' && e.parentCompanyName);
  const parentNames = [...new Set(branchEntries.map(e => e.parentCompanyName))];

  const parentMap = {}; // companyName → _id (string)

  if (parentNames.length > 0) {
    const existing = await Customer.find({ companyName: { $in: parentNames } }).select('_id companyName');
    existing.forEach(c => { parentMap[c.companyName] = c._id; });
  }

  // Process sequentially so main clients created earlier in the batch are available for branches
  const output = [];

  for (let i = 0; i < customers.length; i++) {
    const entry = customers[i];
    try {
      const { users, parentCompanyName, ...customerData } = entry;

      customerData.customerType = entry.customerType || 'main_admin';
      customerData.isActive = true;
      customerData.settings = {
        ...customerData.settings,
        approvalRequired: true
      };

      // Extract primary GSTIN from gstNumbers array into the dedicated gstin field
      if (!customerData.gstin && customerData.gstNumbers?.length > 0) {
        customerData.gstin = customerData.gstNumbers[0].number || undefined;
      }
      // Also set legacy gstNumber field
      if (!customerData.gstNumber && customerData.gstNumbers?.length > 0) {
        customerData.gstNumber = customerData.gstNumbers[0].number || undefined;
      }

      // Resolve parent for branches
      if (customerData.customerType === 'branch' && parentCompanyName) {
        const parentId = parentMap[parentCompanyName];
        if (parentId) {
          customerData.parentCustomerId = parentId;
          customerData.mainAdminId = parentId;
        } else {
          throw new Error(`Parent company "${parentCompanyName}" not found. Create the main client first or include it earlier in the file.`);
        }
      }

      const customer = new Customer(customerData);
      if (customer.contactDetails?.email === '') {
        customer.contactDetails.email = null;
      }
      await customer.save();

      // Assign all existing active products to this new customer's catalog
      const products = await Product.find({ isActive: true }).select('_id pricing.basePrice').lean();
      if (products.length) {
        const ops = products.map(p => ({
          updateOne: {
            filter: { customerId: customer._id, productId: p._id },
            update: { $setOnInsert: { customerId: customer._id, productId: p._id, customPrice: p.pricing?.basePrice || 0, isActive: true } },
            upsert: true
          }
        }));
        await CustomerProductCatalog.bulkWrite(ops);
      }

      // Create Budget records for any location that has a monthlyBudget set
      const now = new Date();
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      for (const loc of customer.locations) {
        if (loc.monthlyBudget && loc.monthlyBudget > 0) {
          const isHQ = customerData.customerType !== 'branch';
          await Budget.create({
            customerId: isHQ ? customer._id : (customerData.parentCustomerId || customer._id),
            branchId: isHQ ? null : customer._id,
            budgetType: isHQ ? 'main' : 'branch',
            allocatedAmount: loc.monthlyBudget,
            usedAmount: 0,
            period: loc.budgetPeriod || 'monthly',
            startDate: new Date(now.getFullYear(), now.getMonth(), 1),
            endDate: monthEnd,
            isActive: true,
            metadata: { notes: `Auto-created from bulk upload for location: ${loc.name}`, autoRenew: true }
          });
        }
      }

      // Register this customer in parentMap so later branch rows in same batch can find it
      parentMap[customer.companyName] = customer._id;

      let usersCreated = 0;
      const userNotes = [];

      if (users && users.length > 0) {
        const locationName = customerData.locations?.[0]?.name || '';
        for (const userData of users) {
          try {
            const existing = await User.findOne({ email: userData.email });
            if (existing) {
              userNotes.push(`Skipped ${userData.email}: already exists`);
              continue;
            }
            const password = (userData.password && userData.password.trim())
              ? userData.password
              : Math.random().toString(36).slice(-10) + 'A1!';
            const userPayload = {
              email: userData.email,
              password,
              firstName: userData.firstName,
              lastName: userData.lastName,
              phone: userData.phone || undefined,
              role: userData.role,
              userType: userData.role,
              isActive: true,
              locationAccess: locationName
                ? [{ locationName, permissions: userData.role === 'central_admin' ? ['view', 'order', 'approve'] : ['view', 'order'] }]
                : []
            };
            if (customerData.customerType === 'branch') {
              userPayload.customerId = customerData.parentCustomerId || customer._id;
              userPayload.branchId = customer._id;
            } else {
              userPayload.customerId = customer._id;
            }
            const newUser = new User(userPayload);
            await newUser.save();
            usersCreated++;
          } catch (userErr) {
            userNotes.push(`Failed ${userData.email}: ${userErr.message}`);
          }
        }
      }

      output.push({
        companyName: customerData.companyName,
        status: 'success',
        customerCode: customer.customerCode,
        customerId: customer._id,
        usersCreated,
        ...(userNotes.length > 0 ? { notes: userNotes.join('; ') } : {})
      });
    } catch (err) {
      output.push({
        companyName: entry.companyName || 'Unknown',
        status: 'error',
        reason: err.message || String(err)
      });
    }
  }

  const created = output.filter(r => r.status === 'success').length;
  const failed = output.filter(r => r.status === 'error').length;

  return res.status(200).json({ total: customers.length, created, failed, results: output });
};

module.exports = { bulkCreateCustomers };
