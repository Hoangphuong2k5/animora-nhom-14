import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canSupplierStartDelivery,
  computeInTransitPoQuantity,
  computePoMultiLineReceiveOutcome,
  computeProductReorderSuggestion,
  evaluateOrderPackingEligibility,
  evaluateReturnStockPreview,
  groupReorderProductsBySupplier,
  inferOrderFulfillmentMethod,
  validatePoLineAgainstSupplierStock,
} from "@/policies/shopInventoryPolicy";
import {
  STOCK_MOVEMENT_META,
  type StockMovementRecord,
} from "@/sync/stockLedger";
import {
  migrateLegacySeedPurchaseOrders,
  type PurchaseOrder,
} from "@/data/managerOpsData";
import { isPublicShopProduct } from "@/data/shopData";
import { validateCartItem } from "@/policies/cartLogic";
import {
  appendPoLog,
  buildReceiveBatchLogEntry,
  createPoLogEntry,
  formatPoLogTimestamp,
  getEffectivePoLogs,
  getNextPoBatchNumber,
} from "@/sync/poLifecycleLog";
import type { ExtendedProduct } from "@/components/manager/shop/shopTypesAndData";
import type { CustomerOrder } from "@/types/order.type";

const SAMPLE_PRODUCTS: ExtendedProduct[] = [
  {
    id: "prod-1",
    name: "Hạt NutriPet hữu cơ đa loài (2kg)",
    price: 340000,
    costPrice: 220000,
    category: "food",
    stock: 4,
    isHidden: false,
    requiresPrescription: false,
    image: "",
    description: "",
    rating: 5,
  },
  {
    id: "prod-11",
    name: "Tháp trụ cào móng gỗ sồi",
    price: 890000,
    costPrice: 550000,
    category: "toys",
    stock: 2,
    isHidden: false,
    requiresPrescription: false,
    image: "",
    description: "",
    rating: 5,
  },
  {
    id: "prod-rx-01",
    name: "Amoxicillin Clavulanate (Synulox 250mg)",
    price: 15000,
    costPrice: 9000,
    category: "medicine",
    stock: 10,
    isHidden: false,
    requiresPrescription: true,
    image: "",
    description: "",
    rating: 5,
  },
  {
    id: "prod-hidden",
    name: "Sản phẩm đã ngừng kinh doanh",
    price: 100000,
    costPrice: 60000,
    category: "accessories",
    stock: 0,
    isHidden: true,
    requiresPrescription: false,
    image: "",
    description: "",
    rating: 5,
  },
];

