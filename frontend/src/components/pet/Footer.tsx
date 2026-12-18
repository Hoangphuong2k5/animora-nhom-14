'use client';

import React from 'react';
import { Clock, Phone, Zap } from 'lucide-react';
import { Language, PageId } from '@/types';
import { translations } from '@/data/translations';
import { Switch } from '@/components/ui/switch';
import { useLiveClinicSettings } from '@/hooks/portal/useLiveClinicSettings';
import { useFooterEffectsAndWordmark } from './footer/useFooterEffectsAndWordmark';
import { FooterHeroAndWordmarkSection } from './footer/FooterHeroAndWordmarkSection';
import { FooterLinksAndContactSection } from './footer/FooterLinksAndContactSection';

interface FooterProps {
  lang: Language;
  darkMode?: boolean;
  compact?: boolean;
  onNavigate?: (page: PageId) => void;
  onShowToast?: (text: string) => void;
}

export const Footer = ({
  lang,
  darkMode,
  compact = false,
  onNavigate,
  onShowToast,
}: FooterProps) => {
  const navT = translations[lang].nav;
  const footerT = translations[lang].footer;
  const { clinic, phoneHref, openingHoursShortVi, openingHoursShortEn } =
    useLiveClinicSettings();

  const {
    copiedField,
    handleCopy,
    effectsEnabled,
    handleToggleEffects,
    wordmarkFontSize,
    partAInView,
    headlineInView,
    infoInView,
    partARef,
    headlineRef,
    infoRef,
  } = useFooterEffectsAndWordmark({
    lang,
    copiedToastText: footerT.copiedToast,
    onShowToast,
  });

  if (compact) {
    return (
      <footer
        data-testid="compact-footer"
        className="relative z-40 w-full border-t pt-5 pb-24 lg:pb-6 mt-8"
        style={{
          backgroundColor: 'var(--footer-bg)',
          borderColor: 'rgba(255, 244, 232, 0.14)',
          color: '#FFF4E8',
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => onNavigate?.('home')}
              className="inline-flex items-center gap-2 font-heading text-base font-extrabold text-[#FFF4E8] hover:text-[#FF7F6B] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF7F6B] focus-visible:outline-offset-2 rounded-md"
            >
              <img
                loading="lazy"
                decoding="async"
                src="/assets/images/animora_pet_logo_1793179870995.jpg"
                alt="Animora Logo"
                className="w-6 h-6 rounded-full object-cover border border-[#F4B6C2]"
              />
              <span>Animora</span>
            </button>

            <span aria-hidden="true" className="opacity-35 hidden sm:inline">
              ·
            </span>

            <a
              href={phoneHref}
              className="inline-flex items-center gap-1.5 font-semibold text-[#FFF4E8]/90 hover:text-[#FF7F6B] hover:underline focus-visible:outline-2 focus-visible:outline-[#FF7F6B] focus-visible:outline-offset-2 rounded-md"
            >
              <Phone className="w-3.5 h-3.5 text-[#FF7F6B]" />
              <span>{clinic.hotline}</span>
            </a>

            <span className="inline-flex items-center gap-1.5 text-[#FFF4E8]/75">
              <Clock className="w-3.5 h-3.5 text-[#FF7F6B]" />
              <span>{lang === 'vi' ? openingHoursShortVi : openingHoursShortEn}</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <label
              htmlFor="animora-perf-mode-switch"
              data-testid="performance-mode-toggle"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer"
              style={{
                backgroundColor: effectsEnabled
                  ? 'rgba(255, 127, 107, 0.18)'
                  : 'rgba(255, 244, 232, 0.08)',
                borderColor: effectsEnabled
                  ? '#FF7F6B'
                  : 'rgba(255, 244, 232, 0.22)',
                color: '#FFF4E8',
              }}
              title={
                lang === 'vi'
                  ? effectsEnabled
                    ? 'Hiệu ứng đang bật (Bong bóng bay & vệt chuột sinh động)'
                    : 'Hiệu ứng đang tắt (Tối ưu mượt mà & tiết kiệm pin)'
                  : effectsEnabled
                    ? 'Visual effects are ON (Full bubbles & animations)'
                    : 'Visual effects are OFF (Eco mode for speed)'
              }
            >
              <Zap
                className={`w-3.5 h-3.5 ${
                  effectsEnabled ? 'text-[#FF7F6B] fill-[#FF7F6B]' : 'opacity-60'
                }`}
              />
              <span>
                {lang === 'vi'
                  ? `Hiệu ứng: ${effectsEnabled ? 'Bật' : 'Tắt'}`
                  : `Effects: ${effectsEnabled ? 'ON' : 'OFF'}`}
              </span>
              <Switch
                id="animora-perf-mode-switch"
                size="sm"
                checked={effectsEnabled}
                onCheckedChange={(checked) => handleToggleEffects(Boolean(checked))}
                className="data-checked:bg-[#FF7F6B] cursor-pointer"
              />
            </label>

            <span className="text-xs text-[#FFF4E8]/75 font-medium">
              {lang === 'vi'
                ? '© 2026 Animora. Bảo lưu mọi quyền.'
                : '© 2026 Animora. All rights reserved.'}
            </span>
          </div>
        </div>
      </footer>
    );
  }

  return (
    <footer className="relative z-40 w-full overflow-x-clip">
      {/* ========================================================= */}
      {/* PART A: Wordmark + Peeking Kitten + Sideways Wave          */}
      {/* ========================================================= */}
      <FooterHeroAndWordmarkSection
        lang={lang}
        darkMode={darkMode}
        effectsEnabled={effectsEnabled}
        wordmarkFontSize={wordmarkFontSize}
        partAInView={partAInView}
        partARef={partARef}
      />

      {/* ========================================================= */}
      {/* PART B: Footer Body (Background --footer-bg, Cream Text)   */}
      {/* ========================================================= */}
      <div
        className="relative z-50 -mt-[2px] pt-12 pb-0 overflow-hidden"
        style={{
          backgroundColor: 'var(--footer-bg)',
          color: '#FFF4E8',
        }}
      >
        <FooterLinksAndContactSection
          lang={lang}
          darkMode={darkMode}
          navT={navT}
          footerT={footerT}
          infoInView={infoInView}
          infoRef={infoRef}
          copiedField={copiedField}
          effectsEnabled={effectsEnabled}
          onNavigate={onNavigate}
          onCopy={handleCopy}
          onToggleEffects={handleToggleEffects}
        >
          {/* 1. Headline */}
          <div
            ref={headlineRef}
            className={`relative text-center max-w-3xl mx-auto pt-4 transition-all duration-700 ${
              headlineInView ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
            }`}
          >
            <h2
              className="font-heading font-bold [text-wrap:balance] leading-[1.15] tracking-tight px-4 sm:px-8"
              style={{
                fontSize: 'clamp(28px, 4.5vw, 56px)',
                color: '#FFF4E8',
              }}
            >
              {lang === 'vi'
                ? 'Gặp gỡ đội ngũ chăm sóc đứng sau niềm vui của bé cưng'
                : "Meet the pet care team behind your pet's happiness"}
            </h2>
          </div>

          {/* First Thin Divider Line with Fading Ends */}
          <div
            className="w-full h-[1px] my-8"
            style={{
              background:
                'linear-gradient(to right, transparent, rgba(255, 244, 232, 0.3) 20%, rgba(255, 244, 232, 0.3) 80%, transparent)',
            }}
          />
        </FooterLinksAndContactSection>
      </div>
    </footer>
  );
};
