'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  History,
  Loader2,
  Maximize2,
  MessageCircle,
  Minimize2,
  PawPrint,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language, Pet } from '@/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  ANIMORA_SHOP_INTRO,
  type AiChatMessage,
  type AiConversationSummary,
  type AiSuggestedAction,
  fetchAiConversationMessagesApi,
  fetchAiConversationsApi,
  sendPetCareChatMessage,
} from '@/services/animora/aiChatPlaceholder';

interface AiPetCareChatWidgetProps {
  lang: Language;
  currentPage?: string;
  isAuthenticatedCustomer?: boolean;
  pets?: Pet[];
  hasMobileBottomBar?: boolean;
  onNavigateUrl: (path: string) => void;
}

function getContextualQuickPrompts(
  currentPage: string | undefined,
  isAuthenticatedCustomer: boolean,
  isVi: boolean
): string[] {
  if (currentPage === 'shop' || currentPage === 'product-detail' || currentPage === 'cart') {
    return isVi
      ? [
          'Cửa hàng có thức ăn/pate cho mèo không?',
          'Sữa tắm khử mùi cho chó còn hàng không?',
          'Giờ mở cửa & sản phẩm cho hamster?',
        ]
      : [
          'Do you have cat pate or dry food?',
          'What shampoos are in stock for dogs?',
          'Clinic hours & hamster supplies?',
        ];
  }

  if (currentPage === 'services' || currentPage === 'service-detail' || currentPage === 'booking') {
    return isVi
      ? [
          'Bảng giá Tắm vệ sinh theo cân nặng?',
          'Lịch tiêm phòng cho chó mèo con?',
          'Chính sách hủy và đổi lịch hẹn?',
        ]
      : [
          'Bath & Spa pricing by pet weight?',
          'Vaccination schedule for puppies/kittens?',
          'Booking cancellation & reschedule policy?',
        ];
  }

  if (
    isAuthenticatedCustomer &&
    (currentPage === 'pet-profiles' ||
      currentPage === 'my-bookings' ||
      currentPage === 'my-orders' ||
      currentPage === 'account')
  ) {
    return isVi
      ? [
          'Bé nhà mình sắp đến hạn tiêm nhắc chưa?',
          'Lịch hẹn sắp tới & đơn hàng của mình?',
          'Mình có voucher hay bị khóa trả sau không?',
        ]
      : [
          'Any upcoming vaccine reminders for my pet?',
          'Status of my upcoming bookings & orders?',
          'Do I have any active vouchers?',
        ];
  }

  return isVi
    ? [
        'Lịch tiêm phòng cho chó mèo con?',
        'Bé bị nôn hoặc ngứa phải làm sao?',
        'Chính sách hủy và đổi lịch hẹn?',
      ]
    : [
        'Vaccination schedule for puppies/kittens?',
        'What if my pet is vomiting or itching?',
        'Booking cancellation & reschedule policy?',
      ];
}

function renderInlineBold(text: string): React.ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={idx} className="font-extrabold">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
      return (
        <em key={idx} className="italic font-semibold">
          {seg.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{seg}</React.Fragment>;
  });
}

function renderFormattedChatContent(text: string): React.ReactNode {
  const lines = String(text || '').split('\n');
  const blocks: React.ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: string) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={keyPrefix} className="list-disc pl-4 space-y-1 my-1">
        {bulletBuffer.map((item, idx) => (
          <li key={idx}>{renderInlineBold(item)}</li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      bulletBuffer.push(bulletMatch[1]);
      return;
    }
    flushBullets(`ul-${idx}`);
    if (!trimmed) {
      if (blocks.length > 0) {
        blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
      }
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInlineBold(trimmed)}
      </p>
    );
  });

  flushBullets('ul-end');
  return blocks.length > 0 ? blocks : text;
}

