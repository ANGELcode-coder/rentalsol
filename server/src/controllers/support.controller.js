import { errors } from '../utils/apiError.js';
import { asyncHandler } from '../utils/apiError.js';
import { ok } from '../utils/response.js';
import {
  SUPPORT_HISTORY_ITEM_MAX,
  SUPPORT_HISTORY_MAX,
  SUPPORT_MESSAGE_MAX,
  generateSupportReply,
  resolveSupportLanguage,
  sanitizeSupportText
} from '../services/supportAi.js';

function validateHistory(history) {
  if (history === undefined || history === null) return [];
  if (!Array.isArray(history)) {
    throw errors.badRequest('history must be an array');
  }
  if (history.length > SUPPORT_HISTORY_MAX) {
    throw errors.badRequest(`history cannot exceed ${SUPPORT_HISTORY_MAX} messages`);
  }
  return history.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw errors.badRequest(`history[${index}] is invalid`);
    }
    if (item.role !== 'user' && item.role !== 'assistant') {
      throw errors.badRequest(`history[${index}].role must be user or assistant`);
    }
    if (typeof item.content !== 'string') {
      throw errors.badRequest(`history[${index}].content must be a string`);
    }
    if (item.content.length > SUPPORT_HISTORY_ITEM_MAX) {
      throw errors.badRequest(`history[${index}].content is too long`);
    }
    return { role: item.role, content: sanitizeSupportText(item.content, SUPPORT_HISTORY_ITEM_MAX) };
  });
}

// POST /support/chat
export const chat = asyncHandler(async (req, res) => {
  const { message, language, history } = req.body || {};

  if (typeof message !== 'string') {
    throw errors.badRequest('message is required');
  }
  if (message.length > SUPPORT_MESSAGE_MAX) {
    throw errors.badRequest(`message cannot exceed ${SUPPORT_MESSAGE_MAX} characters`);
  }

  const cleanMessage = sanitizeSupportText(message);
  if (!cleanMessage) {
    throw errors.badRequest('message is required');
  }

  if (language !== undefined && language !== 'en' && language !== 'fr') {
    throw errors.badRequest('language must be en or fr');
  }

  const lang = resolveSupportLanguage(language, req.headers['accept-language']);
  const cleanHistory = validateHistory(history);
  const result = await generateSupportReply({
    message: cleanMessage,
    language: lang,
    history: cleanHistory
  });

  return ok(res, result);
});
