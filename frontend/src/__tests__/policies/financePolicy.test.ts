import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSeed30DayFinanceBundle,
  buildUnifiedFinanceSnapshot,
  filterFinanceTransactions,
  normalizePaymentMethodV15,
} from "@/policies/financePolicy";
import type { Booking } from "@/types/animora.type";
import type { CustomerOrder } from "@/types/order.type";
import type {
  ManualRefundCompensationEntry,
  ServiceInvoiceRecord,
} from "@/data/receptionist/types";
import type { PurchaseOrder } from "@/data/managerOpsData";

describe("Finance, Cashflow & 3-Screen Analytics Policy (Animora v1.5)", () => {
  const fixedNow = new Date(2026, 10, 26, 10, 0, 0); // 2026-11-26 local

  it("BR-FIN-05 & EC-FIN-07: normalizes legacy VNPAY values to PayOS QR and supports all 3 v1.5 methods", () => {
    assert.equal(normalizePaymentMethodV15("vnpay"), "PayOS QR");
    assert.equal(normalizePaymentMethodV15("VNPAY QR"), "PayOS QR");
    assert.equal(normalizePaymentMethodV15("payos"), "PayOS QR");
    assert.equal(normalizePaymentMethodV15("bank_transfer"), "Chuyển khoản");
    assert.equal(normalizePaymentMethodV15("Thẻ POS"), "Chuyển khoản");
    assert.equal(normalizePaymentMethodV15("cash"), "Tiền mặt / COD");
    assert.equal(normalizePaymentMethodV15("COD"), "Tiền mặt / COD");
  });

  it("EC-FIN-01 & EC-FIN-02: excludes pending COD shop orders and completed-but-unpaid bookings from realized KPI totals", () => {
    const bookings: Booking[] = [
      {
        id: "bk-unpaid",
        code: "DL-2026-7001",
        service: "Khám tổng quát",
        petType: "Chó",
        date: "2026-11-25",
        startTime: "09:00",
        fullName: "Khách Chưa Thu",
        phone: "0901111111",
        status: "Hoàn thành",
        paymentState: "unpaid",
        bookingChannel: "counter",
        estimatedPrice: 300000,
        createdAt: "2026-11-25T08:00:00.000Z",
      },
      {
        id: "bk-paid",
        code: "DL-2026-7002",
        service: "Spa Thảo dược",
        petType: "Mèo",
        date: "2026-11-25",
        startTime: "10:00",
        fullName: "Khách Đã Trả",
        phone: "0902222222",
        status: "Hoàn thành",
        paymentState: "paid",
        paymentMethod: "vnpay",
        bookingChannel: "online",
        estimatedPrice: 400000,
        adjustedPrice: 450000,
        createdAt: "2026-11-25T08:30:00.000Z",
      },
    ];

    const shopOrders: CustomerOrder[] = [
      {
        id: "ord-cod-pending",
        orderCode: "ORD-77001",
        customerName: "Khách COD",
        phone: "0903333333",
        shippingAddress: "Q1, TP.HCM",
        items: [
          {
            productId: "prod-1",
            productName: "Hạt NutriPet",
            quantity: 2,
            price: 320000,
          },
        ],
        totalAmount: 640000,
        paymentMethod: "COD",
        status: "packing",
        createdAt: "2026-11-25T10:00:00.000Z",
      },
      {
        id: "ord-banking-paid",
        orderCode: "ORD-77002",
        customerName: "Khách Banking",
        phone: "0904444444",
        shippingAddress: "Q3, TP.HCM",
        items: [
          {
            productId: "prod-1",
            productName: "Hạt NutriPet",
            quantity: 1,
            price: 320000,
          },
        ],
        totalAmount: 320000,
        paymentMethod: "Banking",
        status: "packing",
        createdAt: "2026-11-25T11:00:00.000Z",
      },
    ];

    const snap = buildUnifiedFinanceSnapshot({
      bookings,
      shopOrders,
      serviceInvoices: [],
      manualLedgers: [],
      purchaseOrders: [],
      products: [],
      stockMovements: [],
      period: "7d",
      include30DaySeed: false,
      now: fixedNow,
    });

    // Only adjustedPrice of paid booking (450k) counts toward serviceRevenue; unpaid 300k stays pending_counter
    assert.equal(snap.kpis.serviceRevenue, 450000);
    assert.equal(snap.kpis.servicePendingCounterAmount, 300000);
    assert.equal(snap.kpis.servicePendingCounterCount, 1);

    // Only prepaid Banking order (320k) counts toward shopRevenue; COD packing (640k) stays pending_cod
    assert.equal(snap.kpis.shopRevenue, 320000);
    assert.equal(snap.kpis.shopPendingCodAmount, 640000);
    assert.equal(snap.kpis.shopPendingCodCount, 1);

    // Legacy vnpay normalized to PayOS QR
    const paidTx = snap.allPeriodTransactions.find(
      (t) => t.code === "DL-2026-7002"
    );
    assert.equal(paidTx?.paymentMethod, "PayOS QR");
  });

  it("EC-FIN-03, EC-FIN-04, EC-FIN-05 & EC-FIN-06: deduplicates Booking vs Invoice & ManualRefund, accounts No-show/30% cancel fee, and excludes defective PO items from stock expense", () => {
    const bookings: Booking[] = [
      {
        id: "bk-inv",
        code: "DL-2026-8001",
        service: "Tắm cắt tỉa",
        petType: "Chó",
        date: "2026-11-24",
        startTime: "09:00",
        fullName: "Khách Hóa Đơn",
        phone: "0905555555",
        status: "Hoàn thành",
        paymentState: "paid",
        bookingChannel: "counter",
        estimatedPrice: 500000,
        createdAt: "2026-11-24T08:00:00.000Z",
      },
      {
        id: "bk-cancel3h",
        code: "DL-2026-8002",
        service: "Khám bệnh",
        petType: "Mèo",
        date: "2026-11-24",
        startTime: "10:00",
        fullName: "Khách Hủy Gấp",
        phone: "0906666666",
        status: "Đã hủy",
        paymentState: "partial_fee",
        paymentTiming: "prepaid",
        bookingChannel: "online",
        estimatedPrice: 1000000,
        cancellationFee: 300000,
        refundAmount: 700000,
        createdAt: "2026-11-24T07:00:00.000Z",
      },
      {
        id: "bk-noshow",
        code: "DL-2026-8003",
        service: "Spa",
        petType: "Chó",
        date: "2026-11-24",
        startTime: "11:00",
        fullName: "Khách No-show",
        phone: "0907777777",
        status: "Không đến",
        paymentState: "partial_fee",
        paymentTiming: "prepaid",
        bookingChannel: "online",
        estimatedPrice: 350000,
        createdAt: "2026-11-24T07:00:00.000Z",
      },
    ];

    const serviceInvoices: ServiceInvoiceRecord[] = [
      {
        id: "inv-8001",
        invoiceCode: "INV-202611-8001",
        bookingId: "bk-inv",
        bookingCode: "DL-2026-8001",
        customerName: "Khách Hóa Đơn",
        customerPhone: "0905555555",
        petName: "Bơ",
        petSpecies: "Chó",
        serviceName: "Tắm cắt tỉa",
        bookingChannel: "counter",
        paymentTiming: "postpaid",
        paymentMethod: "cash",
        originalPrice: 500000,
        weightDifferenceAmount: 0,
        finalAmount: 500000,
        issuedBy: "LT. Trâm",
        issuedAt: "2026-11-24T10:00:00.000Z",
      },
    ];

    const manualLedgers: ManualRefundCompensationEntry[] = [
      {
        id: "ml-ref-dup",
        code: "REF-8002",
        bookingId: "bk-cancel3h",
        bookingCode: "DL-2026-8002",
        customerName: "Khách Hủy Gấp",
        customerPhone: "0906666666",
        kind: "refund",
        amount: 700000,
        method: "bank_transfer",
        reason: "Hoàn 70% hủy < 3h",
        processedBy: "LT. Trâm",
        createdAt: "2026-11-24T08:10:00.000Z",
      },
      {
        id: "ml-sur-1",
        code: "SUR-8001",
        bookingId: "bk-inv",
        bookingCode: "DL-2026-8001",
        customerName: "Khách Hóa Đơn",
        customerPhone: "0905555555",
        kind: "surcharge",
        amount: 50000,
        method: "cash",
        reason: "Thu bù chênh lệch cân",
        processedBy: "LT. Trâm",
        createdAt: "2026-11-24T09:30:00.000Z",
      },
    ];

    const purchaseOrders: PurchaseOrder[] = [
      {
        id: "po-1",
        code: "PO-202611-801",
        supplierName: "Royal Canin",
        status: "closed_short",
        createdAt: "2026-11-24",
        receivedAt: "2026-11-24",
        expectedDate: "2026-11-25",
        lines: [
          {
            productId: "prod-1",
            productName: "Hạt 2kg",
            quantity: 10,
            receivedQuantity: 8,
            receivedDefectiveQuantity: 2, // Must be EXCLUDED from cost!
            unitCost: 200000,
          },
        ],
      },
      {
        id: "po-draft",
        code: "PO-202611-802",
        supplierName: "Royal Canin",
        status: "draft",
        createdAt: "2026-11-24",
        expectedDate: "2026-11-26",
        lines: [
          {
            productId: "prod-1",
            productName: "Hạt 2kg",
            quantity: 50,
            unitCost: 200000,
          },
        ],
      },
    ];

    const snap = buildUnifiedFinanceSnapshot({
      bookings,
      shopOrders: [],
      serviceInvoices,
      manualLedgers,
      purchaseOrders,
      products: [],
      stockMovements: [],
      period: "7d",
      include30DaySeed: false,
      now: fixedNow,
    });

    // Service revenue = 500k (invoice, NOT doubled by booking) + 50k (surcharge) + 300k (30% fee) + 350k (No-show) = 1,200,000
    assert.equal(snap.kpis.serviceRevenue, 1200000);
    // Refund = 700k ONCE (deduped between manualLedger and booking.refundAmount)
    assert.equal(snap.kpis.refundTotal, 700000);
    // Stock import = 8 good * 200k = 1,600,000 (defective 2 and draft PO excluded)
    assert.equal(snap.kpis.stockImportExpense, 1600000);
  });

  it("BR-FIN-01 & EC-FIN-09: 30-day seed contains zero Sunday transactions and empty period returns safe 0% shares (no NaN)", () => {
    const seed = buildSeed30DayFinanceBundle(fixedNow);
    assert.ok(seed.transactions.length >= 15);
    for (const tx of seed.transactions) {
      const [y, m, d] = tx.dateIso.split("-").map(Number);
      assert.notEqual(
        new Date(y, m - 1, d).getDay(),
        0,
        `Seed tx ${tx.code} should never fall on Sunday`
      );
    }

    const emptySnap = buildUnifiedFinanceSnapshot({
      bookings: [],
      shopOrders: [],
      serviceInvoices: [],
      manualLedgers: [],
      purchaseOrders: [],
      products: [],
      stockMovements: [],
      period: "7d",
      include30DaySeed: false,
      now: fixedNow,
    });
    assert.equal(emptySnap.kpis.serviceSharePct, 0);
    assert.equal(emptySnap.kpis.shopSharePct, 0);
    assert.equal(Number.isNaN(emptySnap.kpis.netCashflow), false);

    const filtered = filterFinanceTransactions(seed.transactions, {
      searchQuery: "Royal Canin",
      typeFilter: "out_stock",
      channelFilter: "all",
      paymentMethodFilter: "Chuyển khoản",
    });
    assert.equal(filtered.length, 1);
  });
});
