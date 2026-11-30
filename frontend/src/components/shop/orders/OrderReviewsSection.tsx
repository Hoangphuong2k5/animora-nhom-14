import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Package,
  Star,
} from 'lucide-react';
import type { Language, Product } from '@/types';
import type {
  CustomerProductReview,
  OrderReviewableItemTarget,
} from '@/utils/productReviewSync';

interface OrderReviewsSectionProps {
  lang: Language;
  pendingTargets: OrderReviewableItemTarget[];
  submittedReviews: CustomerProductReview[];
  products: Product[];
  onOpenReviewDialog: (target: OrderReviewableItemTarget) => void;
  onNavigateUrl?: (path: string) => void;
}

export const OrderReviewsSection = ({
  lang,
  pendingTargets,
  submittedReviews,
  products,
  onOpenReviewDialog,
  onNavigateUrl,
}: OrderReviewsSectionProps) => {
  const isVi = lang === 'vi';
  const [subTab, setSubTab] = useState<'pending' | 'reviewed'>(
    pendingTargets.length > 0 ? 'pending' : 'reviewed'
  );

  return (
    <section data-testid="order-reviews-section" className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1.5 p-1 rounded-full border"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          <button
            type="button"
            data-testid="reviews-subtab-pending"
            onClick={() => setSubTab('pending')}
            className="px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor: subTab === 'pending' ? 'var(--primary)' : 'transparent',
              color: subTab === 'pending' ? 'var(--on-primary)' : 'var(--text-muted)',
            }}
          >
            <Star className="w-3.5 h-3.5" />
            <span>
              {isVi
                ? `Chờ đánh giá (${pendingTargets.length})`
                : `To review (${pendingTargets.length})`}
            </span>
          </button>
          <button
            type="button"
            data-testid="reviews-subtab-reviewed"
            onClick={() => setSubTab('reviewed')}
            className="px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            style={{
              backgroundColor: subTab === 'reviewed' ? 'var(--primary)' : 'transparent',
              color: subTab === 'reviewed' ? 'var(--on-primary)' : 'var(--text-muted)',
            }}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {isVi
                ? `Đã đánh giá (${submittedReviews.length})`
                : `Reviewed (${submittedReviews.length})`}
            </span>
          </button>
        </div>

        <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          {isVi
            ? 'Chỉ áp dụng cho đơn đã giao / đã nhận · Mỗi sản phẩm gửi đánh giá 1 lần'
            : 'Available for delivered / received orders · One-time review per item'}
        </p>
      </div>

      {/* Pending Items */}
      {subTab === 'pending' && (
        pendingTargets.length === 0 ? (
          <div
            className="rounded-[24px] border p-10 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <CheckCircle2 className="w-9 h-9 mx-auto text-emerald-600" />
            <h3 className="font-heading text-lg font-extrabold" style={{ color: 'var(--primary)' }}>
              {isVi
                ? 'Không còn sản phẩm nào chờ đánh giá'
                : 'No products waiting for review'}
            </h3>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Khi đơn hàng của bạn được giao thành công, các sản phẩm sẽ xuất hiện tại đây để bạn chia sẻ cảm nhận.'
                : 'Once your orders are delivered, purchased products will appear here for you to review.'}
            </p>
            {submittedReviews.length > 0 && (
              <button
                type="button"
                onClick={() => setSubTab('reviewed')}
                className="btn-secondary px-4 py-2 text-xs font-bold cursor-pointer"
              >
                {isVi ? 'Xem các đánh giá đã gửi' : 'View submitted reviews'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingTargets.map((target) => (
              <div
                key={target.reviewKey}
                data-testid={`pending-review-card-${target.order.orderCode}`}
                className="rounded-[20px] border p-4 sm:p-5 flex items-center justify-between gap-4"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div
                    className="w-16 h-16 rounded-2xl border p-1.5 shrink-0 flex items-center justify-center overflow-hidden"
                    style={{
                      backgroundColor: '#FFFFFF',
                      borderColor: 'var(--border)',
                    }}
                  >
                    {target.productImage ? (
                      <img
                        loading="lazy"
                        decoding="async"
                        src={target.productImage}
                        alt={target.item.productName}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Package className="w-6 h-6" style={{ color: 'var(--primary)' }} />
                    )}
                  </div>

                  <div className="min-w-0 space-y-1">
                    <p
                      className="font-heading text-sm font-extrabold line-clamp-2 leading-snug"
                      style={{ color: 'var(--text)' }}
                    >
                      {target.item.productName}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="font-bold" style={{ color: 'var(--primary)' }}>
                        {target.order.orderCode}
                      </span>
                      {target.item.selectedSpec && <span>· {target.item.selectedSpec}</span>}
                      <span>· {target.order.receivedAt || target.order.deliveredAt || target.order.createdAt}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenReviewDialog(target)}
                  className="btn-primary px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Viết đánh giá' : 'Write review'}</span>
                </button>
              </div>
            ))}
          </div>
        )
      )}

      {/* Submitted Reviews (Strictly Read-only) */}
      {subTab === 'reviewed' && (
        submittedReviews.length === 0 ? (
          <div
            className="rounded-[24px] border p-10 text-center space-y-3"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            <Star className="w-9 h-9 mx-auto" style={{ color: '#E8A33D' }} />
            <h3 className="font-heading text-lg font-extrabold" style={{ color: 'var(--primary)' }}>
              {isVi ? 'Bạn chưa gửi đánh giá sản phẩm nào' : 'No submitted reviews yet'}
            </h3>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
              {isVi
                ? 'Hãy chọn một sản phẩm từ các đơn đã nhận để chia sẻ cảm nhận cùng cộng đồng yêu thú cưng Animora.'
                : 'Pick a product from your delivered orders to share your experience with the Animora community.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {submittedReviews.map((rev) => {
              const matchedProd = products.find((p) => p.id === rev.productId);
              const prodSlug = matchedProd?.slug;
              const imgSrc = rev.productImage || matchedProd?.image;

              return (
                <article
                  key={rev.id}
                  data-testid={`submitted-review-card-${rev.orderCode}`}
                  className="rounded-[20px] border p-5 space-y-3.5"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    boxShadow: 'var(--shadow)',
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-12 h-12 rounded-xl border p-1 shrink-0 flex items-center justify-center overflow-hidden"
                        style={{
                          backgroundColor: '#FFFFFF',
                          borderColor: 'var(--border)',
                        }}
                      >
                        {imgSrc ? (
                          <img
                            loading="lazy"
                            decoding="async"
                            src={imgSrc}
                            alt={rev.productName}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Package className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3
                          className="font-heading text-sm font-extrabold line-clamp-1"
                          style={{ color: 'var(--text)' }}
                        >
                          {rev.productName}
                        </h3>
                        <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {rev.orderCode}
                          {rev.selectedSpec ? ` · ${rev.selectedSpec}` : ''} · {rev.date}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className="w-4 h-4"
                            style={{
                              fill: s <= rev.stars ? '#E8A33D' : 'transparent',
                              color: '#E8A33D',
                            }}
                          />
                        ))}
                      </div>
                      <span
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold"
                        style={{
                          backgroundColor: 'rgba(16, 185, 129, 0.12)',
                          color: '#047857',
                        }}
                      >
                        {isVi ? 'Đã gửi' : 'Submitted'}
                      </span>
                    </div>
                  </div>

                  {rev.tags && rev.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rev.tags.map((t) => (
                        <span
                          key={t}
                          className="px-2.5 py-1 rounded-full text-[11px] font-bold border"
                          style={{
                            backgroundColor: 'var(--bg)',
                            borderColor: 'var(--border)',
                            color: 'var(--primary)',
                          }}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
                    {isVi ? rev.textVi : rev.textEn}
                  </p>

                  <div
                    className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  >
                    <span>
                      {isVi ? rev.petInfoVi : rev.petInfoEn} ·{' '}
                      <strong style={{ color: 'var(--primary)' }}>
                        {isVi ? 'Hiển thị trên trang sản phẩm' : 'Published on product page'}
                      </strong>
                    </span>

                    {prodSlug && onNavigateUrl && (
                      <button
                        type="button"
                        onClick={() => onNavigateUrl(`/cua-hang/${encodeURIComponent(prodSlug)}`)}
                        className="inline-flex items-center gap-1 font-bold hover:underline cursor-pointer"
                        style={{ color: 'var(--primary)' }}
                      >
                        <span>{isVi ? 'Xem sản phẩm' : 'View product'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
    </section>
  );
};

