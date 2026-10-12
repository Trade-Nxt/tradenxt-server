const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const { uploadToS3 } = require('./s3Storage');
const Invoice = require('../models/Invoice');
const FormData = require('form-data');
const fetch = require('node-fetch');

function getClient() {
  const region = process.env.BILL_PARSER_AWS_REGION || process.env.CHATBOT_AWS_REGION || process.env.AWS_REGION || 'us-east-1';
  return new BedrockRuntimeClient({ region });
}

function getModelId() {
  return process.env.BILL_PARSER_MODEL_ID || 'global.anthropic.claude-sonnet-4-5-20250929-v1:0';
}

const BILL_PROMPT = `You are an expert invoice/receipt/bill/challan parser.

Look at this image carefully and extract ALL visible information.

Return ONLY valid JSON matching this schema:
{
  "vendor_name": string or null,
  "vendor_address": string or null,
  "vendor_phone": string or null,
  "vendor_email": string or null,
  "vendor_gstin": string or null,
  "customer_name": string or null,
  "customer_address": string or null,
  "customer_gstin": string or null,
  "category": string or null,
  "order_number": string or null,
  "order_date": string (DD/MM/YYYY) or null,
  "invoice_number": string or null,
  "challan_number": string or null,
  "date": string (DD/MM/YYYY) or null,
  "due_date": string (DD/MM/YYYY) or null,
  "subtotal": number or null,
  "discount": number or null,
  "tax": number or null,
  "tax_type": string (e.g. "GST", "CGST+SGST", "VAT") or null,
  "cgst": number or null,
  "sgst": number or null,
  "igst": number or null,
  "total_amount": number or null,
  "amount_in_words": string or null,
  "currency": string (e.g. "INR", "USD") or null,
  "payment_method": string or null,
  "payment_terms": string or null,
  "delivery_note": string or null,
  "destination": string or null,
  "line_items": [
    {
      "name": string,
      "description": string or null,
      "hsn_code": string or null,
      "quantity": number or null,
      "unit": string or null,
      "unit_price": number or null,
      "discount": number or null,
      "tax_rate": number or null,
      "amount": number or null
    }
  ],
  "additional_fields": { "key": "value" }
}

Rules:
- Read every line item visible in the image
- Normalize numbers: remove commas, convert to float
- If a value is unclear, return null
- Do NOT invent data
- Put any other visible fields not covered above into "additional_fields"`;

async function invokeModel(imageBase64, mediaType) {
  const body = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: 3000,
    temperature: 0,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
        { type: 'text', text: BILL_PROMPT }
      ]
    }]
  };

  const response = await getClient().send(new InvokeModelCommand({
    modelId: getModelId(),
    body: JSON.stringify(body),
    contentType: 'application/json',
    accept: 'application/json'
  }));

  const responseText = JSON.parse(Buffer.from(response.body).toString('utf-8'));
  const raw = responseText?.content?.[0]?.text;
  if (!raw) throw new Error('Empty response from Bedrock model');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}') + 1;
  if (start === -1 || end === 0) throw new Error('No JSON object found in model response');
  try {
    return JSON.parse(raw.slice(start, end));
  } catch {
    throw new Error('Model returned malformed JSON');
  }
}

// ── OCR Microservice (PaddleOCR + Claude Haiku) ──────────────────────────────

async function callOcrService(fileBuffer, filename, mimetype) {
  const ocrUrl = process.env.OCR_SERVICE_URL;
  if (!ocrUrl) throw new Error('OCR_SERVICE_URL not set');

  const endpoint = `${ocrUrl}/ocr/english`;

  const form = new FormData();
  form.append('file', fileBuffer, { filename, contentType: mimetype });

  const res = await fetch(endpoint, { method: 'POST', body: form, headers: form.getHeaders(), timeout: 120000 });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`OCR service error ${res.status}: ${err}`);
  }
  return res.json(); // { raw_text, confidence }
}

