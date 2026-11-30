import { useEffect, useState } from 'react';
import { CartItem, Language, Product, ShippingAddress, UserAccount } from '@/types';
import {
  calculateCartSummary,
  validateCartForCheckout,
  validateCouponCode,
} from '@/utils/cartLogic';
import { canUseVoucherRole } from '@/utils/voucherSync';
import type { OrderFulfillmentMethod } from '@/components/shop/checkout/FulfillmentMethodSelector';

export interface SubmittedOrderInfo {
  orderCode: string;
  recipientName: string;
  phone: string;
  address: string;
  fulfillmentMethod: OrderFulfillmentMethod;
  paymentMethod: 'cod' | 'bank';
  note: string;
  total: number;
  itemsCount: number;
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
  }) => void;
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
  const [submittedOrder, setSubmittedOrder] = useState<SubmittedOrderInfo | null>(
    null
  );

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

    if (appliedCoupon) {
      const subtotalOnly = calculateCartSummary(cart, '', products).subtotal;
      const couponCheck = validateCouponCode(appliedCoupon, subtotalOnly, lang, {
        currentUser,
        scope: 'shop',
      });
      if (!couponCheck.valid) {
        onClearInvalidCoupon?.();
        onShowToast?.(
          couponCheck.errorMessage ||
            (lang === 'vi'
              ? 'Mã voucher không còn đủ điều kiện và đã được tự động gỡ.'
              : 'Your voucher no longer meets order requirements and was removed.')
        );
      }
    }
  }, [
    appliedCoupon,
    cart,
    currentUser,
    isBuyNowMode,
    isCartHydrated,
    lang,
    onClearInvalidCoupon,
    onReturnToCartWithNotice,
    onShowToast,
    products,
    submittedOrder,
  ]);

  const baseSummary = calculateCartSummary(cart, appliedCoupon, products, {
    currentUser,
  });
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
    setRecipientNameDraft(value);
    if (errors.recipientName) {
      setErrors((prev) => ({ ...prev, recipientName: undefined }));
    }
  };

  const setPhone = (value: string) => {
    setPhoneDraft(value);
    if (errors.phone) {
      setErrors((prev) => ({ ...prev, phone: undefined }));
    }
  };

  const setAddress = (value: string) => {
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

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();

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

    if (appliedCoupon) {
      const subtotalOnly = calculateCartSummary(cart, '', products).subtotal;
      const couponCheck = validateCouponCode(appliedCoupon, subtotalOnly, lang, {
        currentUser,
        scope: 'shop',
      });
      if (!couponCheck.valid) {
        onClearInvalidCoupon?.();
        onShowToast?.(
          couponCheck.errorMessage ||
            (lang === 'vi'
              ? 'Mã voucher không còn hiệu lực và đã được gỡ. Vui lòng xác nhận lại tổng tiền.'
              : 'Your voucher is no longer valid and was removed. Please review the updated total.')
        );
        return;
      }
    }

    const nextErrors: CheckoutFormErrors = {};

    if (!recipientName.trim()) {
      nextErrors.recipientName =
        lang === 'vi'
          ? 'Vui lòng nhập họ tên người nhận'
          : 'Please enter recipient name';
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length < 9 || cleanPhone.length > 11) {
      nextErrors.phone =
        lang === 'vi'
          ? 'Vui lòng nhập số điện thoại hợp lệ (10 chữ số)'
          : 'Please enter a valid phone number';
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

    const orderCode = `DH-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const resolvedAddress =
      fulfillmentMethod === 'pickup'
        ? lang === 'vi'
          ? 'Nhận trực tiếp tại quầy phòng khám Animora (0₫ ship)'
          : 'Pickup at Animora Clinic Counter (Free)'
        : address.trim();
    const orderInfo: SubmittedOrderInfo = {
      orderCode,
      recipientName: recipientName.trim(),
      phone: phone.trim(),
      address: resolvedAddress,
      fulfillmentMethod,
      paymentMethod,
      note: orderNote.trim(),
      total: summary.total,
      itemsCount: summary.totalQuantity,
    };

    setSubmittedOrder(orderInfo);
    onCompleteOrder(orderInfo);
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

