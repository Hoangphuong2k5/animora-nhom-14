import Joi from 'joi';

const chatText = Joi.string().trim().min(1).max(1000);
const directChatSchema = Joi.object({
  message: chatText,
  prompt: chatText,
  lang: Joi.string().valid('vi', 'en'),
  petId: Joi.number().integer().positive().allow(null).optional(),
  currentPage: Joi.string().trim().max(120).allow('', null).optional(),
  conversationId: Joi.number().integer().positive().allow(null).optional(),
  persist: Joi.boolean().optional(),
  history: Joi.array().items(Joi.object({
    role: Joi.string().valid('user', 'assistant').required(),
    content: chatText.required(),
  })).max(100).default([]),
}).xor('message', 'prompt');

const openConversationSchema = {
  body: Joi.object({
    pet_id: Joi.number().integer().positive().allow(null).optional(),
    title: Joi.string().trim().max(200),
  }),
};

const conversationIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required(),
});

const sendMessageSchema = {
  params: conversationIdParamSchema,
  body: Joi.object({
    content: Joi.string().trim().min(1).max(1000).required().messages({
      'string.empty': 'Nội dung câu hỏi không được để trống',
      'string.max': 'Câu hỏi tối đa 1000 ký tự',
    }),
    lang: Joi.string().valid('vi', 'en').optional(),
    currentPage: Joi.string().trim().max(120).allow('', null).optional(),
  }),
};

const listConversationsSchema = {
  query: Joi.object({
    after_id: Joi.number().integer().positive().optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
  }),
};

const listMessagesSchema = {
  params: conversationIdParamSchema,
  query: Joi.object({
    after_id: Joi.number().integer().positive().optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(50),
  }),
};

export {
  openConversationSchema,
  sendMessageSchema,
  listConversationsSchema,
  listMessagesSchema,
};
export default {
  directChatSchema,
  openConversationSchema,
  sendMessageSchema,
  listConversationsSchema,
  listMessagesSchema,
};
