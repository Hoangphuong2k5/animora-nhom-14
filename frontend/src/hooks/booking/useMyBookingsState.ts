import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import { Booking, Language, Pet, UserAccount } from '@/types';
import {
  TIME_SLOT_CONFIG,
  generateBookingIcsContent,
  getSafeNow,
  getTodayLocalIso,
  addDaysToIso,
  validateBookingDate,
  getTimeSlotsForDate,
  calculateServiceEndTime,
  getServiceDurationMinutes,
} from '@/data/serviceBookingData';
import {
  BookingTabCategory,
  BookingSortOrder,
  MyBookingsAction,
  CANCEL_REASON_OPTIONS,
  getCancellationOutcome,
  getBookingModificationPolicy,
  getBookingTabCategory,
  doesBookingBelongToUser,
  filterAndSortBookings,
  lookupSingleBooking,
  checkLookupRateLimit,
  buildRebookUrl,
  splitBookingsForReviews,
} from '@/utils/bookingHistoryUtils';
import { triggerTextDownload } from '@/utils/downloadFile';
import {
  cancelBookingApi,
  lookupPublicBookingApi,
  mapBackendBookingToFrontend,
  rescheduleBookingApi,
} from '@/services/animora/bookingApi';
import { createPayosPaymentLinkApi } from '@/services/animora/paymentApi';
import { isBusinessConflictOrValidationError } from '@/services/animora/apiClient';
import { normalizePa1BookingPricing } from '@/policies/bookingPolicy';
import { useBookingLifecycleSync } from './useBookingLifecycleSync';
import { useBookingReviewDialog } from './useBookingReviewDialog';

const LOOKUP_RATE_LIMIT_KEY = 'animora_booking_lookup_attempts_v1';

interface UseMyBookingsStateParams {
  lang: Language;
  bookings: Booking[];
  pets: Pet[];
  currentUser: UserAccount | null;
  detailCode: string | null;
  queryCode: string | null;
  action?: MyBookingsAction;
  initialTab?: BookingTabCategory;
  onUpdateBooking: (updated: Booking) => void;
  onNavigateUrl: (path: string) => void;
  onShowToast: (text: string) => void;
}

/**
 * Manages MyBookingsPage state: tabs/filters, visitor lookup with rate limit,
 * detail drawer/page routing, cancel & reschedule dialogs, ICS download,
 * and CareRecord integration.
 */
