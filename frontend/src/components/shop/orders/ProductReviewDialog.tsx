import React, { useState } from 'react';
import { Lock, Package, PawPrint, Star, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Language, Pet } from '@/types';
import type { OrderReviewableItemTarget } from '@/utils/productReviewSync';

const QUICK_REVIEW_TAGS = [
  { id: 'packaging', vi: 'Đóng gói cẩn thận', en: 'Well packaged' },
  { id: 'authentic', vi: 'Hàng chính hãng', en: '100% authentic' },
  { id: 'pet_loves', vi: 'Bé rất thích', en: 'My pet loves it' },
  { id: 'fast_ship', vi: 'Giao hàng nhanh', en: 'Fast delivery' },
  { id: 'as_described', vi: 'Đúng mô tả', en: 'As described' },
] as const;

const STAR_LABELS: Record<1 | 2 | 3 | 4 | 5, { vi: string; en: string }> = {
  1: { vi: 'Rất tệ', en: 'Very poor' },
  2: { vi: 'Chưa hài lòng', en: 'Unsatisfied' },
  3: { vi: 'Bình thường', en: 'Average' },
  4: { vi: 'Hài lòng', en: 'Satisfied' },
  5: { vi: 'Tuyệt vời!', en: 'Excellent!' },
};

interface ProductReviewDialogProps {
  target: OrderReviewableItemTarget | null;
  lang: Language;
  pets?: Pet[];
  onClose: () => void;
  onSubmitReview: (payload: {
    target: OrderReviewableItemTarget;
    stars: 1 | 2 | 3 | 4 | 5;
    tags: string[];
    petInfoVi: string;
    petInfoEn: string;
    comment: string;
  }) => void;
}

