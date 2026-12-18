'use client';

import React, { useState } from 'react';
import { Loader2, MapPin, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Language, ShippingAddress } from '@/types';

interface AccountAddressesTabProps {
  lang: Language;
  addresses: ShippingAddress[];
  showAddAddress: boolean;
  setShowAddAddress: (val: boolean) => void;
  addrLabel: string;
  setAddrLabel: (val: string) => void;
  addrRecipient: string;
  setAddrRecipient: (val: string) => void;
  addrPhone: string;
  setAddrPhone: (val: string) => void;
  addrLine: string;
  setAddrLine: (val: string) => void;
  addrWard?: string;
  setAddrWard?: (val: string) => void;
  addrDistrict?: string;
  setAddrDistrict?: (val: string) => void;
  addrCity?: string;
  setAddrCity?: (val: string) => void;
  isLoadingAddresses?: boolean;
  isMutatingAddress?: boolean;
  addressesError?: string | null;
  onRetryAddresses?: () => void;
  onAddAddress: (e: React.FormEvent) => void;
  onSetDefaultAddress: (addrId: string) => void;
  onDeleteAddress: (addrId: string) => void;
  /** 'compact' cho modal/AuthPage, 'page' cho MyAccountPage full workspace. */
  variant?: 'compact' | 'page';
}

