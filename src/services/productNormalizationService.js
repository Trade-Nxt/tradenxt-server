const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
const Product = require('../models/Product');

const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION || 'ap-south-1' });

async function normalizeProductDescription(rawDescription) {
  const products = await Product.find({ isActive: true }).select('_id name sku brand').lean();
  if (!products.length) return null;

  const productList = products
    .map(p => `ID:${p._id} | ${p.name}${p.brand ? ' (' + p.brand + ')' : ''} | SKU:${p.sku}`)
    .join('\n');

  const prompt = `You are a procurement product matching assistant.

Given a raw product description, find the best matching product from the catalog below.
Return ONLY valid JSON — no explanation, no markdown.

Raw description: "${rawDescription}"

Catalog:
${productList}

Return JSON in this exact format:
{
  "productId": "<MongoDB ObjectId from catalog>",
  "productName": "<matched product name>",
  "confidence": <0.0 to 1.0>,
  "reasoning": "<one line explanation>"
}

If no reasonable match exists, return:
{ "productId": null, "productName": null, "confidence": 0, "reasoning": "No match found" }`;

  const payload = {
    modelId: process.env.BEDROCK_MODEL_ID || 'anthropic.claude-3-haiku-20240307-v1:0',
    contentType: 'application/json',
    accept: 'application/json',
    body: JSON.stringify({
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 300,
      messages: [{ role: 'user', content: prompt }]
    })
  };

  const response = await client.send(new InvokeModelCommand(payload));
  const body = JSON.parse(Buffer.from(response.body).toString('utf-8'));
  const text = body.content?.[0]?.text || '';

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;

  const result = JSON.parse(jsonMatch[0]);

  if (result.productId) {
    const exists = products.find(p => p._id.toString() === result.productId);
    if (!exists) {
      result.productId = null;
      result.confidence = 0;
      result.reasoning = 'Returned productId not found in catalog';
    }
  }

  return result;
}

async function batchNormalize(descriptions) {
  const results = [];
  for (const desc of descriptions) {
    try {
      const match = await normalizeProductDescription(desc);
      results.push({ rawDescription: desc, ...match });
    } catch {
      results.push({ rawDescription: desc, productId: null, confidence: 0, reasoning: 'Error during normalization' });
    }
  }
  return results;
}

module.exports = { normalizeProductDescription, batchNormalize };
