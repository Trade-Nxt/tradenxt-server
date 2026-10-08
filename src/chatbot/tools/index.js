const axios = require('axios');

// In-memory cart and alert storage
const _carts = {};
const _alerts = {};
const _alertPreferences = {};

function cartKey(token) { return token.slice(-20); }

// API client helper - calls internal server APIs
async function apiGet(baseUrl, token, path, params) {
  try {
    const res = await axios.get(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      params,
      timeout: 15000
    });
    return { status: res.status, data: res.data };
  } catch (e) {
    return { status: e.response?.status || 500, data: e.response?.data || { error: e.message } };
  }
}

async function apiPost(baseUrl, token, path, body) {
  try {
    const res = await axios.post(`${baseUrl}${path}`, body, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      timeout: 15000
    });
    return { status: res.status, data: res.data };
  } catch (e) {
    return { status: e.response?.status || 500, data: e.response?.data || { error: e.message } };
  }
}

async function apiDelete(baseUrl, token, path, body) {
  try {
    const res = await axios.delete(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      data: body,
      timeout: 15000
    });
    return { status: res.status, data: res.data };
  } catch (e) {
    return { status: e.response?.status || 500, data: e.response?.data || { error: e.message } };
  }
}

// ═══════════════ TOOL DEFINITIONS ═══════════════