export const ProductReviewDialog = ({
  target,
  lang,
  pets = [],
  onClose,
  onSubmitReview,
}: ProductReviewDialogProps) => {
  const isVi = lang === 'vi';
  const [stars, setStars] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [hoverStar, setHoverStar] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedPetId, setSelectedPetId] = useState<string>(pets[0]?.id ?? '');
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const activeStars = (hoverStar ?? stars) as 1 | 2 | 3 | 4 | 5;

  const toggleTag = (tagLabel: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagLabel)
        ? prev.filter((t) => t !== tagLabel)
        : [...prev, tagLabel]
    );
  };

  const resetForm = () => {
    setStars(5);
    setHoverStar(null);
    setSelectedTags([]);
    setComment('');
    setError(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    if (!comment.trim()) {
      setError(
        isVi
          ? 'Vui lòng nhập vài dòng cảm nhận về sản phẩm.'
          : 'Please write a short review about this product.'
      );
      return;
    }

    const chosenPet = pets.find((p) => p.id === selectedPetId) ?? null;
    const petInfoVi = chosenPet
      ? `Bé ${chosenPet.name}${chosenPet.breed ? ` • ${chosenPet.breed}` : chosenPet.species ? ` • ${chosenPet.species}` : ''}`
      : 'Khách hàng đã mua tại Animora';
    const petInfoEn = chosenPet
      ? `${chosenPet.name}${chosenPet.breed ? ` • ${chosenPet.breed}` : chosenPet.species ? ` • ${chosenPet.species}` : ''}`
      : 'Verified Animora buyer';

    onSubmitReview({
      target,
      stars,
      tags: selectedTags,
      petInfoVi,
      petInfoEn,
      comment: comment.trim(),
    });
    resetForm();
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        data-testid="product-review-dialog"
        className="sm:max-w-lg rounded-[24px] border p-6 sm:p-7 gap-5 max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
          color: 'var(--text)',
        }}
      >
        {target ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <DialogTitle
                  className="font-heading text-xl font-extrabold"
                  style={{ color: 'var(--primary)' }}
                >
                  {isVi ? 'Đánh giá sản phẩm' : 'Review product'}
                </DialogTitle>
                <DialogDescription
                  className="text-xs font-semibold mt-0.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {isVi ? `Đơn hàng ${target.order.orderCode}` : `Order ${target.order.orderCode}`}
                </DialogDescription>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label={isVi ? 'Đóng' : 'Close'}
                className="min-h-[38px] min-w-[38px] rounded-full border flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Product Preview */}
            <div
              className="p-3.5 rounded-2xl border flex items-center gap-3.5"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--border)',
              }}
            >
              <div
                className="w-14 h-14 rounded-xl border p-1 shrink-0 flex items-center justify-center overflow-hidden"
                style={{
                  backgroundColor: '#FFFFFF',
                  borderColor: 'var(--border)',
                }}
              >
                {target.productImage ? (
                  <img
                    src={target.productImage}
                    alt={target.item.productName}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Package className="w-6 h-6" style={{ color: 'var(--primary)' }} />
                )}
              </div>
              <div className="min-w-0">
                <p
                  className="font-heading text-sm font-extrabold line-clamp-2 leading-snug"
                  style={{ color: 'var(--text)' }}
                >
                  {target.item.productName}
                </p>
                {target.item.selectedSpec && (
                  <span
                    className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold"
                    style={{
                      backgroundColor: 'var(--surface-2)',
                      color: 'var(--primary)',
                    }}
                  >
                    {target.item.selectedSpec}
                  </span>
                )}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Star rating */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
                    {isVi ? 'Mức độ hài lòng *' : 'Overall rating *'}
                  </label>
                  <span className="text-xs font-extrabold" style={{ color: '#C6821E' }}>
                    {isVi ? STAR_LABELS[activeStars].vi : STAR_LABELS[activeStars].en}
                  </span>
                </div>
                <div
                  className="flex items-center gap-1.5"
                  onMouseLeave={() => setHoverStar(null)}
                >
                  {([1, 2, 3, 4, 5] as const).map((star) => (
                    <button
                      key={star}
                      type="button"
                      data-testid={`product-rating-star-${star}`}
                      onMouseEnter={() => setHoverStar(star)}
                      onClick={() => setStars(star)}
                      className="p-1 cursor-pointer transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#FF7F6B] rounded-md"
                      aria-label={`${star} ${isVi ? 'sao' : 'stars'}`}
                    >
                      <Star
                        className="w-7 h-7"
                        style={{
                          fill: star <= activeStars ? '#E8A33D' : 'transparent',
                          color: '#E8A33D',
                        }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Tags */}
              <div className="space-y-2">
                <span className="block text-xs font-bold" style={{ color: 'var(--text)' }}>
                  {isVi ? 'Điểm bạn ấn tượng (tùy chọn)' : 'Highlights (optional)'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_REVIEW_TAGS.map((tag) => {
                    const label = isVi ? tag.vi : tag.en;
                    const active = selectedTags.includes(label);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(label)}
                        className="px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--primary)' : 'var(--bg)',
                          borderColor: active ? 'var(--primary)' : 'var(--border)',
                          color: active ? 'var(--on-primary)' : 'var(--text)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Pet Tag */}
              {pets.length > 0 && (
                <div className="space-y-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-bold"
                    style={{ color: 'var(--text)' }}
                  >
                    <PawPrint className="w-3.5 h-3.5" style={{ color: 'var(--coral)' }} />
                    <span>{isVi ? 'Gắn bé cưng trải nghiệm (tùy chọn)' : 'Tag your pet (optional)'}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {pets.map((pet) => {
                      const active = selectedPetId === pet.id;
                      return (
                        <button
                          key={pet.id}
                          type="button"
                          onClick={() => setSelectedPetId(active ? '' : pet.id)}
                          className="px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--surface-2)' : 'var(--bg)',
                            borderColor: active ? 'var(--primary)' : 'var(--border)',
                            color: active ? 'var(--primary)' : 'var(--text-muted)',
                          }}
                        >
                          {pet.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Comment */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="product-review-comment"
                    className="text-xs font-bold"
                    style={{ color: 'var(--text)' }}
                  >
                    {isVi ? 'Nhận xét chi tiết *' : 'Your review *'}
                  </label>
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {comment.length}/500
                  </span>
                </div>
                <textarea
                  id="product-review-comment"
                  data-testid="product-review-comment"
                  rows={3}
                  maxLength={500}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value.slice(0, 500));
                    if (error) setError(null);
                  }}
                  placeholder={
                    isVi
                      ? 'Chia sẻ chất lượng sản phẩm, mùi vị hoặc phản ứng của bé cưng...'
                      : 'Share product quality, scent, or how your pet reacted...'
                  }
                  className="form-input w-full text-sm resize-none"
                />
                {error && (
                  <p role="alert" className="text-xs font-bold text-rose-600">
                    {error}
                  </p>
                )}
              </div>

              {/* Immutability notice */}
              <div
                className="px-3 py-2.5 rounded-xl border text-[11.5px] flex items-start gap-2"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--primary)' }} />
                <span>
                  {isVi
                    ? 'Đánh giá sau khi gửi sẽ được đăng lên trang sản phẩm và không thể chỉnh sửa.'
                    : 'Submitted reviews are published on the product page and cannot be edited.'}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="btn-secondary min-h-[42px] px-5 py-2 text-xs font-bold cursor-pointer"
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  data-testid="submit-product-review-btn"
                  className="btn-primary min-h-[42px] px-6 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>{isVi ? 'Gửi đánh giá' : 'Submit review'}</span>
                </button>
              </div>
            </form>
          </>
        ) : (
          <DialogTitle className="sr-only">
            {isVi ? 'Đánh giá sản phẩm' : 'Review product'}
          </DialogTitle>
        )}
      </DialogContent>
    </Dialog>
  );
};

