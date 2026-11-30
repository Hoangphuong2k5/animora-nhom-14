"use client";

import React from "react";
import {
  ShopWorkspace,
  type ExtendedProduct,
  type ReturnRequestItem,
  type ShopOrder,
  type SupplierItem,
} from "@/components/shared/operations/shop/ShopWorkspace";

export type {
  ExtendedProduct,
  ShopOrder,
  SupplierItem,
  ReturnRequestItem,
};

export default function ManagerShopPage() {
  return <ShopWorkspace mode="manager" />;
}