describe("Shop, Inventory & Supplier Policy (Animora v1.5 Module 6)", () => {
  it("BR-SHP-01: defines all 6 append-only stock movement types and seeds real product IDs", () => {
    const types = Object.keys(STOCK_MOVEMENT_META);
    assert.deepEqual(types.sort(), [
      "adjustment",
      "defective_return",
      "import",
      "sale",
      "sale_return",
      "usage",
    ]);

    const sampleMovements: StockMovementRecord[] = [
      { id: "sm-1", type: "import", productId: "prod-1", productName: "P1", quantityDelta: 10, rawQuantity: 10, beforeStock: 0, afterStock: 10, actorName: "QL", actorRole: "manager", createdAt: "2026-11-20T08:00:00Z" },
      { id: "sm-2", type: "sale", productId: "prod-1", productName: "P1", quantityDelta: -2, rawQuantity: 2, beforeStock: 10, afterStock: 8, actorName: "KH", actorRole: "system", createdAt: "2026-11-20T09:00:00Z" },
      { id: "sm-3", type: "usage", productId: "prod-rx-01", productName: "M1", quantityDelta: -1, rawQuantity: 1, beforeStock: 5, afterStock: 4, actorName: "BS", actorRole: "vet", createdAt: "2026-11-20T10:00:00Z" },
      { id: "sm-4", type: "sale_return", productId: "prod-1", productName: "P1", quantityDelta: 1, rawQuantity: 1, beforeStock: 8, afterStock: 9, actorName: "QL", actorRole: "manager", createdAt: "2026-11-20T11:00:00Z" },
      { id: "sm-5", type: "defective_return", productId: "prod-1", productName: "P1", quantityDelta: 0, rawQuantity: 2, beforeStock: 9, afterStock: 9, actorName: "QL", actorRole: "manager", createdAt: "2026-11-20T12:00:00Z" },
      { id: "sm-6", type: "adjustment", productId: "prod-1", productName: "P1", quantityDelta: -1, rawQuantity: 1, beforeStock: 9, afterStock: 8, actorName: "QL", actorRole: "manager", reason: "Hao hụt", createdAt: "2026-11-20T13:00:00Z" },
    ];
    const seedTypes = new Set(sampleMovements.map((m) => m.type));
    assert.equal(seedTypes.size, 6);
    const def = sampleMovements.find((m) => m.type === "defective_return");
    assert.ok(def);
    assert.equal(def.quantityDelta, 0);
    assert.ok(def.rawQuantity > 0);
  });

  it("BR-SHP-02 & EC-SHP-01: blocks packing when SKU stock is insufficient and allows when sufficient", () => {
    const insufficientOrder: Pick<CustomerOrder, "items" | "stockDeducted"> = {
      stockDeducted: false,
      items: [
        {
          productId: "prod-1",
          productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
          quantity: 6,
          price: 340000,
        },
        {
          productId: "prod-11",
          productName: "Tháp trụ cào móng gỗ sồi",
          quantity: 1,
          price: 890000,
        },
      ],
    };

    const resBlocked = evaluateOrderPackingEligibility(
      insufficientOrder,
      SAMPLE_PRODUCTS
    );
    assert.equal(resBlocked.canPack, false);
    assert.equal(resBlocked.shortages.length, 1);
    assert.equal(resBlocked.shortages[0].productId, "prod-1");

    const okOrder: Pick<CustomerOrder, "items" | "stockDeducted"> = {
      stockDeducted: false,
      items: [
        {
          productId: "prod-1",
          productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
          quantity: 3,
          price: 340000,
        },
      ],
    };
    const resOk = evaluateOrderPackingEligibility(okOrder, SAMPLE_PRODUCTS);
    assert.equal(resOk.canPack, true);
    assert.equal(resOk.previewLines[0].afterStock, 1);

    // Không có SKU trong kho -> tuyệt đối chặn đóng gói (không báo Đủ hàng)
    const missingSkuOrder: Pick<CustomerOrder, "items" | "stockDeducted"> = {
      stockDeducted: false,
      items: [
        {
          productName: "Cát vệ sinh Cature Đậu Nành Gỗ Nén (6L)",
          quantity: 2,
          price: 210000,
        },
      ],
    };
    const resMissing = evaluateOrderPackingEligibility(
      missingSkuOrder,
      SAMPLE_PRODUCTS
    );
    assert.equal(resMissing.canPack, false);
    assert.equal(resMissing.shortages.length, 1);
    assert.equal(resMissing.shortages[0].shortageReason, "not_in_warehouse");

    // Sản phẩm đã ngừng kinh doanh (isHidden) -> chặn đóng gói
    const hiddenSkuOrder: Pick<CustomerOrder, "items" | "stockDeducted"> = {
      stockDeducted: false,
      items: [
        {
          productId: "prod-hidden",
          productName: "Sản phẩm đã ngừng kinh doanh",
          quantity: 1,
          price: 100000,
        },
      ],
    };
    const resHidden = evaluateOrderPackingEligibility(
      hiddenSkuOrder,
      SAMPLE_PRODUCTS
    );
    assert.equal(resHidden.canPack, false);
    assert.equal(resHidden.shortages[0].shortageReason, "hidden");

    // Đơn trả trước (Banking) chưa thanh toán -> chặn đóng gói
    const unpaidBankingRes = evaluateOrderPackingEligibility(
      { ...okOrder, paymentMethod: "Banking", paymentStatus: "UNPAID" },
      SAMPLE_PRODUCTS
    );
    assert.equal(unpaidBankingRes.awaitingPrepayment, true);
    assert.equal(unpaidBankingRes.canPack, false);

    // Đơn trả trước đã PAID hoặc đơn COD -> cho phép đóng gói
    const paidBankingRes = evaluateOrderPackingEligibility(
      { ...okOrder, paymentMethod: "Banking", paymentStatus: "PAID" },
      SAMPLE_PRODUCTS
    );
    assert.equal(paidBankingRes.awaitingPrepayment, false);
    assert.equal(paidBankingRes.canPack, true);

    const codRes = evaluateOrderPackingEligibility(
      { ...okOrder, paymentMethod: "COD", paymentStatus: "UNPAID" },
      SAMPLE_PRODUCTS
    );
    assert.equal(codRes.awaitingPrepayment, false);
    assert.equal(codRes.canPack, true);
  });

  it("hides out-of-stock / hidden products from customer storefront and blocks checkout when cart item stock hits 0", () => {
    const inStockProd = SAMPLE_PRODUCTS[0]; // stock 4, active
    assert.equal(isPublicShopProduct(inStockProd), true);

    const outOfStockProd = { ...inStockProd, stock: 0 };
    assert.equal(isPublicShopProduct(outOfStockProd), false);

    const hiddenInStockProd = { ...inStockProd, stock: 10, isHidden: true };
    assert.equal(isPublicShopProduct(hiddenInStockProd), false);

    // Giỏ hàng có snapshot cũ (stock 10), nhưng trong kho thực tế đã về 0 -> chặn thanh toán
    const cartCheckZero = validateCartItem(
      {
        productId: "prod-1",
        product: { ...inStockProd, stock: 10 },
        quantity: 1,
      },
      [outOfStockProd]
    );
    assert.equal(cartCheckZero.isOutOfStock, true);
    assert.equal(cartCheckZero.stock, 0);

    // Sản phẩm bị xóa/không có trong kho -> cũng chặn thanh toán
    const cartCheckMissing = validateCartItem(
      {
        productId: "prod-not-in-warehouse",
        product: { ...inStockProd, id: "prod-not-in-warehouse", stock: 10 },
        quantity: 1,
      },
      [inStockProd]
    );
    assert.equal(cartCheckMissing.isOutOfStock, true);
  });

  it("BR-SHP-03 & EC-SHP-03: previews exact order qty for resellable return vs 0 stock impact for defective return", () => {
    const order: Pick<CustomerOrder, "items"> = {
      items: [
        {
          productId: "prod-1",
          productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
          quantity: 3,
          price: 340000,
        },
      ],
    };

    const resellable = evaluateReturnStockPreview(
      { productName: "Hạt NutriPet hữu cơ đa loài (2kg)", orderCode: "ORD-1" },
      order,
      SAMPLE_PRODUCTS,
      "restock_sellable"
    );
    assert.equal(resellable.length, 1);
    assert.equal(resellable[0].returnQty, 3);
    assert.equal(resellable[0].deltaStock, 3);
    assert.equal(resellable[0].afterStock, 7);

    const defective = evaluateReturnStockPreview(
      { productName: "Hạt NutriPet hữu cơ đa loài (2kg)", orderCode: "ORD-1" },
      order,
      SAMPLE_PRODUCTS,
      "defective_writeoff"
    );
    assert.equal(defective[0].returnQty, 3);
    assert.equal(defective[0].deltaStock, 0);
    assert.equal(defective[0].afterStock, 4);
  });

  it("validates PO order quantity against supplier stock and guards supplier delivery states", () => {
    // Manager cannot order discontinued, out-of-stock, or more than supplierStock
    assert.equal(validatePoLineAgainstSupplierStock(10, 100, "discontinued").ok, false);
    assert.equal(validatePoLineAgainstSupplierStock(1, 0, "available").ok, false);
    assert.equal(validatePoLineAgainstSupplierStock(25, 20, "available").ok, false);
    assert.equal(validatePoLineAgainstSupplierStock(20, 20, "available").ok, true);

    // Supplier delivery allowed only when confirmed or waiting backorder
    assert.equal(canSupplierStartDelivery({ status: "supplier_confirmed" }).allowed, true);
    assert.equal(canSupplierStartDelivery({ status: "received_partial" }).allowed, true);
    assert.equal(canSupplierStartDelivery({ status: "draft" }).allowed, false);
    assert.equal(canSupplierStartDelivery({ status: "sent" }).allowed, false);
    assert.equal(canSupplierStartDelivery({ status: "received" }).allowed, false);
  });

  it("BR-SHP-06 & EC-SHP-06: splits multi-line PO receiving into good (+stock), defective (0 stock), backorder or close_short", () => {
    const po: PurchaseOrder = {
      id: "po-test-1",
      code: "PO-202611-901",
      supplierName: "Công ty TNHH Royal Canin Việt Nam",
      status: "received_at_dock",
      createdAt: "2026-11-20",
      expectedDate: "2026-11-23",
      lines: [
        {
          productId: "prod-1",
          productName: "Hạt NutriPet hữu cơ đa loài (2kg)",
          quantity: 20,
          confirmedQuantity: 20,
          unitCost: 220000,
        },
        {
          productId: "prod-11",
          productName: "Tháp trụ cào móng gỗ sồi",
          quantity: 10,
          confirmedQuantity: 10,
          unitCost: 550000,
        },
      ],
    };

    // Over-limit validation must fail
    const over = computePoMultiLineReceiveOutcome(
      po,
      [{ productId: "prod-1", batchGoodQty: 18, batchDefectiveQty: 5 }],
      "wait_backorder"
    );
    assert.equal(over.ok, false);

    // Round 1 partial delivery with defective items -> wait_backorder
    const round1 = computePoMultiLineReceiveOutcome(
      po,
      [
        { productId: "prod-1", batchGoodQty: 12, batchDefectiveQty: 2 },
        { productId: "prod-11", batchGoodQty: 10, batchDefectiveQty: 0 },
      ],
      "wait_backorder"
    );
    assert.equal(round1.ok, true);
    assert.equal(round1.nextStatus, "received_partial");
    assert.equal(round1.totalBatchGood, 22);
    assert.equal(round1.totalBatchDefective, 2);
    assert.equal(round1.totalRemainingAfter, 6);

    // Round 2 backorder completion -> received
    const poRound2: PurchaseOrder = {
      ...po,
      status: round1.nextStatus,
      lines: round1.updatedLines,
    };
    const round2 = computePoMultiLineReceiveOutcome(
      poRound2,
      [
        { productId: "prod-1", batchGoodQty: 6, batchDefectiveQty: 0 },
        { productId: "prod-11", batchGoodQty: 0, batchDefectiveQty: 0 },
      ],
      "wait_backorder"
    );
    assert.equal(round2.ok, true);
    assert.equal(round2.nextStatus, "received");
    assert.equal(round2.totalRemainingAfter, 0);
    assert.equal(round2.updatedLines[0].receivedQuantity, 18);
    assert.equal(round2.updatedLines[0].receivedDefectiveQuantity, 2);

    // Close short option closes PO immediately despite shortage
    const closeShort = computePoMultiLineReceiveOutcome(
      po,
      [
        { productId: "prod-1", batchGoodQty: 15, batchDefectiveQty: 1 },
        { productId: "prod-11", batchGoodQty: 8, batchDefectiveQty: 0 },
      ],
      "close_short"
    );
    assert.equal(closeShort.ok, true);
    assert.equal(closeShort.nextStatus, "closed_short");
    assert.equal(closeShort.totalRemainingAfter, 6);
  });

  it("BR-SHP-07, EC-SHP-07 & EC-SHP-08: calculates reorder formula excluding out-of-stock days & subtracting open POs", () => {
    const now = new Date("2026-11-25T10:00:00Z");
    const movements: StockMovementRecord[] = [
      {
        id: "m1",
        type: "sale",
        productId: "prod-1",
        productName: "Hạt NutriPet",
        quantityDelta: -10,
        rawQuantity: 10,
        beforeStock: 14,
        afterStock: 4,
        actorName: "QL",
        actorRole: "manager",
        createdAt: "2026-11-22T10:00:00Z",
      },
      {
        id: "m2",
        type: "usage",
        productId: "prod-1",
        productName: "Hạt NutriPet",
        quantityDelta: -4,
        rawQuantity: 4,
        beforeStock: 4,
        afterStock: 0, // out-of-stock day (1 day excluded)
        actorName: "BS",
        actorRole: "vet",
        createdAt: "2026-11-23T10:00:00Z",
      },
    ];

    const openPOs: PurchaseOrder[] = [
      {
        id: "po-open",
        code: "PO-OPEN-1",
        supplierName: "Công ty TNHH Royal Canin Việt Nam",
        status: "sent",
        createdAt: "2026-11-24",
        expectedDate: "2026-11-27",
        lines: [
          {
            productId: "prod-1",
            productName: "Hạt NutriPet",
            quantity: 5,
            unitCost: 220000,
          },
        ],
      },
      {
        id: "po-draft-ignored",
        code: "PO-DRAFT-1",
        supplierName: "Công ty TNHH Royal Canin Việt Nam",
        status: "draft", // draft PO must NOT count as in-transit
        createdAt: "2026-11-24",
        expectedDate: "2026-11-28",
        lines: [
          {
            productId: "prod-1",
            productName: "Hạt NutriPet",
            quantity: 50,
            unitCost: 220000,
          },
        ],
      },
    ];

    assert.equal(computeInTransitPoQuantity("prod-1", openPOs), 5);

    const sug = computeProductReorderSuggestion({
      product: SAMPLE_PRODUCTS[0], // stock = 4
      movements,
      purchaseOrders: openPOs,
      supplierName: "Công ty TNHH Royal Canin Việt Nam",
      leadTimeDays: 3,
      periodDays: 14,
      reserveDays: 7,
      now,
    });

    // inStockDays = 14 - 1 = 13; totalConsumed = 14; velocity = 14/13 ≈ 1.0769
    // targetStock = ceil(1.0769 * (3 + 7)) = ceil(10.769) = 11
    // suggested = max(0, 11 - 4 (stock) - 5 (inTransit)) = 2
    assert.equal(sug.inStockDays, 13);
    assert.equal(sug.totalConsumedQty, 14);
    assert.equal(sug.targetStock, 11);
    assert.equal(sug.inTransitQty, 5);
    assert.equal(sug.suggestedQty, 2);
    assert.equal(sug.needsReorder, true);

    // Hidden products must NEVER trigger reorder suggestions
    const hiddenSug = computeProductReorderSuggestion({
      product: SAMPLE_PRODUCTS[3],
      movements,
      purchaseOrders: [],
      supplierName: "Petcare Accessories Co.",
      leadTimeDays: 4,
      periodDays: 14,
      reserveDays: 7,
      now,
    });
    assert.equal(hiddenSug.suggestedQty, 0);
    assert.equal(hiddenSug.needsReorder, false);

    // Batch grouping by supplier
    const grouped = groupReorderProductsBySupplier(SAMPLE_PRODUCTS, {
      "prod-1": sug,
      "prod-hidden": hiddenSug,
    });
    assert.equal(grouped.length, 1);
    assert.equal(grouped[0].supplierName, "Công ty TNHH Royal Canin Việt Nam");
    assert.equal(grouped[0].items.length, 1);
  });

  it("migrates legacy p-seed-1..3 PO product IDs cleanly and infers fulfillment method", () => {
    const legacy: PurchaseOrder[] = [
      {
        id: "po-legacy",
        code: "PO-OLD",
        supplierName: "Công ty TNHH Royal Canin Việt Nam",
        status: "sent",
        createdAt: "2026-11-01",
        expectedDate: "2026-11-05",
        lines: [
          {
            productId: "p-seed-1",
            productName: "Legacy item",
            quantity: 10,
            unitCost: 100000,
          },
        ],
      },
    ];
    const migrated = migrateLegacySeedPurchaseOrders(legacy);
    assert.equal(migrated.changed, true);
    assert.equal(migrated.migrated[0].lines[0].productId, "prod-1");

    assert.equal(
      inferOrderFulfillmentMethod({
        shippingAddress: "Nhận trực tiếp tại quầy phòng khám Animora",
      }),
      "pickup"
    );
    assert.equal(
      inferOrderFulfillmentMethod({
        shippingAddress: "45 Lê Lợi, Quận 1",
      }),
      "delivery"
    );
  });

  it("records detailed PO lifecycle logs across adjustment, short count, backorder delivery, and close_short", () => {
    let po: PurchaseOrder = {
      id: "po-log-1",
      code: "PO-202611-099",
      supplierName: "Công ty TNHH Royal Canin Việt Nam",
      status: "sent",
      createdAt: "2026-11-25",
      sentAt: "2026-11-25",
      expectedDate: "2026-11-28",
      lines: [
        {
          productId: "prod-2",
          productName: "Hạt cá hồi hữu cơ Animora Royal cho mèo (1.5kg)",
          quantity: 10,
          confirmedQuantity: 10,
          unitCost: 191750,
        },
      ],
      lifecycleLogs: [
        createPoLogEntry({
          type: "sent",
          at: "2026-11-25T09:00:00",
          actor: "Quản lý kho",
          actorRole: "manager",
          title: "Gửi đơn đặt hàng tới NCC",
        }),
      ],
    };

    // Batch 1 arrives & counts short (9 good, 0 defective, 1 missing -> wait_backorder)
    po = { ...po, status: "received_at_dock" };
    assert.equal(getNextPoBatchNumber(po), 1);

    const b1Inputs = [{ productId: "prod-2", batchGoodQty: 9, batchDefectiveQty: 0 }];
    const b1Outcome = computePoMultiLineReceiveOutcome(po, b1Inputs, "wait_backorder");
    assert.equal(b1Outcome.nextStatus, "received_partial");

    const b1Log = buildReceiveBatchLogEntry(
      po,
      b1Inputs,
      b1Outcome,
      "Quản lý kho",
      "1 sản phẩm bị rách"
    );
    assert.equal(b1Log.type, "counted_short");
    assert.equal(b1Log.batchNo, 1);
    assert.equal(b1Log.note, "1 sản phẩm bị rách");
    assert.equal(b1Log.items?.[0].goodQty, 9);
    assert.equal(b1Log.items?.[0].remainingQty, 1);

    po = {
      ...po,
      status: b1Outcome.nextStatus,
      lines: b1Outcome.updatedLines,
      lifecycleLogs: appendPoLog(po, b1Log),
    };

    // Next batch must be Batch 2
    assert.equal(getNextPoBatchNumber(po), 2);

    // Supplier dispatches backorder Batch 2 -> Manager receives at dock -> completes Batch 2
    po = {
      ...po,
      status: "received_at_dock",
      lifecycleLogs: appendPoLog(
        po,
        createPoLogEntry({
          type: "backorder_delivering",
          at: "2026-11-26T08:30:00",
          actor: po.supplierName,
          actorRole: "supplier",
          batchNo: 2,
          title: "NCC xuất giao bù (Đợt 2)",
        })
      ),
    };

    const b2Inputs = [{ productId: "prod-2", batchGoodQty: 1, batchDefectiveQty: 0 }];
    const b2Outcome = computePoMultiLineReceiveOutcome(po, b2Inputs, "wait_backorder");
    assert.equal(b2Outcome.nextStatus, "received");

    const b2Log = buildReceiveBatchLogEntry(po, b2Inputs, b2Outcome, "Quản lý kho", "");
    assert.equal(b2Log.type, "counted_backorder");
    assert.equal(b2Log.batchNo, 2);
    assert.equal(b2Log.items?.[0].goodQty, 1);
    assert.equal(b2Log.items?.[0].remainingQty, 0);

    // Verify timestamp formatting with HH:mm
    assert.equal(formatPoLogTimestamp("2026-11-25T09:05:00"), "09:05 · 25-11-2026");
    assert.equal(formatPoLogTimestamp("2026-11-25"), "25-11-2026");

    // Verify legacy PO migration converts legacy supplier_adjusted -> supplier_confirmed & reconstructs clean logs
    const legacyAdjustedPo = {
      id: "po-legacy-adj",
      code: "PO-202611-011",
      supplierName: "Công ty TNHH Royal Canin Việt Nam",
      status: "supplier_adjusted",
      createdAt: "2026-11-15",
      expectedDate: "2026-11-19",
      lines: [
        {
          productId: "prod-vac-04",
          productName: "Vắc-xin Nobivac KC",
          quantity: 18,
          confirmedQuantity: 18,
          unitCost: 191750,
        },
      ],
    } as unknown as PurchaseOrder;
    const migratedLegacy = migrateLegacySeedPurchaseOrders([legacyAdjustedPo]);
    assert.equal(migratedLegacy.changed, true);
    assert.equal(migratedLegacy.migrated[0].status, "supplier_confirmed");

    const reconstructed = getEffectivePoLogs(migratedLegacy.migrated[0]);
    assert.ok(
      reconstructed.some((l) => l.type === "supplier_confirmed"),
      "Migrated PO must reconstruct supplier_confirmed log"
    );
  });
});
