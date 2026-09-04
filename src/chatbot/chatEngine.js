const { BedrockRuntimeClient, ConverseCommand } = require('@aws-sdk/client-bedrock-runtime');
const { SYSTEM_PROMPT } = require('./systemPrompt');
const { executeTool, getToolConfig } = require('./tools');

const AWS_REGION = process.env.CHATBOT_AWS_REGION || process.env.AWS_REGION || 'us-east-1';
const MODEL_ID = process.env.BEDROCK_MODEL_ID || 'apac.anthropic.claude-3-5-sonnet-20240620-v1:0';
const MAX_TOOL_ITERATIONS = 10;

let bedrock = null;
function getBedrockClient() {
  if (!bedrock) {
    bedrock = new BedrockRuntimeClient({ region: AWS_REGION });
  }
  return bedrock;
}

// In-memory conversation store (Bedrock message format)
const conversations = {};

async function chat(message, token, conversationId) {
  if (!conversations[conversationId]) conversations[conversationId] = [];
  const messages = conversations[conversationId];
  messages.push({ role: 'user', content: [{ text: message }] });

  const baseUrl = process.env.CHATBOT_API_BASE_URL || process.env.SERVER_BASE_URL || `http://localhost:${process.env.PORT || 5000}/api/v1`;
  const apiBase = baseUrl.includes('/api/v1') ? baseUrl : `${baseUrl}/api/v1`;

  const toolConfig = getToolConfig();
  let response;

  try {
    response = await invokeConverse(messages, toolConfig);
  } catch (err) {
    // Remove the user message we just added so conversation stays clean
    messages.pop();
    throw err;
  }

  // Tool use loop with max iterations guard
  let iterations = 0;
  while (response.stopReason === 'tool_use' && iterations < MAX_TOOL_ITERATIONS) {
    iterations++;
    const assistantContent = response.output.message.content;
    messages.push({ role: 'assistant', content: assistantContent });

    const toolResults = [];
    for (const block of assistantContent) {
      if (block.toolUse) {
        const { name, input, toolUseId } = block.toolUse;
        try {
          const result = await executeTool(name, input, token, apiBase);
          toolResults.push({ toolResult: { toolUseId, content: [{ text: result }] } });
        } catch (toolErr) {
          toolResults.push({ toolResult: { toolUseId, content: [{ text: `Tool error: ${toolErr.message}` }], status: 'error' } });
        }
      }
    }

    messages.push({ role: 'user', content: toolResults });
    response = await invokeConverse(messages, toolConfig);
  }

  // Extract final text
  let finalText = '';
  const assistantContent = response.output.message.content;
  for (const block of assistantContent) {
    if (block.text) finalText += block.text;
  }
  messages.push({ role: 'assistant', content: assistantContent });

  // Keep history manageable
  if (messages.length > 40) {
    conversations[conversationId] = messages.slice(-40);
  }

  return { reply: finalText, conversation_id: conversationId };
}

async function invokeConverse(messages, toolConfig) {
  const command = new ConverseCommand({
    modelId: MODEL_ID,
    messages,
    system: [{ text: SYSTEM_PROMPT }],
    toolConfig,
    inferenceConfig: { maxTokens: 4096 }
  });
  return getBedrockClient().send(command);
}

function resetConversation(conversationId) {
  delete conversations[conversationId];
}

module.exports = { chat, resetConversation };