const ALL_TOOLS = [
  // Catalog
  { name: 'search_catalog', description: "Search the customer's product catalog. Returns products with pricing specific to their company.", inputSchema: { json: { type: 'object', properties: { search: { type: 'string', description: 'Search keyword' }, category: { type: 'string', description: 'Filter by category' }, page: { type: 'integer', description: 'Page number' } }, required: [] } } },
  { name: 'get_catalog_categories', description: "Get all product categories available in the customer's catalog.", inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  { name: 'search_products', description: 'Search all products with filters for comparison.', inputSchema: { json: { type: 'object', properties: { search: { type: 'string' }, category: { type: 'string' } }, required: [] } } },
  // Orders
  { name: 'get_orders', description: "Get user's order history. Supports filtering by status.", inputSchema: { json: { type: 'object', properties: { status: { type: 'string', enum: ['draft', 'pending_approval', 'approved', 'processing', 'shipped', 'delivered', 'cancelled'] }, page: { type: 'integer' }, limit: { type: 'integer' } }, required: [] } } },
  { name: 'get_order_detail', description: 'Get detailed information about a specific order by ID.', inputSchema: { json: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] } } },
  { name: 'create_order', description: 'Create a new order. ALWAYS confirm with user before calling.', inputSchema: { json: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { productId: { type: 'string' }, quantity: { type: 'integer' } }, required: ['productId', 'quantity'] } }, notes: { type: 'string' } }, required: ['items'] } } },
  { name: 'cancel_order', description: 'Cancel an existing order. ALWAYS confirm with user first.', inputSchema: { json: { type: 'object', properties: { order_id: { type: 'string' }, reason: { type: 'string' } }, required: ['order_id', 'reason'] } } },
  { name: 'get_pending_approvals', description: 'Get orders pending approval.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  // Invoices
  { name: 'get_invoices', description: 'Get all invoices for the user.', inputSchema: { json: { type: 'object', properties: { status: { type: 'string' } }, required: [] } } },
  { name: 'get_invoice_detail', description: 'Get detailed information about a specific invoice.', inputSchema: { json: { type: 'object', properties: { invoice_id: { type: 'string' } }, required: ['invoice_id'] } } },
  { name: 'get_invoice_by_order', description: 'Get invoice associated with a specific order.', inputSchema: { json: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] } } },
  // Shipments
  { name: 'track_shipment', description: 'Track a shipment by tracking number.', inputSchema: { json: { type: 'object', properties: { tracking_number: { type: 'string' } }, required: ['tracking_number'] } } },
  { name: 'get_shipments', description: 'Get all shipments for the user.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  // Reports
  { name: 'get_sales_report', description: 'Get sales/spend report.', inputSchema: { json: { type: 'object', properties: { startDate: { type: 'string' }, endDate: { type: 'string' } }, required: [] } } },
  { name: 'get_order_status_report', description: 'Get order status breakdown report.', inputSchema: { json: { type: 'object', properties: { startDate: { type: 'string' }, endDate: { type: 'string' } }, required: [] } } },
  { name: 'get_inventory_report', description: 'Get inventory/stock report.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  // Cart
  { name: 'add_to_cart', description: "Add items to the user's cart.", inputSchema: { json: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { productId: { type: 'string' }, productName: { type: 'string' }, quantity: { type: 'integer' }, price: { type: 'number' } }, required: ['productId', 'productName', 'quantity'] } } }, required: ['items'] } } },
  { name: 'view_cart', description: 'Show current cart contents.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  { name: 'update_cart_item', description: 'Update quantity of an item in cart, or remove it (quantity=0).', inputSchema: { json: { type: 'object', properties: { productId: { type: 'string' }, productName: { type: 'string' }, quantity: { type: 'integer' } }, required: ['quantity'] } } },
  { name: 'clear_cart', description: 'Remove all items from cart.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  { name: 'checkout', description: 'Place the order with all items in cart. ALWAYS confirm first.', inputSchema: { json: { type: 'object', properties: { notes: { type: 'string' } }, required: [] } } },
  // Activity
  { name: 'get_activity_report', description: 'Generate comprehensive activity report: total spend, order frequency, top products, trends.', inputSchema: { json: { type: 'object', properties: { period: { type: 'string', enum: ['last_week', 'last_month', 'last_quarter', 'all'] } }, required: [] } } },
  { name: 'get_spend_by_category', description: 'Get spending breakdown by product category.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  { name: 'get_order_frequency', description: 'Analyze ordering patterns — frequency, peak days, average order value.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  // Vendor Analytics
  { name: 'get_vendor_rate_cards', description: 'Get rate cards from vendors for comparison.', inputSchema: { json: { type: 'object', properties: { status: { type: 'string', enum: ['active', 'inactive', 'pending'] } }, required: [] } } },
  { name: 'compare_vendors', description: 'Get vendor comparison data.', inputSchema: { json: { type: 'object', properties: { productId: { type: 'string' }, category: { type: 'string' } }, required: [] } } },
  { name: 'get_client_rate_cards', description: "Get the client's current rate cards.", inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  // Price Intelligence & Negotiation
  { name: 'get_price_intelligence', description: 'Get market price intelligence for a product — estimated price, historical range, trend, volatility and confidence score. Use this when buyer asks about market price or wants to know what a product should cost.', inputSchema: { json: { type: 'object', properties: { product_id: { type: 'string', description: 'MongoDB product ID' }, lookback_days: { type: 'integer', description: 'How many days of history to analyze (default 180)' } }, required: ['product_id'] } } },
  { name: 'benchmark_vendor_quote', description: 'Benchmark a vendor quoted price against market intelligence. Returns deviation %, assessment (below_market/at_market/above_market/significantly_above_market) and negotiation range. Use when buyer shares a vendor quote and asks if it is reasonable.', inputSchema: { json: { type: 'object', properties: { product_id: { type: 'string', description: 'MongoDB product ID' }, vendor_quote: { type: 'number', description: 'The price quoted by the vendor' }, vendor_name: { type: 'string', description: 'Vendor name (optional, for context)' } }, required: ['product_id', 'vendor_quote'] } } },
  { name: 'normalize_product', description: 'Match a raw or variant product description to a catalog product. Use when buyer mentions a product by a non-standard name like "MS Rod 10mm" or "SS Bolt M8".', inputSchema: { json: { type: 'object', properties: { description: { type: 'string', description: 'Raw product description to match' } }, required: ['description'] } } },
  // Alerts
  { name: 'get_alerts', description: 'Get all pending alerts/notifications.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  { name: 'check_reorder_alerts', description: 'Check if any products are due for reorder based on ordering patterns.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  { name: 'check_budget_alerts', description: 'Check budget status and alert if approaching limits.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
  { name: 'check_pending_action_alerts', description: 'Check for items needing attention: approvals, deliveries, invoices.', inputSchema: { json: { type: 'object', properties: {}, required: [] } } },
];

// ═══════════════ TOOL EXECUTORS ═══════════════

async function executeTool(toolName, toolInput, token, baseUrl) {
  const key = cartKey(token);

  switch (toolName) {
    // Catalog
    case 'search_catalog': {
      const params = {};
      if (toolInput.search) params.search = toolInput.search;
      if (toolInput.category) params.category = toolInput.category;
      if (toolInput.page) params.page = toolInput.page;
      return JSON.stringify(await apiGet(baseUrl, token, '/catalog/products', params));
    }
    case 'get_catalog_categories':
      return JSON.stringify(await apiGet(baseUrl, token, '/catalog/categories'));
    case 'search_products': {
      const params = {};
      if (toolInput.search) params.search = toolInput.search;
      if (toolInput.category) params.category = toolInput.category;
      return JSON.stringify(await apiGet(baseUrl, token, '/products/search', params));
    }

    // Orders
    case 'get_orders': {
      const params = {};
      if (toolInput.status) params.status = toolInput.status;
      if (toolInput.page) params.page = toolInput.page;
      if (toolInput.limit) params.limit = toolInput.limit;
      return JSON.stringify(await apiGet(baseUrl, token, '/orders', params));
    }
    case 'get_order_detail':
      return JSON.stringify(await apiGet(baseUrl, token, `/orders/${toolInput.order_id}`));
    case 'create_order': {
      const body = { items: toolInput.items, orderType: 'catalogue' };
      if (toolInput.notes) body.notes = toolInput.notes;
      return JSON.stringify(await apiPost(baseUrl, token, '/orders', body));
    }
    case 'cancel_order':
      return JSON.stringify(await apiDelete(baseUrl, token, `/orders/${toolInput.order_id}`, { reason: toolInput.reason || 'Cancelled via chatbot' }));
    case 'get_pending_approvals':
      return JSON.stringify(await apiGet(baseUrl, token, '/orders/pending-approval'));

    // Invoices
    case 'get_invoices': {
      const params = {};
      if (toolInput.status) params.status = toolInput.status;
      return JSON.stringify(await apiGet(baseUrl, token, '/invoices', params));
    }
    case 'get_invoice_detail':
      return JSON.stringify(await apiGet(baseUrl, token, `/invoices/${toolInput.invoice_id}`));
    case 'get_invoice_by_order':
      return JSON.stringify(await apiGet(baseUrl, token, `/invoices/order/${toolInput.order_id}`));

    // Shipments
    case 'track_shipment':
      return JSON.stringify(await apiGet(baseUrl, token, `/shipments/track/${toolInput.tracking_number}`));
    case 'get_shipments':
      return JSON.stringify(await apiGet(baseUrl, token, '/shipments'));

    // Reports
    case 'get_sales_report': {
      const params = {};
      if (toolInput.startDate) params.startDate = toolInput.startDate;
      if (toolInput.endDate) params.endDate = toolInput.endDate;
      return JSON.stringify(await apiGet(baseUrl, token, '/reports/sales', params));
    }
    case 'get_order_status_report': {
      const params = {};
      if (toolInput.startDate) params.startDate = toolInput.startDate;
      if (toolInput.endDate) params.endDate = toolInput.endDate;
      return JSON.stringify(await apiGet(baseUrl, token, '/reports/order-status', params));
    }
    case 'get_inventory_report':
      return JSON.stringify(await apiGet(baseUrl, token, '/reports/inventory'));

    // Cart (in-memory)
    case 'add_to_cart': {
      if (!_carts[key]) _carts[key] = [];
      const added = [];
      for (const item of (toolInput.items || [])) {
        const existing = _carts[key].find(c => c.productId === item.productId);
        if (existing) {
          existing.quantity += item.quantity;
          if (item.price) existing.price = item.price;
          added.push(`${existing.productName} (qty: ${existing.quantity})`);
        } else {
          _carts[key].push({ productId: item.productId, productName: item.productName, quantity: item.quantity, price: item.price || 0 });
          added.push(`${item.productName} (qty: ${item.quantity})`);
        }
      }
      const total = _carts[key].reduce((s, i) => s + (i.price || 0) * i.quantity, 0);
      return `Added to cart: ${added.join(', ')}. Cart has ${_carts[key].length} items. Estimated total: ₹${total.toFixed(0)}`;
    }
    case 'view_cart': {
      if (!_carts[key] || !_carts[key].length) return 'Cart is empty.';
      const lines = _carts[key].map((item, i) => {
        const sub = (item.price || 0) * item.quantity;
        return `${i + 1}. ${item.productName} — Qty: ${item.quantity} — ₹${item.price} x ${item.quantity} = ₹${sub.toFixed(0)}`;
      });
      const total = _carts[key].reduce((s, i) => s + (i.price || 0) * i.quantity, 0);
      return `Cart (${_carts[key].length} items):\n${lines.join('\n')}\n\nEstimated Total: ₹${total.toFixed(0)} (excl. GST)`;
    }
    case 'update_cart_item': {
      if (!_carts[key] || !_carts[key].length) return 'Cart is empty.';
      const found = _carts[key].find(i =>
        (toolInput.productId && i.productId === toolInput.productId) ||
        (toolInput.productName && i.productName.toLowerCase().includes(toolInput.productName.toLowerCase()))
      );
      if (!found) return `Item not found in cart. Items: ${_carts[key].map(i => i.productName).join(', ')}`;
      if (toolInput.quantity <= 0) {
        _carts[key] = _carts[key].filter(i => i !== found);
        return `Removed ${found.productName}. Cart has ${_carts[key].length} items.`;
      }
      found.quantity = toolInput.quantity;
      return `Updated ${found.productName} quantity to ${toolInput.quantity}.`;
    }
    case 'clear_cart':
      _carts[key] = [];
      return 'Cart cleared.';
    case 'checkout': {
      if (!_carts[key] || !_carts[key].length) return 'Cart is empty. Add items first.';
      const orderItems = _carts[key].map(i => ({ productId: i.productId, quantity: i.quantity }));
      const body = { items: orderItems, orderType: 'catalogue' };
      if (toolInput.notes) body.notes = toolInput.notes;
      const result = await apiPost(baseUrl, token, '/orders', body);
      if (result.status >= 200 && result.status < 300) {
        _carts[key] = [];
        return `Order placed successfully! ${JSON.stringify(result.data)}. Cart cleared.`;
      }
      return `Failed to place order: ${JSON.stringify(result.data)}. Items still in cart.`;
    }

    // Activity
    case 'get_activity_report': {
      const ordersRes = await apiGet(baseUrl, token, '/orders', { limit: 100 });
      const invoicesRes = await apiGet(baseUrl, token, '/invoices');
      const orders = extractOrders(ordersRes);
      const invoices = (invoicesRes.status === 200 && invoicesRes.data) ? (invoicesRes.data.invoices || invoicesRes.data) : [];
      const totalSpend = orders.reduce((s, o) => s + getAmount(o), 0);
      const statusCounts = {};
      orders.forEach(o => { const st = o.status || 'unknown'; statusCounts[st] = (statusCounts[st] || 0) + 1; });
      const productSpend = {};
      orders.forEach(o => (o.items || []).forEach(item => {
        const name = item.productName || item.name || 'Unknown';
        const spend = (item.price || item.unitPrice || 0) * (item.quantity || 1);
        productSpend[name] = (productSpend[name] || 0) + spend;
      }));
      const topProducts = Object.entries(productSpend).sort((a, b) => b[1] - a[1]).slice(0, 10);
      return JSON.stringify({ total_orders: orders.length, total_spend: totalSpend, avg_order_value: orders.length ? Math.round(totalSpend / orders.length) : 0, status_breakdown: statusCounts, top_products: topProducts.map(([name, spend]) => ({ name, spend })) });
    }
    case 'get_spend_by_category': {
      const ordersRes = await apiGet(baseUrl, token, '/orders', { limit: 100 });
      const orders = extractOrders(ordersRes);
      const catSpend = {};
      orders.forEach(o => (o.items || []).forEach(item => {
        let cat = item.category || item.categoryName || 'Uncategorized';
        if (typeof cat === 'object') cat = cat.name || cat.level1MainCategory || 'Uncategorized';
        const spend = (item.price || item.unitPrice || 0) * (item.quantity || 1);
        catSpend[cat] = (catSpend[cat] || 0) + spend;
      }));
      return JSON.stringify({ category_spend: Object.entries(catSpend).sort((a, b) => b[1] - a[1]).map(([category, spend]) => ({ category, spend })) });
    }
    case 'get_order_frequency': {
      const ordersRes = await apiGet(baseUrl, token, '/orders', { limit: 100 });
      const orders = extractOrders(ordersRes);
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const dayCounts = {};
      orders.forEach(o => {
        if (o.createdAt) {
          const d = new Date(o.createdAt);
          const day = days[d.getDay()];
          dayCounts[day] = (dayCounts[day] || 0) + 1;
        }
      });
      const peak = Object.entries(dayCounts).sort((a, b) => b[1] - a[1])[0];
      return JSON.stringify({ total_orders: orders.length, orders_by_day: dayCounts, peak_day: peak ? peak[0] : 'N/A' });
    }

    // Vendor Analytics
    case 'get_vendor_rate_cards': {
      const params = {};
      if (toolInput.status) params.status = toolInput.status;
      return JSON.stringify(await apiGet(baseUrl, token, '/vendor-rate-cards', params));
    }
    case 'compare_vendors': {
      const params = {};
      if (toolInput.productId) params.productId = toolInput.productId;
      if (toolInput.category) params.category = toolInput.category;
      return JSON.stringify(await apiGet(baseUrl, token, '/vendor-comparison', params));
    }
    case 'get_client_rate_cards':
      return JSON.stringify(await apiGet(baseUrl, token, '/client-rate-cards'));

    // Price Intelligence & Negotiation
    case 'get_price_intelligence': {
      const params = {};
      if (toolInput.lookback_days) params.lookbackDays = toolInput.lookback_days;
      params.withInsight = 'false';
      const res = await apiGet(baseUrl, token, `/price-intelligence/${toolInput.product_id}`, params);
      if (res.status !== 200) return JSON.stringify(res.data);
      const d = res.data.data;
      if (d.status === 'no_data') return 'No price history available for this product yet.';
      return JSON.stringify({
        product: d.productName, unit: d.unit,
        estimatedCurrentPrice: d.statistics.estimatedCurrentPrice,
        average: d.statistics.average,
        min: d.statistics.min, max: d.statistics.max,
        trend: d.trend,
        volatilityPercent: d.statistics.volatilityPercent,
        priceChangePercent: d.statistics.priceChangePercent,
        confidence: d.confidence,
        dataPoints: d.statistics.dataPoints
      });
    }
    case 'benchmark_vendor_quote': {
      const body = { productId: toolInput.product_id, vendorQuote: toolInput.vendor_quote };
      const res = await apiPost(baseUrl, token, '/price-intelligence/benchmark', body);
      if (res.status !== 200) return JSON.stringify(res.data);
      const d = res.data.data;
      if (d.status === 'no_data') return 'No price history available to benchmark this quote.';
      const b = d.benchmark;
      return JSON.stringify({
        product: d.productName,
        vendorQuote: b.vendorQuote,
        vendorName: toolInput.vendor_name || 'Vendor',
        estimatedMarketPrice: b.estimatedMarketPrice,
        deviationFromMarketPercent: b.deviationFromEstimatePercent,
        assessment: b.assessment,
        percentilePosition: b.percentilePosition,
        negotiationRange: b.negotiationRange,
        trend: d.trend,
        historicalAverage: d.statistics.average,
        historicalMin: d.statistics.min,
        historicalMax: d.statistics.max,
        confidence: d.confidence
      });
    }
    case 'normalize_product': {
      const res = await apiPost(baseUrl, token, '/price-intelligence/normalize', { description: toolInput.description });
      if (res.status !== 200) return JSON.stringify(res.data);
      return JSON.stringify(res.data.data);
    }

    // Alerts
    case 'get_alerts': {
      const ordersRes = await apiGet(baseUrl, token, '/orders', { limit: 50 });
      const orders = extractOrders(ordersRes);
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const monthlySpend = orders.filter(o => (o.createdAt || '').startsWith(month)).reduce((s, o) => s + getAmount(o), 0);
      const alerts = [];
      if (monthlySpend > 50000) alerts.push({ type: 'budget', severity: 'MEDIUM', title: 'High Spend', message: `Monthly spend is ₹${monthlySpend.toFixed(0)}` });
      const approvals = await apiGet(baseUrl, token, '/orders/pending-approval');
      if (approvals.status === 200) {
        const pending = (approvals.data.orders || []);
        if (pending.length) alerts.push({ type: 'action', severity: 'HIGH', title: 'Pending Approvals', message: `${pending.length} orders need approval` });
      }
      if (!alerts.length) return 'No alerts at this time. Everything looks good! ✅';
      return alerts.map((a, i) => `${i + 1}. [${a.severity}] ${a.title}: ${a.message}`).join('\n');
    }
    case 'check_reorder_alerts': {
      const ordersRes = await apiGet(baseUrl, token, '/orders', { limit: 50 });
      const orders = extractOrders(ordersRes);
      if (!orders.length) return 'No order history to analyze.';
      const productOrders = {};
      orders.forEach(o => (o.items || []).forEach(item => {
        const name = item.productName || item.name || 'Unknown';
        const pid = typeof item.productId === 'object' ? item.productId._id : (item.productId || name);
        if (!productOrders[pid]) productOrders[pid] = { name, dates: [], quantities: [] };
        productOrders[pid].dates.push(o.createdAt);
        productOrders[pid].quantities.push(item.quantity || 1);
      }));
      const suggestions = [];
      const now = Date.now();
      for (const [, info] of Object.entries(productOrders)) {
        if (info.dates.length < 2) continue;
        const sorted = info.dates.filter(Boolean).sort();
        const gaps = [];
        for (let i = 1; i < sorted.length; i++) gaps.push((new Date(sorted[i]) - new Date(sorted[i - 1])) / 86400000);
        const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
        const daysSince = (now - new Date(sorted[sorted.length - 1])) / 86400000;
        if (avgGap > 0 && daysSince > avgGap * 1.5) {
          suggestions.push({ product: info.name, avg_frequency_days: Math.round(avgGap), days_since_last: Math.round(daysSince), status: 'OVERDUE' });
        }
      }
      if (!suggestions.length) return 'No reorder alerts. All products within normal cycle.';
      return JSON.stringify({ reorder_suggestions: suggestions });
    }
    case 'check_budget_alerts': {
      const ordersRes = await apiGet(baseUrl, token, '/orders', { limit: 100 });
      const orders = extractOrders(ordersRes);
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const monthlySpend = orders.filter(o => (o.createdAt || '').startsWith(month)).reduce((s, o) => s + getAmount(o), 0);
      return JSON.stringify({ current_month_spend: monthlySpend, status: monthlySpend > 50000 ? 'WARNING' : 'OK' });
    }
    case 'check_pending_action_alerts': {
      const actions = [];
      const approvals = await apiGet(baseUrl, token, '/orders/pending-approval');
      if (approvals.status === 200 && approvals.data.orders?.length) actions.push({ type: 'approvals', count: approvals.data.orders.length, message: `${approvals.data.orders.length} order(s) awaiting approval` });
      const invoices = await apiGet(baseUrl, token, '/invoices');
      if (invoices.status === 200) {
        const pending = ((invoices.data.invoices || []).filter(i => ['pending', 'unpaid', 'overdue'].includes(i.status)));
        if (pending.length) actions.push({ type: 'invoices', count: pending.length, message: `${pending.length} invoice(s) pending payment` });
      }
      if (!actions.length) return 'No pending actions. All caught up! ✅';
      return JSON.stringify({ pending_actions: actions });
    }

    default:
      return `Unknown tool: ${toolName}`;
  }
}

// Helpers
function extractOrders(result) {
  if (result.status === 200 && result.data) {
    const orders = result.data.orders || result.data;
    return Array.isArray(orders) ? orders : [];
  }
  return [];
}

function getAmount(item) {
  for (const k of ['totalAmount', 'total', 'amount', 'grandTotal', 'netAmount']) {
    if (typeof item[k] === 'number') return item[k];
  }
  return 0;
}

// Convert to Bedrock Converse toolConfig format
function getToolConfig() {
  return {
    tools: ALL_TOOLS.map(t => ({
      toolSpec: { name: t.name, description: t.description, inputSchema: t.inputSchema }
    }))
  };
}

module.exports = { executeTool, getToolConfig, ALL_TOOLS };
