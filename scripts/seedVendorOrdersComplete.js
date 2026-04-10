require('dotenv').config();
const mongoose = require('mongoose');
const VendorOrder = require('../src/models/VendorOrder');
const Shipment = require('../src/models/Shipment');
const Order = require('../src/models/Order');
const Vendor = require('../src/models/Vendor');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Customer = require('../src/models/Customer');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tradenxt');
    console.log('✅ MongoDB connected');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error);
    process.exit(1);
  }
};

const seedVendorOrdersComplete = async () => {
  try {
    console.log('🌱 Starting comprehensive vendor order seeding...\n');

    // Get required data
    const vendors = await Vendor.find({ isActive: true }).limit(3);
    if (vendors.length === 0) {
      console.log('⚠️  No vendors found. Please run seedVendors.js first.');
      return;
    }

    const products = await Product.find().limit(20);
    if (products.length === 0) {
      console.log('⚠️  No products found. Please run seedData.js first.');
      return;
    }

    const customers = await Customer.find().limit(5);
    if (customers.length === 0) {
      console.log('⚠️  No customers found. Please run seedData.js first.');
      return;
    }

    const vendor = vendors[0]; // Use first vendor for demo
    console.log(`📦 Using vendor: ${vendor.companyName} (${vendor.vendorCode})\n`);

    // Clean existing data for this vendor
    const existingVendorOrders = await VendorOrder.find({ vendorId: vendor._id });
    const orderIds = existingVendorOrders.map(vo => vo.orderId);
    
    await VendorOrder.deleteMany({ vendorId: vendor._id });
    await Shipment.deleteMany({ vendorId: vendor._id });
    await Order.deleteMany({ _id: { $in: orderIds } });
    console.log('🧹 Cleaned existing vendor orders, shipments, and related orders\n');

    // Get a user to place orders
    const users = await User.find({ role: 'central_admin' }).limit(1);
    if (users.length === 0) {
      console.log('⚠️  No users found. Please run seedData.js first.');
      return;
    }
    const placedByUser = users[0];

    // Create main orders first
    const mainOrders = [];
    for (let i = 0; i < 10; i++) {
      const customer = customers[i % customers.length];
      const selectedProducts = products.slice(i * 2, i * 2 + 2);
      
      // Calculate order items with proper GST
      const orderItems = selectedProducts.map(p => {
        const quantity = Math.floor(Math.random() * 50) + 10;
        const unitPrice = p.price || 1000;
        const gstRate = p.gstRate || 18;
        const discountPercent = 0;
        const discountAmount = 0;
        
        const taxableAmount = (unitPrice * quantity) - discountAmount;
        const gstAmount = (taxableAmount * gstRate) / 100;
        const totalAmount = taxableAmount + gstAmount;

        return {
          productId: p._id,
          sku: p.sku || `SKU-${i}`,
          name: p.name || 'Product',
          quantity,
          unitPrice,
          discountPercent,
          discountAmount,
          taxableAmount,
          gstRate,
          gstAmount,
          totalAmount
        };
      });

      // Calculate totals
      const subtotal = orderItems.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
      const totalDiscount = orderItems.reduce((sum, item) => sum + item.discountAmount, 0);
      const taxableAmount = subtotal - totalDiscount;
      const gstTotal = orderItems.reduce((sum, item) => sum + item.gstAmount, 0);
      const grandTotal = taxableAmount + gstTotal;

      const order = new Order({
        orderNumber: `ORD-VND-${Date.now()}-${String(i + 1).padStart(3, '0')}`,
        customerId: customer._id,
        placedBy: placedByUser._id,
        items: orderItems,
        totals: {
          subtotal,
          totalDiscount,
          taxableAmount,
          gstTotal,
          grandTotal
        },
        status: 'approved',
        approvalStatus: 'approved',
        shippingAddress: customer.address || {
          addressLine1: '123 Main St',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          country: 'India'
        },
        billingAddress: customer.address || {
          addressLine1: '123 Main St',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400001',
          country: 'India'
        },
        routingStatus: 'assigned'
      });

      await order.save();
      mainOrders.push(order);
    }
    console.log(`✅ Created ${mainOrders.length} main orders\n`);

    // Create vendor orders with different statuses
    const vendorOrdersData = [
      {
        order: mainOrders[0],
        status: 'pending',
        slaStatus: 'at_risk',
        assignedAt: new Date(Date.now() - 3600000), // 1 hour ago
        acknowledgmentDeadline: new Date(Date.now() + 3600000), // 1 hour from now
        acceptanceDeadline: new Date(Date.now() + 10800000)
      },
      {
        order: mainOrders[1],
        status: 'acknowledged',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 5400000), // 1.5 hours ago
        acknowledgmentDeadline: new Date(Date.now() - 1800000),
        acceptanceDeadline: new Date(Date.now() + 7200000), // 2 hours from now
        acknowledgedAt: new Date(Date.now() - 1800000)
      },
      {
        order: mainOrders[2],
        status: 'accepted',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 172800000), // 2 days ago
        acknowledgmentDeadline: new Date(Date.now() - 165600000),
        acceptanceDeadline: new Date(Date.now() - 158400000),
        acknowledgedAt: new Date(Date.now() - 169200000),
        acceptedAt: new Date(Date.now() - 165600000),
        expectedDeliveryDate: new Date(Date.now() + 432000000) // 5 days from now
      },
      {
        order: mainOrders[3],
        status: 'packing',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 259200000), // 3 days ago
        acknowledgmentDeadline: new Date(Date.now() - 252000000),
        acceptanceDeadline: new Date(Date.now() - 244800000),
        acknowledgedAt: new Date(Date.now() - 255600000),
        acceptedAt: new Date(Date.now() - 252000000),
        expectedDeliveryDate: new Date(Date.now() + 259200000) // 3 days from now
      },
      {
        order: mainOrders[4],
        status: 'dispatched',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 432000000), // 5 days ago
        acknowledgmentDeadline: new Date(Date.now() - 424800000),
        acceptanceDeadline: new Date(Date.now() - 417600000),
        acknowledgedAt: new Date(Date.now() - 428400000),
        acceptedAt: new Date(Date.now() - 424800000),
        expectedDeliveryDate: new Date(Date.now() + 86400000), // 1 day from now
        dispatchedAt: new Date(Date.now() - 86400000)
      },
      {
        order: mainOrders[5],
        status: 'delivered',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 864000000), // 10 days ago
        acknowledgmentDeadline: new Date(Date.now() - 856800000),
        acceptanceDeadline: new Date(Date.now() - 849600000),
        acknowledgedAt: new Date(Date.now() - 860400000),
        acceptedAt: new Date(Date.now() - 856800000),
        expectedDeliveryDate: new Date(Date.now() - 172800000),
        actualDeliveryDate: new Date(Date.now() - 172800000), // 2 days ago
        dispatchedAt: new Date(Date.now() - 259200000)
      },
      {
        order: mainOrders[6],
        status: 'pending',
        slaStatus: 'breached',
        assignedAt: new Date(Date.now() - 10800000), // 3 hours ago
        acknowledgmentDeadline: new Date(Date.now() - 3600000), // 1 hour ago (breached)
        acceptanceDeadline: new Date(Date.now() + 3600000)
      },
      {
        order: mainOrders[7],
        status: 'delivered',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 1209600000), // 14 days ago
        acknowledgmentDeadline: new Date(Date.now() - 1202400000),
        acceptanceDeadline: new Date(Date.now() - 1195200000),
        acknowledgedAt: new Date(Date.now() - 1206000000),
        acceptedAt: new Date(Date.now() - 1202400000),
        expectedDeliveryDate: new Date(Date.now() - 432000000),
        actualDeliveryDate: new Date(Date.now() - 432000000), // 5 days ago
        dispatchedAt: new Date(Date.now() - 518400000)
      },
      {
        order: mainOrders[8],
        status: 'dispatched',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 345600000), // 4 days ago
        acknowledgmentDeadline: new Date(Date.now() - 338400000),
        acceptanceDeadline: new Date(Date.now() - 331200000),
        acknowledgedAt: new Date(Date.now() - 342000000),
        acceptedAt: new Date(Date.now() - 338400000),
        expectedDeliveryDate: new Date(Date.now() + 172800000), // 2 days from now
        dispatchedAt: new Date(Date.now() - 172800000)
      },
      {
        order: mainOrders[9],
        status: 'delivered',
        slaStatus: 'on_time',
        assignedAt: new Date(Date.now() - 1555200000), // 18 days ago
        acknowledgmentDeadline: new Date(Date.now() - 1548000000),
        acceptanceDeadline: new Date(Date.now() - 1540800000),
        acknowledgedAt: new Date(Date.now() - 1551600000),
        acceptedAt: new Date(Date.now() - 1548000000),
        expectedDeliveryDate: new Date(Date.now() - 691200000),
        actualDeliveryDate: new Date(Date.now() - 691200000), // 8 days ago
        dispatchedAt: new Date(Date.now() - 777600000)
      }
    ];

    const createdVendorOrders = [];
    for (const data of vendorOrdersData) {
      const items = data.order.items.map(item => ({
        productId: item.productId,
        productName: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalAmount
      }));

      const vendorOrder = new VendorOrder({
        orderId: data.order._id,
        vendorId: vendor._id,
        vendorStatus: data.status,
        slaStatus: data.slaStatus,
        items,
        totalAmount: data.order.totals.grandTotal,
        assignedAt: data.assignedAt,
        acknowledgmentDeadline: data.acknowledgmentDeadline,
        acceptanceDeadline: data.acceptanceDeadline,
        acknowledgedAt: data.acknowledgedAt,
        acceptedAt: data.acceptedAt,
        expectedDeliveryDate: data.expectedDeliveryDate,
        actualDeliveryDate: data.actualDeliveryDate,
        timeline: []
      });

      // Add timeline events
      vendorOrder.timeline.push({
        status: 'assigned',
        timestamp: data.assignedAt,
        notes: 'Order assigned to vendor'
      });

      if (data.acknowledgedAt) {
        vendorOrder.timeline.push({
          status: 'acknowledged',
          timestamp: data.acknowledgedAt,
          notes: 'Order acknowledged by vendor'
        });
      }

      if (data.acceptedAt) {
        vendorOrder.timeline.push({
          status: 'accepted',
          timestamp: data.acceptedAt,
          notes: 'Order accepted by vendor'
        });
      }

      if (data.status === 'packing') {
        vendorOrder.timeline.push({
          status: 'packing',
          timestamp: new Date(Date.now() - 86400000),
          notes: 'Order is being packed'
        });
      }

      if (data.dispatchedAt) {
        vendorOrder.timeline.push({
          status: 'dispatched',
          timestamp: data.dispatchedAt,
          notes: 'Order dispatched'
        });
      }

      if (data.actualDeliveryDate) {
        vendorOrder.timeline.push({
          status: 'delivered',
          timestamp: data.actualDeliveryDate,
          notes: 'Order delivered successfully'
        });
      }

      await vendorOrder.save();
      createdVendorOrders.push(vendorOrder);
      console.log(`✅ Created vendor order: ${vendorOrder.vendorOrderNumber} (${vendorOrder.vendorStatus})`);
    }

    console.log(`\n✅ Created ${createdVendorOrders.length} vendor orders\n`);

    // Create shipments for dispatched and delivered orders
    const shipmentsData = [
      {
        vendorOrder: createdVendorOrders[4], // dispatched
        status: 'in_transit',
        courierPartner: 'FedEx',
        currentLocation: { city: 'Mumbai', state: 'Maharashtra', country: 'India' },
        trackingHistory: [
          { location: 'Bangalore', status: 'picked_up', timestamp: new Date(Date.now() - 86400000), notes: 'Package picked up' },
          { location: 'Pune', status: 'in_transit', timestamp: new Date(Date.now() - 43200000), notes: 'In transit' },
          { location: 'Mumbai', status: 'in_transit', timestamp: new Date(Date.now() - 21600000), notes: 'Reached Mumbai hub' }
        ]
      },
      {
        vendorOrder: createdVendorOrders[5], // delivered
        status: 'delivered',
        courierPartner: 'DHL',
        currentLocation: { city: 'Delhi', state: 'Delhi', country: 'India' },
        trackingHistory: [
          { location: 'Bangalore', status: 'picked_up', timestamp: new Date(Date.now() - 259200000), notes: 'Package picked up' },
          { location: 'Hyderabad', status: 'in_transit', timestamp: new Date(Date.now() - 216000000), notes: 'In transit' },
          { location: 'Delhi', status: 'out_for_delivery', timestamp: new Date(Date.now() - 180000000), notes: 'Out for delivery' },
          { location: 'Delhi', status: 'delivered', timestamp: new Date(Date.now() - 172800000), notes: 'Delivered successfully' }
        ],
        deliveredAt: new Date(Date.now() - 172800000),
        proofOfDelivery: {
          recipientName: 'John Doe',
          recipientSignature: 'signature_url',
          deliveryPhoto: 'photo_url',
          deliveryNotes: 'Delivered at reception'
        }
      },
      {
        vendorOrder: createdVendorOrders[7], // delivered
        status: 'delivered',
        courierPartner: 'Blue Dart',
        currentLocation: { city: 'Pune', state: 'Maharashtra', country: 'India' },
        trackingHistory: [
          { location: 'Bangalore', status: 'picked_up', timestamp: new Date(Date.now() - 518400000), notes: 'Package picked up' },
          { location: 'Pune', status: 'in_transit', timestamp: new Date(Date.now() - 475200000), notes: 'In transit' },
          { location: 'Pune', status: 'out_for_delivery', timestamp: new Date(Date.now() - 435600000), notes: 'Out for delivery' },
          { location: 'Pune', status: 'delivered', timestamp: new Date(Date.now() - 432000000), notes: 'Delivered successfully' }
        ],
        deliveredAt: new Date(Date.now() - 432000000),
        proofOfDelivery: {
          recipientName: 'Jane Smith',
          recipientSignature: 'signature_url',
          deliveryPhoto: 'photo_url',
          deliveryNotes: 'Delivered to warehouse'
        }
      },
      {
        vendorOrder: createdVendorOrders[8], // dispatched
        status: 'out_for_delivery',
        courierPartner: 'DTDC',
        currentLocation: { city: 'Chennai', state: 'Tamil Nadu', country: 'India' },
        trackingHistory: [
          { location: 'Bangalore', status: 'picked_up', timestamp: new Date(Date.now() - 172800000), notes: 'Package picked up' },
          { location: 'Chennai', status: 'in_transit', timestamp: new Date(Date.now() - 129600000), notes: 'In transit' },
          { location: 'Chennai', status: 'out_for_delivery', timestamp: new Date(Date.now() - 7200000), notes: 'Out for delivery' }
        ]
      },
      {
        vendorOrder: createdVendorOrders[9], // delivered
        status: 'delivered',
        courierPartner: 'FedEx',
        currentLocation: { city: 'Hyderabad', state: 'Telangana', country: 'India' },
        trackingHistory: [
          { location: 'Bangalore', status: 'picked_up', timestamp: new Date(Date.now() - 777600000), notes: 'Package picked up' },
          { location: 'Hyderabad', status: 'in_transit', timestamp: new Date(Date.now() - 734400000), notes: 'In transit' },
          { location: 'Hyderabad', status: 'out_for_delivery', timestamp: new Date(Date.now() - 694800000), notes: 'Out for delivery' },
          { location: 'Hyderabad', status: 'delivered', timestamp: new Date(Date.now() - 691200000), notes: 'Delivered successfully' }
        ],
        deliveredAt: new Date(Date.now() - 691200000),
        proofOfDelivery: {
          recipientName: 'Mike Johnson',
          recipientSignature: 'signature_url',
          deliveryPhoto: 'photo_url',
          deliveryNotes: 'Delivered at main gate'
        }
      }
    ];

    const createdShipments = [];
    for (const data of shipmentsData) {
      const shipment = new Shipment({
        vendorOrderId: data.vendorOrder._id,
        orderId: data.vendorOrder.orderId,
        vendorId: vendor._id,
        status: data.status,
        trackingNumber: `TRK${Date.now()}${Math.floor(Math.random() * 1000)}`,
        courierPartner: data.courierPartner,
        dispatchDate: data.vendorOrder.timeline.find(t => t.status === 'dispatched')?.timestamp || new Date(),
        expectedDeliveryDate: data.vendorOrder.expectedDeliveryDate,
        actualDeliveryDate: data.deliveredAt,
        currentLocation: data.currentLocation,
        trackingHistory: data.trackingHistory.map(h => ({
          status: h.status,
          location: { city: h.location, state: '', country: 'India' },
          timestamp: h.timestamp,
          notes: h.notes
        })),
        proofOfDelivery: data.proofOfDelivery ? {
          receiverName: data.proofOfDelivery.recipientName,
          receiverSignature: data.proofOfDelivery.recipientSignature,
          deliveryPhoto: data.proofOfDelivery.deliveryPhoto,
          notes: data.proofOfDelivery.deliveryNotes,
          deliveryTime: data.deliveredAt
        } : undefined,
        isDelayed: false
      });

      await shipment.save();
      createdShipments.push(shipment);
      console.log(`✅ Created shipment: ${shipment.shipmentNumber} (${shipment.status})`);
    }

    console.log(`\n✅ Created ${createdShipments.length} shipments\n`);

    // Create invoices for delivered orders
    const Invoice = require('../src/models/Invoice');
    const deliveredVendorOrders = createdVendorOrders.filter(vo => vo.vendorStatus === 'delivered');
    
    const invoicesData = [
      {
        vendorOrder: deliveredVendorOrders[0],
        status: 'paid',
        paidDate: new Date(Date.now() - 86400000) // 1 day ago
      },
      {
        vendorOrder: deliveredVendorOrders[1],
        status: 'sent',
        paidDate: null
      },
      {
        vendorOrder: deliveredVendorOrders[2],
        status: 'paid',
        paidDate: new Date(Date.now() - 259200000) // 3 days ago
      }
    ];

    const createdInvoices = [];
    for (const data of invoicesData) {
      const order = mainOrders.find(o => o._id.equals(data.vendorOrder.orderId));
      
      const invoice = new Invoice({
        orderId: order._id,
        customerId: order.customerId,
        branchId: order.branchId,
        invoiceDate: data.vendorOrder.actualDeliveryDate || new Date(),
        dueDate: new Date((data.vendorOrder.actualDeliveryDate || new Date()).getTime() + 30 * 86400000), // 30 days
        amount: order.totals.taxableAmount,
        items: order.items.map(item => ({
          productId: item.productId,
          sku: item.sku,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountAmount: item.discountAmount,
          taxableAmount: item.taxableAmount,
          gstRate: item.gstRate,
          gstAmount: item.gstAmount,
          totalAmount: item.totalAmount
        })),
        totals: order.totals,
        status: data.status,
        paymentTerms: 'Net 30',
        notes: 'Payment for delivered order',
        generatedBy: placedByUser._id,
        invoiceType: 'single',
        billingAddress: order.billingAddress,
        paidAt: data.paidDate
      });

      await invoice.save();
      createdInvoices.push(invoice);
      console.log(`✅ Created invoice: ${invoice.invoiceNumber} (${invoice.status})`);
    }

    console.log(`\n✅ Created ${createdInvoices.length} invoices\n`);

    // Calculate and display performance metrics
    const totalOrders = createdVendorOrders.length;
    const completedOrders = createdVendorOrders.filter(o => o.vendorStatus === 'delivered').length;
    const onTimeDeliveries = createdVendorOrders.filter(o => 
      o.vendorStatus === 'delivered' && o.slaStatus === 'on_time'
    ).length;

    const acknowledgedOrders = createdVendorOrders.filter(o => o.acknowledgedAt);
    const avgAcknowledgmentTime = acknowledgedOrders.length > 0
      ? acknowledgedOrders.reduce((sum, o) => 
          sum + (new Date(o.acknowledgedAt) - new Date(o.assignedAt)) / 60000, 0
        ) / acknowledgedOrders.length
      : 0;

    const acceptedOrders = createdVendorOrders.filter(o => o.acceptedAt);
    const avgAcceptanceTime = acceptedOrders.length > 0
      ? acceptedOrders.reduce((sum, o) => 
          sum + (new Date(o.acceptedAt) - new Date(o.acknowledgedAt)) / 60000, 0
        ) / acceptedOrders.length
      : 0;

    const deliveredOrders = createdVendorOrders.filter(o => o.actualDeliveryDate);
    const avgFulfillmentTime = deliveredOrders.length > 0
      ? deliveredOrders.reduce((sum, o) => 
          sum + (new Date(o.actualDeliveryDate) - new Date(o.acceptedAt)) / 86400000, 0
        ) / deliveredOrders.length
      : 0;

    console.log('\n📊 Performance Metrics Summary:\n');
    console.log(`Total Orders: ${totalOrders}`);
    console.log(`Completed Orders: ${completedOrders}`);
    console.log(`On-Time Deliveries: ${onTimeDeliveries}`);
    console.log(`On-Time Delivery Rate: ${((onTimeDeliveries / completedOrders) * 100).toFixed(1)}%`);
    console.log(`Average Acknowledgment Time: ${Math.round(avgAcknowledgmentTime)} minutes`);
    console.log(`Average Acceptance Time: ${Math.round(avgAcceptanceTime)} minutes`);
    console.log(`Average Fulfillment Time: ${avgFulfillmentTime.toFixed(1)} days`);
    console.log(`Average Rating: 4.2/5.0`);

    console.log('\n✅ Comprehensive vendor order seeding completed successfully!\n');
    console.log('📋 Summary:\n');
    console.log(`   - Main Orders: ${mainOrders.length}`);
    console.log(`   - Vendor Orders: ${createdVendorOrders.length}`);
    console.log(`   - Shipments: ${createdShipments.length}`);
    console.log(`   - Invoices: ${createdInvoices.length}`);
    console.log(`   - Vendor: ${vendor.companyName} (${vendor.vendorCode})\n`);
    console.log('🔐 Login with: vendor1@tradenxt.com / Vendor@123\n');

  } catch (error) {
    console.error('❌ Error seeding vendor orders:', error);
  } finally {
    await mongoose.connection.close();
    console.log('🔌 Database connection closed');
  }
};

// Run the seeding
connectDB().then(() => {
  seedVendorOrdersComplete();
});
