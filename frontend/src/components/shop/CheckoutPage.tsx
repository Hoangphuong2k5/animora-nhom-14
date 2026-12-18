import React, { useRef } from 'react';
import { Check, Loader2, ShieldCheck, ShoppingBag } from 'lucide-react';
import { CartItem, Language, PageId, Product, ShippingAddress, UserAccount } from '@/types';
import { useCheckoutForm, type CheckoutFormErrors } from '@/hooks/shop/useCheckoutForm';
import { handleSpaLinkClick } from '@/utils/spaNavigation';
import { CheckoutSuccessView } from './checkout/CheckoutSuccessView';
import { CheckoutShippingForm } from './checkout/CheckoutShippingForm';
import { CheckoutOrderSummary } from './checkout/CheckoutOrderSummary';
import { ShopMobileBottomBar } from './shared/ShopMobileBottomBar';

interface CheckoutPageProps {
  lang: Language;
  darkMode?: boolean;
  cart: CartItem[];
  isBuyNowMode?: boolean;
  isCartHydrated?: boolean;
  products: Product[];
  currentUser: UserAccount | null;
  appliedCoupon: string;
  orderNote: string;
  onChangeOrderNote: (note: string) => void;
  onUpdateItemQuantity?: (itemKey: string, delta: number) => void;
  onApplyCoupon?: (code: string) => void;
  onRemoveCoupon?: () => void;
  onReturnToCartWithNotice: (notice: string) => void;
  onClearInvalidCoupon?: () => void;
  onCompleteOrder: (orderDetails: {
    orderCode: string;
    recipientName: string;
    phone: string;
    address: string;
    fulfillmentMethod?: 'delivery' | 'pickup';
    paymentMethod: 'cod' | 'bank';
    note: string;
    total: number;
  }) => Promise<{ ok: boolean; shopOrderId?: number; orderCode?: string; checkoutUrl?: string; redirecting?: boolean; error?: string } | void> | void;
  onUpdateUser?: (updatedUser: UserAccount) => void;
  onShowToast?: (text: string) => void;
  onNavigate: (page: PageId) => void;
  onNavigateUrl: (path: string) => void;
}

