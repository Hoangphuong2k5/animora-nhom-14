import express from 'express';
import aiController from '../../controllers/ai.controller.js';
import validator from '../../validators/ai.validator.js';
import { verifyToken, optionalVerifyToken } from '../../middlewares/auth.middleware.js';
import { authorizeRoles } from '../../middlewares/role.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { aiChatRateLimiter } from '../../middlewares/rate-limit.middleware.js';

// /api/v1/ai (AI-02)
const router = express.Router();

// Trò chuyện trực tiếp (mở cho khách trang chủ, có xác thực tùy chọn để nạp ngữ cảnh riêng nếu đã đăng nhập KH)
router.post('/chat', aiChatRateLimiter, optionalVerifyToken, validate(validator.directChatSchema), aiController.chatDirect);

// Boundary RBAC: chỉ khách hàng dùng trợ lý AI có lưu phiên hội thoại; ABAC kiểm tra trong Service
router.use(verifyToken, authorizeRoles('customer'));

router.post('/conversations', validate(validator.openConversationSchema), aiController.openConversation);
router.get('/conversations', validate(validator.listConversationsSchema), aiController.listConversations);
router.get('/conversations/:id/messages', validate(validator.listMessagesSchema), aiController.getMessages);
router.post('/conversations/:id/messages', validate(validator.sendMessageSchema), aiController.sendMessage);

export default router;
