import type { Language } from '@/types';
import { api, ApiClientError } from './apiClient';

export interface AiSuggestedAction {
  labelVi: string;
  labelEn: string;
  path: string;
}

export interface AiSuggestedProduct {
  product_id: number;
  slug: string;
  name: string;
  brand?: string | null;
  category_name: string;
  unit_name: string;
  unit_price: number;
  stock_quantity?: number | null;
  target_species_codes?: string | null;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  suggestedAction?: AiSuggestedAction;
  suggestedActions?: AiSuggestedAction[];
  suggestedProducts?: AiSuggestedProduct[];
}

export interface AiConversationSummary {
  id: number;
  pet_id: number | null;
  title: string | null;
  started_at?: string;
  updated_at?: string;
}

const VET_SERVICE_ACTION = {
  labelVi: 'Đặt lịch khám',
  labelEn: 'Book a Vet Checkup',
  path: '/dat-lich?service=kham-tong-quat',
};

export const ANIMORA_SHOP_INTRO = {
  vi: 'Chào bạn! Tôi là Trợ lý AI Animora. Tôi có thể tư vấn chăm sóc Chó, Mèo, Chuột hamster, Thỏ, cũng như tra cứu giờ mở cửa, bảng giá dịch vụ, sản phẩm và chính sách đặt/hủy lịch tại Animora.',
  en: 'Hi! I’m Animora’s AI assistant. I can help with care for dogs, cats, hamsters, and rabbits, as well as clinic hours, service pricing, shop products, and booking policies.',
};

const OFFLINE_EMERGENCY_PATTERN =
  /\b(kho tho|tho gap|co giat|chay mau|bat tinh|ngo doc|an nham|non (ra )?mau|di ngoai ra mau|seizures?|trouble breathing|difficulty breathing|unconscious|poison(ed|ing)?|bleeding|choking)\b/;
