import React from 'react';
import { Language } from '@/types';
import { ShopMobileBottomBar } from '../shared/ShopMobileBottomBar';

interface CartMobileBottomBarProps {
  lang: Language;
  total: number;
  selectedQuantity?: number;
  isCheckoutValid: boolean;
  onProceedToCheckout?: () => void;
  onNavigateUrl: (path: string) => void;
}

export const CartMobileBottomBar = ({
  lang,
  total,
  selectedQuantity = 0,
  isCheckoutValid,
  onProceedToCheckout,
  onNavigateUrl,
}: CartMobileBottomBarProps) => {
  const canCheckout = isCheckoutValid && selectedQuantity > 0;

  return (
    <ShopMobileBottomBar
      lang={lang}
      total={total}
      disabled={!canCheckout}
      ctaLabel={
        lang === 'vi'
          ? `Thanh toán (${selectedQuantity})`
          : `Checkout (${selectedQuantity})`
      }
      onClick={() => {
        if (onProceedToCheckout) {
          onProceedToCheckout();
        } else {
          onNavigateUrl('/thanh-toan');
        }
      }}
      testIds={{
        bar: 'cart-mobile-bottom-bar',
        total: 'cart-mobile-total',
        cta: 'cart-mobile-checkout-btn',
      }}
    />
  );
};

