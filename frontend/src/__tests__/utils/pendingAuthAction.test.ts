import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CartItem, Product } from '@/types/animora.type';
import {
  PENDING_AUTH_ACTION_TTL_MS,
  buildAuthUrlWithContinue,
  clearPendingAuthAction,
  consumePendingAuthAction,
  getPendingAuthActionBannerText,
  readPendingAuthAction,
  resolveContinueUrlFromSearch,
  sanitizeInternalUrl,
  savePendingAuthAction,
} from '@/utils/pendingAuthAction';
import {
  applyPendingAddToCartToUserCart,
  buildGuestAddToCartRedirect,
  buildGuestBuyNowRedirect,
  resolvePendingBuyNowCartItem,
} from '@/hooks/animora/cartPendingActions';

function withMockBrowserWindow(
  initialPathname: string,
  initialSearch: string,
  fn: (sessionMap: Map<string, string>) => void
) {
  const sessionMap = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    location: {
      pathname: initialPathname,
      search: initialSearch,
    },
    sessionStorage: {
      getItem: (key: string) => sessionMap.get(key) ?? null,
      setItem: (key: string, val: string) => {
        sessionMap.set(key, val);
      },
      removeItem: (key: string) => {
        sessionMap.delete(key);
      },
    },
  };
  try {
    fn(sessionMap);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
}

const sampleProduct: Product = {
  id: 'prod-1',
  slug: 'hat-nutripet-huu-co-da-loai-2kg',
  name: 'Hạt NutriPet hữu cơ đa loài (2kg)',
  nameEn: 'NutriPet organic multi-species kibble (2kg)',
  price: 320000,
  oldPrice: 400000,
  category: 'food',
  image: '/assets/products/nutripet-organic-2kg.png',
  rating: 4.9,
  description: 'Hạt hữu cơ cho thú cưng',
  stock: 15,
  spec: 'Túi 2kg',
  specEn: '2kg bag',
  specOptions: [
    { labelVi: 'Túi 1kg', labelEn: '1kg bag', price: 185000, oldPrice: 220000 },
    { labelVi: 'Túi 2kg', labelEn: '2kg bag', price: 320000, oldPrice: 400000 },
    { labelVi: 'Túi 5kg', labelEn: '5kg bag', price: 740000, oldPrice: 920000 },
  ],
};

const outOfStockProduct: Product = {
  ...sampleProduct,
  id: 'prod-oos',
  slug: 'san-pham-het-hang',
  name: 'Sản phẩm tạm hết',
  stock: 0,
  badges: ['out_of_stock'],
};

describe('pendingAuthAction utils', () => {
  it('sanitizes internal URLs and blocks external/auth-loop redirects', () => {
    assert.equal(sanitizeInternalUrl('/dat-lich?service=spa-tam'), '/dat-lich?service=spa-tam');
    assert.equal(sanitizeInternalUrl('/thanh-toan?mode=buy-now'), '/thanh-toan?mode=buy-now');
    assert.equal(sanitizeInternalUrl('https://evil.example/phish'), null);
    assert.equal(sanitizeInternalUrl('//evil.example/phish'), null);
    assert.equal(sanitizeInternalUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeInternalUrl('/dang-nhap?continue=/gio-hang'), null);
    assert.equal(sanitizeInternalUrl('/dang-ky'), null);
    assert.equal(sanitizeInternalUrl('/login'), null);
    assert.equal(sanitizeInternalUrl('/register'), null);
  });

  it('builds and parses continue URL query strings safely', () => {
    const authUrl = buildAuthUrlWithContinue('/login', '/dat-lich?service=spa-tam');
    assert.equal(authUrl, '/login?continue=%2Fdat-lich%3Fservice%3Dspa-tam');
    assert.equal(
      resolveContinueUrlFromSearch('?continue=%2Fdat-lich%3Fservice%3Dspa-tam'),
      '/dat-lich?service=spa-tam'
    );
    assert.equal(resolveContinueUrlFromSearch('?continue=https%3A%2F%2Fevil.com'), null);
    assert.equal(buildAuthUrlWithContinue('/register', '/login'), '/register');
    assert.equal(buildAuthUrlWithContinue('/register', '/dang-nhap'), '/register');
  });

  it('saves, reads, consumes one-shot pending actions and expires stale entries by TTL', () => {
    withMockBrowserWindow('/cua-hang/hat-nutripet', '', () => {
      const baseTime = 1_700_000_000_000;
      savePendingAuthAction({
        type: 'add_to_cart',
        productId: 'prod-1',
        productName: 'Hạt NutriPet',
        quantity: 2,
        selectedSpec: 'Túi 5kg',
        returnUrl: '/cua-hang/hat-nutripet',
        createdAt: baseTime,
      });

      const readOk = readPendingAuthAction(baseTime + 10_000);
      assert.equal(readOk?.type, 'add_to_cart');
      assert.equal(readOk?.type === 'add_to_cart' ? readOk.quantity : 0, 2);

      // Expired past TTL -> returns null and clears storage
      const expired = readPendingAuthAction(baseTime + PENDING_AUTH_ACTION_TTL_MS + 1);
      assert.equal(expired, null);
      assert.equal(readPendingAuthAction(baseTime + 10_000), null);

      // Save again and test one-shot consume
      savePendingAuthAction({
        type: 'book_service',
        serviceSlug: 'spa-tam',
        serviceName: 'Spa & tắm',
        targetUrl: '/dat-lich?service=spa-tam',
        createdAt: baseTime,
      });
      const consumed = consumePendingAuthAction(baseTime + 5_000);
      assert.equal(consumed?.type, 'book_service');
      assert.equal(consumePendingAuthAction(baseTime + 5_000), null);

      clearPendingAuthAction();
      assert.equal(readPendingAuthAction(baseTime), null);
    });
  });

  it('formats contextual Vietnamese and English banner copy for login and register modes', () => {
    const addMsg = getPendingAuthActionBannerText(
      {
        type: 'add_to_cart',
        productId: 'prod-1',
        productName: 'Hạt NutriPet',
        quantity: 2,
        selectedSpec: 'Túi 5kg',
        returnUrl: '/cua-hang',
        createdAt: Date.now(),
      },
      'vi',
      'login'
    );
    assert.ok(addMsg.includes('Sau khi đăng nhập'));
    assert.ok(addMsg.includes('Hạt NutriPet (Túi 5kg)'));
    assert.ok(addMsg.includes('× 2'));

    const buyRegMsg = getPendingAuthActionBannerText(
      {
        type: 'buy_now',
        productId: 'prod-1',
        productName: 'Hạt NutriPet',
        productNameEn: 'NutriPet Kibble',
        quantity: 3,
        selectedSpec: 'Túi 2kg',
        sourceUrl: '/cua-hang',
        createdAt: Date.now(),
      },
      'en',
      'register'
    );
    assert.ok(buyRegMsg.includes('After creating your account'));
    assert.ok(buyRegMsg.includes('NutriPet Kibble'));
    assert.ok(buyRegMsg.includes('× 3'));

    const bookMsg = getPendingAuthActionBannerText(
      {
        type: 'book_service',
        serviceSlug: 'spa-tam',
        serviceName: 'Spa & tắm',
        targetUrl: '/dat-lich?service=spa-tam',
        createdAt: Date.now(),
      },
      'vi',
      'register'
    );
    assert.ok(bookMsg.includes('Sau khi đăng ký'));
    assert.ok(bookMsg.includes('Spa & tắm'));
  });
});