async function structureWithClaude(rawText) {
  const body = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: 3000,
    temperature: 0,
    messages: [{ role: 'user', content: [{ type: 'text', text: `${BILL_PROMPT}\n\nOCR TEXT:\n${rawText}` }] }]
  };
  const response = await getClient().send(new InvokeModelCommand({
    modelId: 'global.anthropic.claude-haiku-4-5-20251001-v1:0',
    body: JSON.stringify(body),
    contentType: 'application/json',
    accept: 'application/json'
  }));
  const responseText = JSON.parse(Buffer.from(response.body).toString('utf-8'));
  const raw = responseText?.content?.[0]?.text;
  if (!raw) throw new Error('Empty response from Claude');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}') + 1;
  return JSON.parse(raw.slice(start, end));
}

async function parseBillImage(fileBuffer, mimetype) {
  const ocrUrl = process.env.OCR_SERVICE_URL;
  if (ocrUrl) {
    try {
      const ext = mimetype === 'image/png' ? 'png' : mimetype === 'image/webp' ? 'webp' : 'jpg';
      const { raw_text } = await callOcrService(fileBuffer, `bill.${ext}`, mimetype);
      return structureWithClaude(raw_text);
    } catch (err) {
      console.warn('[BillParser] OCR microservice failed, falling back to Claude Sonnet Vision:', err.message);
    }
  }
  // Fallback: Claude Sonnet Vision
  const mediaTypeMap = { 'image/png': 'image/png', 'image/webp': 'image/webp', 'image/jpeg': 'image/jpeg' };
  const mediaType = mediaTypeMap[mimetype] || 'image/jpeg';
  return invokeModel(fileBuffer.toString('base64'), mediaType);
}

async function parseBillPdf(fileBuffer) {
  const ocrUrl = process.env.OCR_SERVICE_URL;
  if (ocrUrl) {
    try {
      const { raw_text } = await callOcrService(fileBuffer, 'bill.pdf', 'application/pdf');
      return structureWithClaude(raw_text);
    } catch (err) {
      console.warn('[BillParser] OCR microservice failed, falling back to Claude Sonnet Vision:', err.message);
    }
  }
  // Fallback: Claude Sonnet Vision
  const body = {
    anthropic_version: 'bedrock-2023-05-31',
    max_tokens: 4096,
    temperature: 0,
    messages: [{
      role: 'user',
      content: [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: fileBuffer.toString('base64') } },
        { type: 'text', text: BILL_PROMPT }
      ]
    }]
  };
  const response = await getClient().send(new InvokeModelCommand({
    modelId: getModelId(),
    body: JSON.stringify(body),
    contentType: 'application/json',
    accept: 'application/json'
  }));
  const responseText = JSON.parse(Buffer.from(response.body).toString('utf-8'));
  const raw = responseText?.content?.[0]?.text;
  if (!raw) throw new Error('Empty response from Bedrock model');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}') + 1;
  return JSON.parse(raw.slice(start, end));
}

