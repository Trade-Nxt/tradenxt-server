const { v4: uuidv4 } = require('uuid');
const { chat, resetConversation } = require('./chatEngine');
const { getUserConversations, getConversation, saveMessage, deleteConversation, renameConversation } = require('./conversationStore');
const { logger } = require('../middleware/errorHandler');

const CHAT_TIMEOUT_MS = 60000; // 60s max (matches typical ALB/nginx timeouts)

function getUserId(req) {
  const id = req.user?.id || req.user?._id;
  return id ? id.toString() : 'unknown';
}

async function chatEndpoint(req, res) {
  const { message, conversation_id } = req.body;
  if (!message) return res.status(400).json({ error: 'message is required' });
  if (message.length > 2000) return res.status(400).json({ error: 'message too long (max 2000 chars)' });

  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Authorization token required' });

  const userId = getUserId(req);
  const convId = conversation_id || uuidv4();

  // Extend request timeout for this endpoint (Bedrock can be slow)
  req.setTimeout(CHAT_TIMEOUT_MS);
  res.setTimeout(CHAT_TIMEOUT_MS);

  // Send keep-alive headers to prevent proxies from dropping connection
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('Connection', 'keep-alive');

  try {
    // Save user message
    saveMessage(userId, convId, 'user', message);

    logger.info(`[Chatbot] Processing message for user=${userId} conv=${convId}`);
    const startTime = Date.now();

    const result = await chat(message, token, convId);

    logger.info(`[Chatbot] Response ready in ${Date.now() - startTime}ms for conv=${convId}`);

    // Save assistant reply
    saveMessage(userId, convId, 'assistant', result.reply);

    res.json({ reply: result.reply, conversation_id: result.conversation_id });
  } catch (err) {
    logger.error(`[Chatbot] Error: ${err.name} - ${err.message}`, { stack: err.stack, userId, convId });

    if (err.message?.includes('Could not load credentials') || err.name === 'CredentialsProviderError') {
      return res.status(503).json({
        error: 'Chatbot unavailable',
        detail: 'AWS credentials not configured. Chatbot requires a deployed environment with IAM role access to Amazon Bedrock.'
      });
    }
    if (err.name === 'AccessDeniedException') {
      return res.status(503).json({
        error: 'Chatbot unavailable',
        detail: 'Bedrock model access not enabled. Ensure the model is enabled in AWS Bedrock console and IAM role has bedrock:InvokeModel permission.'
      });
    }
    res.status(500).json({ error: 'Chatbot processing failed', detail: err.message });
  }
}

async function resetEndpoint(req, res) {
  const { conversation_id } = req.body;
  if (!conversation_id) return res.status(400).json({ error: 'conversation_id is required' });
  resetConversation(conversation_id);
  res.json({ status: 'ok', message: 'Conversation reset' });
}

async function healthEndpoint(req, res) {
  const model = process.env.BEDROCK_MODEL_ID || 'us.anthropic.claude-sonnet-4-20250514-v1:0';
  const region = process.env.CHATBOT_AWS_REGION || process.env.AWS_REGION || 'us-east-1';
  const health = { status: 'ok', service: 'tradenxt-chatbot', model, region, bedrock: 'unknown' };

  try {
    // Quick credentials check
    const { BedrockRuntimeClient, ConverseCommand } = require('@aws-sdk/client-bedrock-runtime');
    const client = new BedrockRuntimeClient({ region });
    await client.config.credentials();
    health.bedrock = 'credentials_available';
  } catch (e) {
    health.bedrock = 'credentials_unavailable';
    health.note = 'Chatbot will not work until AWS credentials are available (IAM role in deployed environment)';
  }

  res.json(health);
}

// Conversation history endpoints
function listConversationsEndpoint(req, res) {
  const userId = getUserId(req);
  const conversations = getUserConversations(userId);
  res.json({ conversations });
}

function getConversationEndpoint(req, res) {
  const { id } = req.params;
  const userId = getUserId(req);
  const conv = getConversation(id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });
  // Ownership check
  if (conv.userId !== userId) return res.status(403).json({ error: 'Access denied' });
  res.json({ id, title: conv.title, messages: conv.messages });
}

function deleteConversationEndpoint(req, res) {
  const { id } = req.params;
  const userId = getUserId(req);
  const conv = getConversation(id);
  if (conv && conv.userId !== userId) return res.status(403).json({ error: 'Access denied' });
  deleteConversation(userId, id);
  resetConversation(id);
  res.json({ status: 'ok' });
}

function renameConversationEndpoint(req, res) {
  const { id } = req.params;
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'title is required' });
  const userId = getUserId(req);
  const conv = getConversation(id);
  if (conv && conv.userId !== userId) return res.status(403).json({ error: 'Access denied' });
  renameConversation(userId, id, title);
  res.json({ status: 'ok' });
}

module.exports = { chatEndpoint, resetEndpoint, healthEndpoint, listConversationsEndpoint, getConversationEndpoint, deleteConversationEndpoint, renameConversationEndpoint };
