import { useEffect, useRef, useState } from 'react';
import { CartItem, Language, Product, ShippingAddress, UserAccount } from '@/types';
import {
  calculateCartSummary,
  validateCartForCheckout,
} from '@/policies/cartLogic';
import { canUseVoucherRole } from '@/sync/voucherSync';
import { validateVoucherApi } from '@/services/animora/orderApi';
import type { OrderFulfillmentMethod } from '@/components/shop/checkout/FulfillmentMethodSelector';

export interface SubmittedOrderInfo {
  shopOrderId?: number;
  orderCode: string;
  recipientName: string;
  phone: string;
  address: string;
  fulfillmentMethod: OrderFulfillmentMethod;
  paymentMethod: 'cod' | 'bank';
  note: string;
  total: number;
  itemsCount: number;
  checkoutUrl?: string;
}

export interface CheckoutFormErrors {
  recipientName?: string;
  phone?: string;
  address?: string;
}

interface UseCheckoutFormParams {
  lang: Language;
  cart: CartItem[];
  isBuyNowMode?: boolean;
  isCartHydrated: boolean;
  products: Product[];
  currentUser: UserAccount | null;
  appliedCoupon: string;
  orderNote: string;
  onReturnToCartWithNotice: (notice: string) => void;
  onClearInvalidCoupon?: () => void;
  onShowToast?: (text: string) => void;
  onValidationError?: (firstErrorField: keyof CheckoutFormErrors) => void;
  onCompleteOrder: (orderDetails: {
    orderCode: string;
    recipientName: string;
    phone: string;
    address: string;
    fulfillmentMethod?: OrderFulfillmentMethod;
    paymentMethod: 'cod' | 'bank';
    note: string;
    total: number;
  }) => Promise<{ ok: boolean; shopOrderId?: number; orderCode?: string; checkoutUrl?: string; redirecting?: boolean; error?: string } | void> | void;
}

/**
 * Manages checkout form state, cart/price re-validation on mount and submit,
 * and order submission.
 */