const OFFLINE_SYMPTOM_PATTERN =
  /\b(trieu chung|dau hieu|non|oi mua|sot|ngua|tieu chay|phan long|bo an|khong an|chan an|ho(?! (?:so|ten|tro)\b)|hat hoi|li bi|sung|dau bung|dau chan|rung long|tao bon|thuoc gi|symptoms?|sick|unwell|vomit(s|ed|ing)?|threw up|fever|itch(y|ing)?|diarrh?oe?a|cough(s|ing)?|sneez(e|es|ing)|letharg(y|ic)|swollen|not eating|won't eat|loss of appetite)\b/;
const OFFLINE_DISEASE_PATTERN =
  /\b(?:benh(?! (?:vien|an)\b)|parvo(?:virus)?|giam bach cau|nam da|tieu duong|suy than|diseases?|illness(?:es)?|ringworm|distemper|panleukopenia|diabetes|kidney failure)\b/;
const OFFLINE_UNSUPPORTED_PET_PATTERN =
  /\b(chim|bo cau|ngong|ca canh|ca vang|chuot lang|bo u|ferret|iguana|tac ke|bo sat|(?:con|nuoi|be) (?:vet|ga|vit|ran|rua|ech|nhim|soc)|birds?|parrots?|parakeets?|budgies?|fish|goldfish|turtles?|snakes?|frogs?|reptiles?|lizards?|geckos?|iguanas?|hedgehogs?|ferrets?|guinea pigs?|gerbils?|rats?|mice|horses?)\b/;

const OFFLINE_VI_UNSUPPORTED_PET_PATTERN =
  /(?<!\p{L})(vẹt|gà|vịt|rắn|rùa|ếch|nhím|cá(?! nhân\b)|ngựa)(?!\p{L})|^\s*sóc(?!\p{L})/iu;

interface QuickChatReply {
  content?: string;
  reply?: string;
  conversation_id?: number | null;
  suggestedAction?: AiSuggestedAction | null;
  suggestedActions?: AiSuggestedAction[] | null;
  suggested_products?: AiSuggestedProduct[] | null;
}

export interface SendPetCareChatOptions {
  petId?: number | null;
  currentPage?: string | null;
  conversationId?: number | null;
  persist?: boolean;
}

export async function fetchAiConversationsApi(limit = 10): Promise<AiConversationSummary[]> {
  try {
    const items = await api<AiConversationSummary[]>(
      `/ai/conversations?limit=${encodeURIComponent(String(limit))}&page=1`,
      { method: 'GET' }
    );
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function fetchAiConversationMessagesApi(
  conversationId: number
): Promise<AiChatMessage[]> {
  try {
    const items = await api<
      Array<{
        id?: number;
        message_id?: number;
        role?: string;
        content?: string;
        created_at?: string;
        suggestedAction?: AiSuggestedAction | null;
        suggestedActions?: AiSuggestedAction[] | null;
        suggested_products?: AiSuggestedProduct[] | null;
      }>
    >(`/ai/conversations/${encodeURIComponent(String(conversationId))}/messages?limit=50&page=1`, {
      method: 'GET',
    });
    if (!Array.isArray(items)) return [];
    return items.map((m, idx) => {
      const normalizedActions = Array.isArray(m.suggestedActions)
        ? m.suggestedActions.filter(Boolean)
        : [];
      const primaryAction = m.suggestedAction ?? normalizedActions[0] ?? undefined;
      return {
        id: `hist-${m.id ?? m.message_id ?? idx}`,
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content || ''),
        createdAt: String(m.created_at || ''),
        ...(primaryAction ? { suggestedAction: primaryAction } : {}),
        ...(normalizedActions.length > 0 ? { suggestedActions: normalizedActions } : {}),
        ...(Array.isArray(m.suggested_products) && m.suggested_products.length > 0
          ? { suggestedProducts: m.suggested_products }
          : {}),
      };
    });
  } catch {
    return [];
  }
}

/**
 * Adapter gửi tin nhắn trực tiếp tới Backend AI Pet Care Assistant:
 * Endpoint: POST /api/v1/ai/chat (mở cho khách trang chủ, hỗ trợ ngữ cảnh cá nhân ABAC & lưu phiên khi KH đã đăng nhập).
 * Chỉ chuyển sang fallback v2.0 khi lỗi mạng / server tạm gián đoạn.
 */
export async function sendPetCareChatMessage(
  prompt: string,
  history: AiChatMessage[],
  lang: Language,
  options: SendPetCareChatOptions = {}
): Promise<
  Omit<AiChatMessage, 'id' | 'createdAt'> & { conversationId?: number | null }
> {
  const isVi = lang === 'vi';

  try {
    const formattedHistory = history
      .filter((m) => m.id !== 'ai-welcome')
      .slice(-10)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const reply = await api<QuickChatReply>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify({
        prompt,
        history: formattedHistory,
        lang,
        ...(options.petId ? { petId: Number(options.petId) } : {}),
        ...(options.currentPage ? { currentPage: options.currentPage } : {}),
        ...(options.conversationId ? { conversationId: Number(options.conversationId) } : {}),
        ...(options.persist ? { persist: true } : {}),
      }),
    });

    const resolvedContent =
      typeof reply?.content === 'string' && reply.content.trim()
        ? reply.content.trim()
        : typeof reply?.reply === 'string' && reply.reply.trim()
          ? reply.reply.trim()
          : '';

    if (resolvedContent) {
      const normalizedActions = Array.isArray(reply.suggestedActions)
        ? reply.suggestedActions.filter(Boolean)
        : [];
      const primaryAction =
        reply.suggestedAction ?? normalizedActions[0] ?? undefined;
      return {
        role: 'assistant',
        content: resolvedContent,
        suggestedAction: primaryAction,
        suggestedActions: normalizedActions,
        suggestedProducts: Array.isArray(reply.suggested_products)
          ? reply.suggested_products
          : undefined,
        conversationId: reply.conversation_id ?? options.conversationId ?? null,
      };
    }
  } catch (error) {
    if (error instanceof ApiClientError && error.statusCode === 429) {
      return {
        role: 'assistant',
        content:
          error.message ||
          (isVi
            ? 'Bạn đang gửi tin nhắn hơi nhanh. Vui lòng chờ một lát rồi thử lại nhé.'
            : 'You are sending messages too quickly. Please wait a moment and try again.'),
      };
    }
    console.warn('Backend AI API tạm gián đoạn, chuyển sang fallback v2.0:', error);
  }

  // --- FALLBACK LỖI MẠNG (ĐỒNG BỘ 100% CHÍNH SÁCH ANIMORA v2.0) ---
  const q = prompt.toLowerCase().normalize('NFC');
  const normalized = q
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();

  const supportedPetIndices = [
    q.search(/(?<!\p{L})(chó|thỏ)(?!\p{L})/iu),
    normalized.search(
      /\b(cun|meo|hamsters?|dogs?|pupp(y|ies)|cats?|kittens?|rabbits?|bunn(y|ies)|(?:con|nuoi|be) (?:cho|tho))\b/
    ),
  ];
  const unsupportedPetIndices = [
    q.search(OFFLINE_VI_UNSUPPORTED_PET_PATTERN),
    normalized.search(OFFLINE_UNSUPPORTED_PET_PATTERN),
  ];
  const refersToUnsupportedPet = unsupportedPetIndices.some(
    (index) =>
      index !== -1 &&
      supportedPetIndices.every(
        (supportedIndex) => supportedIndex === -1 || index < supportedIndex
      )
  );
  if (refersToUnsupportedPet) {
    return {
      role: 'assistant',
      content: isVi
        ? 'Animora hiện chỉ hỗ trợ tư vấn và chăm sóc Chó, Mèo, Chuột hamster và Thỏ.'
        : 'Animora currently supports care for dogs, cats, hamsters, and rabbits only.',
    };
  }

  const isEmergency = OFFLINE_EMERGENCY_PATTERN.test(normalized);
  if (
    isEmergency ||
    OFFLINE_SYMPTOM_PATTERN.test(normalized) ||
    OFFLINE_DISEASE_PATTERN.test(normalized)
  ) {
    return {
      role: 'assistant',
      content: isEmergency
        ? isVi
          ? 'Dấu hiệu này có thể nguy hiểm — bạn nên đưa bé đến phòng khám thú y gần nhất ngay lập tức.'
          : 'These symptoms may be urgent — please take your pet to the nearest veterinary clinic immediately.'
        : isVi
          ? 'Bạn nên cho bé thăm khám trực tiếp với bác sĩ thú y để được chẩn đoán an toàn. Bạn có thể đặt lịch khám tổng quát tại Animora bằng nút bên dưới.'
          : 'Please have a veterinarian examine your pet for a safe diagnosis. You can book a general checkup at Animora below.',
      suggestedAction: VET_SERVICE_ACTION,
    };
  }

  if (q.includes('tiêm') || q.includes('vaccine') || q.includes('tẩy giun')) {
    return {
      role: 'assistant',
      content: isVi
        ? 'Lịch tiêm phòng và tẩy giun phụ thuộc vào loài, độ tuổi và hồ sơ y tế của bé. Bạn có thể xem lịch nhắc trong Sổ sức khỏe hoặc đặt lịch để bác sĩ thú y tư vấn trực tiếp.'
        : 'Vaccination and deworming schedules depend on your pet’s species, age, and medical history. Check Pet Profiles for reminders or book a checkup with our vets.',
      suggestedAction: {
        labelVi: 'Xem Sổ sức khỏe thú cưng',
        labelEn: 'Open Pet Profiles',
        path: '/ho-so-thu-cung',
      },
    };
  }

  if (q.includes('giờ') || q.includes('mở cửa') || q.includes('chủ nhật') || q.includes('hours')) {
    return {
      role: 'assistant',
      content: isVi
        ? 'Animora mở cửa Thứ 2 – Thứ 7 từ 08:00 đến 17:00 (nghỉ trưa cố định 12:00 – 13:00; Chủ Nhật nghỉ). Đặt lịch Online cần trước tối thiểu 3 giờ.'
        : 'Animora is open Mon–Sat from 08:00 to 17:00 (lunch break 12:00–13:00; closed Sundays). Online bookings require at least 3 hours advance notice.',
      suggestedAction: {
        labelVi: 'Đặt lịch dịch vụ',
        labelEn: 'Book a Service',
        path: '/dat-lich',
      },
    };
  }

  if (
    q.includes('hủy') ||
    q.includes('đổi lịch') ||
    q.includes('phí') ||
    normalized.includes('cancel') ||
    normalized.includes('reschedule')
  ) {
    return {
      role: 'assistant',
      content: isVi
        ? 'Chính sách Animora v2.0: Hủy hoặc đổi lịch miễn phí trước giờ hẹn tối thiểu 3 giờ. Nếu hủy muộn dưới 3 giờ: đơn Trả trước giữ phí 30% (hoàn 70%); đơn Trả sau ghi nhận +1 vi phạm (tích lũy 2 vi phạm trong 90 ngày sẽ tạm khóa Trả sau và tự mở lại sau 2 ca Trả trước hoàn thành).'
        : 'Animora v2.0 policy: Free cancellation or rescheduling at least 3 hours before the appointment. Cancelling under 3 hours incurs a 30% fee (70% refund) for prepaid bookings, or +1 violation for postpaid bookings (2 violations in 90 days temporarily locks postpaid until 2 completed prepaid visits).',
      suggestedAction: {
        labelVi: 'Mở Lịch hẹn của tôi',
        labelEn: 'Open My Bookings',
        path: '/lich-hen',
      },
    };
  }

  return {
    role: 'assistant',
    content: isVi
      ? 'Hiện kết nối tới Trợ lý AI đang tạm gián đoạn. Bạn vui lòng thử gửi lại câu hỏi sau ít phút hoặc xem trực tiếp mục Dịch vụ / Cửa hàng của Animora nhé.'
      : 'The AI assistant connection is temporarily unavailable. Please try again in a few minutes or browse our Services and Shop pages.',
  };
}
