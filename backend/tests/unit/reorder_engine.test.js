import {
  computeInventoryReorderReport,
  reconstructPeriodConsumption,
  toUtc7DateKey,
} from '../../src/utils/reorderEngine.js';

describe('SSOT Reorder Engine (BR-RST-01..12 / EC-RST-01..14)', () => {
  const FIXED_NOW = new Date('2026-11-28T10:00:00+07:00');

  const baseSettings = [
    { setting_key: 'inventory.reorder_default_period_days', setting_value: '14' },
    { setting_key: 'inventory.reorder_default_reserve_days', setting_value: '7' },
    { setting_key: 'inventory.default_min_stock_rx', setting_value: '5' },
    { setting_key: 'inventory.default_min_stock_retail', setting_value: '3' },
  ];

  test('EC-RST-01: Cold-start retail/rx below min_stock_threshold triggers CRITICAL reorder even with 0 consumption', () => {
    const res = computeInventoryReorderReport({
      products: [
        {
          product_id: 22,
          sku: 'SKU-VAC-04',
          product_code: 'PRD-VAC04',
          product_name: 'Vắc-xin Nobivac KC',
          product_type: 'VACCINE',
          requires_prescription: true,
          stock_quantity: 2,
          min_stock_threshold: 5,
          lead_time_days: 2,
          safety_stock_days: 7,
          default_supplier_id: 2,
          supplier_name: 'Vemedim',
          supplier_is_active: true,
          supplier_available_stock: 15,
          supplier_unit_cost: 150000,
          supply_status: 'LOW_STOCK',
          is_hidden: false,
        },
      ],
      movements: [],
      openPoItems: [],
      openDraftPoItems: [],
      approvedProposals: [],
      settingsRows: baseSettings,
      now: FIXED_NOW,
    });

    const row = res.items[0];
    expect(row.target_stock).toBe(5);
    expect(row.formula_suggested_qty).toBe(3);
    expect(row.suggested_reorder_qty).toBe(3);
    expect(row.reorder_status).toBe('CRITICAL');
    expect(row.needs_reorder).toBe(true);
    expect(res.summary.critical_count).toBe(1);
  });

  test('EC-RST-02: Consecutive out-of-stock days (no movements) are excluded via end-of-day reconstruction', () => {
    // 14-day window ending 2026-11-28:
    // Out of stock from day 1..12 (stock = 0), imported +10 on 2026-11-27, sold -4 on 2026-11-27 and -2 on 2026-11-28 -> current stock = 4
    const stats = reconstructPeriodConsumption({
      currentStock: 4,
      periodDays: 14,
      now: FIXED_NOW,
      movements: [
        { movement_type: 'IMPORT', quantity_delta: 10, created_at: '2026-11-27T09:00:00+07:00' },
        { movement_type: 'SALE', quantity_delta: -4, created_at: '2026-11-27T14:00:00+07:00' },
        { movement_type: 'SALE', quantity_delta: -2, created_at: '2026-11-28T09:00:00+07:00' },
      ],
    });

    expect(stats.soldQty).toBe(6);
    expect(stats.usedQty).toBe(0);
    expect(stats.inStockDays).toBe(2);
    expect(stats.outOfStockDays).toBe(12);
  });

  test('EC-RST-03: Out of stock entire period floors inStockDays to 1 (no division by zero) and uses min floor', () => {
    const res = computeInventoryReorderReport({
      products: [
        {
          product_id: 10,
          sku: 'SKU-ZERO',
          product_code: 'PRD-010',
          product_name: 'Hết hàng cả kỳ',
          product_type: 'RETAIL',
          stock_quantity: 0,
          min_stock_threshold: 4,
          lead_time_days: 3,
          safety_stock_days: 7,
          default_supplier_id: 1,
          supplier_name: 'Royal Canin',
          supplier_is_active: true,
          supplier_available_stock: 50,
          supplier_unit_cost: 100000,
          supply_status: 'AVAILABLE',
          is_hidden: false,
        },
      ],
      movements: [],
      settingsRows: baseSettings,
      now: FIXED_NOW,
    });

    expect(res.items[0].in_stock_days).toBe(1);
    expect(res.items[0].daily_velocity).toBe(0);
    expect(res.items[0].suggested_reorder_qty).toBe(4);
    expect(res.items[0].reorder_status).toBe('CRITICAL');
  });

  test('EC-RST-04, EC-RST-05, EC-RST-06: Open SHIPPING/PARTIALLY_STOCKED/SUPPLIER_ADJUSTED POs reduce suggestion accurately', () => {
    const res = computeInventoryReorderReport({
      products: [
        {
          product_id: 27,
          sku: 'SKU-PROD-15',
          product_code: 'PRD-015',
          product_name: 'Bộ dây dắt',
          product_type: 'RETAIL',
          stock_quantity: 2,
          min_stock_threshold: 5,
          lead_time_days: 4,
          safety_stock_days: 7,
          default_supplier_id: 3,
          supplier_name: 'Petcare',
          supplier_is_active: true,
          supplier_available_stock: 80,
          supplier_unit_cost: 185000,
          supply_status: 'AVAILABLE',
          is_hidden: false,
        },
      ],
      openPoItems: [
        // Ordered 20, supplier confirmed 12, received 6 good + 2 defective -> remaining in-transit = 4
        {
          product_id: 27,
          po_status: 'PARTIALLY_STOCKED',
          ordered_quantity: 20,
          supplier_confirmed_quantity: 12,
          received_good_quantity: 6,
          received_defective_quantity: 2,
        },
        // CLOSED_SHORT must NOT count
        {
          product_id: 27,
          po_status: 'CLOSED_SHORT',
          ordered_quantity: 10,
          received_good_quantity: 5,
          received_defective_quantity: 0,
        },
        // DRAFT must NOT count in inTransitQty
        {
          product_id: 27,
          po_status: 'DRAFT',
          ordered_quantity: 10,
          received_good_quantity: 0,
          received_defective_quantity: 0,
        },
      ],
      settingsRows: baseSettings,
      now: FIXED_NOW,
    });

    const row = res.items[0];
    expect(row.in_transit_qty).toBe(4);
    // target = 5, stock = 2, in_transit = 4 -> 5 - 2 - 4 = 0 -> IN_TRANSIT status
    expect(row.suggested_reorder_qty).toBe(0);
    expect(row.reorder_status).toBe('IN_TRANSIT');
    expect(res.summary.in_transit_count).toBe(1);
  });

  test('EC-RST-08 & EC-RST-09: Merges APPROVED RESTOCK doctor proposals via max(formula, proposal) and ignores linked_po_id', () => {
    const res = computeInventoryReorderReport({
      products: [
        {
          product_id: 8,
          sku: 'SKU-RX-02',
          product_code: 'PRD-RX02',
          product_name: 'Meloxicam',
          product_type: 'MEDICINE',
          requires_prescription: true,
          stock_quantity: 10,
          min_stock_threshold: 5,
          lead_time_days: 2,
          safety_stock_days: 7,
          default_supplier_id: 2,
          supplier_name: 'Vemedim',
          supplier_is_active: true,
          supplier_available_stock: 100,
          supplier_unit_cost: 115000,
          supply_status: 'AVAILABLE',
          is_hidden: false,
        },
      ],
      approvedProposals: [
        {
          proposal_id: 1,
          proposal_code: 'PRP-001',
          proposal_type: 'RESTOCK',
          proposal_status: 'APPROVED',
          product_id: 8,
          proposed_quantity: 12,
          linked_po_id: null,
          doctor_name: 'BS. Toàn',
        },
        {
          proposal_id: 2,
          proposal_code: 'PRP-002',
          proposal_type: 'RESTOCK',
          proposal_status: 'APPROVED',
          product_id: 8,
          proposed_quantity: 20,
          linked_po_id: 99, // Already linked -> ignored!
          doctor_name: 'BS. Thùy',
        },
      ],
      settingsRows: baseSettings,
      now: FIXED_NOW,
    });

    const row = res.items[0];
    expect(row.formula_suggested_qty).toBe(0);
    expect(row.approved_proposal_qty).toBe(12);
    expect(row.suggested_reorder_qty).toBe(12);
    expect(row.reorder_status).toBe('REORDER');
    expect(res.summary.approved_proposal_sku_count).toBe(1);
  });

  test('EC-RST-11, EC-RST-12, EC-RST-13: Hidden product excluded; open DRAFT PO flagged; DISCONTINUED supplier blocked', () => {
    const res = computeInventoryReorderReport({
      products: [
        {
          product_id: 1,
          sku: 'SKU-HIDDEN',
          product_code: 'PRD-H',
          product_name: 'Đã ngừng KD',
          product_type: 'RETAIL',
          stock_quantity: 0,
          min_stock_threshold: 5,
          is_hidden: true,
          default_supplier_id: 1,
          supplier_name: 'Royal Canin',
          supplier_is_active: true,
          supplier_available_stock: 50,
          supply_status: 'AVAILABLE',
        },
        {
          product_id: 2,
          sku: 'SKU-BLOCKED',
          product_code: 'PRD-B',
          product_name: 'NCC tạm ngưng',
          product_type: 'RETAIL',
          stock_quantity: 1,
          min_stock_threshold: 5,
          is_hidden: false,
          default_supplier_id: 1,
          supplier_name: 'Royal Canin',
          supplier_is_active: true,
          supplier_available_stock: 0,
          supply_status: 'DISCONTINUED',
        },
      ],
      openDraftPoItems: [
        { po_id: 50, po_code: 'PO-DRAFT-50', supplier_id: 1, product_id: 2, ordered_quantity: 4 },
      ],
      settingsRows: baseSettings,
      includeHidden: true,
      now: FIXED_NOW,
    });

    const hidden = res.items.find((i) => i.product_id === 1);
    const blocked = res.items.find((i) => i.product_id === 2);

    expect(hidden.suggested_reorder_qty).toBe(0);
    expect(hidden.needs_reorder).toBe(false);
    expect(hidden.reorder_status).toBe('HIDDEN');

    expect(blocked.suggested_reorder_qty).toBe(4);
    expect(blocked.supplier_can_fulfill).toBe(false);
    expect(blocked.supplier_shortfall).toBe(true);
    expect(blocked.open_draft_pos).toHaveLength(1);
    expect(blocked.open_draft_pos[0].po_code).toBe('PO-DRAFT-50');
    expect(res.summary.supplier_blocked_count).toBe(1);
  });

  test('EC-RST-14: UTC+7 date key handles early morning VN hours (00:00-07:00) without shifting to previous day', () => {
    // 2026-11-28 02:30+07:00 = 2026-11-27 19:30Z -> must stay 2026-11-28 in UTC+7
    expect(toUtc7DateKey('2026-11-27T19:30:00Z')).toBe('2026-11-28');
  });
});