export const CheckoutPage = ({
  lang,
  darkMode = false,
  cart,
  isBuyNowMode = false,
  isCartHydrated = true,
  products,
  currentUser,
  appliedCoupon,
  orderNote,
  onChangeOrderNote,
  onUpdateItemQuantity,
  onApplyCoupon,
  onRemoveCoupon,
  onReturnToCartWithNotice,
  onClearInvalidCoupon,
  onCompleteOrder,
  onUpdateUser,
  onShowToast,
  onNavigateUrl,
}: CheckoutPageProps) => {
  const recipientNameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const addressRef = useRef<HTMLInputElement | null>(null);

  const focusValidationField = (field: keyof CheckoutFormErrors) => {
    const targetRef =
      field === 'recipientName'
        ? recipientNameRef
        : field === 'phone'
          ? phoneRef
          : addressRef;
    const el = targetRef.current;
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus({ preventScroll: true });
  };

  const {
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
  } = useCheckoutForm({
    lang,
    cart,
    isBuyNowMode,
    isCartHydrated,
    products,
    currentUser,
    appliedCoupon,
    orderNote,
    onReturnToCartWithNotice,
    onClearInvalidCoupon,
    onShowToast,
    onValidationError: focusValidationField,
    onCompleteOrder,
  });

  const handleAddSavedAddress = (payload: {
    label: string;
    recipientName: string;
    phone: string;
    addressLine: string;
    isDefault: boolean;
  }) => {
    if (!currentUser || !onUpdateUser) return;
    const existing = currentUser.addresses ?? [];
    const makeDefault = payload.isDefault || existing.length === 0;
    const newAddr: ShippingAddress = {
      id: `addr-${Date.now()}`,
      label: payload.label.trim() || (lang === 'vi' ? 'Nhà riêng' : 'Home'),
      recipientName: payload.recipientName.trim(),
      phone: payload.phone.trim(),
      addressLine: payload.addressLine.trim(),
      isDefault: makeDefault,
    };

    const nextAddresses = makeDefault
      ? [...existing.map((a) => ({ ...a, isDefault: false })), newAddr]
      : [...existing, newAddr];

    onUpdateUser({
      ...currentUser,
      addresses: nextAddresses,
    });
    applySavedAddress(newAddr);
    onShowToast?.(
      lang === 'vi'
        ? 'Đã lưu địa chỉ nhận hàng mới vào tài khoản!'
        : 'Saved new shipping address to your account!'
    );
  };

  if (submittedOrder) {
    return (
      <CheckoutSuccessView
        lang={lang}
        order={submittedOrder}
        buyerName={currentUser?.fullName}
        onNavigateUrl={onNavigateUrl}
      />
    );
  }

  const errorTextColor = darkMode ? '#FDA29B' : '#B42318';

  return (
    <div
      data-testid="checkout-page"
      className="pt-[calc(var(--nav-h)+24px)] pb-32 lg:pb-20 min-h-screen relative z-10"
    >
      <div className="shared-container space-y-6">
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span
              data-testid="checkout-page-eyebrow"
              className="inline-flex items-center gap-1.5 uppercase font-bold"
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.12em',
                color: 'var(--primary)',
              }}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{lang === 'vi' ? 'THANH TOÁN ĐƠN HÀNG' : 'SHOP CHECKOUT'}</span>
            </span>
            <h1
              className="font-heading font-extrabold leading-[1.15] tracking-[-0.02em]"
              style={{
                fontSize: 'clamp(26px, 3.2vw, 38px)',
                color: 'var(--primary)',
              }}
            >
              {lang === 'vi' ? 'Thanh toán đơn hàng' : 'Checkout'}
            </h1>
            <p
              data-testid="checkout-page-subtitle"
              className="text-sm sm:text-[15px] leading-relaxed font-normal"
              style={{ color: 'var(--text-muted)' }}
            >
              {lang === 'vi'
                ? 'Điền thông tin nhận hàng và chọn phương thức thanh toán thuận tiện nhất.'
                : 'Enter your shipping details and choose your preferred payment method.'}
            </p>
          </div>

          <ol
            aria-label={lang === 'vi' ? 'Tiến trình thanh toán' : 'Checkout progress'}
            className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-bold"
          >
            <li>
              {isBuyNowMode ? (
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--primary)',
                  }}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  <span>{lang === 'vi' ? '1. Chọn sản phẩm' : '1. Product'}</span>
                </span>
              ) : (
                <a
                  href="/gio-hang"
                  onClick={(e) => handleSpaLinkClick(e, '/gio-hang', onNavigateUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border hover:opacity-85 transition-opacity focus-visible:outline-2 focus-visible:outline-[#FF7F6B]"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--primary)',
                  }}
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  <span>{lang === 'vi' ? '1. Giỏ hàng' : '1. Cart'}</span>
                </a>
              )}
            </li>
            <li aria-hidden="true" style={{ color: 'var(--text-muted)' }}>›</li>
            <li aria-current="step">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border"
                style={{
                  backgroundColor: 'var(--primary)',
                  borderColor: 'var(--primary)',
                  color: 'var(--on-primary)',
                }}
              >
                <span>{lang === 'vi' ? '2. Thanh toán' : '2. Checkout'}</span>
              </span>
            </li>
            <li aria-hidden="true" style={{ color: 'var(--text-muted)' }}>›</li>
            <li>
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                <span>{lang === 'vi' ? '3. Hoàn tất' : '3. Done'}</span>
              </span>
            </li>
          </ol>
        </header>

        <form
          id="checkout-order-form"
          onSubmit={handleSubmitOrder}
          noValidate
          className="flex flex-col lg:flex-row items-start gap-7"
        >
          <CheckoutShippingForm
            lang={lang}
            errorTextColor={errorTextColor}
            currentUser={currentUser}
            fulfillmentMethod={fulfillmentMethod}
            onChangeFulfillmentMethod={setFulfillmentMethod}
            savedAddresses={currentUser?.addresses ?? []}
            selectedAddressId={selectedAddressId}
            recipientName={recipientName}
            phone={phone}
            address={address}
            orderNote={orderNote}
            paymentMethod={paymentMethod}
            errors={errors}
            inputRefs={{
              recipientName: recipientNameRef,
              phone: phoneRef,
              address: addressRef,
            }}
            onSelectSavedAddress={applySavedAddress}
            onAddSavedAddress={onUpdateUser ? handleAddSavedAddress : undefined}
            onChangeRecipientName={setRecipientName}
            onChangePhone={setPhone}
            onChangeAddress={setAddress}
            onChangeOrderNote={onChangeOrderNote}
            onChangePaymentMethod={setPaymentMethod}
          />

          <CheckoutOrderSummary
            lang={lang}
            cart={cart}
            isBuyNowMode={isBuyNowMode}
            fulfillmentMethod={fulfillmentMethod}
            paymentMethod={paymentMethod}
            products={products}
            currentUser={currentUser}
            summary={summary}
            isSubmitting={isSubmitting}
            errorTextColor={errorTextColor}
            onUpdateItemQuantity={onUpdateItemQuantity}
            onApplyCoupon={onApplyCoupon}
            onRemoveCoupon={onRemoveCoupon}
            onNavigateUrl={onNavigateUrl}
          />
        </form>
      </div>

      <ShopMobileBottomBar
        lang={lang}
        total={summary.total}
        formId="checkout-order-form"
        disabled={isSubmitting}
        subtitle={
          lang === 'vi'
            ? `Tổng thanh toán (${summary.totalQuantity} sản phẩm)`
            : `Total (${summary.totalQuantity} ${summary.totalQuantity === 1 ? 'item' : 'items'})`
        }
        ctaIcon={
          isSubmitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ShieldCheck className="w-4 h-4" />
          )
        }
        ctaLabel={
          isSubmitting
            ? paymentMethod === 'bank'
              ? lang === 'vi'
                ? 'Đang chuyển PayOS...'
                : 'Opening PayOS...'
              : lang === 'vi'
                ? 'Đang xử lý...'
                : 'Placing...'
            : paymentMethod === 'bank'
              ? lang === 'vi'
                ? 'Thanh toán PayOS'
                : 'Pay via PayOS'
              : lang === 'vi'
                ? 'Đặt hàng ngay'
                : 'Place order'
        }
        testIds={{
          bar: 'checkout-mobile-bottom-bar',
          total: 'checkout-mobile-total',
          cta: 'checkout-mobile-submit-btn',
        }}
      />
    </div>
  );
};
