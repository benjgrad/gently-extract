import { pool } from './pool';
import {
  ClassificationConfig,
  ExtractionSchema,
} from '../types';

// ─── Invoice ────────────────────────────────────────────────────────────────

const invoiceClassification: ClassificationConfig = {
  keywords: [
    'invoice',
    'bill to',
    'amount due',
    'payment terms',
    'net 30',
    'remittance',
    'total due',
  ],
  structural_patterns: [
    'vendor information with full address at top',
    'itemized table of goods/services with formal headers',
    'includes payment terms and due date',
    'includes invoice number and billing address',
  ],
  negative_indicators: [
    'purchase order',
    'PO number',
    'ship to address',
    'requisition',
    'order #',
    'transaction #',
  ],
  expected_sections: [
    'vendor_info',
    'billing_info',
    'line_items',
    'totals',
    'payment_info',
  ],
};

const invoiceSchema: ExtractionSchema = {
  fields: [
    { name: 'invoice_number', type: 'string', required: true, description: 'Unique invoice identifier' },
    { name: 'vendor_name', type: 'string', required: true, description: 'Name of the vendor or supplier' },
    { name: 'issue_date', type: 'date', required: true, description: 'Date the invoice was issued' },
    { name: 'due_date', type: 'date', required: false, description: 'Date payment is due' },
    {
      name: 'line_items',
      type: 'array',
      required: true,
      description: 'List of items billed',
      items: {
        fields: [
          { name: 'description', type: 'string', required: true, description: 'Item description' },
          { name: 'quantity', type: 'number', required: true, description: 'Number of units' },
          { name: 'unit_price', type: 'number', required: true, description: 'Price per unit' },
          { name: 'amount', type: 'number', required: true, description: 'Line total (qty x unit price)' },
        ],
      },
    },
    { name: 'subtotal', type: 'number', required: false, description: 'Sum before tax' },
    { name: 'tax', type: 'number', required: false, description: 'Tax amount' },
    { name: 'total_amount', type: 'number', required: true, description: 'Total amount due' },
    { name: 'currency', type: 'string', required: false, description: 'Currency code (e.g., USD)' },
    { name: 'payment_terms', type: 'string', required: false, description: 'Payment terms (e.g., Net 30)' },
  ],
};

const invoiceExample1 = `INVOICE #INV-2024-001
Date: January 15, 2024

From: Acme Supplies Inc.
      123 Industrial Way
      Springfield, IL 62704

Bill To: Widget Corp
         456 Business Blvd
         Chicago, IL 60601

Item                Qty    Unit Price    Amount
-------------------------------------------------
Office Chairs        10      $249.99    $2,499.90
Standing Desks        5      $599.99    $2,999.95
Monitor Arms         10       $89.99      $899.90

                              Subtotal:  $6,399.75
                              Tax (8%):    $511.98
                              Total Due: $6,911.73

Payment Terms: Net 30
Due Date: February 14, 2024`;

const invoiceExample2 = `INVOICE

Invoice Number: TF-8842
Invoice Date: March 3, 2024
Due Date: April 2, 2024

TechForge Solutions
9100 Gateway Blvd, Suite 200
Austin, TX 78749
contact@techforge.io

Bill To:
Pinnacle Dynamics LLC
2200 Commerce Park Dr
Orlando, FL 32819

Description                     Qty     Rate        Amount
--------------------------------------------------------------
Cloud hosting (Standard)          1   $1,200.00    $1,200.00
SSL certificate renewal           3      $75.00      $225.00
Database migration service        1   $3,500.00    $3,500.00
Priority support (monthly)        2     $450.00      $900.00

                                        Subtotal:  $5,825.00
                                        Tax (7%):    $407.75
                                        Total:     $6,232.75

Payment Terms: Net 30
Remittance: Send payment to TechForge Solutions, PO Box 4410, Austin TX 78765
Thank you for your business!`;

// ─── Purchase Order ─────────────────────────────────────────────────────────

const purchaseOrderClassification: ClassificationConfig = {
  keywords: [
    'purchase order',
    'PO',
    'ship to',
    'deliver by',
    'requisition',
    'order number',
  ],
  structural_patterns: [
    'has shipping address and delivery date',
    'contains ordered items with quantities',
    'includes PO number and approval',
  ],
  negative_indicators: [
    'invoice',
    'amount due',
    'payment terms',
    'bill to',
    'remittance',
  ],
  expected_sections: [
    'order_header',
    'shipping_info',
    'items',
    'totals',
    'approval',
  ],
};

