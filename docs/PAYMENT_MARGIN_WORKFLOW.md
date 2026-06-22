# TradeNXT — Payment & Margin System Documentation
## For Developers | Version 1.0 | June 2025

---

## 1. The Big Picture — How TradeNXT Makes Money

TradeNXT is a **middleman** (Principal Model). It buys from vendors at their price and sells to clients at a higher price. The difference is TradeNXT's revenue.

```
┌──────────┐          ┌──────────────┐          ┌──────────┐
│  VENDOR  │ ──₹80──▶ │   TradeNXT   │ ──₹88──▶ │  CLIENT  │
│          │          │  (keeps ₹8)  │          │          │
└──────────┘          └──────────────┘          └──────────┘
     ▲                                               │
     │              Vendor Price: ₹80                │
     │              TradeNXT Price: ₹88              │
     │              Margin: ₹8 (10%)                 │
     └───────────────────────────────────────────────┘
```

**Key Rule:** The vendor NEVER sees ₹88. The client NEVER sees ₹80.

---

## 2. The Margin Engine — How Prices Are Calculated

The margin is NOT a flat percentage. It's calculated in **4 layers**, applied in order:

### Layer 1: Category Default Margin
Every product category has a margin band (min%, max%, default%).

| Category | Min | Max | Default |
|----------|-----|-----|---------|
| Office Supplies | 8% | 12% | 10% |
| Pantry & Beverages | 6% | 10% | 8% |
| Safety & PPE | 12% | 16% | 14% |
| Corporate Gifting | 15% | 22% | 18% |

### Layer 2: Item-Level Override
Super admin can set a different margin for a specific product (e.g., a heavily price-compared item).

### Layer 3: Client-Level Adjustment
A strategic enterprise client can get a discount (e.g., -2% across all categories).

### Layer 4: MRP Auto-Cap (overridable by super admin)
If the calculated price exceeds MRP x 95%, it's automatically capped. Super admin can skip this per item.

---

### Worked Example

**Product:** Cello Pen Pack  
**Vendor Price:** ₹80  
**MRP:** ₹130  
**Category:** Office Supplies (default margin: 10%)

```
Step 1 (Category):    Margin = 10%
Step 2 (Item Override): No override → stays 10%
Step 3 (Client Adj):  Client has -2% adjustment → Margin = 8%
Step 4 (MRP Cap):     Display = ₹80 × 1.08 = ₹86.40
                      MRP Cap = ₹130 × 0.95 = ₹123.50
                      ₹86.40 < ₹123.50 → NO CAP needed

Final TradeNXT Price: ₹86.40
Effective Margin: 8%
```

**Another Example — MRP Cap Kicks In:**

**Product:** Lifebuoy Soap  
**Vendor Price:** ₹90  
**MRP:** ₹100  
**Category:** Housekeeping (default margin: 12%)

```
Step 1 (Category):    Margin = 12%
Step 2 (No override)
Step 3 (No client adj)
Step 4 (MRP Cap):     Display = ₹90 × 1.12 = ₹100.80
                      MRP Cap = ₹100 × 0.95 = ₹95.00
                      ₹100.80 > ₹95.00 → CAPPED at ₹95.00

Final TradeNXT Price: ₹95.00
Effective Margin: 5.6% (compressed)
Alert: "Margin compressed due to MRP cap"
```

**Suppression Example:**

**Product:** Branded Water Bottle  
**Vendor Price:** ₹96  
**MRP:** ₹100

```
Vendor Floor = MRP × 90% = ₹90
Vendor Price (₹96) >= Floor (₹90) → ITEM SUPPRESSED
Not shown to client. Admin alerted.
```

---

## 3. The Payment Flow — What Happens When an Order is Delivered

```
ORDER DELIVERED
       │
       ├──▶ Auto-generate Invoice (existing feature)
       │
       ├──▶ Create ClientPayment record
       │       • Client owes TradeNXT ₹88 + GST
       │       • Status: "invoiced"
       │       • Due in 30 days
       │
       └──▶ Create VendorPayment record
               • TradeNXT owes Vendor ₹80 - 3% platform fee = ₹77.60
               • Status: "delivery_confirmed"
               • Settlement in 3 days
```

### Money Flow Timeline:
```
Day 0:   Order delivered → Payment records created
Day 3:   Vendor gets paid ₹77.60 (from escrow)
Day 30:  Client pays ₹88 + GST to TradeNXT (into escrow)

TradeNXT keeps:
  Margin:        ₹8.00
  Platform Fee:  ₹2.40 (3% of ₹80)
  Total Revenue: ₹10.40 per order
```

---

## 4. Where Everything Lives — File Locations

### Backend (tradenxt-server/src/)