/** Shared Shipping Address Book tab for AccountManagementPanel and MyAccountPage. */
export const AccountAddressesTab = ({
  lang,
  addresses,
  showAddAddress,
  setShowAddAddress,
  addrLabel,
  setAddrLabel,
  addrRecipient,
  setAddrRecipient,
  addrPhone,
  setAddrPhone,
  addrLine,
  setAddrLine,
  addrWard = '',
  setAddrWard,
  addrDistrict = '',
  setAddrDistrict,
  addrCity = '',
  setAddrCity,
  isLoadingAddresses = false,
  isMutatingAddress = false,
  addressesError = null,
  onRetryAddresses,
  onAddAddress,
  onSetDefaultAddress,
  onDeleteAddress,
  variant = 'compact',
}: AccountAddressesTabProps) => {
  const isVi = lang === 'vi';
  const isPage = variant === 'page';
  const [confirmDeleteAddressId, setConfirmDeleteAddressId] = useState<string | null>(
    null
  );

  const errorBanner = addressesError && (
    <div
      className={
        isPage
          ? 'p-4 rounded-2xl border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-3'
          : 'p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-xs text-red-600 dark:text-red-400 flex items-center justify-between gap-2'
      }
    >
      <span>{addressesError}</span>
      {onRetryAddresses && (
        <button
          type="button"
          onClick={onRetryAddresses}
          className={
            isPage
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/15 font-bold hover:bg-red-500/25 cursor-pointer shrink-0'
              : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/15 font-bold hover:bg-red-500/25 cursor-pointer shrink-0'
          }
        >
          <RefreshCw className={isPage ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
          <span>{isVi ? 'Thử lại' : 'Retry'}</span>
        </button>
      )}
    </div>
  );

  const addAddressForm = showAddAddress && (
    <form
      onSubmit={onAddAddress}
      className={
        isPage
          ? 'p-5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] space-y-3.5'
          : 'p-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] space-y-2'
      }
    >
      {isPage && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-[var(--primary)]">
            {isVi ? 'Thêm địa chỉ giao hàng mới' : 'New Delivery Address'}
          </span>
          <div className="flex items-center gap-1.5">
            {(isVi ? ['Nhà riêng', 'Văn phòng'] : ['Home', 'Office']).map(
              (preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAddrLabel(preset)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] cursor-pointer"
                >
                  {preset}
                </button>
              )
            )}
          </div>
        </div>
      )}

      {isPage ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            aria-label={isVi ? 'Nhãn địa chỉ' : 'Address label'}
            placeholder={
              isVi ? 'Nhãn (VD: Nhà riêng)' : 'Label (e.g. Home)'
            }
            value={addrLabel}
            onChange={(e) => setAddrLabel(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold outline-none focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/20"
          />
          <input
            type="text"
            aria-label={isVi ? 'Họ tên người nhận' : 'Recipient name'}
            placeholder={isVi ? 'Họ tên người nhận *' : 'Recipient name *'}
            value={addrRecipient}
            onChange={(e) => setAddrRecipient(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold outline-none focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/20"
          />
          <input
            type="tel"
            aria-label={isVi ? 'Số điện thoại nhận hàng' : 'Recipient phone number'}
            placeholder={
              isVi
                ? 'Số điện thoại (VD: 0901 234 567) *'
                : 'Phone (e.g. 0901 234 567) *'
            }
            value={addrPhone}
            onChange={(e) => setAddrPhone(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold outline-none focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/20"
          />
        </div>
      ) : (
        <>
          <input
            type="text"
            placeholder={
              isVi ? 'Nhãn (Nhà riêng / Văn phòng)' : 'Label (Home / Office)'
            }
            value={addrLabel}
            onChange={(e) => setAddrLabel(e.target.value)}
            className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder={isVi ? 'Người nhận *' : 'Recipient *'}
              value={addrRecipient}
              onChange={(e) => setAddrRecipient(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
            />
            <input
              type="tel"
              required
              placeholder={isVi ? 'Số điện thoại *' : 'Phone *'}
              value={addrPhone}
              onChange={(e) => setAddrPhone(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs"
            />
          </div>
        </>
      )}

      <input
        type="text"
        required
        aria-label={isVi ? 'Số nhà, tên đường' : 'Street address'}
        placeholder={isVi ? 'Số nhà, tên đường *' : 'Street address *'}
        value={addrLine}
        onChange={(e) => setAddrLine(e.target.value)}
        className={
          isPage
            ? 'w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold outline-none focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/20'
            : 'w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs'
        }
      />

      {setAddrCity && (
        <div
          className={
            isPage
              ? 'grid grid-cols-1 sm:grid-cols-3 gap-3'
              : 'grid grid-cols-1 sm:grid-cols-3 gap-2'
          }
        >
          <input
            type="text"
            aria-label={isVi ? 'Phường / Xã' : 'Ward'}
            placeholder={isVi ? 'Phường / Xã' : 'Ward'}
            value={addrWard}
            onChange={(e) => setAddrWard?.(e.target.value)}
            className={
              isPage
                ? 'w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold outline-none focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/20'
                : 'w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs'
            }
          />
          <input
            type="text"
            aria-label={isVi ? 'Quận / Huyện' : 'District'}
            placeholder={isVi ? 'Quận / Huyện' : 'District'}
            value={addrDistrict}
            onChange={(e) => setAddrDistrict?.(e.target.value)}
            className={
              isPage
                ? 'w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold outline-none focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/20'
                : 'w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs'
            }
          />
          <input
            type="text"
            required
            aria-label={isVi ? 'Tỉnh / Thành phố' : 'City / Province'}
            placeholder={isVi ? 'Tỉnh / Thành phố *' : 'City / Province *'}
            value={addrCity}
            onChange={(e) => setAddrCity(e.target.value)}
            className={
              isPage
                ? 'w-full px-3.5 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold outline-none focus-visible:border-[var(--primary)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]/20'
                : 'w-full px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs'
            }
          />
        </div>
      )}

      <div className={isPage ? 'flex justify-end gap-2 pt-1' : 'flex gap-2'}>
        {isPage ? (
          <>
            <button
              type="button"
              onClick={() => setShowAddAddress(false)}
              className="px-4 py-2 rounded-full text-xs font-bold border border-[var(--border)] cursor-pointer"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isMutatingAddress}
              className="btn-primary px-5 py-2 !rounded-full text-xs font-extrabold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {isMutatingAddress && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>{isVi ? 'Lưu địa chỉ' : 'Save Address'}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="submit"
              disabled={isMutatingAddress}
              className="btn-primary flex-1 py-2 !rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
            >
              {isMutatingAddress && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>{isVi ? 'Lưu địa chỉ' : 'Save Address'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddAddress(false)}
              className="px-3 py-2 rounded-lg text-xs border border-[var(--border)] cursor-pointer"
            >
              {isVi ? 'Hủy' : 'Cancel'}
            </button>
          </>
        )}
      </div>
    </form>
  );

  if (isPage) {
    return (
      <div className="space-y-6">
        <div
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2
              className="font-heading text-xl sm:text-2xl font-extrabold"
              style={{ color: 'var(--primary)' }}
            >
              {isVi ? 'Sổ địa chỉ nhận hàng' : 'Shipping Address Book'}
            </h2>
            <p
              className="text-xs sm:text-sm mt-1"
              style={{ color: 'var(--text-muted)' }}
            >
              {isVi
                ? 'Quản lý các địa chỉ nhận thức ăn, phụ kiện và thuốc thú y từ cửa hàng Animora.'
                : 'Manage delivery addresses for pet food, supplies, and prescriptions.'}
            </p>
          </div>

          {!showAddAddress && (
            <button
              type="button"
              onClick={() => setShowAddAddress(true)}
              className="btn-primary px-5 py-2.5 !rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isVi ? 'Thêm địa chỉ mới' : 'Add New Address'}</span>
            </button>
          )}
        </div>

        {addAddressForm}
        {errorBanner}

        {isLoadingAddresses ? (
          <div className="p-8 rounded-2xl border border-[var(--border)] flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
            <span>
              {isVi ? 'Đang tải danh sách địa chỉ...' : 'Loading addresses...'}
            </span>
          </div>
        ) : addresses.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-[var(--border)] text-center space-y-2">
            <MapPin className="w-8 h-8 mx-auto text-[var(--primary)] opacity-70" />
            <div className="text-sm font-bold text-[var(--text)]">
              {isVi
                ? 'Chưa có địa chỉ nhận hàng nào được lưu'
                : 'No shipping addresses saved yet'}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {isVi
                ? 'Thêm sẵn địa chỉ để tự động điền thông tin giao hàng khi mua sắm tại Cửa hàng Animora.'
                : 'Add a delivery address for faster checkout in the Animora Shop.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className="p-4 sm:p-5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-[var(--text)]">
                      {addr.label}
                    </span>
                    {addr.isDefault && (
                      <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)]">
                        {isVi ? 'Mặc định' : 'Default'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[var(--text)]">
                    {addr.recipientName} · {addr.phone}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {addr.addressLine}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {confirmDeleteAddressId === addr.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAddressId(null)}
                        className="px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        {isVi ? 'Hủy' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        data-testid={['confirm-remove-address', addr.id].join('-')}
                        disabled={isMutatingAddress}
                        onClick={() => {
                          setConfirmDeleteAddressId(null);
                          onDeleteAddress(addr.id);
                        }}
                        className="px-3 py-1.5 rounded-full text-xs font-extrabold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                      >
                        {isVi ? 'Xác nhận xóa' : 'Confirm delete'}
                      </button>
                    </div>
                  ) : (
                    <>
                      {!addr.isDefault && (
                        <button
                          type="button"
                          onClick={() => onSetDefaultAddress(addr.id)}
                          className="px-3.5 py-1.5 rounded-full text-xs font-bold border border-[var(--border)] bg-[var(--surface)] text-[var(--primary)] hover:border-[var(--primary)] cursor-pointer"
                        >
                          {isVi ? 'Đặt mặc định' : 'Set Default'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAddressId(addr.id)}
                        aria-label={
                          isVi
                            ? ['Xóa địa chỉ', addr.label].join(' ')
                            : ['Remove address', addr.label].join(' ')
                        }
                        className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 rounded-xl cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {errorBanner}

      {isLoadingAddresses ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
          <span>{isVi ? 'Đang tải sổ địa chỉ...' : 'Loading addresses...'}</span>
        </div>
      ) : addresses.length === 0 ? (
        <div className="p-4 rounded-xl border border-dashed border-[var(--border)] text-center text-xs text-[var(--text-muted)]">
          {isVi
            ? 'Chưa có địa chỉ giao hàng nào được lưu.'
            : 'No delivery addresses saved yet.'}
        </div>
      ) : (
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="p-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-[var(--text)]">
                    {addr.label}
                  </span>
                  {addr.isDefault && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[var(--primary)]/10 text-[var(--primary)]">
                      {isVi ? 'Mặc định' : 'Default'}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[var(--text)] font-medium">
                  {addr.recipientName} • {addr.phone}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5">
                  {addr.addressLine}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!addr.isDefault && (
                  <button
                    type="button"
                    disabled={isMutatingAddress}
                    onClick={() => onSetDefaultAddress(addr.id)}
                    className="p-1.5 text-xs text-[var(--primary)] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {isVi ? 'Đặt mặc định' : 'Set default'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={isMutatingAddress}
                  onClick={() => onDeleteAddress(addr.id)}
                  aria-label="Delete address"
                  className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {!showAddAddress ? (
        <button
          type="button"
          onClick={() => setShowAddAddress(true)}
          className="w-full py-2.5 rounded-xl border border-dashed border-[var(--border)] hover:border-[var(--coral)] text-xs font-bold text-[var(--primary)] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{isVi ? 'Thêm địa chỉ mới' : 'Add New Address'}</span>
        </button>
      ) : (
        addAddressForm
      )}
    </div>
  );
};
