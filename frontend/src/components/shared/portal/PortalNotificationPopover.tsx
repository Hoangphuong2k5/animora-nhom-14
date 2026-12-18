"use client";

import React from "react";
import { Bell, RefreshCw } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  compactNotificationCopy,
  formatNotificationRelativeTime,
} from "@/utils/notificationFormat";

export interface PortalNotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  unread: boolean;
  severity?: "info" | "warning" | "urgent";
  icon?: React.ReactNode;
  href?: string;
}

export interface PortalNotificationPopoverProps {
  items: PortalNotificationItem[];
  unreadCount: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  unreadBadgeText?: string;
  markAllReadLabel?: string;
  emptyLabel?: string;
  tooltipLabel?: string;
  showFilterTabs?: boolean;
  onMarkAllRead?: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onSelectItem?: (item: PortalNotificationItem) => void;
  className?: string;
}

export function PortalNotificationPopover({
  items,
  unreadCount,
  open,
  onOpenChange,
  title = "Thông báo",
  unreadBadgeText,
  markAllReadLabel = "Đọc tất cả",
  emptyLabel = "Chưa có thông báo mới.",
  tooltipLabel = "Thông báo hệ thống",
  showFilterTabs = true,
  onMarkAllRead,
  onRefresh,
  isRefreshing = false,
  onSelectItem,
  className,
}: PortalNotificationPopoverProps) {
  const [nowMs, setNowMs] = React.useState<number>(0);
  const [filter, setFilter] = React.useState<"all" | "unread">("all");

  const visibleItems = React.useMemo(
    () => (filter === "unread" ? items.filter((it) => it.unread) : items),
    [filter, items]
  );

  React.useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(interval);
    };
  }, []);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setNowMs(Date.now());
    }
    onOpenChange?.(nextOpen);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              data-testid="portal-notification-trigger"
              aria-label={tooltipLabel}
              className={cn(
                "relative inline-flex size-9 items-center justify-center rounded-xl text-foreground/80 hover:bg-muted hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                className
              )}
            />
          }
        >
          <Bell className="size-4.5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-(--coral) px-1 text-[10px] font-extrabold text-white shadow-xs animate-pulse">
              {unreadCount}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent side="bottom">{tooltipLabel}</TooltipContent>
      </Tooltip>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[calc(100vw-2rem)] sm:w-96 p-0 gap-0 rounded-2xl border border-zinc-200/85 dark:border-border ring-0 bg-white/95 dark:bg-popover/95 backdrop-blur-md text-popover-foreground shadow-[0_14px_36px_-10px_rgba(59,21,32,0.18)] dark:shadow-[0_14px_36px_-10px_rgba(0,0,0,0.5)] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-zinc-100 dark:border-border/70 bg-zinc-50/60 dark:bg-muted/30">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-heading font-bold text-sm text-foreground truncate">
              {title}
            </span>
            {unreadCount > 0 && (
              <Badge
                variant="secondary"
                className="bg-(--coral)/15 dark:bg-[#FF8573]/20 text-(--coral-text) dark:text-[#FFA394] border-transparent dark:border-[#FF8573]/30 font-extrabold text-[10px] px-2 py-0.5 h-5"
              >
                {unreadBadgeText ?? `${unreadCount} mới`}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {unreadCount > 0 && onMarkAllRead && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={onMarkAllRead}
                className="text-[11px] font-bold text-primary dark:text-[#F4B6C2] hover:text-(--coral-text) dark:hover:text-[#FF8573] hover:bg-primary/5 dark:hover:bg-muted/60 px-2 shrink-0 cursor-pointer"
              >
                {markAllReadLabel}
              </Button>
            )}
            {onRefresh && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onRefresh}
                disabled={isRefreshing}
                aria-label="Làm mới thông báo"
                title="Làm mới"
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <RefreshCw className={cn("size-3.5", isRefreshing && "animate-spin")} />
              </Button>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        {showFilterTabs && items.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 py-2 border-b border-zinc-100 dark:border-border/60 bg-white/70 dark:bg-card/40">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={cn(
                "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer",
                filter === "all"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-zinc-100 dark:hover:bg-muted"
              )}
            >
              Tất cả ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={cn(
                "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer",
                filter === "unread"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-zinc-100 dark:hover:bg-muted"
              )}
            >
              Chưa đọc ({unreadCount})
            </button>
          </div>
        )}

        {/* Scrollable Notification List */}
        <div className="max-h-80 w-full overflow-y-auto overflow-x-hidden scrollbar-thin">
          <div className="p-2 space-y-1">
            {visibleItems.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-muted-foreground">
                {filter === "unread" && items.length > 0
                  ? "Bạn đã đọc hết tất cả thông báo."
                  : emptyLabel}
              </div>
            ) : (
              visibleItems.map((item) => {
                const interactive = Boolean(onSelectItem);
                const formattedTime =
                  nowMs > 0 ? formatNotificationRelativeTime(item.time, nowMs) : "";
                const { title: displayTitle, subtitle } = compactNotificationCopy(
                  item.title,
                  item.description
                );
                const severityCardClass = !item.unread
                  ? "border-transparent hover:bg-zinc-100/70 dark:hover:bg-muted/60 opacity-80"
                  : item.severity === "urgent"
                  ? "bg-rose-50/70 border-rose-200/80 dark:bg-rose-950/30 dark:hover:bg-rose-950/45 dark:border-rose-900/50 hover:bg-rose-50"
                  : item.severity === "warning"
                  ? "bg-amber-50/60 border-amber-200/80 dark:bg-amber-950/25 dark:hover:bg-amber-950/40 dark:border-amber-900/50 hover:bg-amber-50/90"
                  : "bg-primary/[0.045] border-primary/10 dark:bg-[#222735]/85 dark:hover:bg-[#282F40] dark:border-[#2E3548]/80 hover:bg-primary/8";
                return (
                  <div
                    key={item.id}
                    role={interactive ? "button" : undefined}
                    tabIndex={interactive ? 0 : undefined}
                    onClick={() => onSelectItem?.(item)}
                    onKeyDown={(e) => {
                      if (
                        interactive &&
                        (e.key === "Enter" || e.key === " ")
                      ) {
                        e.preventDefault();
                        onSelectItem?.(item);
                      }
                    }}
                    className={cn(
                      "w-full p-2.5 rounded-xl flex items-start gap-2.5 transition-colors min-w-0 border",
                      interactive && "cursor-pointer",
                      severityCardClass
                    )}
                  >
                    <div
                      className={cn(
                        "size-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                        item.severity === "urgent" && item.unread
                          ? "bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400"
                          : item.severity === "warning" && item.unread
                          ? "bg-amber-100/80 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400"
                          : "bg-primary/10 dark:bg-[#282F40] text-primary dark:text-foreground/90"
                      )}
                    >
                      {item.icon ?? <Bell className="size-4" />}
                    </div>

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <h4 className="text-xs font-bold text-foreground leading-snug line-clamp-2">
                          {displayTitle}
                        </h4>
                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                          {formattedTime && (
                            <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap">
                              {formattedTime}
                            </span>
                          )}
                          {item.unread && (
                            <span className="size-1.5 rounded-full bg-(--coral) shrink-0" />
                          )}
                        </div>
                      </div>
                      {subtitle && (
                        <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2 wrap-break-word">
                          {subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
