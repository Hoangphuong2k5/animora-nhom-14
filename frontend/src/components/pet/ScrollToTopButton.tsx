'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import type { Language } from '@/types';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface ScrollToTopButtonProps {
  lang: Language;
  hasMobileBottomBar?: boolean;
}

export const ScrollToTopButton = ({
  lang,
  hasMobileBottomBar = false,
}: ScrollToTopButtonProps) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let rafId = 0;
    const syncVisible = () => {
      rafId = 0;
      const next = window.scrollY > 500;
      setVisible((prev) => (prev === next ? prev : next));
    };
    const handleScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(syncVisible);
      }
    };

    syncVisible();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const handleScrollTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  };

  if (!visible) return null;

  const label = lang === 'vi' ? 'Lên đầu trang' : 'Back to top';

  return (
    <div
      className={`fixed left-4 sm:left-5 z-[45] ${
        hasMobileBottomBar
          ? process.env.NODE_ENV === 'production'
            ? 'bottom-24 lg:bottom-5'
            : 'bottom-28 lg:bottom-16'
          : process.env.NODE_ENV === 'production'
            ? 'bottom-5'
            : 'bottom-16'
      }`}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-testid="scroll-to-top-btn"
              onClick={handleScrollTop}
              aria-label={label}
              className="w-11 h-11 rounded-full glass-pill border shadow-lg flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7F6B]"
              style={{
                borderColor: 'var(--border)',
                color: 'var(--primary)',
              }}
            />
          }
        >
          <ArrowUp className="w-5 h-5" />
        </TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    </div>
  );
};
