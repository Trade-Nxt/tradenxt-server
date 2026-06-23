// In-memory conversation metadata store
// Maps userId -> [{ id, title, createdAt, updatedAt }]
const userConversations = {};

// Maps conversationId -> { userId, title, messages: [{ role, content, timestamp }] }
const conversationData = {};

function getUserConversations(userId) {
  return (userConversations[userId] || []).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

function getConversation(conversationId) {
  return conversationData[conversationId] || null;
}

function saveMessage(userId, conversationId, role, content) {
  if (!userConversations[userId]) userConversations[userId] = [];

  if (!conversationData[conversationId]) {
    conversationData[conversationId] = { userId, title: '', messages: [] };
    userConversations[userId].push({
      id: conversationId,
      title: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }

  conversationData[conversationId].messages.push({ role, content, timestamp: new Date().toISOString() });

  // Auto-generate title from first user message
  if (!conversationData[conversationId].title && role === 'user') {
    const title = content.length > 50 ? content.substring(0, 50) + '...' : content;
    conversationData[conversationId].title = title;
    const meta = userConversations[userId].find(c => c.id === conversationId);
    if (meta) meta.title = title;
  }

  // Update timestamp
  const meta = userConversations[userId].find(c => c.id === conversationId);
  if (meta) meta.updatedAt = new Date().toISOString();
}

function deleteConversation(userId, conversationId) {
  delete conversationData[conversationId];
  if (userConversations[userId]) {
    userConversations[userId] = userConversations[userId].filter(c => c.id !== conversationId);
  }
}

function renameConversation(userId, conversationId, title) {
  if (conversationData[conversationId]) {
    conversationData[conversationId].title = title;
  }
  if (userConversations[userId]) {
    const meta = userConversations[userId].find(c => c.id === conversationId);
    if (meta) meta.title = title;
  }
}

module.exports = { getUserConversations, getConversation, saveMessage, deleteConversation, renameConversation };
