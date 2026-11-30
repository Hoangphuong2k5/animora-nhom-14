"use client";

import React from "react";
import { ClipboardCheck, Package } from "lucide-react";
import { PortalSidebar, PortalMenuItem } from "@/components/shared/portal";

export default function SupplierSidebar() {
  const menuItems: PortalMenuItem[] = [
    {
      href: "/supplier",
      label: "Đơn đặt hàng",
      icon: ClipboardCheck,
      exact: true,
      badge: null,
    },
    {
      href: "/supplier/catalog",
      label: "Danh mục & Giá cung ứng",
      icon: Package,
      exact: false,
      badge: null,
    },
  ];

  return (
    <PortalSidebar
      brandHref="/supplier"
      subtitle="Supplier"
      menuItems={menuItems}
    />
  );
}