export function useMyBookingsState({
  lang,
  bookings,
  pets,
  currentUser,
  detailCode,
  queryCode,
  action = 'list',
  initialTab,
  onUpdateBooking,
  onNavigateUrl,
  onShowToast,
}: UseMyBookingsStateParams) {
  const isVi = lang === 'vi';
  const normalizedBookings = useMemo(
    () => bookings.map((b) => normalizePa1BookingPricing(b)),
    [bookings]
  );
  useBookingLifecycleSync(normalizedBookings);
  const [referenceNow, setReferenceNow] = useState<Date>(() => getSafeNow());
  const todayIso = useMemo(() => getTodayLocalIso(referenceNow), [referenceNow]);
  const maxDateIso = useMemo(
    () => addDaysToIso(todayIso, TIME_SLOT_CONFIG.maxAdvanceDays),
    [todayIso]
  );

  const [loadState, setLoadState] = useState<'loading' | 'error' | 'ready'>('ready');
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<BookingTabCategory>(
    initialTab || 'upcoming'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPetFilter, setSelectedPetFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<BookingSortOrder>('nearest');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Visitor lookup
  const [lookupCode, setLookupCode] = useState<string>(
    () => queryCode || detailCode || ''
  );
  const [lookupPhoneDigits, setLookupPhoneDigits] = useState<string>('');
  const [isLookupPhoneFocused, setIsLookupPhoneFocused] = useState(false);
  const [lookupPhoneTouched, setLookupPhoneTouched] = useState(false);
  const [lookupCodeTouched, setLookupCodeTouched] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState<boolean>(false);
  const [verifiedVisitorBookingCode, setVerifiedVisitorBookingCode] = useState<
    string | null
  >(null);
  const [verifiedVisitorBookingRecord, setVerifiedVisitorBookingRecord] =
    useState<Booking | null>(null);
  const lookupHoneypotRef = useRef<HTMLInputElement | null>(null);

  // Detail Drawer/Page
  const [openDetailCode, setOpenDetailCode] = useState<string | null>(detailCode);
  const detailTriggerRef = useRef<HTMLElement | null>(null);

  // Cancel page state
  const [selectedCancelReason, setSelectedCancelReason] = useState<string>('');
  const [cancelNote, setCancelNote] = useState<string>('');
  const [cancelFeeAgreed, setCancelFeeAgreed] = useState<boolean>(false);

  // Reschedule page state
  const [rescheduleDate, setRescheduleDate] = useState<string>(todayIso);
  const [rescheduleSlot, setRescheduleSlot] = useState<string>('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  // Review Dialog (reuses single shared controller hook)
  const {
    reviewingBooking,
    openReviewDialog,
    closeReviewDialog,
    handleSubmitReview,
  } = useBookingReviewDialog({
    lang,
    onUpdateBooking,
    onShowToast,
  });

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const realNow = new Date();
      setReferenceNow(realNow);

      const p = new URLSearchParams(window.location.search).get('state');
      if (p === 'loading' || p === 'error') {
        setLoadState(p);
      }

      setIsMobileViewport(window.innerWidth < 768);
    });

    const handleResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Sync prop changes without calling setState synchronously in an effect
  const [prevQueryCode, setPrevQueryCode] = useState(queryCode);
  const [prevDetailCode, setPrevDetailCode] = useState(detailCode);
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  if (
    prevQueryCode !== queryCode ||
    prevDetailCode !== detailCode ||
    prevInitialTab !== initialTab
  ) {
    setPrevQueryCode(queryCode);
    setPrevDetailCode(detailCode);
    setPrevInitialTab(initialTab);
    if (queryCode || detailCode) {
      setLookupCode(queryCode || detailCode || '');
    }
    if (prevDetailCode !== detailCode) {
      setOpenDetailCode(detailCode);
    }
    if (prevInitialTab !== initialTab && initialTab) {
      setActiveTab(initialTab);
    }
  }

  const userBookings = useMemo(() => {
    if (!currentUser) return [];
    return normalizedBookings.filter((b) => doesBookingBelongToUser(b, currentUser));
  }, [normalizedBookings, currentUser]);

  const verifiedVisitorBooking = useMemo(() => {
    if (currentUser || !verifiedVisitorBookingCode) return null;
    if (
      verifiedVisitorBookingRecord &&
      (verifiedVisitorBookingRecord.code || verifiedVisitorBookingRecord.id)
        .trim()
        .toUpperCase() === verifiedVisitorBookingCode.trim().toUpperCase()
    ) {
      return normalizePa1BookingPricing(verifiedVisitorBookingRecord);
    }
    return (
      normalizedBookings.find(
        (b) =>
          (b.code || '').trim().toUpperCase() ===
          verifiedVisitorBookingCode.trim().toUpperCase()
      ) || null
    );
  }, [
    normalizedBookings,
    currentUser,
    verifiedVisitorBookingCode,
    verifiedVisitorBookingRecord,
  ]);

  const isBookingVerifiedForViewer = (
    bk: Booking | null | undefined
  ): boolean => {
    if (!bk) return false;
    if (currentUser && doesBookingBelongToUser(bk, currentUser)) {
      return true;
    }
    if (
      !currentUser &&
      verifiedVisitorBookingCode &&
      (bk.code || '').trim().toUpperCase() ===
        verifiedVisitorBookingCode.trim().toUpperCase()
    ) {
      return true;
    }
    return false;
  };

  const activeDetailBooking = useMemo(() => {
    if (!openDetailCode) return null;
    if (
      !currentUser &&
      verifiedVisitorBooking &&
      (verifiedVisitorBooking.code || verifiedVisitorBooking.id)
        .trim()
        .toUpperCase() === openDetailCode.trim().toUpperCase()
    ) {
      return verifiedVisitorBooking;
    }
    const found = normalizedBookings.find(
      (b) =>
        (b.code || '').trim().toUpperCase() === openDetailCode.trim().toUpperCase()
    );
    if (!found) return null;
    if (currentUser && doesBookingBelongToUser(found, currentUser)) return found;
    if (
      !currentUser &&
      verifiedVisitorBookingCode &&
      (found.code || '').trim().toUpperCase() ===
        verifiedVisitorBookingCode.trim().toUpperCase()
    ) {
      return found;
    }
    return null;
  }, [
    openDetailCode,
    normalizedBookings,
    currentUser,
    verifiedVisitorBookingCode,
    verifiedVisitorBooking,
  ]);

  // Dedicated action pages (/lich-hen/[code]/doi-lich | /huy)
  const reschedulingBooking = action === 'reschedule' ? activeDetailBooking : null;
  const cancellingBooking = action === 'cancel' ? activeDetailBooking : null;

  // Reset page-local form state whenever the action/booking changes
  // (adjust-state-during-render pattern, no effect needed)
  const actionInitKey = `${action}:${activeDetailBooking?.id ?? ''}`;
  const [prevActionInitKey, setPrevActionInitKey] = useState(actionInitKey);
  if (prevActionInitKey !== actionInitKey) {
    setPrevActionInitKey(actionInitKey);
    if (action === 'reschedule' && activeDetailBooking) {
      setRescheduleDate(
        activeDetailBooking.date && activeDetailBooking.date >= todayIso
          ? activeDetailBooking.date
          : addDaysToIso(todayIso, 1)
      );
      setRescheduleSlot('');
      setRescheduleError(null);
    }
    if (action === 'cancel') {
      setSelectedCancelReason('');
      setCancelNote('');
      setCancelFeeAgreed(false);
    }
  }

  const userBookingPetNames = useMemo(() => {
    const set = new Set<string>();
    userBookings.forEach((b) => {
      if (b.petName && b.petName.trim()) {
        set.add(b.petName.trim());
      }
    });
    return Array.from(set);
  }, [userBookings]);

  const petFilterItems = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {
      all: isVi ? 'Tất cả các bé' : 'All pets',
    };
    userBookingPetNames.forEach((petName) => {
      map[petName] = isVi ? `Bé ${petName}` : petName;
    });
    return map;
  }, [isVi, userBookingPetNames]);

  const sortOrderItems = useMemo<Record<BookingSortOrder, string>>(
    () => ({
      nearest: isVi ? 'Gần nhất' : 'Nearest',
      farthest: isVi ? 'Xa nhất' : 'Farthest',
    }),
    [isVi]
  );

  const upcomingCount = useMemo(() => {
    return userBookings.filter(
      (b) => getBookingTabCategory(b, referenceNow) === 'upcoming'
    ).length;
  }, [userBookings, referenceNow]);

  const pastCount = useMemo(() => {
    return userBookings.filter(
      (b) => getBookingTabCategory(b, referenceNow) === 'past'
    ).length;
  }, [userBookings, referenceNow]);

  const completedCount = useMemo(() => {
    return userBookings.filter((b) => b.status === 'Hoàn thành').length;
  }, [userBookings]);

  const cancelledCount = useMemo(() => {
    return userBookings.filter(
      (b) => getBookingTabCategory(b, referenceNow) === 'cancelled'
    ).length;
  }, [userBookings, referenceNow]);

  const searchFilteredUserBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return userBookings;
    return userBookings.filter((b) => {
      const hay = [b.code, b.service, b.petName, b.doctorName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [userBookings, searchQuery]);

  const { pending: pendingReviewBookings, reviewed: reviewedBookings } =
    useMemo(() => {
      const petFiltered =
        selectedPetFilter === 'all' || !selectedPetFilter
          ? searchFilteredUserBookings
          : searchFilteredUserBookings.filter(
              (b) =>
                (b.petName || '').trim().toLowerCase() ===
                selectedPetFilter.toLowerCase()
            );
      return splitBookingsForReviews(petFiltered);
    }, [searchFilteredUserBookings, selectedPetFilter]);

  const totalPendingReviewBookings = useMemo(
    () => splitBookingsForReviews(userBookings).pending,
    [userBookings]
  );

  const totalPendingReviewCount = totalPendingReviewBookings.length;

  const displayedBookings = useMemo(() => {
    if (activeTab === 'reviews') return [];
    return filterAndSortBookings(searchFilteredUserBookings, {
      tab: activeTab,
      petFilter: selectedPetFilter,
      sortOrder,
      now: referenceNow,
    });
  }, [
    searchFilteredUserBookings,
    activeTab,
    selectedPetFilter,
    sortOrder,
    referenceNow,
  ]);

  const handleOpenDetail = (bk: Booking, triggerEl?: HTMLElement | null) => {
    if (triggerEl) detailTriggerRef.current = triggerEl;
    const code = bk.code || bk.id;
    setOpenDetailCode(code);
    onNavigateUrl(`/lich-hen/${encodeURIComponent(code)}`);
  };

  const handleCloseDetail = () => {
    setOpenDetailCode(null);
    onNavigateUrl('/lich-hen');
    requestAnimationFrame(() => {
      detailTriggerRef.current?.focus();
    });
  };

  const handleCopyCode = async (code: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      }
    } catch {
      // ignore clipboard fallback
    }
    setCopiedCode(code);
    onShowToast(isVi ? `Đã sao chép mã ${code}` : `Copied code ${code}`);
    window.setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2200);
  };

  const handleDownloadIcs = (bk: Booking, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const icsContent = generateBookingIcsContent(bk, lang);
    triggerTextDownload(
      `lich-hen-animora-${(bk.code || bk.id).toLowerCase()}.ics`,
      icsContent,
      'text/calendar;charset=utf-8'
    );
  };

  const handleRebook = (bk: Booking, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    onNavigateUrl(buildRebookUrl(bk));
  };

  const bookingPath = (bk: Booking, suffix = '') =>
    `/lich-hen/${encodeURIComponent(bk.code || bk.id)}${suffix}`;

  // Cancel & reschedule now live on dedicated pages: these just navigate.
  const openCancelDialog = (bk: Booking, triggerEl?: HTMLElement | null) => {
    if (!currentUser) {
      onShowToast(
        isVi
          ? 'Vui lòng đăng nhập tài khoản để thực hiện hủy lịch hẹn.'
          : 'Please sign in to cancel this appointment.'
      );
      onNavigateUrl(
        `/login?continue=${encodeURIComponent(bookingPath(bk, '/huy'))}`
      );
      return;
    }
    if (triggerEl) detailTriggerRef.current = triggerEl;
    setOpenDetailCode(bk.code || bk.id);
    onNavigateUrl(bookingPath(bk, '/huy'));
  };

  const closeCancelDialog = () => {
    if (activeDetailBooking) {
      onNavigateUrl(bookingPath(activeDetailBooking));
    } else {
      onNavigateUrl('/lich-hen');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancellingBooking) return;
    const policy = getBookingModificationPolicy(cancellingBooking, new Date());
    if (!policy.canCancel) return;
    const outcome = getCancellationOutcome(cancellingBooking, new Date());
    const fee = outcome.feeAmount;

    const reasonOption = CANCEL_REASON_OPTIONS.find(
      (o) => o.labelVi === selectedCancelReason || o.labelEn === selectedCancelReason
    );
    const baseReason = selectedCancelReason
      ? reasonOption?.id === 'other' && cancelNote.trim()
        ? `${selectedCancelReason}: ${cancelNote.trim()}`
        : selectedCancelReason
      : isVi
      ? 'Không nêu lý do'
      : 'No reason given';

    const numericBookingId = Number(cancellingBooking.id);
    if (!Number.isInteger(numericBookingId) || numericBookingId <= 0) {
      onShowToast(
        isVi ? 'Mã lịch hẹn không hợp lệ trên hệ thống.' : 'Invalid appointment ID.'
      );
      return;
    }

    let updated: Booking;
    try {
      const apiRes = await cancelBookingApi(numericBookingId, baseReason);
      updated = apiRes?.booking
        ? mapBackendBookingToFrontend(apiRes.booking)
        : {
            ...cancellingBooking,
            status: 'Đã hủy',
            cancelledAt: new Date().toISOString(),
            cancelReason: baseReason,
            cancellationFee: Number(apiRes?.cancel_fee ?? fee),
            refundAmount: outcome.refundAmount,
          };
    } catch (err) {
      onShowToast(
        isBusinessConflictOrValidationError(err) || err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể hủy lịch hẹn lúc này'
            : 'Could not cancel appointment'
      );
      return;
    }

    onUpdateBooking(updated);

    let msg: string;
    if (outcome.kind === 'refund_full') {
      msg = isVi
        ? `Đã hủy lịch hẹn. Hoàn lại toàn bộ 100% (${outcome.refundAmount.toLocaleString('vi-VN')}đ).`
        : `Appointment cancelled. Full 100% refund of ${outcome.refundAmount.toLocaleString('vi-VN')}đ.`;
    } else if (outcome.kind === 'refund_partial') {
      msg = isVi
        ? `Đã hủy lịch hẹn (< 3h). Giữ ${outcome.feePercent}% (${fee.toLocaleString('vi-VN')}đ), hoàn lại ${outcome.refundAmount.toLocaleString('vi-VN')}đ.`
        : `Appointment cancelled (< 3h). ${outcome.feePercent}% fee (${fee.toLocaleString('vi-VN')}đ), refund ${outcome.refundAmount.toLocaleString('vi-VN')}đ.`;
    } else if (outcome.kind === 'postpaid_violation') {
      msg = isVi
        ? 'Đã hủy lịch hẹn trả sau (< 3h): Phí 0đ · Đã ghi nhận +1 vi phạm vào bộ đếm 90 ngày.'
        : 'Postpaid appointment cancelled (< 3h): 0đ fee · +1 violation recorded.';
    } else {
      msg = isVi ? 'Đã hủy lịch hẹn miễn phí (0đ).' : 'Appointment cancelled (free).';
    }
    onShowToast(msg);
    setLiveAnnouncement(
      isVi
        ? `Đã hủy lịch hẹn ${updated.code || updated.id} thành công.`
        : `Appointment ${updated.code || updated.id} has been cancelled.`
    );
    setActiveTab('cancelled');
    setOpenDetailCode(null);
    onNavigateUrl('/lich-hen');
  };

  const openRescheduleDialog = (bk: Booking, triggerEl?: HTMLElement | null) => {
    if (!currentUser) {
      onShowToast(
        isVi
          ? 'Vui lòng đăng nhập tài khoản để thực hiện đổi giờ lịch hẹn.'
          : 'Please sign in to reschedule this appointment.'
      );
      onNavigateUrl(
        `/login?continue=${encodeURIComponent(bookingPath(bk, '/doi-lich'))}`
      );
      return;
    }
    if (triggerEl) detailTriggerRef.current = triggerEl;
    setOpenDetailCode(bk.code || bk.id);
    onNavigateUrl(bookingPath(bk, '/doi-lich'));
  };

  const closeRescheduleDialog = () => {
    setRescheduleError(null);
    if (activeDetailBooking) {
      onNavigateUrl(bookingPath(activeDetailBooking));
    } else {
      onNavigateUrl('/lich-hen');
    }
  };

  const rescheduleSlots = useMemo(() => {
    if (!reschedulingBooking) return [];
    const durationMinutes =
      reschedulingBooking.durationMinutes ||
      getServiceDurationMinutes(reschedulingBooking.serviceSlug || reschedulingBooking.service);
    return getTimeSlotsForDate(rescheduleDate, normalizedBookings, referenceNow, undefined, {
      petName: reschedulingBooking.petName,
      doctorId: reschedulingBooking.doctorId,
      userId: reschedulingBooking.userId,
      durationMinutes,
      excludeBookingId: reschedulingBooking.id,
      excludeBookingCode: reschedulingBooking.code,
    });
  }, [rescheduleDate, normalizedBookings, reschedulingBooking, referenceNow]);

  const handleSaveReschedule = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!reschedulingBooking) return;
    setRescheduleError(null);

    if (!getBookingModificationPolicy(reschedulingBooking, new Date()).canReschedule) {
      setRescheduleError(
        isVi
          ? 'Lịch hẹn này hiện không thể đổi giờ trực tuyến.'
          : 'This appointment can no longer be rescheduled online.'
      );
      return;
    }

    if (!rescheduleSlot) {
      setRescheduleError(
        isVi ? 'Vui lòng chọn khung giờ mới.' : 'Please choose a new time slot.'
      );
      return;
    }

    const currentStartSlot =
      reschedulingBooking.startTime ||
      (reschedulingBooking.timeSlot || '').split(' - ')[0].trim();

    if (
      rescheduleDate === reschedulingBooking.date &&
      rescheduleSlot === currentStartSlot
    ) {
      setRescheduleError(
        isVi
          ? 'Lịch mới trùng với lịch hiện tại, vui lòng chọn thời gian khác.'
          : 'The new time is the same as the current one, please choose another.'
      );
      return;
    }

    const now = new Date();
    const dateValidation = validateBookingDate(
      rescheduleDate,
      getTodayLocalIso(now)
    );
    if (!dateValidation.valid) {
      setRescheduleError(
        isVi
          ? 'Ngày hẹn đã chọn không hợp lệ hoặc phòng khám nghỉ bảo dưỡng.'
          : 'Selected date is invalid or the clinic is closed.'
      );
      return;
    }

    const durationMinutes =
      reschedulingBooking.durationMinutes ||
      getServiceDurationMinutes(reschedulingBooking.serviceSlug || reschedulingBooking.service);
    const latestSlots = getTimeSlotsForDate(rescheduleDate, normalizedBookings, now, undefined, {
      petName: reschedulingBooking.petName,
      doctorId: reschedulingBooking.doctorId,
      userId: reschedulingBooking.userId,
      durationMinutes,
      excludeBookingId: reschedulingBooking.id,
      excludeBookingCode: reschedulingBooking.code,
    });
    const targetSlot = latestSlots.find((s) => s.time === rescheduleSlot);

    if (!targetSlot || targetSlot.disabled) {
      setRescheduleError(
        isVi
          ? 'Khung giờ này vừa có người đặt, vui lòng chọn giờ khác'
          : 'This time slot was just booked, please choose another time'
      );
      return;
    }

    const numericBookingId = Number(reschedulingBooking.id);
    if (!Number.isInteger(numericBookingId) || numericBookingId <= 0) {
      setRescheduleError(
        isVi ? 'Mã lịch hẹn không hợp lệ.' : 'Invalid appointment ID.'
      );
      return;
    }

    let updated: Booking;
    try {
      const newScheduledIso = `${rescheduleDate}T${rescheduleSlot}:00+07:00`;
      const apiRes = await rescheduleBookingApi(
        numericBookingId,
        newScheduledIso,
        'Khách hàng đổi lịch'
      );
      updated = mapBackendBookingToFrontend(apiRes);
    } catch (err) {
      setRescheduleError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể đổi lịch hẹn lúc này.'
            : 'Could not reschedule appointment.'
      );
      return;
    }

    onUpdateBooking(updated);
    setActiveTab('upcoming');

    const toastText = isVi
      ? 'Đã đổi giờ lịch hẹn thành công!'
      : 'Appointment rescheduled successfully!';
    onShowToast(toastText);
    setLiveAnnouncement(toastText);
    onNavigateUrl(bookingPath(updated));
  };

  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLookingUp) return;
    setLookupCodeTouched(true);
    setLookupPhoneTouched(true);
    setLookupError(null);

    const trimmedCode = lookupCode.trim();
    const cleanedPhone = lookupPhoneDigits.replace(/\D/g, '');
    if (!trimmedCode || cleanedPhone.length < 9) {
      setLookupError(
        isVi
          ? 'Vui lòng nhập đầy đủ mã đặt lịch và số điện thoại hợp lệ.'
          : 'Please enter a valid booking code and phone number.'
      );
      return;
    }

    let storedTimestamps: number[] = [];
    try {
      const raw = localStorage.getItem(LOOKUP_RATE_LIMIT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) storedTimestamps = parsed;
      }
    } catch {
      // ignore
    }

    const rateCheck = checkLookupRateLimit(storedTimestamps, Date.now());
    try {
      localStorage.setItem(
        LOOKUP_RATE_LIMIT_KEY,
        JSON.stringify(rateCheck.updatedTimestamps)
      );
    } catch {
      // ignore
    }

    if (!rateCheck.allowed) {
      setLookupError(
        isVi
          ? 'Bạn đã thử quá 5 lần trong 1 phút. Vui lòng đợi ít phút rồi thử lại.'
          : 'Too many attempts (max 5 per minute). Please wait a moment and try again.'
      );
      return;
    }

    const hpVal = lookupHoneypotRef.current?.value || '';
    if (hpVal.trim()) {
      return;
    }

    // 1. Tra cứu trực tiếp trên Backend SQL Server (public endpoint POST /bookings/lookup)
    setIsLookingUp(true);
    try {
      const serverBooking = await lookupPublicBookingApi(trimmedCode, cleanedPhone);
      if (serverBooking) {
        setVerifiedVisitorBookingRecord(serverBooking);
        setVerifiedVisitorBookingCode(serverBooking.code || serverBooking.id);
        setLookupError(null);
        return;
      }
    } catch {
      // Fallback sang local cache nếu backend chưa kết nối
    } finally {
      setIsLookingUp(false);
    }

    // 2. Fallback cục bộ nếu có sẵn trong state
    const result = lookupSingleBooking(
      normalizedBookings,
      lookupCode,
      lookupPhoneDigits,
      lang,
      hpVal
    );

    if (!result.found) {
      setVerifiedVisitorBookingRecord(null);
      setVerifiedVisitorBookingCode(null);
      setLookupError(result.error);
      return;
    }

    setVerifiedVisitorBookingRecord(result.found);
    setVerifiedVisitorBookingCode(result.found.code || result.found.id);
    setLookupError(null);
  };

  const handlePayHoldBooking = async (bk: Booking) => {
    const hasTopupDue =
      bk.paymentTiming === 'prepaid' &&
      (bk.paidAmount ?? 0) > 0 &&
      (bk.serviceBalanceDue ?? 0) > 0 &&
      bk.status !== 'Đã hủy' &&
      bk.status !== 'Không đến';
    if (bk.status !== 'Giữ chỗ' && !hasTopupDue) return;
    const numericId = Number(bk.id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      onShowToast(isVi ? 'Mã lịch hẹn không hợp lệ.' : 'Invalid appointment ID.');
      return;
    }
    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
      const encodedCode = encodeURIComponent(bk.code || '');
      const payRes = await createPayosPaymentLinkApi({
        appointment_id: numericId,
        return_url: `${origin}/payment-result?provider=payos&type=booking&bookingId=${numericId}&bookingCode=${encodedCode}`,
        cancel_url: `${origin}/payment-result?provider=payos&type=booking&cancel=true&bookingId=${numericId}&bookingCode=${encodedCode}`,
      });
      const redirectUrl = payRes?.checkoutUrl || payRes?.checkout_url;
      if (redirectUrl) {
        window.location.assign(redirectUrl);
        return;
      }
      toast.error(
        isVi ? 'Không nhận được liên kết thanh toán PayOS.' : 'Missing PayOS checkout URL.'
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể khởi tạo thanh toán PayOS lúc này.'
            : 'Could not start PayOS payment right now.'
      );
    }
  };

  return {
    referenceNow,
    todayIso,
    maxDateIso,
    loadState,
    setLoadState,
    isMobileViewport,
    liveAnnouncement,
    activeTab,
    setActiveTab,
    searchQuery,
    setSearchQuery,
    selectedPetFilter,
    setSelectedPetFilter,
    sortOrder,
    setSortOrder,
    copiedCode,
    lookupCode,
    setLookupCode,
    lookupPhoneDigits,
    setLookupPhoneDigits,
    isLookupPhoneFocused,
    setIsLookupPhoneFocused,
    lookupPhoneTouched,
    setLookupPhoneTouched,
    lookupCodeTouched,
    setLookupCodeTouched,
    lookupError,
    isLookingUp,
    lookupHoneypotRef,
    verifiedVisitorBooking,
    openDetailCode,
    activeDetailBooking,
    userBookings,
    userBookingPetNames,
    petFilterItems,
    sortOrderItems,
    upcomingCount,
    pastCount,
    completedCount,
    cancelledCount,
    totalPendingReviewBookings,
    totalPendingReviewCount,
    pendingReviewBookings,
    reviewedBookings,
    displayedBookings,
    cancellingBooking,
    selectedCancelReason,
    setSelectedCancelReason,
    cancelNote,
    setCancelNote,
    cancelFeeAgreed,
    setCancelFeeAgreed,
    reschedulingBooking,
    rescheduleDate,
    setRescheduleDate,
    rescheduleSlot,
    setRescheduleSlot,
    rescheduleError,
    setRescheduleError,
    rescheduleSlots,
    reviewingBooking,
    isBookingVerifiedForViewer,
    handleOpenDetail,
    handleCloseDetail,
    handleCopyCode,
    handleDownloadIcs,
    handleRebook,
    openCancelDialog,
    closeCancelDialog,
    handleConfirmCancel,
    openRescheduleDialog,
    closeRescheduleDialog,
    handleSaveReschedule,
    openReviewDialog,
    closeReviewDialog,
    handleSubmitReview,
    handleLookupSubmit,
    handlePayHoldBooking,
  };
}