const purchaseOrderSchema: ExtractionSchema = {
  fields: [
    { name: 'po_number', type: 'string', required: true, description: 'Purchase order number' },
    { name: 'vendor', type: 'string', required: true, description: 'Vendor or supplier name' },
    { name: 'ship_to', type: 'string', required: true, description: 'Shipping address' },
    {
      name: 'items',
      type: 'array',
      required: true,
      description: 'Ordered items',
      items: {
        fields: [
          { name: 'description', type: 'string', required: true, description: 'Item description' },
          { name: 'quantity', type: 'number', required: true, description: 'Number of units ordered' },
          { name: 'unit_price', type: 'number', required: true, description: 'Price per unit' },
          { name: 'amount', type: 'number', required: true, description: 'Line total' },
        ],
      },
    },
    { name: 'total', type: 'number', required: true, description: 'Total order amount' },
    { name: 'requested_delivery_date', type: 'date', required: false, description: 'Requested delivery date' },
    { name: 'approved_by', type: 'string', required: false, description: 'Name of person who approved the PO' },
  ],
};

const purchaseOrderExample1 = `PURCHASE ORDER

PO Number: PO-2024-0547
Date: February 20, 2024
Requested Delivery: March 15, 2024

From: Greenfield Manufacturing
      Procurement Department
      700 Factory Lane
      Detroit, MI 48201

Vendor: Steelcraft Industrial Supply
        880 Commerce Dr
        Cleveland, OH 44113

Ship To: Greenfield Manufacturing — Warehouse B
         710 Factory Lane, Dock 4
         Detroit, MI 48201

Item                           Qty     Unit Price      Amount
---------------------------------------------------------------
Steel rod, 1/2" x 10ft         200       $12.50     $2,500.00
Hex bolts, M10 (box of 100)     50        $8.75       $437.50
Welding wire, 0.035" spool      30       $45.00     $1,350.00
Safety goggles, ANSI Z87+       75       $14.99     $1,124.25

                                           Total:   $5,411.75

Approved By: Maria Chen, VP Operations
Requisition Ref: REQ-0812

Notes: Deliver to Dock 4 — contact Mike Torres (ext. 4421) on arrival.`;

const purchaseOrderExample2 = `PURCHASE ORDER

PO #: WR-10293
Order Date: April 8, 2024
Deliver By: April 22, 2024

Buyer: Westridge Hotels Group
       1500 Lakeshore Ave
       Minneapolis, MN 55403

Vendor: Premier Linen & Hospitality
        320 Textile Row
        Charlotte, NC 28202

Ship To: Westridge Grand Hotel
         1500 Lakeshore Ave, Receiving Dept
         Minneapolis, MN 55403

Description                        Qty    Unit Price     Amount
-----------------------------------------------------------------
King fitted sheet, 300TC            500      $18.50    $9,250.00
King pillowcase set (2-pk)          500       $9.25    $4,625.00
Bath towel, white 27x54             800       $6.75    $5,400.00
Hand towel, white 16x28             800       $3.50    $2,800.00
Bathrobe, terry cloth L/XL          200      $32.00    $6,400.00

                                              Total:  $28,475.00

Approved By: Jonathan Rivera, Director of Procurement

Special Instructions: All items must meet Westridge brand-white
color standard (#FAFAFA). Deliver in labeled cartons by floor
assignment — packing list enclosed separately.`;

// ─── Receipt ────────────────────────────────────────────────────────────────

const receiptClassification: ClassificationConfig = {
  keywords: [
    'receipt',
    'transaction',
    'cash',
    'credit card',
    'change due',
    'thank you',
    'subtotal',
    'total',
  ],
  structural_patterns: [
    'short format, typically under 20 lines',
    'lists items with prices, often food or retail goods',
    'shows subtotal, tax, and total',
    'may include payment method and change',
    'no vendor address block or invoice number header',
  ],
  negative_indicators: [
    'invoice number',
    'purchase order',
    'ship to',
    'net 30',
    'bill to',
    'due date',
    'payment terms',
    'remittance',
  ],
  expected_sections: [
    'merchant_info',
    'items',
    'totals',
    'payment_info',
  ],
};

