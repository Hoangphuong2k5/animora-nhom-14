import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pet, UserAccount } from '@/types/animora.type';
import {
  appendScopedPetProfile,
  getScopedPetsStorageKey,
  isDemoSeededOwner,
  loadScopedPetsForUser,
  saveScopedPetsForUser,
} from './petOwnerScope';
import {
  buildPetProfileFromBookingDraft,
  mapBookingPetTypeToSpecies,
  parsePetWeightKg,
} from '@/hooks/booking/bookingNewPetProvisioner';

function withMockLocalStorage(fn: (store: Map<string, string>) => void) {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
    dispatchEvent: () => true,
  };
  try {
    fn(store);
  } finally {
    (globalThis as { window?: unknown }).window = prevWindow;
  }
}

const demoUser: UserAccount = {
  id: 'user-demo-owner',
  fullName: 'Phan Thị Đinh Thùy',
  email: 'phanthidinhthuy6@gmail.com',
  phone: '0337203332',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-01-15',
  addresses: [],
};

const brandNewUser: UserAccount = {
  id: 'user-new-999',
  fullName: 'Trần Gia Huy',
  email: 'giahuy.new@example.com',
  phone: '0987654321',
  passwordHash: '123456',
  role: 'owner',
  createdAt: '2026-11-25',
  addresses: [],
};

const demoPet: Pet = {
  id: 'pet-demo-1',
  name: 'Mochi',
  species: 'Mèo',
  breed: 'Anh lông ngắn',
  age: '2 tuổi',
  weight: '4.2 kg',
  gender: 'Cái',
  photo: '/assets/images/about_fluffy_cat_1793177483392.jpg',
  allergies: 'Không có',
  owner: 'Phan Thị Đinh Thùy',
  nextCheckupDate: '2026-12-01',
};

describe('petOwnerScope isolation', () => {
  it('distinguishes demo owners from newly registered accounts', () => {
    assert.equal(isDemoSeededOwner(demoUser), true);
    assert.equal(isDemoSeededOwner(brandNewUser), false);
    assert.equal(isDemoSeededOwner(null), false);
  });

  it('starts brand new users with 0 pets while keeping demo seed for demo owner', () => {
    withMockLocalStorage(() => {
      const demoPets = loadScopedPetsForUser(demoUser, [demoPet]);
      assert.equal(demoPets.length, 1);
      assert.equal(demoPets[0].name, 'Mochi');

      const newUserPets = loadScopedPetsForUser(brandNewUser, [demoPet]);
      assert.equal(newUserPets.length, 0);
      assert.equal(
        getScopedPetsStorageKey(brandNewUser),
        'animora_pets_u_giahuy.new@example.com'
      );

      saveScopedPetsForUser(brandNewUser, [
        { ...demoPet, id: 'pet-new-1', name: 'Bún', species: 'Chó' },
      ]);
      const reloadedNew = loadScopedPetsForUser(brandNewUser, [demoPet]);
      assert.equal(reloadedNew.length, 1);
      assert.equal(reloadedNew[0].name, 'Bún');

      // Demo owner key untouched
      const reloadedDemo = loadScopedPetsForUser(demoUser, [demoPet]);
      assert.equal(reloadedDemo.length, 1);
      assert.equal(reloadedDemo[0].name, 'Mochi');
    });
  });

  it('appends new pet profile & weight log into scoped user storage without leaking demo profiles', () => {
    withMockLocalStorage((store) => {
      const { profile, initialWeightLog } = buildPetProfileFromBookingDraft(
        {
          selectedSavedPetId: 'new',
          petName: 'Mây',
          petType: 'Mèo',
          petBreed: '',
          petAge: '',
          petWeight: '3.6 kg',
          petAllergies: '',
          note: 'Hơi nhát người lạ',
          fullName: brandNewUser.fullName,
          phoneDigits: brandNewUser.phone || '',
        },
        brandNewUser,
        'vi',
        'pet-custom-1',
        new Date('2026-11-25T10:00:00Z')
      );

      appendScopedPetProfile(brandNewUser, profile, initialWeightLog, [], []);
      const rawProfiles = store.get('animora_pet_profiles_u_giahuy.new@example.com');
      assert.ok(rawProfiles);
      const parsedProfiles = JSON.parse(rawProfiles);
      assert.equal(parsedProfiles.length, 1);
      assert.equal(parsedProfiles[0].name, 'Mây');
      assert.equal(parsedProfiles[0].species, 'Mèo');
      assert.equal(parsedProfiles[0].weight, '3,6 kg');

      const rawWeights = store.get('animora_pet_weights_u_giahuy.new@example.com');
      assert.ok(rawWeights);
      const parsedWeights = JSON.parse(rawWeights);
      assert.equal(parsedWeights.length, 1);
      assert.equal(parsedWeights[0].kg, 3.6);
    });
  });
});

describe('bookingNewPetProvisioner (frontend-only)', () => {
  it('maps booking pet types and parses decimal weights safely', () => {
    assert.equal(mapBookingPetTypeToSpecies('Chó'), 'Chó');
    assert.equal(mapBookingPetTypeToSpecies('Mèo'), 'Mèo');
    assert.equal(mapBookingPetTypeToSpecies('Thỏ & chuột'), 'Thỏ');
    assert.equal(parsePetWeightKg('4.5 kg'), 4.5);
    assert.equal(parsePetWeightKg('3,2'), 3.2);
    assert.equal(parsePetWeightKg(''), null);
  });

  it('builds a valid PetProfileEntity and initial WeightLog from quick Step 2 inputs', () => {
    const { profile, initialWeightLog } = buildPetProfileFromBookingDraft(
      {
        selectedSavedPetId: 'new',
        petName: 'Cà Phê',
        petType: 'Chó',
        petBreed: 'Corgi',
        petAge: '',
        petWeight: '8.5 kg',
        petAllergies: '',
        note: 'Thích ăn thưởng',
        fullName: brandNewUser.fullName,
        phoneDigits: '0987654321',
      },
      brandNewUser,
      'vi',
      'pet-local-77',
      new Date('2026-11-25T10:00:00Z')
    );

    assert.equal(profile.id, 'pet-local-77');
    assert.equal(profile.name, 'Cà Phê');
    assert.equal(profile.species, 'Chó');
    assert.equal(profile.breed, 'Corgi');
    assert.equal(profile.weight, '8,5 kg');
    assert.equal(profile.owner, brandNewUser.fullName);
    assert.equal(initialWeightLog.pet, 'pet-local-77');
    assert.equal(initialWeightLog.kg, 8.5);
  });
});