export function useCheckoutForm({
  lang,
  cart,
  isBuyNowMode = false,
  isCartHydrated,
  products,
  currentUser,
  appliedCoupon,
  orderNote,
  onReturnToCartWithNotice,
  onClearInvalidCoupon,
  onShowToast,
  onValidationError,
  onCompleteOrder,
}: UseCheckoutFormParams) {
  const defaultAddressObj =
    currentUser?.addresses?.find((a) => a.isDefault) ||
    currentUser?.addresses?.[0] ||
    null;

  const [selectedAddressIdDraft, setSelectedAddressIdDraft] = useState<string | null>(
    null
  );
  const [recipientNameDraft, setRecipientNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState<string | null>(null);

  const selectedAddressId =
    selectedAddressIdDraft ?? defaultAddressObj?.id ?? null;
  const recipientName =
    recipientNameDraft ??
    defaultAddressObj?.recipientName ??
    currentUser?.fullName ??
    '';
  const phone =
    phoneDraft ?? defaultAddressObj?.phone ?? currentUser?.phone ?? '';
  const address = addressDraft ?? defaultAddressObj?.addressLine ?? '';

  const [fulfillmentMethod, setFulfillmentMethod] =
    useState<OrderFulfillmentMethod>('delivery');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bank'>('cod');
  const [errors, setErrors] = useState<CheckoutFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const redirectFallbackTimerRef = useRef<number | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<SubmittedOrderInfo | null>(
    null
  );

  useEffect(() => {
    return () => {
      if (redirectFallbackTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(redirectFallbackTimerRef.current);
      }
    };
  }, []);
  const [validatedCoupon, setValidatedCoupon] = useState<{
    key: string;
    code: string;
    discountAmount: number;
  }>({ key: '', code: '', discountAmount: 0 });

  const baseNoCoupon = calculateCartSummary(cart, '', products);
  const normalizedAppliedCoupon = (appliedCoupon || '').trim().toUpperCase();
  const couponValidationKey = `${normalizedAppliedCoupon}|${baseNoCoupon.subtotal}|${currentUser?.id || ''}`;

  useEffect(() => {
    if (!isCartHydrated || submittedOrder) return;

    if (cart.length === 0) {
      onReturnToCartWithNotice(
        isBuyNowMode
          ? lang === 'vi'
            ? 'Chưa có sản phẩm mua ngay nào được chọn.'
            : 'No Buy Now product selected.'
          : lang === 'vi'
            ? 'Giỏ hàng đang trống'
            : 'Your cart is empty'
      );
      return;
    }

    const validation = validateCartForCheckout(cart, products);
    if (!validation.isValid) {
      const msg =
        lang === 'vi'
          ? validation.blockingMessageVi ||
            'Giỏ hàng có thay đổi về giá hoặc tồn kho. Vui lòng kiểm tra lại.'
          : validation.blockingMessageEn ||
            'Cart prices or stock have changed. Please review your cart.';
      onReturnToCartWithNotice(msg);
      return;
    }

    if (!normalizedAppliedCoupon || baseNoCoupon.subtotal <= 0) {
      return;
    }
    if (!currentUser || !canUseVoucherRole(currentUser)) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await validateVoucherApi({
          code: normalizedAppliedCoupon,
          subtotal: baseNoCoupon.subtotal,
          scope: 'shop',
        });
        if (cancelled) return;
        setValidatedCoupon({
          key: couponValidationKey,
          code: res.voucher?.code || normalizedAppliedCoupon,
          discountAmount: Number(res.discountAmount || 0),
        });
      } catch (err) {
        if (cancelled) return;
        setValidatedCoupon({ key: '', code: '', discountAmount: 0 });
        onClearInvalidCoupon?.();
        onShowToast?.(
          (err instanceof Error && err.message) ||
            (lang === 'vi'
              ? 'Mã voucher không còn đủ điều kiện và đã được tự động gỡ.'
              : 'Your voucher no longer meets order requirements and was removed.')
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    baseNoCoupon.subtotal,
    cart,
    couponValidationKey,
    currentUser,
    isBuyNowMode,
    isCartHydrated,
    lang,
    normalizedAppliedCoupon,
    onClearInvalidCoupon,
    onReturnToCartWithNotice,
    onShowToast,
    products,
    submittedOrder,
  ]);

  const effectiveDiscountAmount =
    normalizedAppliedCoupon &&
    (validatedCoupon.key === couponValidationKey ||
      validatedCoupon.code === normalizedAppliedCoupon)
      ? Math.min(validatedCoupon.discountAmount, baseNoCoupon.subtotal)
      : 0;
  const effectiveAppliedCouponCode =
    normalizedAppliedCoupon &&
    (validatedCoupon.key === couponValidationKey ||
      validatedCoupon.code === normalizedAppliedCoupon)
      ? validatedCoupon.code
      : '';

  const baseSummary = {
    ...baseNoCoupon,
    discountAmount: effectiveDiscountAmount,
    appliedCouponCode: effectiveAppliedCouponCode,
    total:
      cart.length === 0
        ? 0
        : Math.max(0, baseNoCoupon.subtotal - effectiveDiscountAmount + baseNoCoupon.shippingFee),
  };
  const summary =
    fulfillmentMethod === 'pickup'
      ? {
          ...baseSummary,
          shippingFee: 0,
          isFreeShipping: true,
          total: Math.max(0, baseSummary.subtotal - baseSummary.discountAmount),
        }
      : baseSummary;

  const setRecipientName = (value: string) => {
    setSelectedAddressIdDraft('');
    setRecipientNameDraft(value);
    if (errors.recipientName) {
      setErrors((prev) => ({ ...prev, recipientName: undefined }));
    }
  };

  const setPhone = (value: string) => {
    setSelectedAddressIdDraft('');
    setPhoneDraft(value);
    if (errors.phone) {
      setErrors((prev) => ({ ...prev, phone: undefined }));
    }
  };

  const setAddress = (value: string) => {
    setSelectedAddressIdDraft('');
    setAddressDraft(value);
    if (errors.address) {
      setErrors((prev) => ({ ...prev, address: undefined }));
    }
  };

  const applySavedAddress = (saved: ShippingAddress) => {
    setSelectedAddressIdDraft(saved.id);
    setRecipientNameDraft(saved.recipientName);
    setPhoneDraft(saved.phone);
    setAddressDraft(saved.addressLine);
    setErrors({});
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    if (cart.length === 0) {
      onReturnToCartWithNotice(
        isBuyNowMode
          ? lang === 'vi'
            ? 'Chưa có sản phẩm mua ngay nào được chọn.'
            : 'No Buy Now product selected.'
          : lang === 'vi'
            ? 'Giỏ hàng đang trống'
            : 'Your cart is empty'
      );
      return;
    }

    const validation = validateCartForCheckout(cart, products);
    if (!validation.isValid) {
      const msg =
        lang === 'vi'
          ? validation.blockingMessageVi ||
            'Giỏ hàng có thay đổi về giá hoặc tồn kho. Vui lòng kiểm tra lại.'
          : validation.blockingMessageEn ||
            'Cart prices or stock have changed. Please review your cart.';
      onReturnToCartWithNotice(msg);
      return;
    }

    if (!canUseVoucherRole(currentUser)) {
      onReturnToCartWithNotice(
        lang === 'vi'
          ? 'Chỉ tài khoản Khách hàng mới được phép đặt đơn Shop hoặc sử dụng voucher.'
          : 'Only Customer accounts can place Shop orders or use vouchers.'
      );
      return;
    }

    // Validate local shipping fields FIRST before making network requests
    const nextErrors: CheckoutFormErrors = {};

    if (!recipientName.trim()) {
      nextErrors.recipientName =
        lang === 'vi'
          ? 'Vui lòng nhập họ tên người nhận'
          : 'Please enter recipient name';
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^0\d{9}$/.test(cleanPhone)) {
      nextErrors.phone =
        lang === 'vi'
          ? 'Vui lòng nhập số điện thoại hợp lệ (10 chữ số, bắt đầu bằng 0)'
          : 'Please enter a valid 10-digit phone number starting with 0';
    }
    if (fulfillmentMethod === 'delivery' && !address.trim()) {
      nextErrors.address =
        lang === 'vi'
          ? 'Vui lòng nhập địa chỉ nhận hàng'
          : 'Please enter shipping address';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstErrorField = (['recipientName', 'phone', 'address'] as const).find(
        (key) => Boolean(nextErrors[key])
      );
      if (firstErrorField) onValidationError?.(firstErrorField);
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    let isRedirectingToPayos = false;
    try {
      let verifiedDiscountAmount = summary.discountAmount;
      if (normalizedAppliedCoupon) {
        try {
          const res = await validateVoucherApi({
            code: normalizedAppliedCoupon,
            subtotal: baseNoCoupon.subtotal,
            scope: 'shop',
          });
          verifiedDiscountAmount = Number(res.discountAmount || 0);
        } catch (err) {
          setValidatedCoupon({ key: '', code: '', discountAmount: 0 });
          onClearInvalidCoupon?.();
          onShowToast?.(
            (err instanceof Error && err.message) ||
              (lang === 'vi'
                ? 'Mã voucher không còn hiệu lực và đã được gỡ. Vui lòng xác nhận lại tổng tiền.'
                : 'Your voucher is no longer valid and was removed. Please review the updated total.')
          );
          return;
        }
      }

      const orderCode = `DH-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const resolvedAddress =
        fulfillmentMethod === 'pickup'
          ? lang === 'vi'
            ? 'Nhận trực tiếp tại quầy phòng khám Animora (0đ ship)'
            : 'Pickup at Animora Clinic Counter (Free)'
          : address.trim();
      const verifiedTotal =
        fulfillmentMethod === 'pickup'
          ? Math.max(0, baseNoCoupon.subtotal - verifiedDiscountAmount)
          : Math.max(0, baseNoCoupon.subtotal - verifiedDiscountAmount + baseNoCoupon.shippingFee);

      const orderInfo: SubmittedOrderInfo = {
        orderCode,
        recipientName: recipientName.trim(),
        phone: phone.trim(),
        address: resolvedAddress,
        fulfillmentMethod,
        paymentMethod,
        note: orderNote.trim(),
        total: verifiedTotal,
        itemsCount: summary.totalQuantity,
      };

      const res = await onCompleteOrder(orderInfo);
      if (res && typeof res === 'object' && 'ok' in res) {
        if (!res.ok) return;
        const resolvedSubmitted: SubmittedOrderInfo = {
          ...orderInfo,
          shopOrderId: res.shopOrderId,
          orderCode: res.orderCode || orderInfo.orderCode,
          checkoutUrl: res.checkoutUrl,
        };
        if (res.redirecting && res.checkoutUrl) {
          // Giữ trạng thái đang chuyển hướng sang PayOS để không nháy màn hình thành công;
          // chỉ mở màn hình dự phòng kèm nút mở PayOS nếu trình duyệt chặn điều hướng sau 4 giây.
          isRedirectingToPayos = true;
          if (typeof window !== 'undefined') {
            if (redirectFallbackTimerRef.current !== null) {
              window.clearTimeout(redirectFallbackTimerRef.current);
            }
            redirectFallbackTimerRef.current = window.setTimeout(() => {
              submittingRef.current = false;
              setIsSubmitting(false);
              setSubmittedOrder(resolvedSubmitted);
            }, 4000);
          }
          return;
        }
        setSubmittedOrder(resolvedSubmitted);
        return;
      }

      setSubmittedOrder(orderInfo);
    } finally {
      if (!isRedirectingToPayos) {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  return {
    selectedAddressId,
    fulfillmentMethod,
    setFulfillmentMethod,
    recipientName,
    phone,
    address,
    paymentMethod,
    errors,
    isSubmitting,
    submittedOrder,
    summary,
    setRecipientName,
    setPhone,
    setAddress,
    applySavedAddress,
    setPaymentMethod,
    handleSubmitOrder,
  };
}

