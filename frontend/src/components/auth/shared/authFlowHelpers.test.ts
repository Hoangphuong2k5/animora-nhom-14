import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mapBackendUserToAccount } from './authFlowHelpers';

describe('authFlowHelpers', () => {
  it('maps Backend nested { user, tokens } payload and all 7 SQL role codes cleanly', () => {
    const wrappedAdmin = mapBackendUserToAccount({
      user: {
        user_id: 101,
        full_name: 'Animora Admin',
        email: 'admin@animora.vn',
        phone_number: '0900000001',
        role_code: 'AD',
      },
      accessToken: 'jwt',
    });
    assert.equal(wrappedAdmin.id, '101');
    assert.equal(wrappedAdmin.fullName, 'Animora Admin');
    assert.equal(wrappedAdmin.phone, '0900000001');
    assert.equal(wrappedAdmin.role, 'admin');

    assert.equal(mapBackendUserToAccount({ role_code: 'KH' }).role, 'owner');
    assert.equal(mapBackendUserToAccount({ role_code: 'BS' }).role, 'vet');
    assert.equal(mapBackendUserToAccount({ role_code: 'NVCS' }).role, 'care_staff');
    assert.equal(mapBackendUserToAccount({ role_code: 'LT' }).role, 'receptionist');
    assert.equal(mapBackendUserToAccount({ role_code: 'QL' }).role, 'manager');
    assert.equal(mapBackendUserToAccount({ role_code: 'SUP' }).role, 'supplier');
  });
});
