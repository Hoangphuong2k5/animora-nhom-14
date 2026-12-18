'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, User, Phone, Sparkles, Dog, Stethoscope, Heart } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Booking, Language } from '@/types';
import { translations } from '@/data/translations';
import { useSyncedActiveServices } from '@/hooks/booking/useSyncedActiveServices';
import {
  cleanBookingPhoneDigits,
  mapPetSpeciesToBookingPetType,
  resolveServiceBySlugOrName,
} from '@/data/serviceBookingData';

const QUICK_BOOKING_PREFILL_KEY = 'animora_quick_booking_prefill_v1';

interface QuickBookingProps {
  lang: Language;
  onAddBooking?: (booking: Booking) => void;
  onOpenBookingPage?: (serviceSlugOrName?: string) => void;
  selectedServicePreFill?: string;
  bookingTrigger?: number;
}

const PawWatermark = ({ className = 'w-8 h-8' }: { className?: string }) => (
  <svg viewBox="0 0 36 36" fill="currentColor" className={className} aria-hidden="true">
    <ellipse cx="10.5" cy="10.5" rx="3" ry="4" transform="rotate(-18 10.5 10.5)" />
    <ellipse cx="18" cy="8.5" rx="3" ry="4.2" />
    <ellipse cx="25.5" cy="10.5" rx="3" ry="4" transform="rotate(18 25.5 10.5)" />
    <ellipse cx="30.5" cy="17" rx="2.6" ry="3.5" transform="rotate(34 30.5 17)" />
    <path d="M18 14.5c-4.6 0-8.6 3.5-9.4 7.7-.6 3.1 1.7 5.5 4.7 5.5 1.7 0 3.1-.7 4.7-.7s3 .7 4.7.7c3 0 5.3-2.4 4.7-5.5-.8-4.2-4.8-7.7-9.4-7.7z" />
  </svg>
);