interface AiChatPanelContentProps {
  inDialogModal: boolean;
  isVi: boolean;
  isAuthenticatedCustomer: boolean;
  pets: Pet[];
  selectedPetId: string;
  onSelectPetId: (id: string) => void;
  showHistoryDrawer: boolean;
  onToggleHistoryDrawer: () => void;
  onCloseHistoryDrawer: () => void;
  historyLoading: boolean;
  conversations: AiConversationSummary[];
  activeConversationId: number | null;
  onLoadConversation: (conv: AiConversationSummary) => void;
  onResetConversation: () => void;
  onToggleExpand: () => void;
  onCloseChat: () => void;
  messages: AiChatMessage[];
  isSending: boolean;
  quickPrompts: string[];
  input: string;
  onInputChange: (val: string) => void;
  onSendMessage: (rawText: string) => void;
  onNavigateAndClose: (path: string) => void;
}

function AiChatPanelContent({
  inDialogModal,
  isVi,
  isAuthenticatedCustomer,
  pets,
  selectedPetId,
  onSelectPetId,
  showHistoryDrawer,
  onToggleHistoryDrawer,
  onCloseHistoryDrawer,
  historyLoading,
  conversations,
  activeConversationId,
  onLoadConversation,
  onResetConversation,
  onToggleExpand,
  onCloseChat,
  messages,
  isSending,
  quickPrompts,
  input,
  onInputChange,
  onSendMessage,
  onNavigateAndClose,
}: AiChatPanelContentProps) {
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [messages.length, isSending, inDialogModal, showHistoryDrawer]);

  const titleText = isVi ? 'Trợ lý AI Chăm sóc Thú cưng' : 'Animora Pet Care AI';
  const subtitleText = isVi
    ? 'Chó · Mèo · Chuột hamster · Thỏ'
    : 'Dogs · Cats · Hamsters · Rabbits';

  return (
    <>
      {/* Header */}
      <div
        className="px-4 py-3 flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: 'var(--primary)',
          color: 'var(--on-primary)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            {inDialogModal ? (
              <>
                <DialogTitle className="font-heading text-sm sm:text-base font-extrabold truncate">
                  {titleText}
                </DialogTitle>
                <DialogDescription className="sr-only">
                  {subtitleText}
                </DialogDescription>
              </>
            ) : (
              <div className="font-heading text-sm font-extrabold truncate">
                {titleText}
              </div>
            )}
            <div className="text-[11px] opacity-85 flex items-center gap-1">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="truncate">{subtitleText}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isAuthenticatedCustomer && (
            <>
              <button
                type="button"
                onClick={onToggleHistoryDrawer}
                aria-label={isVi ? 'Lịch sử hội thoại' : 'Conversation history'}
                title={isVi ? 'Lịch sử hội thoại' : 'Conversation history'}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  showHistoryDrawer ? 'bg-white/25' : 'hover:bg-white/15'
                }`}
              >
                <History className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onResetConversation}
                aria-label={isVi ? 'Cuộc trò chuyện mới' : 'New chat'}
                title={isVi ? 'Cuộc trò chuyện mới' : 'New chat'}
                className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="ai-chatbox-expand-btn"
            onClick={onToggleExpand}
            aria-label={
              inDialogModal
                ? isVi
                  ? 'Thu nhỏ về góc màn hình'
                  : 'Minimize to corner'
                : isVi
                  ? 'Phóng to cửa sổ chat'
                  : 'Expand chat dialog'
            }
            title={
              inDialogModal
                ? isVi
                  ? 'Thu nhỏ về góc'
                  : 'Minimize'
                : isVi
                  ? 'Phóng to'
                  : 'Expand'
            }
            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            {inDialogModal ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            data-testid="ai-chatbox-close-btn"
            onClick={onCloseChat}
            aria-label={isVi ? 'Đóng chat AI' : 'Close AI chat'}
            className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pet Selector Strip */}
      {isAuthenticatedCustomer && pets.length > 0 && !showHistoryDrawer && (
        <div
          className="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
        >
          <span
            className="text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <PawPrint className="w-3 h-3" />
            {isVi ? 'Hỏi cho:' : 'For:'}
          </span>
          <button
            type="button"
            onClick={() => onSelectPetId('')}
            className="px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap shrink-0 cursor-pointer"
            style={
              selectedPetId === ''
                ? {
                    backgroundColor: 'var(--primary)',
                    borderColor: 'var(--primary)',
                    color: 'var(--on-primary)',
                  }
                : {
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }
            }
          >
            {isVi ? 'Tất cả' : 'All'}
          </button>
          {pets.map((pet) => {
            const isSelected = selectedPetId === pet.id;
            return (
              <button
                key={pet.id}
                type="button"
                onClick={() => onSelectPetId(isSelected ? '' : pet.id)}
                className="px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap shrink-0 cursor-pointer"
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--primary)',
                        borderColor: 'var(--primary)',
                        color: 'var(--on-primary)',
                      }
                    : {
                        backgroundColor: 'var(--surface-2)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }
                }
              >
                {pet.name}
              </button>
            );
          })}
        </div>
      )}

      {/* History Drawer or Message List */}
      {showHistoryDrawer ? (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2 scrollbar-thin">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold" style={{ color: 'var(--text)' }}>
              {isVi ? 'Các cuộc trò chuyện gần đây' : 'Recent conversations'}
            </span>
            <button
              type="button"
              onClick={onCloseHistoryDrawer}
              className="text-[11px] font-bold underline cursor-pointer"
              style={{ color: 'var(--primary)' }}
            >
              {isVi ? 'Quay lại chat' : 'Back to chat'}
            </button>
          </div>
          {historyLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isVi ? 'Đang tải lịch sử...' : 'Loading history...'}</span>
            </div>
          ) : conversations.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Chưa có cuộc trò chuyện nào được lưu. Hãy gửi câu hỏi để bắt đầu!'
                : 'No saved conversations yet.'}
            </div>
          ) : (
            <div className="space-y-1.5">
              {conversations.map((conv) => {
                const isActive = activeConversationId === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onLoadConversation(conv)}
                    className="w-full p-2.5 rounded-xl border text-left transition-colors cursor-pointer"
                    style={{
                      backgroundColor: isActive ? 'var(--surface-2)' : 'var(--bg)',
                      borderColor: isActive ? 'var(--primary)' : 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <div className="text-xs font-bold truncate">
                      {conv.title || (isVi ? `Cuộc trò chuyện #${conv.id}` : `Conversation #${conv.id}`)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const dedupedActions: AiSuggestedAction[] = [];
            const seenPaths = new Set<string>();
            for (const act of [
              ...(msg.suggestedActions || []),
              ...(msg.suggestedAction ? [msg.suggestedAction] : []),
            ]) {
              if (!act?.path || seenPaths.has(act.path)) continue;
              seenPaths.add(act.path);
              dedupedActions.push(act);
            }

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] ${
                    isUser ? 'rounded-br-sm font-semibold' : 'rounded-bl-sm border space-y-1'
                  }`}
                  style={
                    isUser
                      ? {
                          backgroundColor: 'var(--primary)',
                          color: 'var(--on-primary)',
                        }
                      : {
                          backgroundColor: 'var(--bg)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }
                  }
                >
                  {isUser ? msg.content : renderFormattedChatContent(msg.content)}
                </div>

                {/* Suggested Product Cards */}
                {!isUser && msg.suggestedProducts && msg.suggestedProducts.length > 0 && (
                  <div className="mt-1.5 w-full max-w-[92%] space-y-1.5">
                    {msg.suggestedProducts.map((prod) => (
                      <button
                        key={prod.product_id}
                        type="button"
                        onClick={() =>
                          onNavigateAndClose(`/cua-hang/${encodeURIComponent(prod.slug)}`)
                        }
                        className="w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer hover:opacity-90 transition-opacity"
                        style={{
                          backgroundColor: 'var(--bg)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ShoppingBag
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: 'var(--primary)' }}
                          />
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-bold truncate">
                              {prod.name}
                            </div>
                            <div
                              className="text-[10.5px] flex items-center gap-1.5"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <span
                                className="font-extrabold"
                                style={{ color: 'var(--primary)' }}
                              >
                                {Math.round(prod.unit_price).toLocaleString('vi-VN')}đ/
                                {prod.unit_name || 'sp'}
                              </span>
                              {typeof prod.stock_quantity === 'number' && (
                                <span>
                                  · {isVi ? `Còn ${prod.stock_quantity}` : `${prod.stock_quantity} left`}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <ArrowRight
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--primary)' }}
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Action CTA Pills */}
                {!isUser && dedupedActions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {dedupedActions.map((act) => (
                      <button
                        key={act.path}
                        type="button"
                        onClick={() => onNavigateAndClose(act.path)}
                        className="px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 border cursor-pointer hover:opacity-90"
                        style={{
                          backgroundColor: 'var(--surface-2)',
                          borderColor: 'var(--border)',
                          color: 'var(--primary)',
                        }}
                      >
                        <span>{isVi ? act.labelVi : act.labelEn}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {isSending && (
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{isVi ? 'Trợ lý đang trả lời...' : 'Assistant is typing...'}</span>
            </div>
          )}
          <div ref={listEndRef} />
        </div>
      )}

      {/* Context-Aware Quick prompts */}
      <div
        className="px-3 py-2 border-t flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0"
        style={{ borderColor: 'var(--border)' }}
      >
        {quickPrompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onSendMessage(prompt)}
            className="px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: 'var(--surface-2)',
              borderColor: 'var(--border)',
              color: 'var(--primary)',
            }}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSendMessage(input);
        }}
        className="p-3 border-t flex items-center gap-2 shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
      >
        <input
          type="text"
          data-testid="ai-chatbox-input"
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder={
            isVi
              ? 'Nhập câu hỏi chăm sóc thú cưng...'
              : 'Ask a pet care question...'
          }
          className="form-input flex-1 text-xs py-2"
        />
        <button
          type="submit"
          data-testid="ai-chatbox-send-btn"
          disabled={!input.trim() || isSending}
          aria-label={isVi ? 'Gửi tin nhắn' : 'Send message'}
          className="btn-primary w-9 h-9 rounded-full flex items-center justify-center shrink-0 disabled:opacity-45 cursor-pointer"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </>
  );
}

export const AiPetCareChatWidget = ({
  lang,
  currentPage,
  isAuthenticatedCustomer = false,
  pets = [],
  hasMobileBottomBar = false,
  onNavigateUrl,
}: AiPetCareChatWidgetProps) => {
  const isVi = lang === 'vi';
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [selectedPetId, setSelectedPetId] = useState<string>('');
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const msgSeqRef = useRef(1);
  const floatingWidgetRef = useRef<HTMLDivElement | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>(() => [
    {
      id: 'ai-welcome',
      role: 'assistant',
      content: ANIMORA_SHOP_INTRO[lang],
      createdAt: '',
    },
  ]);

  const quickPrompts = useMemo(
    () => getContextualQuickPrompts(currentPage, isAuthenticatedCustomer, isVi),
    [currentPage, isAuthenticatedCustomer, isVi]
  );

  useEffect(() => {
    if (!isOpen || isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        floatingWidgetRef.current &&
        target &&
        !floatingWidgetRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDownOutside);
    };
  }, [isOpen, isExpanded]);

  const handleCloseChat = () => {
    setIsExpanded(false);
    setIsOpen(false);
  };

  const handleToggleExpand = () => {
    setIsExpanded((prev) => !prev);
  };

  const handleResetConversation = () => {
    setActiveConversationId(null);
    setShowHistoryDrawer(false);
    setMessages([
      {
        id: 'ai-welcome',
        role: 'assistant',
        content: ANIMORA_SHOP_INTRO[lang],
        createdAt: '',
      },
    ]);
  };

  const handleToggleHistoryDrawer = async () => {
    if (!isAuthenticatedCustomer) return;
    const nextOpen = !showHistoryDrawer;
    setShowHistoryDrawer(nextOpen);
    if (nextOpen) {
      setHistoryLoading(true);
      try {
        const list = await fetchAiConversationsApi(10);
        setConversations(list);
      } finally {
        setHistoryLoading(false);
      }
    }
  };

  const handleLoadConversation = async (conv: AiConversationSummary) => {
    setHistoryLoading(true);
    try {
      const loaded = await fetchAiConversationMessagesApi(conv.id);
      setActiveConversationId(conv.id);
      if (conv.pet_id) {
        setSelectedPetId(String(conv.pet_id));
      }
      setMessages(
        loaded.length > 0
          ? loaded
          : [
              {
                id: 'ai-welcome',
                role: 'assistant',
                content: ANIMORA_SHOP_INTRO[lang],
                createdAt: '',
              },
            ]
      );
      setShowHistoryDrawer(false);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSend = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    const userMsg: AiChatMessage = {
      id: `u-${msgSeqRef.current++}`,
      role: 'user',
      content: trimmed,
      createdAt: '',
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setShowHistoryDrawer(false);
    setIsSending(true);

    const numericPetId =
      selectedPetId && /^\d+$/.test(selectedPetId) ? Number(selectedPetId) : null;

    try {
      const reply = await sendPetCareChatMessage(trimmed, messages, lang, {
        petId: numericPetId,
        currentPage: currentPage || null,
        conversationId: isAuthenticatedCustomer ? activeConversationId : null,
        persist: isAuthenticatedCustomer,
      });
      if (isAuthenticatedCustomer && reply.conversationId) {
        setActiveConversationId(reply.conversationId);
      }
      const assistantMsg: AiChatMessage = {
        role: reply.role,
        content: reply.content,
        suggestedAction: reply.suggestedAction,
        suggestedActions: reply.suggestedActions,
        suggestedProducts: reply.suggestedProducts,
        id: `a-${msgSeqRef.current++}`,
        createdAt: '',
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } finally {
      setIsSending(false);
    }
  };

  const handleNavigateAndClose = (path: string) => {
    onNavigateUrl(path);
    handleCloseChat();
  };

  return (
    <>
      <Dialog
        open={isOpen && isExpanded}
        onOpenChange={(open) => {
          if (!open) {
            handleCloseChat();
          }
        }}
      >
        <DialogContent
          data-testid="ai-pet-chatbox"
          showCloseButton={false}
          overlayClassName="z-[69]"
          aria-label={isVi ? 'Chat hỗ trợ AI Animora' : 'Animora AI Support Chat'}
          className="z-[70] w-[calc(100vw-2rem)] sm:max-w-2xl h-[min(660px,86dvh)] p-0 gap-0 rounded-[24px] border shadow-2xl flex flex-col overflow-hidden ring-0"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {isOpen && isExpanded ? (
            <AiChatPanelContent
              inDialogModal
              isVi={isVi}
              isAuthenticatedCustomer={isAuthenticatedCustomer}
              pets={pets}
              selectedPetId={selectedPetId}
              onSelectPetId={setSelectedPetId}
              showHistoryDrawer={showHistoryDrawer}
              onToggleHistoryDrawer={() => void handleToggleHistoryDrawer()}
              onCloseHistoryDrawer={() => setShowHistoryDrawer(false)}
              historyLoading={historyLoading}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onLoadConversation={(conv) => void handleLoadConversation(conv)}
              onResetConversation={handleResetConversation}
              onToggleExpand={handleToggleExpand}
              onCloseChat={handleCloseChat}
              messages={messages}
              isSending={isSending}
              quickPrompts={quickPrompts}
              input={input}
              onInputChange={setInput}
              onSendMessage={(text) => void handleSend(text)}
              onNavigateAndClose={handleNavigateAndClose}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {isOpen && !isExpanded && (
        <div
          data-testid="ai-chatbox-overlay"
          aria-hidden="true"
          onClick={handleCloseChat}
          className="fixed inset-0 z-[68] bg-black/15 transition-opacity"
        />
      )}

      <div
        ref={floatingWidgetRef}
        className={`fixed right-4 sm:right-5 z-[70] flex flex-col items-end gap-3 transition-all duration-200 ${
          hasMobileBottomBar
            ? process.env.NODE_ENV === 'production'
              ? 'bottom-24 lg:bottom-5'
              : 'bottom-28 lg:bottom-16'
            : process.env.NODE_ENV === 'production'
              ? 'bottom-5'
              : 'bottom-16'
        }`}
      >
        {isOpen && !isExpanded && (
          <section
            role="dialog"
            aria-modal="false"
            data-testid="ai-pet-chatbox"
            aria-label={isVi ? 'Chat hỗ trợ AI Animora' : 'Animora AI Support Chat'}
            className="w-[calc(100vw-2rem)] sm:w-[390px] h-[min(480px,calc(100dvh-var(--nav-h,72px)-6rem))] max-h-[calc(100dvh-var(--nav-h,72px)-6rem)] rounded-[24px] border shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <AiChatPanelContent
              inDialogModal={false}
              isVi={isVi}
              isAuthenticatedCustomer={isAuthenticatedCustomer}
              pets={pets}
              selectedPetId={selectedPetId}
              onSelectPetId={setSelectedPetId}
              showHistoryDrawer={showHistoryDrawer}
              onToggleHistoryDrawer={() => void handleToggleHistoryDrawer()}
              onCloseHistoryDrawer={() => setShowHistoryDrawer(false)}
              historyLoading={historyLoading}
              conversations={conversations}
              activeConversationId={activeConversationId}
              onLoadConversation={(conv) => void handleLoadConversation(conv)}
              onResetConversation={handleResetConversation}
              onToggleExpand={handleToggleExpand}
              onCloseChat={handleCloseChat}
              messages={messages}
              isSending={isSending}
              quickPrompts={quickPrompts}
              input={input}
              onInputChange={setInput}
              onSendMessage={(text) => void handleSend(text)}
              onNavigateAndClose={handleNavigateAndClose}
            />
          </section>
        )}

        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                data-testid="ai-chatbox-toggle-btn"
                onClick={() => {
                  if (isOpen) {
                    handleCloseChat();
                  } else {
                    setIsExpanded(false);
                    setIsOpen(true);
                  }
                }}
                aria-label={isVi ? 'Chat hỗ trợ AI' : 'AI Support Chat'}
                className="relative w-14 h-14 rounded-full shadow-xl border flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7F6B]"
                style={{
                  backgroundColor: 'var(--primary)',
                  color: 'var(--on-primary)',
                  borderColor: 'rgba(255,255,255,0.22)',
                }}
              />
            }
          >
            {isOpen ? (
              <X className="w-6 h-6 shrink-0" />
            ) : (
              <MessageCircle className="w-6 h-6 shrink-0" />
            )}
            {!isOpen && (
              <span
                className="absolute -top-1 -right-1 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold leading-none shadow-sm"
                style={{
                  backgroundColor: '#FF7F6B',
                  color: '#3E0F19',
                }}
              >
                AI
              </span>
            )}
          </TooltipTrigger>
          <TooltipContent side="left">
            {isVi ? 'Chat hỗ trợ AI' : 'AI Support Chat'}
          </TooltipContent>
        </Tooltip>
      </div>
    </>
  );
};
