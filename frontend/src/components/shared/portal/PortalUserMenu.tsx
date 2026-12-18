"use client";

import React from "react";
import { ChevronDown, ChevronRight, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

export interface PortalUserMenuItem {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClassName?: string;
  onClick: () => void;
}

export interface PortalUserMenuProps {
  name: string;
  subtitle: string;
  subtitleClassName?: string;
  menuTitle?: string;
  menuEmail?: string;
  avatarSrc?: string;
  initials: string;
  avatarFallbackClassName?: string;
  avatarRingClassName?: string;
  roleBadge?: {
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    className?: string;
  };
  menuItems: PortalUserMenuItem[];
  logoutLabel?: string;
  onLogout: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerHoverClassName?: string;
}

export function PortalUserMenu({
  name,
  subtitle,
  subtitleClassName,
  menuTitle,
  menuEmail,
  avatarSrc,
  initials,
  avatarFallbackClassName,
  avatarRingClassName,
  roleBadge,
  menuItems,
  logoutLabel = "Đăng xuất",
  onLogout,
  open,
  onOpenChange,
  triggerHoverClassName,
}: PortalUserMenuProps) {
  const RoleIcon = roleBadge?.icon;
  const distinctEmail =
    menuEmail && menuEmail.trim() && menuEmail.trim() !== subtitle.trim()
      ? menuEmail.trim()
      : null;

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        className={cn(
          "h-10 flex items-center gap-2.5 pl-1.5 pr-3 rounded-full bg-white dark:bg-card/90 hover:bg-zinc-50 dark:hover:bg-muted/80 border border-zinc-200/90 dark:border-border shadow-xs hover:shadow-sm hover:border-[#6B1F2E]/30 dark:hover:border-(--coral)/40 transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring/50 group",
          triggerHoverClassName
        )}
      >
        <Avatar
          size="sm"
          className={cn(
            "size-7 ring-2 ring-[#6B1F2E]/10 dark:ring-(--coral)/20 shrink-0",
            avatarRingClassName
          )}
        >
          {avatarSrc && <AvatarImage src={avatarSrc} alt={name} />}
          <AvatarFallback
            className={cn(
              "bg-linear-to-br from-[#6B1F2E] to-[#8C2B3E] text-white font-bold text-[11px]",
              avatarFallbackClassName
            )}
          >
            {initials}
          </AvatarFallback>
        </Avatar>

        <div className="hidden sm:flex flex-col text-left gap-0.5">
          <span className="text-xs font-bold leading-none text-foreground truncate max-w-[140px]">
            {name}
          </span>
          <span
            className={cn(
              "text-[10px] leading-none text-muted-foreground font-medium truncate max-w-[140px]",
              subtitleClassName
            )}
          >
            {subtitle}
          </span>
        </div>

        <ChevronDown className="hidden sm:block size-3.5 text-muted-foreground group-hover:text-foreground group-data-[popup-open]:rotate-180 transition-[color,transform] duration-200 shrink-0 ml-0.5" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-60 rounded-2xl p-1.5 border border-zinc-200/85 dark:border-border ring-0 bg-white/95 dark:bg-popover/95 backdrop-blur-md text-popover-foreground shadow-[0_14px_34px_-10px_rgba(59,21,32,0.16)] dark:shadow-[0_14px_34px_-10px_rgba(0,0,0,0.5)]"
      >
        {/* Trên mobile trigger ẩn tên/vai trò nên giữ tóm tắt; trên desktop chỉ hiện email nếu chưa hiển thị ở nút account */}
        <DropdownMenuGroup className="sm:hidden">
          <DropdownMenuLabel className="p-2 rounded-xl bg-zinc-50/90 dark:bg-muted/45 border border-zinc-100 dark:border-border/50 flex flex-col gap-0.5">
            <div className="text-[13px] font-bold text-foreground truncate leading-tight">
              {menuTitle || name}
            </div>
            <div className="text-[11px] font-normal text-muted-foreground truncate leading-tight">
              {menuEmail || subtitle}
            </div>
            {roleBadge && (
              <Badge
                variant="secondary"
                className={cn(
                  "mt-1 w-fit bg-[#6B1F2E]/8 dark:bg-(--coral)/20 text-[#6B1F2E] dark:text-(--coral) border border-[#6B1F2E]/12 dark:border-(--coral)/25 text-[9px] font-extrabold uppercase tracking-wide px-2 py-0 h-4.5 gap-1",
                  roleBadge.className
                )}
              >
                {RoleIcon && <RoleIcon className="size-2.5" />}
                <span>{roleBadge.label}</span>
              </Badge>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="mx-1.5 my-1.5 bg-zinc-200/70 dark:bg-border/60" />
        </DropdownMenuGroup>

        {distinctEmail && (
          <DropdownMenuGroup className="hidden sm:block">
            <DropdownMenuLabel className="px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground truncate">
              {distinctEmail}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="mx-1.5 my-1 bg-zinc-200/70 dark:bg-border/60" />
          </DropdownMenuGroup>
        )}

        {menuItems.length > 0 && (
          <>
            <DropdownMenuGroup className="space-y-0.5">
              {menuItems.map((item) => {
                const ItemIcon = item.icon;
                return (
                  <DropdownMenuItem
                    key={item.label}
                    onClick={item.onClick}
                    className="rounded-xl px-2 py-1.5 text-xs font-semibold gap-2.5 cursor-pointer text-zinc-700 dark:text-foreground/90 focus:bg-zinc-100/85 dark:focus:bg-muted/70 focus:text-foreground transition-colors"
                  >
                    <span className="size-7 rounded-lg bg-[#6B1F2E]/8 dark:bg-(--coral)/15 flex items-center justify-center shrink-0">
                      <ItemIcon
                        className={cn(
                          "size-3.5 text-[#6B1F2E] dark:text-(--coral)",
                          item.iconClassName
                        )}
                      />
                    </span>
                    <span className="flex-1 truncate">{item.label}</span>
                    <ChevronRight className="size-3.5 text-zinc-400 dark:text-muted-foreground/70 shrink-0" />
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="mx-1.5 my-1 bg-zinc-200/70 dark:bg-border/60" />
          </>
        )}

        <DropdownMenuItem
          onClick={onLogout}
          className="rounded-xl px-2 py-1.5 text-xs font-bold gap-2.5 cursor-pointer text-rose-600 dark:text-rose-400 focus:bg-rose-50 dark:focus:bg-rose-950/45 focus:text-rose-700 dark:focus:text-rose-300 transition-colors"
        >
          <span className="size-7 rounded-lg bg-rose-50 dark:bg-rose-950/50 flex items-center justify-center shrink-0">
            <LogOut className="size-3.5 text-rose-600 dark:text-rose-400" />
          </span>
          <span>{logoutLabel}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