| File | Purpose |
|------|---------|
| models/CategoryMargin.js | Stores category margin bands |
| models/ItemMarginOverride.js | Per-product margin override + skipMrpCap flag |
| models/ClientMarginProfile.js | Per-client margin discount |
| models/ClientPayment.js | What clients owe TradeNXT |
| models/VendorPayment.js | What TradeNXT owes vendors |
| services/marginEngine.js | The 4-layer price calculator |
| services/paymentService.js | Creates payment records on delivery |
| controllers/marginController.js | CRUD APIs for margin config |
| controllers/paymentController.js | Payment listing, mark paid, settle, escrow |
| routes/margin.js | /api/v1/margins/* routes |
| routes/payments.js | /api/v1/payments/* routes |

### Dashboard (tradenxt-dashboard/src/)

| File | Purpose |
|------|---------|
| pages/MarginsPage.tsx | Admin UI — 4 tabs for margin management |
| pages/PaymentsPage.tsx | Admin UI — Client Receivables + Vendor Payables + Escrow |

### Web Portal — Client (tradenxt-web/src/)

| File | Purpose |
|------|---------|
| pages/PaymentsPage.tsx | Client sees their dues and can pay |

### Vendor Portal (tradenxt-vendor/src/)

| File | Purpose |
|------|---------|
| pages/PaymentsPage.tsx | Vendor sees settlements + platform fee deductions |

---

## 5. What Each Portal Shows

### Dashboard (Super Admin sees EVERYTHING)

**Margins Page** (/margins):
- Tab 1: Category Margins — set default % per category
- Tab 2: Item Overrides — override specific products + skip MRP cap toggle
- Tab 3: Client Profiles — give discounts to specific clients
- Tab 4: Exception Report — items with compressed/suppressed margins

**Payments Page** (/payments):
- Escrow Summary widget (balance, margin earned, fees earned)
- Tab 1: Client Receivables — all money clients owe, "Mark Paid" button
- Tab 2: Vendor Payables — all money owed to vendors, "Confirm Delivery" and "Settle" buttons

### Web Portal (Client sees ONLY their prices)

**Payments Page** (/payments):
- Summary cards (Total Due, Paid, Pending, Overdue)
- Table: Order #, Invoice #, Amount (TradeNXT Price), GST, Total Due, Due Date, Status
- "Pay Now" button
- **NEVER shows:** vendor cost, margin %, margin amount

### Vendor Portal (Vendor sees ONLY their settlement)

**Payments Page** (/payments):
- Tab 1: Settlements — vendor price, platform fee deducted, net payable, settlement date
- Tab 2: Invoices (legacy) — old invoice-based view
- **NEVER shows:** TradeNXT selling price, margin amount, client identity

---

## 6. API Routes — Quick Reference

### Margin APIs (Super Admin only)

```
GET    /api/v1/margins/category          → List all category margins
POST   /api/v1/margins/category          → Create/update category margin
DELETE  /api/v1/margins/category/:id      → Delete category margin

GET    /api/v1/margins/item-override     → List item overrides
POST   /api/v1/margins/item-override     → Create/update item override
DELETE  /api/v1/margins/item-override/:id → Delete item override

GET    /api/v1/margins/client-profile    → List client profiles
POST   /api/v1/margins/client-profile    → Create/update client profile
DELETE  /api/v1/margins/client-profile/:id → Delete client profile

POST   /api/v1/margins/calculate         → Test price calculation
GET    /api/v1/margins/exceptions        → Items with margin problems
```

### Payment APIs

```
── Super Admin (Dashboard) ──
GET    /api/v1/payments/client                    → All client receivables
POST   /api/v1/payments/client/:id/pay            → Mark client payment received
GET    /api/v1/payments/vendor                    → All vendor payables
POST   /api/v1/payments/vendor/:id/settle         → Settle vendor payment
POST   /api/v1/payments/vendor/:id/confirm-delivery → Confirm delivery
GET    /api/v1/payments/escrow                    → Escrow balance summary

── Client (Web Portal) ──
GET    /api/v1/payments/my-payments               → My payment dues
POST   /api/v1/payments/my-payments/:id/pay       → Confirm I have paid

── Vendor (Vendor Portal) ──
GET    /api/v1/payments/my-settlements            → My settlement history
```

---

## 7. Database Schema — Key Fields

### ClientPayment
```javascript
{
  orderId:        ObjectId,     // Which order this payment is for
  customerId:     ObjectId,     // Which client owes money
  invoiceId:      ObjectId,     // Linked invoice
  vendorPrice:    Number,       // ADMIN ONLY — never sent to client
  marginApplied:  Number,       // ADMIN ONLY — never sent to client
  tradeNxtPrice:  Number,       // What client sees as "Amount"
  gstAmount:      Number,       // GST on TradeNXT price
  totalDue:       Number,       // tradeNxtPrice + gstAmount
  status:         'pending' | 'invoiced' | 'paid' | 'overdue',
  dueDate:        Date,         // 30 days from delivery
  paidAt:         Date
}
```

### VendorPayment
```javascript
{
  orderId:            ObjectId,
  vendorId:           ObjectId,
  vendorOrderId:      ObjectId,
  vendorPrice:        Number,       // What vendor quoted
  platformFeePercent: Number,       // 3% default
  platformFeeAmount:  Number,       // vendorPrice x 3%
  netPayable:         Number,       // vendorPrice - platformFee
  status:             'pending' | 'delivery_confirmed' | 'settled' | 'on_hold',
  settlementDate:     Date,         // 3 days from delivery confirmation
  settledAt:          Date
}
```

### CategoryMargin
```javascript
{
  categoryId:    ObjectId,
  categoryName:  String,
  marginMin:     Number,    // e.g., 8
  marginMax:     Number,    // e.g., 12
  marginDefault: Number,    // e.g., 10
  floorMin:      Number     // Alert if effective margin < this (e.g., 3%)
}
```

### ItemMarginOverride
```javascript
{
  productId:      ObjectId,
  overrideMargin: Number,    // Replaces category default
  skipMrpCap:     Boolean,   // If true, MRP cap will not apply to this item
  reason:         String
}
```

---

## 8. How It Is Triggered — Automatic Flow

The payment system is **fully automatic**. No one needs to manually create payment records.

```
1. Admin sets category margins (one-time setup)
2. Client places order → prices already include margin (from rate cards/catalog)
3. Order gets approved → vendor assigned
4. Vendor delivers order
5. Admin/System marks order as "delivered"
     ↓ AUTOMATIC ↓
6. Invoice auto-generated
7. ClientPayment record created (client owes TradeNXT)
8. VendorPayment record created (TradeNXT owes vendor)
9. Admin settles vendor in 3 days
10. Client pays within 30 days
```

**Code trigger location:**  
- controllers/orderController.js → updateOrderStatus() → when status = delivered  
- services/vendorOrderService.js → updateStatus() → when vendor marks as delivered  

Both paths call: services/paymentService.js → createPaymentRecordsOnDelivery()

---

## 9. Privacy Rules — CRITICAL

| Data | Admin Sees | Client Sees | Vendor Sees |
|------|-----------|-------------|-------------|
| Vendor's quoted price | YES | NEVER | YES (their own) |
| TradeNXT selling price | YES | YES (as "Amount") | NEVER |
| Margin % | YES | NEVER | NEVER |
| Margin amount | YES | NEVER | NEVER |
| Platform fee | YES | NO | YES (deducted from their pay) |
| Client identity | YES | YES (themselves) | NEVER |

**How it is enforced in code:**
- Client endpoint uses .select('-vendorPrice -marginApplied') — those fields are stripped
- VendorPayment model does not have tradeNxtPrice or marginApplied fields at all
- Route authorization: Admin = SUPER_ADMIN, Client = CENTRAL_ADMIN/BRANCH_ADMIN, Vendor = VENDOR

---

## 10. Testing

Run the test suite:
```bash
cd tradenxt-server
node tests/test-payment-flow.js
```

Expected output: 70 passed, 0 failed

Tests cover:
- All margin calculation scenarios from the architecture document
- Payment record creation logic
- Edge cases (zero margin, split orders, no vendor, tiny orders)
- API route mapping verification
- Model validation rules
- Privacy boundary enforcement

---

## 11. Common Developer Tasks

### "I need to add a new product category"
1. Add category in Categories page (existing feature)
2. Go to Dashboard → Margins → Category Margins tab
3. Click "Add Category Margin" → select category, set min/max/default/floor %
4. All products in that category will now use this margin

### "Client is complaining price is too high on a specific item"
1. Dashboard → Margins → Item Overrides tab
2. Search for the product
3. Set a lower override margin %
4. Price updates immediately for all future orders

### "Big enterprise client wants better pricing"
1. Dashboard → Margins → Client Profiles tab
2. Select the client
3. Set margin adjustment (e.g., -3%)
4. All their orders will have 3% less margin applied

### "An item shows above MRP in client catalog"
1. Check Margins → Exception Report → find the item
2. Either: find a cheaper vendor, OR
3. Go to Item Overrides → add override with "Skip MRP Cap" checked

### "Vendor has not been paid"
1. Dashboard → Payments → Vendor Payables tab
2. Find the payment → click "Confirm Delivery" (if pending)
3. Once confirmed, click "Settle" to release payment

---

## 12. Escrow Balance Explained

```
Escrow Balance = Total Client Payments Received - Total Vendor Settlements Paid

If Escrow Balance is POSITIVE → TradeNXT has cash buffer (healthy)
If Escrow Balance is NEGATIVE → TradeNXT paid vendors before clients paid (risky)
```

The system is designed so vendors get paid in 3 days but clients have 30 days to pay. This means in early stages, TradeNXT needs working capital to front vendor payments. As the platform scales and client payments flow in regularly, the escrow self-sustains.

---

*Document generated: June 2025 | ProcurAI Technologies Pvt. Ltd.*
