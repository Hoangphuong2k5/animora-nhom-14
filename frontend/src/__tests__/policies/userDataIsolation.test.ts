import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { CartItem, Pet, Product, UserAccount } from '@/types/animora.type';
import {
  getAccountScopeId,
  isDemoSeededOwner,
  loadScopedCareRecordsForUser,
  loadScopedEmailRemindersForUser,
  loadScopedPetProfilesForUser,
  loadScopedPetsForUser,
  loadScopedVaccinationsForUser,
  saveScopedCareRecordsForUser,
  saveScopedPetsForUser,
} from '@/policies/petOwnerScope';
import {
  clearScopedBuyNowSession,
  loadScopedBuyNowSession,
  loadScopedCartState,
  saveScopedBuyNowSession,
  saveScopedCartState,
} from '@/policies/userCartScope';
import { applyPendingAddToCartToUserCart } from '@/hooks/animora/cartPendingActions';

function withMockBrowserStorage(fn: () => void) {
  const localMap = new Map<string, string>();
  const sessionMap = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => localMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        localMap.set(k, v);
      },
      removeItem: (k: string) => {
        localMap.delete(k);
      },
    },
    sessionStorage: {
      getItem: (k: string) => sessionMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        sessionMap.set(k, v);
      },
      removeItem: (k: string) => {
        sessionMap.delete(k);
      },
    },
    dispatchEvent: () => true,
  };
  try {
    fn();
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
}

const quickDemoUser: UserAccount = {
  id: 'user-demo',
  fullName: 'Animora User',
  email: 'user@animora.vn',
  phone: '0900000000',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-01-01',
  addresses: [],
};

const thuyDemoUser: UserAccount = {
  id: 'user-demo-owner',
  fullName: 'Phan Thị Đinh Thùy',
  email: 'phanthidinhthuy6@gmail.com',
  phone: '0337203332',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-01-15',
  addresses: [],
};

const minhAnhUser: UserAccount = {
  id: 'user-demo-minhanh',
  fullName: 'Nguyễn Minh Anh',
  email: 'minhanh@animora.vn',
  phone: '0901234567',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-01-15',
  addresses: [],
};

const newCustomerUser: UserAccount = {
  id: 'user-new-001',
  fullName: 'Lê Hoàng Nam',
  email: 'hoangnam@gmail.com',
  phone: '0911223344',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-11-25',
  addresses: [],
};

const samplePet: Pet = {
  id: 'pet-1',
  name: 'Mochi',
  species: 'Mèo',
  breed: 'Anh lông ngắn',
  age: '2 tuổi',
  weight: '4 kg',
  gender: 'Cái',
  photo: '/assets/images/about_fluffy_cat_1793177483392.jpg',
  allergies: 'Không có',
  owner: 'Animora',
  nextCheckupDate: '2026-12-01',
};

const prodA: Product = {
  id: 'prod-a',
  slug: 'hat-nutripet-a',
  name: 'Hạt NutriPet A',
  price: 250000,
  category: 'food',
  image: '/assets/products/nutripet-organic-2kg.png',
  rating: 4.8,
  description: 'Hạt cho mèo',
  stock: 10,
  spec: 'Túi 2kg',
};

const prodB: Product = {
  ...prodA,
  id: 'prod-b',
  slug: 'pate-b',
  name: 'Pate Cá Hồi B',
  price: 95000,
  spec: 'Hộp 400g',
};

describe('Per-account pet profile isolation', () => {
  it('isolates official demo user@animora.vn completely from phanthidinhthuy6@gmail.com and other accounts', () => {
    withMockBrowserStorage(() => {
      assert.equal(getAccountScopeId(quickDemoUser), 'user@animora.vn');
      assert.equal(getAccountScopeId(thuyDemoUser), 'phanthidinhthuy6@gmail.com');
      assert.equal(getAccountScopeId(minhAnhUser), 'minhanh@animora.vn');

      assert.equal(isDemoSeededOwner(quickDemoUser), true);
      assert.equal(isDemoSeededOwner(thuyDemoUser), true);
      assert.equal(isDemoSeededOwner(minhAnhUser), false);
      assert.equal(isDemoSeededOwner(newCustomerUser), false);

      // Both demo accounts start with their own independent seeded pet bucket
      assert.equal(loadScopedPetsForUser(quickDemoUser, [samplePet]).length, 1);
      assert.equal(loadScopedPetsForUser(thuyDemoUser, [samplePet]).length, 1);
      // Other accounts start completely empty (0 pets, 0 care records, 0 vaccinations, 0 reminders)
      assert.equal(loadScopedPetsForUser(minhAnhUser, [samplePet]).length, 0);
      assert.equal(loadScopedPetsForUser(newCustomerUser, [samplePet]).length, 0);
      assert.equal(loadScopedPetProfilesForUser(newCustomerUser, []).length, 0);
      assert.equal(
        loadScopedCareRecordsForUser(newCustomerUser, [
          {
            id: 'c1',
            pet: 'pet-1',
            type: 'vaccine',
            name: 'Rabies',
            date: '2026-01-01',
            status: 'done',
          },
        ]).length,
        0
      );
      assert.equal(
        loadScopedVaccinationsForUser(newCustomerUser, [
          { id: 'v1', petId: 'pet-1', vaccineName: '5in1', date: '2026-01-01', status: 'vaccinated' },
        ]).length,
        0
      );
      assert.deepEqual(
        loadScopedEmailRemindersForUser(newCustomerUser, { 'pet-1': true }),
        {}
      );

      // Adding a pet & care record to user@animora.vn does NOT leak to phanthidinhthuy6@gmail.com
      saveScopedPetsForUser(quickDemoUser, [
        samplePet,
        { ...samplePet, id: 'pet-muc', name: 'Mực', species: 'Chó' },
      ]);
      saveScopedCareRecordsForUser(quickDemoUser, [
        {
          id: 'care-quick-1',
          pet: 'pet-muc',
          type: 'checkup',
          name: 'Khám tổng quát Mực',
          date: '2026-11-20',
          status: 'done',
        },
      ]);

      assert.equal(loadScopedPetsForUser(quickDemoUser, [samplePet]).length, 2);
      assert.equal(loadScopedPetsForUser(thuyDemoUser, [samplePet]).length, 1);
      assert.equal(loadScopedCareRecordsForUser(thuyDemoUser, []).length, 0);
    });
  });
});