describe('cartPendingActions helpers', () => {
  it('captures current page returnUrl for guest add-to-cart and merges item with exact spec & quantity on resume', () => {
    withMockBrowserWindow('/cua-hang/hat-nutripet-huu-co-da-loai-2kg', '', () => {
      const { actionInput, authUrl } = buildGuestAddToCartRedirect(
        sampleProduct,
        2,
        'Túi 5kg'
      );
      assert.equal(actionInput.returnUrl, '/cua-hang/hat-nutripet-huu-co-da-loai-2kg');
      assert.equal(actionInput.quantity, 2);
      assert.equal(actionInput.selectedSpec, 'Túi 5kg');
      assert.equal(
        authUrl,
        '/login?continue=%2Fcua-hang%2Fhat-nutripet-huu-co-da-loai-2kg'
      );

      const existingUserCart: CartItem[] = [
        {
          productId: 'prod-1',
          product: sampleProduct,
          quantity: 1,
          selectedSpec: 'Túi 2kg',
          unitPriceAtAdd: 320000,
        },
      ];
      const resumed = applyPendingAddToCartToUserCart(
        existingUserCart,
        [],
        [sampleProduct],
        actionInput,
        'vi'
      );
      assert.equal(resumed.ok, true);
      assert.equal(resumed.mergedCart.length, 2);
      const added5kg = resumed.mergedCart.find((i) => i.selectedSpec === 'Túi 5kg');
      assert.equal(added5kg?.quantity, 2);
      assert.equal(added5kg?.unitPriceAtAdd, 740000);
      assert.ok(resumed.nextSelectedKeys.includes('prod-1::Túi 5kg'));
    });
  });

  it('validates stock before guest buy-now redirect and builds exact buyNowItem on resume', () => {
    const oosRedirect = buildGuestBuyNowRedirect(
      outOfStockProduct,
      [sampleProduct, outOfStockProduct],
      1
    );
    assert.equal(oosRedirect.outOfStock, true);
    assert.equal(oosRedirect.actionInput, undefined);

    const okRedirect = buildGuestBuyNowRedirect(
      sampleProduct,
      [sampleProduct],
      3,
      'Túi 1kg'
    );
    assert.equal(okRedirect.outOfStock, false);
    assert.equal(okRedirect.authUrl, '/login?continue=%2Fthanh-toan%3Fmode%3Dbuy-now');
    assert.equal(okRedirect.actionInput?.quantity, 3);
    assert.equal(okRedirect.actionInput?.selectedSpec, 'Túi 1kg');

    const buyNowRes = resolvePendingBuyNowCartItem(
      [sampleProduct],
      okRedirect.actionInput!,
      'vi'
    );
    assert.equal(buyNowRes.ok, true);
    assert.equal(buyNowRes.item?.quantity, 3);
    assert.equal(buyNowRes.item?.selectedSpec, 'Túi 1kg');
    assert.equal(buyNowRes.item?.unitPriceAtAdd, 185000);
  });
});