function calculateAccuracy(data) {
  if (!data) return { score: 0.0, tier: 'Low', breakdown: {} };

  const mandatoryWeights = {
    vendor_name: 1.5, vendor_gstin: 2.0, customer_name: 1.5,
    customer_gstin: 2.0, invoice_number: 2.0, order_number: 1.0,
    challan_number: 1.0, subtotal: 1.5, discount: 1.0, total_amount: 2.0
  };
  const totalWeight = Object.values(mandatoryWeights).reduce((a, b) => a + b, 0);
  const presenceScore = Object.entries(mandatoryWeights)
    .filter(([f]) => data[f] != null && data[f] !== '')
    .reduce((sum, [, w]) => sum + w, 0);
  const presencePct = (presenceScore / totalWeight) * 40;

  const gstinPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  const datePattern = /^\d{2}\/\d{2}\/\d{4}$/;
  const qualityChecks = [
    gstinPattern.test(data.vendor_gstin || ''),
    gstinPattern.test(data.customer_gstin || ''),
    datePattern.test(data.date || ''),
    typeof data.total_amount === 'number' && data.total_amount > 0,
    typeof data.subtotal === 'number' && data.subtotal > 0,
    ['INR', 'USD', 'EUR', 'GBP'].includes(data.currency)
  ];
  const qualityPct = (qualityChecks.filter(Boolean).length / qualityChecks.length) * 30;

  const lineItems = data.line_items || [];
  let lineItemsPct = 0;
  if (lineItems.length > 0) {
    const avgScore = lineItems.reduce((sum, item) => {
      const filled = ['name', 'quantity', 'unit_price', 'amount'].filter(f => item[f] != null && item[f] !== '').length;
      return sum + filled / 4;
    }, 0) / lineItems.length;
    lineItemsPct = avgScore * 20;
  }

  const mathChecks = [];
  if (data.subtotal != null && data.total_amount != null) {
    const tax = data.tax || (data.cgst || 0) + (data.sgst || 0) + (data.igst || 0);
    const discount = data.discount || 0;
    const expected = data.subtotal - discount + tax;
    const tolerance = (data.total_amount || 0) * 0.02;
    mathChecks.push(Math.abs(expected - data.total_amount) <= tolerance);
  }
  const mathPct = mathChecks.length > 0 ? (mathChecks.filter(Boolean).length / mathChecks.length) * 10 : 0;

  const score = Math.min(100, presencePct + qualityPct + lineItemsPct + mathPct);
  const tier = score >= 90 ? 'High' : score >= 50 ? 'Medium' : 'Low';

  return {
    score: Math.round(score * 10) / 10,
    tier,
    breakdown: {
      field_presence: Math.round(presencePct * 10) / 10,
      value_quality: Math.round(qualityPct * 10) / 10,
      line_items: Math.round(lineItemsPct * 10) / 10,
      math_consistency: Math.round(mathPct * 10) / 10
    }
  };
}

async function parseAndAttachToInvoice(invoiceId, file) {
  if (!invoiceId || !invoiceId.toString().match(/^[a-f\d]{24}$/i)) {
    throw Object.assign(new Error('Invalid invoice ID'), { status: 400 });
  }
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) throw Object.assign(new Error('Invoice not found'), { status: 404 });

  // Upload file first (falls back to local storage if S3 not configured)
  const uploaded = await uploadToS3(file, 'supplier-invoices');

  // Attempt OCR — gracefully skip if Bedrock credentials are unavailable
  let parsed = null;
  let accuracy = { score: 0, tier: 'Low', breakdown: {} };
  try {
    const isPdf = file.mimetype === 'application/pdf';
    parsed = isPdf
      ? await parseBillPdf(file.buffer)
      : await parseBillImage(file.buffer, file.mimetype);
    accuracy = calculateAccuracy(parsed);
  } catch (ocrErr) {
    console.error('[BillParser] OCR failed — name:', ocrErr.name, '| message:', ocrErr.message, '| region:', process.env.BILL_PARSER_AWS_REGION || process.env.AWS_REGION, '| modelId:', getModelId());
  }

  invoice.supplierInvoiceRaw = parsed;
  invoice.supplierInvoiceAccuracy = accuracy;
  invoice.supplierInvoiceFileUrl = uploaded.url;
  invoice.supplierInvoiceUploadedAt = new Date();
  invoice.markModified('supplierInvoiceRaw');
  invoice.markModified('supplierInvoiceAccuracy');
  await invoice.save();

  // Re-run 3-way match now that OCR data is available (fire-and-forget)
  setImmediate(() => {
    const { performThreeWayMatch } = require('./threeWayMatchService');
    performThreeWayMatch(invoiceId).catch(err =>
      console.error(`[3WM] Re-match after OCR upload failed for invoice ${invoiceId}:`, err.message)
    );
  });

  return { parsed, accuracy, fileUrl: uploaded.url };
}

module.exports = { parseBillImage, parseBillPdf, calculateAccuracy, parseAndAttachToInvoice };
