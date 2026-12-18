import defaultAiRepository from '../repositories/ai.repository.js';
import defaultGeminiClient from '../utils/gemini.client.js';
import defaultAiPublicContextService from './ai-public-context.service.js';
import defaultAiCustomerContextService from './ai-customer-context.service.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import { toDbRoleCode } from '../utils/constants.js';
import {
  classifyMessage,
  detectServiceKind,
  removeDiacritics,
  sanitizeAssistantReply,
  GUARDRAIL_MESSAGES,
} from '../utils/ai-guardrail.js';
import { toConversationDTO, toMessageDTO } from '../dtos/ai.dto.js';

const HISTORY_LIMIT = 10;
const VET_SERVICE_ACTION = {
  labelVi: 'Đặt lịch khám',
  labelEn: 'Book a Vet Checkup',
  path: '/dat-lich?service=kham-tong-quat',
};
const MEDICAL_FALLBACK = {
  vi: 'Bạn nên liên hệ bác sĩ thú y để bé được thăm khám. Bạn có thể đặt lịch khám tổng quát tại Animora bằng nút bên dưới.',
  en: 'Contact a veterinarian to have your pet examined. Use the button below to book a checkup at Animora.',
};

/**
 * AiService (AI-01..05) - Trợ lý AI tư vấn chăm sóc thú cưng (AnimoraDB ver 1.5)
 */
class AiService {
  constructor(
    aiRepository = defaultAiRepository,
    geminiClient = defaultGeminiClient,
    publicContextService = defaultAiPublicContextService,
    customerContextService = defaultAiCustomerContextService
  ) {
    this.aiRepository = aiRepository;
    this.geminiClient = geminiClient;
    this.publicContextService = publicContextService;
    this.customerContextService = customerContextService;
  }