describe('Per-account shopping cart & buy-now isolation', () => {
  it('keeps cart items, selectedKeys, savedForLater, coupon, orderNote, and buyNow 100% isolated across logout/login', () => {
    withMockBrowserStorage(() => {
      const itemA: CartItem = {
        productId: prodA.id,
        product: prodA,
        quantity: 2,
        selectedSpec: 'Túi 2kg',
        unitPriceAtAdd: prodA.price,
      };
      const savedItemA: CartItem = {
        productId: prodB.id,
        product: prodB,
        quantity: 1,
        selectedSpec: 'Hộp 400g',
        unitPriceAtAdd: prodB.price,
      };

      // User A saves full cart state & Buy Now session
      saveScopedCartState(quickDemoUser, {
        items: [itemA],
        selectedKeys: ['prod-a::Túi 2kg'],
        savedForLater: [savedItemA],
        appliedCoupon: 'ANIMORA10',
        orderNote: 'Giao giờ hành chính cho A',
      });
      saveScopedBuyNowSession(quickDemoUser, {
        item: itemA,
        intent: 'buy-now',
        coupon: 'VIP20',
        note: 'Mua ngay A',
      });

      // Guest (after logout) sees empty cart & empty Buy Now
      clearScopedBuyNowSession();
      assert.equal(loadScopedCartState(null).items.length, 0);
      assert.equal(loadScopedBuyNowSession(null).item, null);

      // User B logs in -> completely empty cart, no leak from User A
      const cartB = loadScopedCartState(thuyDemoUser);
      assert.equal(cartB.items.length, 0);
      assert.equal(cartB.savedForLater.length, 0);
      assert.equal(cartB.appliedCoupon, '');
      assert.equal(cartB.orderNote, '');
      assert.equal(loadScopedBuyNowSession(thuyDemoUser).item, null);

      // Guest clicked "Add to cart" prodB, then logs in as User B -> ONLY prodB added to B's bucket
      const pendingRes = applyPendingAddToCartToUserCart(
        cartB.items,
        [],
        [prodA, prodB],
        { productId: prodB.id, quantity: 3, selectedSpec: 'Hộp 400g' },
        'vi'
      );
      assert.equal(pendingRes.ok, true);
      saveScopedCartState(thuyDemoUser, {
        ...cartB,
        items: pendingRes.mergedCart,
        selectedKeys: pendingRes.nextSelectedKeys,
      });

      // Verify User B only has prodB (qty 3), and User A still has full original cart intact
      const finalB = loadScopedCartState(thuyDemoUser);
      assert.equal(finalB.items.length, 1);
      assert.equal(finalB.items[0].productId, 'prod-b');
      assert.equal(finalB.items[0].quantity, 3);

      const finalA = loadScopedCartState(quickDemoUser);
      assert.equal(finalA.items.length, 1);
      assert.equal(finalA.items[0].productId, 'prod-a');
      assert.equal(finalA.savedForLater.length, 1);
      assert.equal(finalA.appliedCoupon, 'ANIMORA10');
      assert.equal(finalA.orderNote, 'Giao giờ hành chính cho A');
    });
  });

  it('prevents Buy Now session belonging to User A from opening under User B even without explicit logout clear', () => {
    withMockBrowserStorage(() => {
      const itemA: CartItem = {
        productId: prodA.id,
        product: prodA,
        quantity: 1,
        selectedSpec: 'Túi 2kg',
        unitPriceAtAdd: prodA.price,
      };
      saveScopedBuyNowSession(quickDemoUser, {
        item: itemA,
        intent: 'buy-now',
        coupon: 'A10',
        note: 'Note A',
      });

      assert.equal(loadScopedBuyNowSession(quickDemoUser).item?.productId, 'prod-a');
      assert.equal(loadScopedBuyNowSession(thuyDemoUser).item, null);
      assert.equal(loadScopedBuyNowSession(thuyDemoUser).intent, 'cart');
    });
  });
});