const receiptSchema: ExtractionSchema = {
  fields: [
    { name: 'merchant_name', type: 'string', required: true, description: 'Name of the merchant or store' },
    { name: 'date', type: 'date', required: true, description: 'Transaction date' },
    {
      name: 'items',
      type: 'array',
      required: true,
      description: 'Purchased items',
      items: {
        fields: [
          { name: 'description', type: 'string', required: true, description: 'Item name or description' },
          { name: 'quantity', type: 'number', required: true, description: 'Quantity purchased' },
          { name: 'price', type: 'number', required: true, description: 'Price for this line' },
        ],
      },
    },
    { name: 'subtotal', type: 'number', required: false, description: 'Sum before tax' },
    { name: 'tax', type: 'number', required: false, description: 'Tax amount' },
    { name: 'total', type: 'number', required: true, description: 'Total amount charged' },
    { name: 'payment_method', type: 'string', required: false, description: 'How the customer paid (e.g., Visa, Cash)' },
  ],
};

const receiptExample1 = `CORNER HARDWARE & GARDEN
124 Elm Street
Burlington, VT 05401
(802) 555-0173

Date: 01/28/2024  Time: 14:32
Transaction #: 7741

Qty   Item                       Price
-----------------------------------------
  2   Phillips screwdriver        $7.98
  1   Duct tape, 60yd             $5.49
  3   AA batteries 4-pk          $14.97
  1   LED flashlight              $12.99
  1   Work gloves (L)              $8.49

                      Subtotal:  $49.92
                      Tax (6%):   $3.00
                      TOTAL:     $52.92

Payment: Visa ending 4821
Auth #: 883201

Thank you for shopping at Corner Hardware!`;

const receiptExample2 = `Fried Rice                    35,000
Ice Tea              2        16,000

Subtotal            51,000
Tax (10%)            5,100
Total               56,100`;

const receiptExample3 = `RIVERSIDE CAFE
45 River Rd, Asheville, NC 28801
Tel: (828) 555-0294

Receipt

Date: 03/12/2024  11:47 AM
Order #: 4019  Server: Jamie

Qty  Description              Price
--------------------------------------
  2  Cappuccino                $11.00
  1  Avocado toast             $13.50
  1  Berry smoothie bowl       $14.00
  1  Blueberry muffin           $4.50
  2  Fresh OJ                   $9.00

                 Subtotal:    $52.00
                 Tax (7.25%):  $3.77
                 Total:       $55.77

Payment: Cash
Tendered: $60.00
Change Due: $4.23

Thank you — see you again soon!`;

// ─── Seed Runner ────────────────────────────────────────────────────────────

async function seed() {
  // Clear existing seed data (idempotent — delete in FK order)
  await pool.query('DELETE FROM document_type_examples');
  await pool.query('DELETE FROM document_types');

  // ── Invoice ──
  const invoiceResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Invoice',
      'A bill issued by a vendor requesting payment for goods or services delivered. Contains line items, totals, and payment terms.',
      JSON.stringify(invoiceClassification),
      JSON.stringify(invoiceSchema),
    ]
  );
  const invoiceId = invoiceResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [invoiceId, invoiceExample1, 'Standard multi-item invoice with payment terms and tax'],
  );
  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [invoiceId, invoiceExample2, 'Tech services invoice with remittance info'],
  );

  // ── Purchase Order ──
  const poResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Purchase Order',
      'A formal request from a buyer to a vendor to supply goods or services. Contains shipping details, ordered items, and approval information.',
      JSON.stringify(purchaseOrderClassification),
      JSON.stringify(purchaseOrderSchema),
    ]
  );
  const poId = poResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [poId, purchaseOrderExample1, 'Manufacturing supply order with dock delivery instructions'],
  );
  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [poId, purchaseOrderExample2, 'Hospitality linen order with brand-standard requirements'],
  );

  // ── Receipt ──
  const receiptResult = await pool.query(
    `INSERT INTO document_types (name, description, classification_config, extraction_schema)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [
      'Receipt',
      'A proof-of-purchase document issued by a merchant at the point of sale. Typically short-format, listing items, totals, and payment method.',
      JSON.stringify(receiptClassification),
      JSON.stringify(receiptSchema),
    ]
  );
  const receiptId = receiptResult.rows[0].id;

  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [receiptId, receiptExample1, 'Hardware store receipt with credit card payment'],
  );
  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [receiptId, receiptExample2, 'Minimal receipt — just items, subtotal, tax, total. No merchant name or payment method.'],
  );
  await pool.query(
    `INSERT INTO document_type_examples (document_type_id, content, label, notes)
     VALUES ($1, $2, 'positive', $3)`,
    [receiptId, receiptExample3, 'Cafe receipt with cash payment and change due'],
  );

  console.log('Seeded 3 document types with 7 examples');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