  async resolveCustomerProfile(userId) {
    const profile = await this.aiRepository.resolveCustomerByUserId(userId);
    if (!profile) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ khách hàng', 'CUSTOMER_NOT_FOUND');
    }
    return profile;
  }

  // AI-01
  async openConversation(userId, { pet_id, title } = {}) {
    const customer = await this.resolveCustomerProfile(userId);
    let conversationTitle = title || null;

    if (pet_id) {
      const pet = await this.assertPetOwnedBy(pet_id, Number(customer.CustomerID), userId);
      if (!conversationTitle && pet) {
        conversationTitle = `Tư vấn chăm sóc: ${pet.name}`;
      }
    }

    const conversation = await this.aiRepository.createConversation(
      Number(customer.CustomerID),
      conversationTitle,
      pet_id
    );
    return toConversationDTO({ ...conversation, pet_id: pet_id || null });
  }

  async listConversations(userId, query) {
    const customer = await this.resolveCustomerProfile(userId);
    const result = await this.aiRepository.findConversationsByCustomer(
      Number(customer.CustomerID),
      query
    );
    return { ...result, items: result.items.map(toConversationDTO) };
  }

  async getMessages(userId, conversationId, query) {
    const conversation = await this.getOwnedConversation(conversationId, userId);
    const result = await this.aiRepository.findMessages(conversationId, query);
    const items = result.items.map(toMessageDTO);

    const hasAssistant = items.some((m) => m.role === 'assistant');
    if (!hasAssistant) {
      return { ...result, items };
    }

    const [publicContext, customerContext] = await Promise.all([
      this.loadSafePublicContext(),
      this.loadSafeCustomerContext({
        userId,
        userRole: 'KH',
        selectedPetId: conversation.pet_id ?? null,
        currentPage: null,
      }),
    ]);

    let lastUserContent = '';
    const enrichedItems = items.map((msg) => {
      if (msg.role === 'user') {
        lastUserContent = msg.content;
        return msg;
      }
      if (msg.role !== 'assistant') {
        return msg;
      }
      const promptRef = lastUserContent || msg.content;
      const classification = classifyMessage(promptRef);
      const initialMatches = this.resolveScenarioMatchesAndActions({
        message: promptRef,
        classification,
        lang: 'vi',
        publicContext,
        customerContext,
        guardrailHint: classification.type,
      });
      const guardrail = ['unsupported_pet', 'emergency', 'prescription_request', 'symptom'].includes(
        classification.type
      )
        ? classification.type
        : null;
      const finalMatches = this.reconcileMatchesWithAssistantReply({
        guardrail,
        reply: msg.content,
        message: promptRef,
        classification,
        publicContext,
        initialMatches,
      });
      return {
        ...msg,
        suggested_services: finalMatches.suggestedServices,
        suggested_products: finalMatches.suggestedProducts,
        suggestedAction: finalMatches.suggestedAction,
        suggestedActions: finalMatches.suggestedActions,
      };
    });

    return { ...result, items: enrichedItems };
  }

  // AI-02..05
  async sendMessage(userId, conversationId, content, options = {}) {
    const lang = options?.lang === 'en' ? 'en' : 'vi';
    const currentPage = options?.currentPage || null;
    const conversation = await this.getOwnedConversation(conversationId, userId);
    const convId = Number(conversation.AIConversationID ?? conversation.id);
    const classification = classifyMessage(content);

    const history = await this.aiRepository.findRecentMessages(convId, HISTORY_LIMIT);
    const userMessage = await this.aiRepository.createMessage(convId, 'user', content);

    const [publicContext, customerContext] = await Promise.all([
      this.loadSafePublicContext(),
      this.loadSafeCustomerContext({
        userId,
        userRole: 'KH',
        selectedPetId: conversation.pet_id ?? null,
        currentPage,
      }),
    ]);

    const { suggestedServices, suggestedProducts, suggestedAction, suggestedActions } =
      this.resolveScenarioMatchesAndActions({
        message: content,
        classification,
        lang,
        publicContext,
        customerContext,
        guardrailHint: classification.type,
      });

    const combinedSystemPrompt = this.composeSystemInstruction({
      publicContext,
      customerContext,
      matchedProducts: suggestedProducts,
    });

    const allowedProductVolumes = this.extractAllowedProductVolumes({
      classification,
      message: content,
      publicContext,
    });

    const { text, guardrail, degraded } = await this.buildAssistantReply(
      conversation,
      classification,
      content,
      history,
      combinedSystemPrompt,
      { allowedProductVolumes }
    );
    const finalReply =
      guardrail === 'unsupported_pet' && lang === 'en'
        ? 'I can help with care for dogs, cats, hamsters, and rabbits.'
        : text;

    const finalMatches = this.reconcileMatchesWithAssistantReply({
      guardrail,
      reply: finalReply,
      message: content,
      classification,
      publicContext,
      initialMatches: { suggestedServices, suggestedProducts, suggestedAction, suggestedActions },
    });

    const assistantMessage = await this.aiRepository.createMessage(convId, 'assistant', finalReply);
    return {
      user_message: toMessageDTO(userMessage),
      assistant_message: toMessageDTO(assistantMessage),
      guardrail,
      degraded,
      suggested_services: finalMatches.suggestedServices,
      suggested_products: finalMatches.suggestedProducts,
      suggestedAction: finalMatches.suggestedAction,
      suggestedActions: finalMatches.suggestedActions,
    };
  }

  async loadSafePublicContext() {
    if (!this.publicContextService || typeof this.publicContextService.getPublicContext !== 'function') {
      return null;
    }
    try {
      return await this.publicContextService.getPublicContext();
    } catch (error) {
      logger.warn('Failed to load AI public context', { message: error.message });
      return null;
    }
  }

  async loadSafeCustomerContext({ userId, userRole, selectedPetId = null, currentPage = null } = {}) {
    if (!userId || toDbRoleCode(userRole || '') !== 'KH') {
      return null;
    }
    if (!this.customerContextService || typeof this.customerContextService.getCustomerContext !== 'function') {
      return null;
    }
    try {
      return await this.customerContextService.getCustomerContext({
        userId,
        selectedPetId,
        currentPage,
      });
    } catch (error) {
      logger.warn('Failed to load AI customer context', { message: error.message });
      return null;
    }
  }

  composeSystemInstruction({ publicContext, customerContext, matchedProducts = [] } = {}) {
    const blocks = [];
    if (publicContext?.contextPrompt) blocks.push(publicContext.contextPrompt);
    if (Array.isArray(matchedProducts) && matchedProducts.length > 0) {
      const lines = ['=== SẢN PHẨM CỬA HÀNG KHỚP VỚI CÂU HỎI HIỆN TẠI ==='];
      for (const p of matchedProducts) {
        lines.push(
          `  • ${p.name} (${p.category_name}${p.brand ? ` - ${p.brand}` : ''}) — ${Math.round(
            Number(p.unit_price || 0)
          ).toLocaleString('vi-VN')}đ/${p.unit_name || 'sp'} (còn ${p.stock_quantity ?? '?'})`
        );
      }
      blocks.push(lines.join('\n'));
    }
    if (customerContext?.contextPrompt) blocks.push(customerContext.contextPrompt);
    return blocks.length > 0 ? blocks.join('\n\n') : null;
  }

  resolveScenarioMatchesAndActions({
    message,
    classification,
    lang = 'vi',
    publicContext,
    customerContext,
    guardrailHint = null,
  }) {
    if (guardrailHint === 'unsupported_pet' || classification.type === 'unsupported_pet') {
      return {
        suggestedServices: [],
        suggestedProducts: [],
        suggestedAction: null,
        suggestedActions: [],
      };
    }

    const isMedical = detectServiceKind(message, classification.type) === 'medical';
    const suggestedServices =
      this.publicContextService?.matchServices?.(message, publicContext?.services || []) || [];
    const suggestedProducts = isMedical
      ? []
      : this.publicContextService?.matchProducts?.(message, publicContext?.products || [], {
          defaultSpeciesCode: customerContext?.activePet?.species_code || null,
        }) || [];

    const normalized = removeDiacritics(message);
    const actions = [];
    const seenPaths = new Set();
    const pushAction = (action) => {
      if (!action?.path || seenPaths.has(action.path)) return;
      seenPaths.add(action.path);
      actions.push(action);
    };

    if (isMedical) {
      pushAction(VET_SERVICE_ACTION);
    }

    if (customerContext) {
      if (/\b(lich hen|lich kham|ca kham|may gio|booking|appointment)\b/.test(normalized)) {
        const latestAppt = customerContext.appointments?.[0];
        if (latestAppt?.appointment_code) {
          pushAction({
            labelVi: `Xem lịch ${latestAppt.appointment_code}`,
            labelEn: `View booking ${latestAppt.appointment_code}`,
            path: `/lich-hen/${encodeURIComponent(latestAppt.appointment_code)}`,
          });
        } else {
          pushAction({
            labelVi: 'Xem Lịch hẹn của tôi',
            labelEn: 'Open My Bookings',
            path: '/lich-hen',
          });
        }
      }

      if (/\b(don hang|giao hang|van chuyen|order|ship|trang thai don)\b/.test(normalized)) {
        const latestOrder = customerContext.orders?.[0];
        pushAction({
          labelVi: latestOrder?.order_code ? `Theo dõi đơn ${latestOrder.order_code}` : 'Xem Đơn hàng của tôi',
          labelEn: latestOrder?.order_code ? `Track order ${latestOrder.order_code}` : 'Open My Orders',
          path: latestOrder?.order_code
            ? `/don-hang?order=${encodeURIComponent(latestOrder.order_code)}`
            : '/don-hang',
        });
      }

      if (/\b(voucher|ma giam|uu dai|khuyen mai|tra sau|vi pham|khoa tra sau)\b/.test(normalized)) {
        pushAction({
          labelVi: 'Tài khoản & Voucher',
          labelEn: 'Account & Vouchers',
          path: '/tai-khoan',
        });
      }
    }

    if (/\b(tiem|vac xin|vaccine|tay giun|so suc khoe|ho so|can nang|di ung)\b/.test(normalized)) {
      if (customerContext) {
        pushAction({
          labelVi: 'Mở Sổ sức khỏe thú cưng',
          labelEn: 'Open Pet Profiles',
          path: '/ho-so-thu-cung',
        });
      }
    }

    const topService = suggestedServices[0] || null;
    if (topService && !isMedical) {
      pushAction({
        labelVi: `Đặt lịch ${topService.name}`,
        labelEn: `Book ${topService.name}`,
        path: `/dat-lich?service=${encodeURIComponent(topService.slug)}`,
      });
    }

    if (!isMedical && suggestedProducts.length > 0 && actions.length === 0) {
      pushAction({
        labelVi: 'Xem tại Cửa hàng Animora',
        labelEn: 'Browse Animora Shop',
        path: `/cua-hang/${encodeURIComponent(suggestedProducts[0].slug)}`,
      });
    }

    const finalActions = actions.slice(0, 2);
    return {
      suggestedServices,
      suggestedProducts,
      suggestedAction: finalActions[0] || null,
      suggestedActions: finalActions,
    };
  }

  reconcileMatchesWithAssistantReply({
    guardrail,
    reply,
    message,
    classification,
    publicContext,
    initialMatches,
  }) {
    if (guardrail === 'unsupported_pet' || classification?.type === 'unsupported_pet') {
      return { suggestedServices: [], suggestedProducts: [], suggestedAction: null, suggestedActions: [] };
    }

    const replyNorm = removeDiacritics(reply || '');
    const replySuggestsMedical =
      guardrail === 'symptom' ||
      guardrail === 'emergency' ||
      guardrail === 'prescription_request' ||
      detectServiceKind(message, classification?.type) === 'medical' ||
      /\b(dat lich kham|kham tong quat|bac si thu y|chan doan|sieu am|xet nghiem|tiem phong)\b/.test(
        replyNorm
      );

    if (!replySuggestsMedical) {
      let nextServices = initialMatches?.suggestedServices || [];
      let nextProducts = initialMatches?.suggestedProducts || [];
      const rawActions = initialMatches?.suggestedActions || [];

      const mentionedServices = (
        this.publicContextService?.matchServicesFromReply?.(
          reply || '',
          publicContext?.services || []
        ) || []
      ).filter((s) => s && s.service_kind !== 'MEDICAL');

      if (mentionedServices.length > 0) {
        nextServices = mentionedServices;
      }

      const mentionedProducts =
        this.publicContextService?.matchProductsFromReply?.(
          reply || '',
          publicContext?.products || []
        ) || [];

      if (mentionedProducts.length > 0) {
        nextProducts = mentionedProducts;
      }

      const merged = [];
      const seenPaths = new Set();
      const pushUnique = (act) => {
        if (!act?.path || seenPaths.has(act.path)) return;
        seenPaths.add(act.path);
        merged.push(act);
      };

      const topCareService = nextServices[0] || null;
      if (topCareService?.slug) {
        pushUnique({
          labelVi: `Đặt lịch ${topCareService.name}`,
          labelEn: `Book ${topCareService.name}`,
          path: `/dat-lich?service=${encodeURIComponent(topCareService.slug)}`,
        });
      }

      for (const existing of rawActions) {
        if (existing?.path?.startsWith('/dat-lich?service=') && topCareService?.slug) continue;
        if (existing?.path?.startsWith('/cua-hang/') && nextProducts.length > 0) continue;
        pushUnique(existing);
      }

      if (nextProducts.length > 0) {
        pushUnique({
          labelVi: 'Xem tại Cửa hàng Animora',
          labelEn: 'Browse Animora Shop',
          path: `/cua-hang/${encodeURIComponent(nextProducts[0].slug)}`,
        });
      }

      const finalActions = merged.slice(0, 2);
      return {
        ...initialMatches,
        suggestedServices: nextServices.slice(0, 3),
        suggestedProducts: nextProducts,
        suggestedAction: finalActions[0] || null,
        suggestedActions: finalActions,
      };
    }

    const messageNorm = removeDiacritics(message || '');
    const replyMatchedServices =
      this.publicContextService?.matchServices?.(reply || '', publicContext?.services || []) || [];
    const medicalServices = [
      ...(initialMatches?.suggestedServices || []),
      ...replyMatchedServices,
    ].filter((s, idx, arr) => s && s.service_kind === 'MEDICAL' && arr.findIndex((x) => x.slug === s.slug) === idx);

    const userAskedSpecificMedical = /\b(tiem|vaccine|vac xin|chich ngua|sieu am|xet nghiem|tay giun)\b/.test(
      messageNorm
    );
    const replySuggestsGeneralCheckup = /\b(kham tong quat|dat lich kham)\b/.test(replyNorm);
    const generalCheckupSvc = medicalServices.find((s) => s.slug === 'kham-tong-quat') || null;
    const specificMedicalSvc =
      userAskedSpecificMedical
        ? medicalServices.find((s) => s.slug !== 'kham-tong-quat') || null
        : replySuggestsGeneralCheckup
          ? null
          : medicalServices[0] || null;

    const orderedMedicalServices =
      generalCheckupSvc && !userAskedSpecificMedical && replySuggestsGeneralCheckup
        ? [generalCheckupSvc, ...medicalServices.filter((s) => s.slug !== 'kham-tong-quat')]
        : medicalServices;

    const primaryVetAction =
      specificMedicalSvc && specificMedicalSvc.slug !== 'kham-tong-quat'
        ? {
            labelVi: `Đặt lịch ${specificMedicalSvc.name}`,
            labelEn: `Book ${specificMedicalSvc.name}`,
            path: `/dat-lich?service=${encodeURIComponent(specificMedicalSvc.slug)}`,
          }
        : VET_SERVICE_ACTION;

    const existingNonCareActions = (initialMatches?.suggestedActions || []).filter(
      (a) => a?.path && !a.path.startsWith('/dat-lich?service=') && !a.path.startsWith('/cua-hang/')
    );
    const mergedActions = [primaryVetAction, ...existingNonCareActions]
      .filter((a, idx, arr) => a?.path && arr.findIndex((x) => x.path === a.path) === idx)
      .slice(0, 2);

    return {
      suggestedServices: orderedMedicalServices.slice(0, 3),
      suggestedProducts: [],
      suggestedAction: mergedActions[0] || null,
      suggestedActions: mergedActions,
    };
  }

  extractAllowedProductVolumes({ classification, message, publicContext } = {}) {
    if (classification?.type !== 'general') return [];
    if (detectServiceKind(message, classification?.type) === 'medical') return [];
    const volumes = new Set();
    for (const p of publicContext?.products || []) {
      const source = `${p?.product_name || p?.name || ''} ${p?.description || ''}`;
      const matches = source.match(/\b\d+(?:[.,]\d+)?\s?ml\b(?!\/kg)/gi);
      if (matches) {
        for (const m of matches) {
          volumes.add(m.replace(/\s+/g, '').toLowerCase());
        }
      }
    }
    return [...volumes];
  }

  async buildAssistantReply(
    conversation,
    classification,
    content,
    history,
    systemInstruction = null,
    sanitizeOptions = {}
  ) {
    if (['unsupported_pet', 'emergency', 'prescription_request'].includes(classification.type)) {
      return {
        text: GUARDRAIL_MESSAGES[classification.type],
        guardrail: classification.type,
        degraded: false,
      };
    }

    try {
      const payload = {
        history: this.toGeminiHistory(history),
        message: content,
        ...(systemInstruction ? { systemInstruction } : {}),
      };
      const rawReply = await this.geminiClient.generate(payload);
      const { text, sanitized } = sanitizeAssistantReply(
        rawReply,
        classification.type,
        sanitizeOptions
      );
      return {
        text,
        guardrail: sanitized ? 'sanitized' : classification.type === 'symptom' ? 'symptom' : null,
        degraded: false,
      };
    } catch (error) {
      logger.error('AI reply degraded to fallback', {
        errorName: error.name,
        message: error.message,
        rootCause: error.code || error.status || null,
        input: {
          conversationId: conversation.AIConversationID ?? conversation.id,
          classification: classification.type,
        },
      });
      return { text: GUARDRAIL_MESSAGES.fallback, guardrail: null, degraded: true };
    }
  }

  toGeminiHistory(messages) {
    if (!Array.isArray(messages)) return [];
    const mapped = messages
      .filter((m) => m && (m.MessageContent || m.content))
      .map((m) => {
        const sender = m.SenderType ?? m.role;
        const text = m.MessageContent ?? m.content;
        return {
          role: sender === 'Assistant' || sender === 'assistant' ? 'model' : 'user',
          parts: [{ text }],
        };
      });
    while (mapped.length > 0 && mapped[0].role !== 'user') mapped.shift();
    return mapped;
  }

  async quickChat({
    message,
    history = [],
    lang = 'vi',
    userId = null,
    userRole = null,
    petId = null,
    currentPage = null,
    conversationId = null,
    persist = false,
  }) {
    const classification = classifyMessage(message);
    const isMedical = detectServiceKind(message, classification.type) === 'medical';
    const [publicContext, customerContext] = await Promise.all([
      this.loadSafePublicContext(),
      this.loadSafeCustomerContext({
        userId,
        userRole,
        selectedPetId: petId,
        currentPage,
      }),
    ]);

    const initialMatches = this.resolveScenarioMatchesAndActions({
      message,
      classification,
      lang,
      publicContext,
      customerContext,
      guardrailHint: classification.type,
    });

    const combinedSystemPrompt = this.composeSystemInstruction({
      publicContext,
      customerContext,
      matchedProducts: initialMatches.suggestedProducts,
    });

    const allowedProductVolumes = this.extractAllowedProductVolumes({
      classification,
      message,
      publicContext,
    });

    const { text, guardrail, degraded } = await this.buildAssistantReply(
      { pet_id: petId ?? null },
      classification,
      message,
      history,
      combinedSystemPrompt,
      { allowedProductVolumes }
    );
    let reply = text;
    if (guardrail === 'unsupported_pet' && lang === 'en') {
      reply = 'I can help with care for dogs, cats, hamsters, and rabbits.';
    } else if (isMedical && degraded) {
      reply = MEDICAL_FALLBACK[lang] ?? MEDICAL_FALLBACK.vi;
    }

    const finalMatches = this.reconcileMatchesWithAssistantReply({
      guardrail,
      reply,
      message,
      classification,
      publicContext,
      initialMatches,
    });

    let resolvedConversationId = null;
    if (
      customerContext &&
      userId &&
      (persist || conversationId) &&
      typeof this.aiRepository?.createMessage === 'function' &&
      this.aiRepository?.dataSource?.isInitialized
    ) {
      try {
        let convId = conversationId ? Number(conversationId) : null;
        if (convId) {
          const owned = await this.getOwnedConversation(convId, userId);
          convId = Number(owned.AIConversationID ?? owned.id);
        } else {
          const created = await this.openConversation(userId, {
            pet_id: petId && customerContext.activePet ? Number(petId) : null,
            title: String(message || '').trim().slice(0, 80) || 'Hội thoại AI Animora',
          });
          convId = Number(created?.id ?? created?.conversation_id);
        }
        if (convId) {
          await this.aiRepository.createMessage(convId, 'user', message);
          await this.aiRepository.createMessage(convId, 'assistant', reply);
          resolvedConversationId = convId;
        }
      } catch (persistErr) {
        logger.warn('AI quickChat conversation persistence skipped', {
          message: persistErr.message,
        });
      }
    }

    return {
      reply,
      guardrail,
      degraded,
      conversation_id: resolvedConversationId,
      suggested_services: finalMatches.suggestedServices,
      suggested_products: finalMatches.suggestedProducts,
      suggestedAction: finalMatches.suggestedAction,
      suggestedActions: finalMatches.suggestedActions,
    };
  }

  // ---------- ABAC ----------

  async getOwnedConversation(conversationId, userId) {
    const customer = await this.resolveCustomerProfile(userId);
    const conversation = await this.aiRepository.findConversationById(conversationId);
    if (!conversation) {
      throw new ApiError(404, 'Không tìm thấy cuộc hội thoại', 'AI_CONVERSATION_NOT_FOUND');
    }
    if (Number(conversation.CustomerID) !== Number(customer.CustomerID)) {
      throw new ApiError(403, 'Bạn không có quyền truy cập cuộc hội thoại này', 'FORBIDDEN');
    }
    return conversation;
  }

  async assertPetOwnedBy(petId, customerId, userId) {
    const pet = await this.aiRepository.findPetById(petId);
    if (!pet) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ thú cưng', 'PET_NOT_FOUND');
    }
    if (
      Number(pet.customer_id) !== Number(customerId) &&
      Number(pet.owner_id) !== Number(userId)
    ) {
      throw new ApiError(403, 'Bạn không có quyền truy cập hồ sơ thú cưng này', 'FORBIDDEN');
    }
    return pet;
  }
}

const defaultAiService = new AiService();
export { defaultAiService, AiService };
export default defaultAiService;
