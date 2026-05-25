const Customer = require('../models/Customer');
const User = require('../models/User');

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

  const results = await Promise.allSettled(
    customers.map(async (entry) => {
      const { users, ...customerData } = entry;
      customerData.customerType = 'main_admin';
      customerData.isActive = true;

      const customer = new Customer(customerData);
      if (customer.contactDetails?.email === '') {
        customer.contactDetails.email = null;
      }
      await customer.save();

      let usersCreated = 0;
      const userNotes = [];

      if (users && users.length > 0) {
        for (const userData of users) {
          if (!userData.password || userData.password.trim() === '') {
            userNotes.push(`Skipped user ${userData.email}: password is required`);
            continue;
          }
          try {
            const newUser = new User({
              email: userData.email,
              password: userData.password,
              firstName: userData.firstName,
              lastName: userData.lastName,
              role: userData.role,
              userType: userData.role,
              customerId: customer._id,
              isActive: true
            });
            await newUser.save();
            usersCreated++;
          } catch (userErr) {
            userNotes.push(`Failed user ${userData.email}: ${userErr.message}`);
          }
        }
      }

      return {
        companyName: customerData.companyName,
        status: 'success',
        customerCode: customer.customerCode,
        customerId: customer._id,
        usersCreated,
        ...(userNotes.length > 0 ? { notes: userNotes.join('; ') } : {})
      };
    })
  );

  const output = results.map((r, i) => {
    if (r.status === 'fulfilled') return r.value;
    return {
      companyName: customers[i]?.companyName || 'Unknown',
      status: 'error',
      reason: r.reason?.message || String(r.reason)
    };
  });

  const created = output.filter(r => r.status === 'success').length;
  const failed = output.filter(r => r.status === 'error').length;

  return res.status(200).json({
    total: customers.length,
    created,
    failed,
    results: output
  });
};

module.exports = { bulkCreateCustomers };