export const QuickBooking = ({
  lang,
  onOpenBookingPage,
  selectedServicePreFill = '',
  bookingTrigger = 0,
}: QuickBookingProps) => {
  const router = useRouter();
  const t = translations[lang].quickBooking;
  const tBanner = translations[lang].about;
  const activeServices = useSyncedActiveServices();

  const nameInputRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [petType, setPetType] = useState<string>('Chó');
  const [service, setService] = useState<string>(selectedServicePreFill || '');
  const [prevPreFill, setPrevPreFill] = useState<string>(selectedServicePreFill);
  if (selectedServicePreFill !== prevPreFill) {
    setPrevPreFill(selectedServicePreFill);
    if (selectedServicePreFill) {
      setService(selectedServicePreFill);
    }
  }
  // Ngày mặc định (ngày mai) được tính sau khi mount để Static Shell không phụ thuộc thời gian thực
  const [date, setDate] = useState<string>('');

  const petTypeItems: Record<string, string> = {
    'Chó': t.dog,
    'Mèo': t.cat,
    'Chuột': lang === 'vi' ? 'Chuột' : 'Rodent',
    'Thỏ': t.rabbit,
  };

  const serviceOptions = useMemo(
    () =>
      activeServices.map((svc) => ({
        slug: svc.slug,
        label: svc.name[lang] || svc.name.vi,
      })),
    [activeServices, lang]
  );

  const selectedServiceValue = useMemo(() => {
    if (serviceOptions.length === 0) return '';
    if (!service) return serviceOptions[0].slug;
    const direct = serviceOptions.find((opt) => opt.slug === service);
    if (direct) return direct.slug;
    const byName = activeServices.find(
      (s) =>
        s.name.vi.trim().toLowerCase() === service.trim().toLowerCase() ||
        s.name.en.trim().toLowerCase() === service.trim().toLowerCase()
    );
    if (byName) return byName.slug;
    const resolved = resolveServiceBySlugOrName(service);
    if (serviceOptions.some((opt) => opt.slug === resolved.slug)) {
      return resolved.slug;
    }
    return serviceOptions[0].slug;
  }, [activeServices, service, serviceOptions]);

  const serviceItems = useMemo(() => {
    const map: Record<string, string> = {};
    for (const opt of serviceOptions) {
      map[opt.slug] = opt.label;
    }
    return map;
  }, [serviceOptions]);

  const formattedDateDisplay = useMemo(() => {
    if (!date) return lang === 'vi' ? 'dd/mm/yyyy' : 'mm/dd/yyyy';
    const [year, month, day] = date.split('-');
    if (!year || !month || !day) return date;
    return lang === 'vi' ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
  }, [date, lang]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setDate((prev) => prev || new Date(Date.now() + 86400000).toISOString().split('T')[0]);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (bookingTrigger > 0) {
      nameInputRef.current?.focus();
    }
  }, [bookingTrigger]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSlug =
      selectedServiceValue || resolveServiceBySlugOrName(service).slug;
    const mappedPetType = mapPetSpeciesToBookingPetType(petType);
    const cleanedPhone = cleanBookingPhoneDigits(phone);

    try {
      sessionStorage.setItem(
        QUICK_BOOKING_PREFILL_KEY,
        JSON.stringify({
          serviceSlug: resolvedSlug,
          petType: mappedPetType,
          date: date || '',
          fullName: fullName.trim(),
          phoneDigits: cleanedPhone,
        })
      );
    } catch {
      // ignore storage errors
    }

    if (onOpenBookingPage) {
      onOpenBookingPage(resolvedSlug);
      return;
    }

    const qs = new URLSearchParams();
    if (resolvedSlug) qs.set('service', resolvedSlug);
    if (date) qs.set('date', date);
    router.push(`/dat-lich${qs.toString() ? `?${qs.toString()}` : ''}`);
  };

  return (
    <section id="quick-booking" className="relative z-30 -mt-[64px] pb-14">
      {/* Seamless blend from Hero bottom wave (var(--bg)) into page body */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[63px] h-44 -z-10"
        style={{
          background: 'linear-gradient(180deg, var(--bg) 0%, transparent 100%)',
        }}
      />
      <div className="shared-container relative">
        <div className="relative">
          {/* Thin concentric circle ring extending slightly outside the bar behind the pets on the far right */}
          <div
            className="hidden lg:block absolute right-[24px] xl:right-[36px] -top-6 w-[310px] h-[310px] rounded-full border pointer-events-none z-10"
            style={{ borderColor: 'rgba(244, 182, 194, 0.28)' }}
            aria-hidden="true"
          />

        {/* Rounded Horizontal Burgundy Bar */}
        <div
          className="relative rounded-[28px] sm:rounded-[32px] shadow-2xl border transition-colors duration-300"
          style={{
            background:
              'linear-gradient(115deg, #6B1F2E 0%, #581826 52%, #46121E 100%)',
            borderColor: 'rgba(244, 182, 194, 0.22)',
          }}
        >
          {/* Clipped Decorative Watermarks Inside Bar */}
          <div
            className="absolute inset-0 rounded-[28px] sm:rounded-[32px] overflow-hidden pointer-events-none"
            aria-hidden="true"
          >
            {/* Soft inner radial glow behind pets on the right */}
            <div
              className="absolute right-[170px] top-1/2 translate-x-1/2 -translate-y-1/2 w-[360px] h-[360px] rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(244, 182, 194, 0.15) 0%, rgba(244, 182, 194, 0) 70%)',
              }}
            />

            {/* Inner circle ring behind pets on the far right */}
            <div
              className="hidden lg:block absolute right-[24px] xl:right-[36px] -top-6 w-[310px] h-[310px] rounded-full border"
              style={{ borderColor: 'rgba(255, 244, 232, 0.14)' }}
            />

            {/* Subtle Heart Upper Left */}
            <Heart
              className="hidden lg:block absolute left-[4%] top-[14%] w-7 h-7 -rotate-12"
              style={{ color: 'rgba(255, 244, 232, 0.1)' }}
              strokeWidth={2}
            />

            {/* Subtle Heart Right of Cat */}
            <Heart
              className="hidden sm:block absolute right-[2.5%] top-[16%] w-6 h-6 rotate-12"
              style={{ color: 'rgba(255, 244, 232, 0.14)' }}
              strokeWidth={2.2}
            />

            {/* Subtle Paw Print Bottom-Left */}
            <div
              className="absolute left-[2.5%] bottom-[8%] -rotate-12"
              style={{ color: 'rgba(255, 244, 232, 0.1)' }}
            >
              <PawWatermark className="w-8 h-8" />
            </div>

            {/* Subtle Paw Print Near Right-Bottom */}
            <div
              className="hidden lg:block absolute right-[25%] bottom-[8%] rotate-12"
              style={{ color: 'rgba(255, 244, 232, 0.1)' }}
            >
              <PawWatermark className="w-7 h-7" />
            </div>
          </div>

          {/* 2-Column Layout: Left Booking Form + Far-Right Pop-out Pets */}
          <div className="relative z-20 grid grid-cols-1 lg:grid-cols-12 items-center">
            {/* Left Column: Inline Quick Booking Form */}
            <div className="lg:col-span-8 order-2 lg:order-1 px-6 sm:px-8 lg:pl-9 xl:pl-10 lg:pr-4 pt-2 pb-7 lg:py-7">
              {/* Form Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm"
                    style={{
                      backgroundColor: 'rgba(255, 244, 232, 0.14)',
                      color: '#F4B6C2',
                    }}
                  >
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      className="font-display text-lg sm:text-xl font-extrabold leading-tight"
                      style={{ color: '#FFF4E8' }}
                    >
                      {t.title}
                    </h3>
                    <p
                      className="text-xs hidden sm:block"
                      style={{ color: 'rgba(255, 244, 232, 0.78)' }}
                    >
                      {tBanner.bannerHeadlineLine1} {tBanner.bannerHeadlineLine2}
                    </p>
                  </div>
                </div>

              </div>

              {/* Booking Form Inputs (3 columns x 2 rows on Desktop) */}
              <form onSubmit={handleSubmit}>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-3.5 gap-y-3 items-end">
                  {/* 1. Full Name */}
                  <div className="space-y-1">
                    <label
                      className="text-[12px] font-semibold flex items-center gap-1.5"
                      style={{ color: 'rgba(255, 244, 232, 0.9)' }}
                    >
                      <User className="w-3.5 h-3.5 shrink-0" style={{ color: '#F4B6C2' }} />
                      <span>{t.fullName}</span>
                    </label>
                    <input
                      ref={nameInputRef}
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.fullNamePlaceholder}
                      className="w-full h-[44px] px-3.5 rounded-[12px] text-sm font-medium outline-none transition-all border focus:ring-2 focus:ring-[#F4B6C2]"
                      style={{
                        backgroundColor: '#FFF8F2',
                        color: '#3D1A22',
                        borderColor: 'rgba(255, 244, 232, 0.3)',
                      }}
                    />
                  </div>

                  {/* 2. Phone */}
                  <div className="space-y-1">
                    <label
                      className="text-[12px] font-semibold flex items-center gap-1.5"
                      style={{ color: 'rgba(255, 244, 232, 0.9)' }}
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: '#F4B6C2' }} />
                      <span>{t.phone}</span>
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={t.phonePlaceholder}
                      className="w-full h-[44px] px-3.5 rounded-[12px] text-sm font-medium outline-none transition-all border focus:ring-2 focus:ring-[#F4B6C2]"
                      style={{
                        backgroundColor: '#FFF8F2',
                        color: '#3D1A22',
                        borderColor: 'rgba(255, 244, 232, 0.3)',
                      }}
                    />
                  </div>

                  {/* 3. Pet Type */}
                  <div className="space-y-1">
                    <label
                      className="text-[12px] font-semibold flex items-center gap-1.5"
                      style={{ color: 'rgba(255, 244, 232, 0.9)' }}
                    >
                      <Dog className="w-3.5 h-3.5 shrink-0" style={{ color: '#F4B6C2' }} />
                      <span>{t.petType}</span>
                    </label>
                    <Select
                      items={petTypeItems}
                      value={petType}
                      onValueChange={(val) => {
                        if (val !== null) setPetType(val);
                      }}
                    >
                      <SelectTrigger
                        aria-label={t.petType}
                        className="w-full h-11! px-3.5 rounded-[12px] text-sm font-medium outline-none transition-all border focus-visible:ring-2 focus-visible:ring-[#F4B6C2] cursor-pointer"
                        style={{
                          backgroundColor: '#FFF8F2',
                          color: '#3D1A22',
                          borderColor: 'rgba(255, 244, 232, 0.3)',
                        }}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Chó">{t.dog}</SelectItem>
                        <SelectItem value="Mèo">{t.cat}</SelectItem>
                        <SelectItem value="Thỏ">{t.rabbit}</SelectItem>
                        <SelectItem value="Chuột">{petTypeItems['Chuột']}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* 4. Service */}
                  <div className="space-y-1">
                    <label
                      className="text-[12px] font-semibold flex items-center gap-1.5"
                      style={{ color: 'rgba(255, 244, 232, 0.9)' }}
                    >
                      <Stethoscope className="w-3.5 h-3.5 shrink-0" style={{ color: '#F4B6C2' }} />
                      <span>{t.service}</span>
                    </label>
                    <Select
                      items={serviceItems}
                      value={selectedServiceValue}
                      onValueChange={(val) => {
                        if (val !== null) setService(val);
                      }}
                    >
                      <SelectTrigger
                        aria-label={t.service}
                        className="w-full h-11! px-3.5 rounded-[12px] text-sm font-medium outline-none transition-all border focus-visible:ring-2 focus-visible:ring-[#F4B6C2] cursor-pointer"
                        style={{
                          backgroundColor: '#FFF8F2',
                          color: '#3D1A22',
                          borderColor: 'rgba(255, 244, 232, 0.3)',
                        }}
                      >
                        <SelectValue
                          placeholder={
                            lang === 'vi' ? 'Đang tải dịch vụ...' : 'Loading services...'
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {serviceOptions.map((opt) => (
                          <SelectItem key={opt.slug} value={opt.slug}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* 5. Date */}
                  <div className="space-y-1">
                    <label
                      htmlFor="quick-booking-date"
                      className="text-[12px] font-semibold flex items-center gap-1.5"
                      style={{ color: 'rgba(255, 244, 232, 0.9)' }}
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: '#F4B6C2' }} />
                      <span>{t.date}</span>
                    </label>
                    <div
                      className="relative w-full h-[44px] px-3.5 rounded-[12px] text-sm font-medium border flex items-center justify-between transition-all focus-within:ring-2 focus-within:ring-[#F4B6C2]"
                      style={{
                        backgroundColor: '#FFF8F2',
                        color: '#3D1A22',
                        borderColor: 'rgba(255, 244, 232, 0.3)',
                      }}
                    >
                      <span className="tabular-nums select-none pointer-events-none">
                        {formattedDateDisplay}
                      </span>
                      <Calendar className="w-4 h-4 shrink-0 pointer-events-none opacity-70" />
                      <input
                        id="quick-booking-date"
                        type="date"
                        required
                        lang={lang === 'vi' ? 'vi-VN' : 'en-US'}
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        onClick={(e) => {
                          try {
                            (e.currentTarget as HTMLInputElement).showPicker?.();
                          } catch {
                            // Ignore if browser restricts programmatic showPicker
                          }
                        }}
                        aria-label={t.date}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* 6. Submit Button */}
                  <div className="pt-1 sm:pt-0">
                    <button
                      type="submit"
                      className="w-full h-[44px] px-6 rounded-[12px] font-extrabold text-sm shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: '#FFFFFF',
                        color: '#6B1F2E',
                      }}
                    >
                      <span>{t.btnSubmit}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Far Right Column: Pop-out Golden Retriever & British Shorthair Cat */}
            <div className="lg:col-span-4 order-1 lg:order-2 relative flex justify-center lg:justify-end items-end h-[220px] sm:h-[250px] lg:h-[268px] overflow-visible px-4 lg:pr-5 xl:pr-7">
              <img loading="lazy" decoding="async"
                src="/assets/aistudio/about_dog_cat_duo.png"
                alt="Animora Golden Retriever and British Shorthair Cat"
                className="w-[260px] sm:w-[300px] lg:w-[345px] xl:w-[368px] max-w-none h-auto object-contain select-none pointer-events-none lg:absolute lg:-top-[62px] xl:-top-[70px] lg:right-[10px] xl:right-[18px] drop-shadow-[0_14px_24px_rgba(20,5,10,0.42)]"
              />
            </div>
          </div>
        </div>
        </div>
      </div>
    </section>
  );
};
