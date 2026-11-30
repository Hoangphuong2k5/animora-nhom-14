// Author: ToanNgoDev & Animora Team (Group 14)
import { AppDataSource } from '../config/data-source.js';

export class ManagerRepository {
  constructor(dataSource = AppDataSource) {
    this.dataSource = dataSource;
  }

  async runTransaction(callback) {
    if (typeof this.dataSource?.createQueryRunner === 'function') {
      const queryRunner = this.dataSource.createQueryRunner();
      await queryRunner.connect();
      await queryRunner.startTransaction();
      try {
        const result = await callback(queryRunner.manager);
        await queryRunner.commitTransaction();
        return result;
      } catch (err) {
        if (queryRunner.isTransactionActive) {
          await queryRunner.rollbackTransaction();
        }
        throw err;
      } finally {
        await queryRunner.release();
      }
    }
    return await this.dataSource.transaction(callback);
  }

  // ==========================================
  // MODULE 1: SUBORDINATE STAFF & SALARY
  // ==========================================

  async findSubordinateStaff(manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sp.staff_id,
        sp.user_id,
        sp.staff_code,
        sp.staff_role,
        sp.employment_type,
        sp.specialization,
        sp.current_salary,
        sp.is_active,
        sp.created_at,
        u.full_name,
        u.email,
        u.phone_number,
        (
          SELECT COUNT(DISTINCT ai.appointment_id)
          FROM dbo.appointment_items ai
          JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
          WHERE ai.assigned_staff_user_id = sp.user_id
            AND a.appointment_status = N'COMPLETED'
            AND MONTH(a.scheduled_date) = MONTH(SYSDATETIME())
            AND YEAR(a.scheduled_date) = YEAR(SYSDATETIME())
        ) AS current_month_completed_shifts
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.staff_role IN (N'BS', N'NVCS', N'LT')
      ORDER BY sp.staff_role, sp.staff_code ASC;
    `;
    return await mgr.query(query);
  }

  async findStaffProfileByUserId(userId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sp.staff_id,
        sp.user_id,
        sp.staff_code,
        sp.staff_role,
        sp.employment_type,
        sp.specialization,
        sp.current_salary,
        sp.is_active,
        u.full_name,
        u.email,
        u.phone_number
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.user_id = @0;
    `;
    const rows = await mgr.query(query, [userId]);
    return rows[0] || null;
  }

  async updateStaffSalary(targetUserId, newSalary, reason, changedByUserId) {
    return await this.runTransaction(async (mgr) => {
      // 1. Lấy thông tin lương cũ
      const oldRes = await mgr.query(
        `SELECT current_salary, staff_role 
         FROM dbo.staff_profiles WITH (UPDLOCK, ROWLOCK)
         WHERE user_id = @0`,
        [targetUserId]
      );

      if (!oldRes || !oldRes.length) {
        throw new Error('STAFF_PROFILE_NOT_FOUND');
      }

      const oldSalary = oldRes[0].current_salary;

      // 2. Cập nhật current_salary trong staff_profiles
      await mgr.query(
        `UPDATE dbo.staff_profiles
         SET current_salary = @0,
             updated_at = SYSDATETIME()
         WHERE user_id = @1`,
        [newSalary, targetUserId]
      );

      // 3. Ghi nhật ký vào salary_audit_logs (bảo vệ bằng constraint target_user_id <> changed_by_user_id)
      const auditRes = await mgr.query(
        `INSERT INTO dbo.salary_audit_logs (
           target_user_id,
           old_salary,
           new_salary,
           reason,
           changed_by_user_id,
           created_at
         )
         OUTPUT INSERTED.salary_log_id, INSERTED.created_at
         VALUES (@0, @1, @2, @3, @4, SYSDATETIME())`,
        [targetUserId, oldSalary, newSalary, reason, changedByUserId]
      );

      return {
        salaryLogId: auditRes[0]?.salary_log_id,
        targetUserId,
        oldSalary,
        newSalary,
        reason,
        changedByUserId,
        createdAt: auditRes[0]?.created_at,
      };
    });
  }

  async getSalaryAuditLogs(targetUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sal.salary_log_id,
        sal.target_user_id,
        sal.old_salary,
        sal.new_salary,
        sal.reason,
        sal.changed_by_user_id,
        sal.created_at,
        target_u.full_name AS target_name,
        actor_u.full_name AS changed_by_name
      FROM dbo.salary_audit_logs sal
      JOIN dbo.users target_u ON sal.target_user_id = target_u.user_id
      JOIN dbo.users actor_u ON sal.changed_by_user_id = actor_u.user_id
      WHERE sal.target_user_id = @0
      ORDER BY sal.created_at DESC;
    `;
    return await mgr.query(query, [targetUserId]);
  }

  // ==========================================
  // MODULE 2: LEAVE & EMERGENCY REASSIGNMENT
  // ==========================================

  async findLeaveRequests({ category, status, limit = 50, offset = 0 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    let whereClauses = [];
    let params = [];
    let paramIndex = 0;

    if (category) {
      whereClauses.push(`lr.leave_category = @${paramIndex++}`);
      params.push(category);
    }
    if (status) {
      whereClauses.push(`lr.leave_status = @${paramIndex++}`);
      params.push(status);
    }

    const whereStr = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const query = `
      SELECT 
        lr.leave_request_id,
        lr.staff_user_id,
        lr.staff_role,
        lr.leave_date,
        lr.leave_category,
        lr.leave_reason_group,
        lr.reason_detail,
        lr.is_over_quota_unpaid,
        lr.blocks_booking_slots,
        lr.leave_status,
        lr.affected_appointments_count,
        lr.review_note,
        lr.created_by_user_id,
        lr.reviewed_by_user_id,
        lr.reviewed_at,
        lr.created_at,
        u.full_name AS staff_name,
        u.email AS staff_email,
        creator.full_name AS created_by_name,
        reviewer.full_name AS reviewed_by_name
      FROM dbo.leave_requests lr
      JOIN dbo.users u ON lr.staff_user_id = u.user_id
      JOIN dbo.users creator ON lr.created_by_user_id = creator.user_id
      LEFT JOIN dbo.users reviewer ON lr.reviewed_by_user_id = reviewer.user_id
      ${whereStr}
      ORDER BY lr.created_at DESC
      OFFSET ${Number(offset)} ROWS FETCH NEXT ${Number(limit)} ROWS ONLY;
    `;
    return await mgr.query(query, params);
  }

  async findLeaveRequestById(id, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        lr.*,
        u.full_name AS staff_name,
        u.email AS staff_email
      FROM dbo.leave_requests lr
      JOIN dbo.users u ON lr.staff_user_id = u.user_id
      WHERE lr.leave_request_id = @0;
    `;
    const rows = await mgr.query(query, [id]);
    return rows[0] || null;
  }

  async countStaffApprovedLeavesInMonth(staffUserId, year, month, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT COUNT(1) AS approved_days
      FROM dbo.leave_requests
      WHERE staff_user_id = @0
        AND leave_status = N'APPROVED'
        AND YEAR(leave_date) = @1
        AND MONTH(leave_date) = @2;
    `;
    const rows = await mgr.query(query, [staffUserId, year, month]);
    return rows[0]?.approved_days || 0;
  }

  async findAvailablePeersForDate(role, dateStr, excludeUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        sp.user_id,
        sp.staff_code,
        u.full_name,
        (
          SELECT COUNT(1)
          FROM dbo.appointment_items ai
          JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
          WHERE ai.assigned_staff_user_id = sp.user_id
            AND a.scheduled_date = @1
            AND a.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW')
        ) AS current_shifts_count
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      WHERE sp.staff_role = @0
        AND sp.is_active = 1
        AND sp.user_id <> @2
        AND sp.user_id NOT IN (
          SELECT staff_user_id 
          FROM dbo.leave_requests 
          WHERE leave_date = @1 
            AND leave_status = N'APPROVED'
        )
      ORDER BY current_shifts_count ASC, sp.staff_code ASC;
    `;
    return await mgr.query(query, [role, dateStr, excludeUserId]);
  }

  async approvePlannedLeave(leaveRequestId, qlUserId, reviewNote) {
    return await this.runTransaction(async (mgr) => {
      const leaveRes = await mgr.query(
        `SELECT * FROM dbo.leave_requests WITH (UPDLOCK, ROWLOCK) WHERE leave_request_id = @0`,
        [leaveRequestId]
      );

      if (!leaveRes || !leaveRes.length) throw new Error('LEAVE_REQUEST_NOT_FOUND');
      const leave = leaveRes[0];
      if (leave.leave_status !== 'PENDING') throw new Error('LEAVE_NOT_PENDING');

      // 1. Kiểm tra các ca tự gán (is_preferred_staff = 0) của nhân sự trong ngày nghỉ
      const items = await mgr.query(
        `SELECT 
           ai.appointment_item_id,
           ai.appointment_id,
           ai.assigned_staff_user_id,
           ai.is_preferred_staff
         FROM dbo.appointment_items ai
         JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
         WHERE ai.assigned_staff_user_id = @0
           AND a.scheduled_date = @1
           AND a.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW')`,
        [leave.staff_user_id, leave.leave_date]
      );

      const preferredItems = items.filter(it => it.is_preferred_staff);
      if (preferredItems.length > 0) {
        throw new Error('HAS_PREFERRED_STAFF_APPOINTMENT');
      }

      // 2. Tìm đồng nghiệp cùng role để chuyển ca
      let reallocatedCount = 0;
      if (items.length > 0) {
        const peers = await mgr.query(
          `SELECT 
             sp.user_id,
             sp.staff_code,
             (
               SELECT COUNT(1)
               FROM dbo.appointment_items ai2
               JOIN dbo.appointments a2 ON ai2.appointment_id = a2.appointment_id
               WHERE ai2.assigned_staff_user_id = sp.user_id
                 AND a2.scheduled_date = @1
                 AND a2.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW')
             ) AS shifts_count
           FROM dbo.staff_profiles sp
           WHERE sp.staff_role = @0
             AND sp.is_active = 1
             AND sp.user_id <> @2
             AND sp.user_id NOT IN (
               SELECT staff_user_id 
               FROM dbo.leave_requests 
               WHERE leave_date = @1 AND leave_status = N'APPROVED'
             )
           ORDER BY shifts_count ASC, sp.staff_code ASC`,
          [leave.staff_role, leave.leave_date, leave.staff_user_id]
        );

        if (!peers.length) {
          throw new Error('NO_AVAILABLE_PEER_TO_REALLOCATE');
        }

        // Chuyển ca tự gán cho peer ít ca nhất
        for (const item of items) {
          const targetPeer = peers[0];
          await mgr.query(
            `UPDATE dbo.appointment_items 
             SET assigned_staff_user_id = @0, updated_at = SYSDATETIME() 
             WHERE appointment_item_id = @1`,
            [targetPeer.user_id, item.appointment_item_id]
          );
          reallocatedCount++;
        }
      }

      // 3. Cập nhật trạng thái APPROVED cho leave_requests
      await mgr.query(
        `UPDATE dbo.leave_requests
         SET leave_status = N'APPROVED',
             affected_appointments_count = @0,
             reviewed_by_user_id = @1,
             reviewed_at = SYSDATETIME(),
             review_note = @2,
             updated_at = SYSDATETIME()
         WHERE leave_request_id = @3`,
        [reallocatedCount, qlUserId, reviewNote || null, leaveRequestId]
      );

      return { success: true, reallocatedCount };
    });
  }

  async rejectPlannedLeave(leaveRequestId, qlUserId, reviewNote) {
    const res = await this.dataSource.query(
      `UPDATE dbo.leave_requests
       SET leave_status = N'REJECTED',
           reviewed_by_user_id = @0,
           reviewed_at = SYSDATETIME(),
           review_note = @1,
           updated_at = SYSDATETIME()
       WHERE leave_request_id = @2
         AND leave_status = N'PENDING'`,
      [qlUserId, reviewNote || null, leaveRequestId]
    );
    return res && res.length !== 0;
  }

  async createEmergencyLeaveAggregate({
    staffUserId,
    staffRole,
    leaveDate,
    leaveReasonGroup,
    reasonDetail,
    isOverQuotaUnpaid,
    blocksBookingSlots,
    createdByUserId
  }) {
    return await this.runTransaction(async (mgr) => {
      // 1. Tạo bản ghi leave_requests
      const leaveRes = await mgr.query(
        `INSERT INTO dbo.leave_requests (
           staff_user_id,
           staff_role,
           leave_date,
           leave_category,
           leave_reason_group,
           reason_detail,
           is_over_quota_unpaid,
           blocks_booking_slots,
           leave_status,
           affected_appointments_count,
           created_by_user_id,
           reviewed_by_user_id,
           reviewed_at,
           created_at
         )
         OUTPUT INSERTED.leave_request_id, INSERTED.created_at
         VALUES (@0, @1, @2, N'EMERGENCY', @3, @4, @5, @6, N'APPROVED', 0, @7, @7, SYSDATETIME(), SYSDATETIME())`,
        [
          staffUserId,
          staffRole,
          leaveDate,
          leaveReasonGroup,
          reasonDetail,
          isOverQuotaUnpaid ? 1 : 0,
          blocksBookingSlots ? 1 : 0,
          createdByUserId,
        ]
      );

      const leaveRequestId = leaveRes[0]?.leave_request_id;

      // 2. Tìm tất cả items trong ngày của staff
      const items = await mgr.query(
        `SELECT 
           ai.appointment_item_id,
           ai.appointment_id,
           ai.assigned_staff_user_id,
           ai.is_preferred_staff,
           ai.line_final_amount,
           a.customer_id
         FROM dbo.appointment_items ai
         JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id
         WHERE ai.assigned_staff_user_id = @0
           AND a.scheduled_date = @1
           AND a.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW')`,
        [staffUserId, leaveDate]
      );

      const reassignments = [];

      // 3. Tìm đồng nghiệp cùng role để gán ca tự gán
      const peers = await mgr.query(
        `SELECT 
           sp.user_id,
           sp.staff_code,
           (
             SELECT COUNT(1)
             FROM dbo.appointment_items ai2
             JOIN dbo.appointments a2 ON ai2.appointment_id = a2.appointment_id
             WHERE ai2.assigned_staff_user_id = sp.user_id
               AND a2.scheduled_date = @1
               AND a2.appointment_status NOT IN (N'CANCELLED', N'NO_SHOW')
           ) AS current_shifts
         FROM dbo.staff_profiles sp
         WHERE sp.staff_role = @0
           AND sp.is_active = 1
           AND sp.user_id <> @2
           AND sp.user_id NOT IN (
             SELECT staff_user_id 
             FROM dbo.leave_requests 
             WHERE leave_date = @1 AND leave_status = N'APPROVED'
           )
         ORDER BY current_shifts ASC, sp.staff_code ASC`,
        [staffRole, leaveDate, staffUserId]
      );

      for (const item of items) {
        let option = 'PENDING_DECISION';
        let replacementId = null;

        if (!item.is_preferred_staff && peers.length > 0) {
          replacementId = peers[0].user_id;
          option = 'AUTO_REASSIGNED';

          await mgr.query(
            `UPDATE dbo.appointment_items 
             SET assigned_staff_user_id = @0, updated_at = SYSDATETIME() 
             WHERE appointment_item_id = @1`,
            [replacementId, item.appointment_item_id]
          );
        }

        const reassignRes = await mgr.query(
          `INSERT INTO dbo.emergency_leave_reassignments (
             leave_request_id,
             appointment_id,
             appointment_item_id,
             original_staff_user_id,
             is_preferred_staff,
             resolution_option,
             replacement_staff_id,
             customer_deadline_at,
             created_at
           )
           OUTPUT INSERTED.reassignment_id
           VALUES (@0, @1, @2, @3, @4, @5, @6, DATEADD(hour, 24, SYSDATETIME()), SYSDATETIME())`,
          [
            leaveRequestId,
            item.appointment_id,
            item.appointment_item_id,
            staffUserId,
            item.is_preferred_staff ? 1 : 0,
            option,
            replacementId,
          ]
        );

        reassignments.push({
          reassignmentId: reassignRes[0]?.reassignment_id,
          appointmentId: item.appointment_id,
          appointmentItemId: item.appointment_item_id,
          isPreferredStaff: item.is_preferred_staff,
          resolutionOption: option,
          replacementStaffId: replacementId,
        });
      }

      await mgr.query(
        `UPDATE dbo.leave_requests 
         SET affected_appointments_count = @0 
         WHERE leave_request_id = @1`,
        [items.length, leaveRequestId]
      );

      return {
        leaveRequestId,
        staffUserId,
        leaveDate,
        isOverQuotaUnpaid,
        affectedCount: items.length,
        reassignments,
      };
    });
  }

  async resolveReassignment({
    reassignmentId,
    resolutionOption,
    replacementStaffId,
    rescheduleDate,
    rescheduleStartTime,
    notes,
    qlUserId
  }) {
    return await this.runTransaction(async (mgr) => {
      const res = await mgr.query(
        `SELECT elr.*, ai.line_final_amount, a.customer_id
         FROM dbo.emergency_leave_reassignments elr
         JOIN dbo.appointment_items ai ON elr.appointment_item_id = ai.appointment_item_id
         JOIN dbo.appointments a ON elr.appointment_id = a.appointment_id
         WHERE elr.reassignment_id = @0`,
        [reassignmentId]
      );

      if (!res || !res.length) throw new Error('REASSIGNMENT_NOT_FOUND');
      const r = res[0];

      let waivedSurcharge = 0;
      let extraDiscount = 0;

      if (resolutionOption === 'PA1_REPLACE_STAFF') {
        if (r.is_preferred_staff) {
          waivedSurcharge = Number(r.line_final_amount) * 0.10;
        }
        extraDiscount = Number(r.line_final_amount) * 0.15;

        await mgr.query(
          `UPDATE dbo.appointment_items 
           SET assigned_staff_user_id = @0, updated_at = SYSDATETIME() 
           WHERE appointment_item_id = @1`,
          [replacementStaffId, r.appointment_item_id]
        );
      } else if (resolutionOption === 'PA2_RESCHEDULE_VOUCHER') {
        if (rescheduleDate) {
          await mgr.query(
            `UPDATE dbo.appointments 
             SET scheduled_date = @0, updated_at = SYSDATETIME() 
             WHERE appointment_id = @1`,
            [rescheduleDate, r.appointment_id]
          );
        }
      } else if (resolutionOption === 'CANCELLED_FULL_REFUND') {
        await mgr.query(
          `UPDATE dbo.appointments 
           SET appointment_status = N'CANCELLED', updated_at = SYSDATETIME() 
           WHERE appointment_id = @0`,
          [r.appointment_id]
        );
      }

      await mgr.query(
        `UPDATE dbo.emergency_leave_reassignments
         SET resolution_option = @0,
             replacement_staff_id = @1,
             waived_surcharge_amount = @2,
             extra_discount_amount = @3,
             handled_by_user_id = @4,
             handled_at = SYSDATETIME(),
             notes = @5
         WHERE reassignment_id = @6`,
        [
          resolutionOption,
          replacementStaffId || null,
          waivedSurcharge,
          extraDiscount,
          qlUserId,
          notes || null,
          reassignmentId,
        ]
      );

      return { success: true, resolutionOption, waivedSurcharge, extraDiscount };
    });
  }

  // ==========================================
  // MODULE 3: RESTORE HIDDEN PETS
  // ==========================================

  async findHiddenPets(manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        p.pet_id,
        p.customer_id,
        p.pet_name,
        p.species_id,
        ps.species_name,
        p.breed_id,
        pb.breed_name,
        p.gender,
        p.weight_kg,
        p.hidden_at,
        p.hidden_by_user_id,
        u.full_name AS customer_name,
        u.phone_number AS customer_phone
      FROM dbo.pets p
      JOIN dbo.customers c ON p.customer_id = c.customer_id
      JOIN dbo.users u ON c.user_id = u.user_id
      LEFT JOIN dbo.pet_species ps ON p.species_id = ps.species_id
      LEFT JOIN dbo.pet_breeds pb ON p.breed_id = pb.breed_id
      WHERE p.is_hidden = 1
      ORDER BY p.hidden_at DESC;
    `;
    return await mgr.query(query);
  }

  async restorePet(petId, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `UPDATE dbo.pets
       SET is_hidden = 0,
           restored_by_user_id = @0,
           restored_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE pet_id = @1
         AND is_hidden = 1;
       SELECT @@ROWCOUNT AS affected;`,
      [qlUserId, petId]
    );
    return rows && rows[0]?.affected > 0;
  }

  // ==========================================
  // MODULE 4: WAREHOUSE PROPOSALS & PURCHASE ORDERS
  // ==========================================

  async findProposals({ status, limit = 50, offset = 0 } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    let whereStr = '';
    let params = [];
    if (status) {
      whereStr = 'WHERE wp.proposal_status = @0';
      params.push(status);
    }

    const query = `
      SELECT 
        wp.*,
        p.product_name,
        s.supplier_name,
        doc.full_name AS doctor_name,
        ql.full_name AS reviewer_name
      FROM dbo.warehouse_proposals wp
      LEFT JOIN dbo.products p ON wp.product_id = p.product_id
      LEFT JOIN dbo.suppliers s ON wp.suggested_supplier_id = s.supplier_id
      JOIN dbo.users doc ON wp.proposed_by_doctor_id = doc.user_id
      LEFT JOIN dbo.users ql ON wp.reviewed_by_ql_id = ql.user_id
      ${whereStr}
      ORDER BY wp.created_at DESC
      OFFSET ${Number(offset)} ROWS FETCH NEXT ${Number(limit)} ROWS ONLY;
    `;
    return await mgr.query(query, params);
  }

  async reviewProposal(proposalId, status, reviewNote, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `UPDATE dbo.warehouse_proposals
       SET proposal_status = @0,
           reviewed_by_ql_id = @1,
           reviewed_at = SYSDATETIME(),
           review_note = @2
       WHERE proposal_id = @3
         AND proposal_status = N'PENDING';
       SELECT @@ROWCOUNT AS affected;`,
      [status, qlUserId, reviewNote || null, proposalId]
    );
    return rows && rows[0]?.affected > 0;
  }

  async createPurchaseOrderAggregate({
    supplierId,
    expectedDeliveryDate,
    items,
    note,
    qlUserId
  }) {
    return await this.runTransaction(async (mgr) => {
      const poCode = `PO-${Date.now().toString().slice(-8)}`;
      let totalAmount = 0;

      for (const item of items) {
        totalAmount += Number(item.orderedQuantity) * Number(item.unitCost);
      }

      const poRes = await mgr.query(
        `INSERT INTO dbo.purchase_orders (
           po_code,
           supplier_id,
           created_by_ql_id,
           po_status,
           expected_delivery_date,
           total_amount,
           created_at,
           updated_at
         )
         OUTPUT INSERTED.po_id, INSERTED.po_code
         VALUES (@0, @1, @2, N'DRAFT', @3, @4, SYSDATETIME(), SYSDATETIME())`,
        [poCode, supplierId, qlUserId, expectedDeliveryDate || null, totalAmount]
      );

      const poId = poRes[0]?.po_id;

      for (const it of items) {
        const lineTotal = Number(it.orderedQuantity) * Number(it.unitCost);
        await mgr.query(
          `INSERT INTO dbo.purchase_order_items (
             po_id,
             product_id,
             ordered_quantity,
             unit_cost,
             line_total,
             item_note
           )
           VALUES (@0, @1, @2, @3, @4, @5)`,
          [poId, it.productId, it.orderedQuantity, it.unitCost, lineTotal, it.itemNote || null]
        );
      }

      await mgr.query(
        `INSERT INTO dbo.purchase_order_status_history (po_id, old_status, new_status, changed_by_user_id, change_note, changed_at)
         VALUES (@0, NULL, N'DRAFT', @1, @2, SYSDATETIME())`,
        [poId, qlUserId, note || 'Khởi tạo PO bản nháp']
      );

      return {
        poId,
        poCode,
        supplierId,
        totalAmount,
        poStatus: 'DRAFT',
        itemCount: items.length,
      };
    });
  }

  async sendPurchaseOrder(poId, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `UPDATE dbo.purchase_orders
       SET po_status = N'SENT',
           sent_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE po_id = @0
         AND po_status = N'DRAFT';
       SELECT @@ROWCOUNT AS affected;`,
      [poId]
    );
    return rows && rows[0]?.affected > 0;
  }

  async acceptSupplierAdjustment(poId, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `UPDATE dbo.purchase_orders
       SET ql_accepted_adjustment_by = @0,
           ql_accepted_adjustment_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE po_id = @1
         AND supplier_has_adjustment = 1;
       SELECT @@ROWCOUNT AS affected;`,
      [qlUserId, poId]
    );
    return rows && rows[0]?.affected > 0;
  }

  async receivePurchaseOrder(poId, qlUserId, manager = null) {
    const mgr = manager || this.dataSource;
    const rows = await mgr.query(
      `UPDATE dbo.purchase_orders
       SET po_status = N'RECEIVED',
           received_at = SYSDATETIME(),
           updated_at = SYSDATETIME()
       WHERE po_id = @0
         AND po_status IN (N'SENT', N'SUPPLIER_CONFIRMED', N'SUPPLIER_ADJUSTED', N'SHIPPING', N'SUPPLIER_RESPONDED', N'SHIPPED');
       SELECT @@ROWCOUNT AS affected;`,
      [poId]
    );
    return rows && rows[0]?.affected > 0;
  }

  async stockPurchaseOrder(poId, itemsData, qlUserId) {
    return await this.runTransaction(async (mgr) => {
      const poRes = await mgr.query(
        `SELECT po_status, po_code FROM dbo.purchase_orders WITH (UPDLOCK, ROWLOCK) WHERE po_id = @0`,
        [poId]
      );

      if (!poRes || !poRes.length) throw new Error('PO_NOT_FOUND');
      const po = poRes[0];
      if (po.po_status !== 'RECEIVED') throw new Error('PO_NOT_RECEIVED');

      for (const item of itemsData) {
        await mgr.query(
          `UPDATE dbo.purchase_order_items
           SET received_good_quantity = @0,
               received_defective_quantity = @1,
               item_note = @2
           WHERE po_id = @3 AND product_id = @4`,
          [
            item.receivedGoodQuantity,
            item.receivedDefectiveQuantity || 0,
            item.itemNote || null,
            poId,
            item.productId,
          ]
        );

        // Lấy tồn hiện tại
        const prod = await mgr.query(
          'SELECT stock_quantity FROM dbo.products WITH (UPDLOCK, ROWLOCK) WHERE product_id = @0',
          [item.productId]
        );
        let currentStock = prod[0]?.stock_quantity || 0;

        if (item.receivedGoodQuantity > 0) {
          const stockBefore = currentStock;
          const stockAfter = stockBefore + item.receivedGoodQuantity;

          await mgr.query(
            `INSERT INTO dbo.stock_movements (
               product_id,
               movement_type,
               quantity_delta,
               defective_quantity_delta,
               stock_before,
               stock_after,
               reference_type,
               reference_id,
               reason,
               created_by_user_id,
               created_at
             )
             VALUES (@0, N'IMPORT', @1, 0, @2, @3, N'PURCHASE_ORDER', @4, N'Nhập kho PO ' + @5, @6, SYSDATETIME())`,
            [item.productId, item.receivedGoodQuantity, stockBefore, stockAfter, poId, po.po_code, qlUserId]
          );

          await mgr.query(
            `UPDATE dbo.products 
             SET stock_quantity = @0, updated_at = SYSDATETIME() 
             WHERE product_id = @1`,
            [stockAfter, item.productId]
          );

          currentStock = stockAfter;
        }

        if (item.receivedDefectiveQuantity > 0) {
          await mgr.query(
            `INSERT INTO dbo.stock_movements (
               product_id,
               movement_type,
               quantity_delta,
               defective_quantity_delta,
               stock_before,
               stock_after,
               reference_type,
               reference_id,
               reason,
               created_by_user_id,
               created_at
             )
             VALUES (@0, N'DEFECTIVE_RETURN', 0, @1, @2, @2, N'PURCHASE_ORDER', @3, N'Hàng lỗi từ PO ' + @4, @5, SYSDATETIME())`,
            [item.productId, item.receivedDefectiveQuantity, currentStock, poId, po.po_code, qlUserId]
          );
        }
      }

      await mgr.query(
        `UPDATE dbo.purchase_orders 
         SET po_status = N'STOCKED', stocked_at = SYSDATETIME(), updated_at = SYSDATETIME() 
         WHERE po_id = @0`,
        [poId]
      );

      return { success: true, poId, status: 'STOCKED' };
    });
  }

  // ==========================================
  // MODULE 5: 3 CORE DASHBOARDS
  // ==========================================

  async getServiceRevenueReport({ startDate, endDate } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    let whereClauses = [];
    let params = [];
    let pIdx = 0;

    if (startDate) {
      whereClauses.push(`CAST(inv.issued_at AS DATE) >= @${pIdx++}`);
      params.push(startDate);
    }
    if (endDate) {
      whereClauses.push(`CAST(inv.issued_at AS DATE) <= @${pIdx++}`);
      params.push(endDate);
    }

    const whereStr = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const query = `
      SELECT 
        a.booking_channel,
        COUNT(DISTINCT inv.invoice_id) AS total_invoices,
        SUM(inv.grand_total) AS total_revenue
      FROM dbo.invoices inv
      JOIN dbo.appointments a ON inv.appointment_id = a.appointment_id
      ${whereStr}
      GROUP BY a.booking_channel;
    `;
    const rows = await mgr.query(query, params);

    let onlineRevenue = 0;
    let counterRevenue = 0;

    for (const row of rows) {
      if (row.booking_channel === 'ONLINE') onlineRevenue = Number(row.total_revenue || 0);
      if (row.booking_channel === 'COUNTER') counterRevenue = Number(row.total_revenue || 0);
    }

    return {
      onlineRevenue,
      counterRevenue,
      totalRevenue: onlineRevenue + counterRevenue,
      details: rows,
    };
  }

  async getDoctorPerformanceReport({ month, year } = {}, manager = null) {
    const mgr = manager || this.dataSource;
    const m = month || new Date().getMonth() + 1;
    const y = year || new Date().getFullYear();

    const query = `
      SELECT 
        sp.user_id,
        sp.staff_code,
        sp.staff_role,
        u.full_name,
        COUNT(CASE WHEN a.appointment_status = N'COMPLETED' THEN 1 END) AS completed_appointments_count,
        COUNT(CASE WHEN a.appointment_status = N'NO_SHOW' THEN 1 END) AS no_show_count,
        COUNT(a.appointment_id) AS total_assigned_count
      FROM dbo.staff_profiles sp
      JOIN dbo.users u ON sp.user_id = u.user_id
      LEFT JOIN dbo.appointment_items ai ON sp.user_id = ai.assigned_staff_user_id
      LEFT JOIN dbo.appointments a ON ai.appointment_id = a.appointment_id 
        AND MONTH(a.scheduled_date) = @0 
        AND YEAR(a.scheduled_date) = @1
      WHERE sp.staff_role IN (N'BS', N'NVCS')
      GROUP BY sp.user_id, sp.staff_code, sp.staff_role, u.full_name
      ORDER BY sp.staff_role, completed_appointments_count DESC;
    `;
    return await mgr.query(query, [m, y]);
  }

  async getInventoryReorderReport(manager = null) {
    const mgr = manager || this.dataSource;
    const query = `
      SELECT 
        p.product_id,
        p.product_name,
        p.sku,
        p.stock_quantity,
        p.requires_prescription,
        ISNULL(SUM(CASE WHEN sm.movement_type IN (N'SALE', N'USAGE') THEN ABS(sm.quantity_delta) ELSE 0 END), 0) AS total_consumed_30d,
        CAST(ISNULL(SUM(CASE WHEN sm.movement_type IN (N'SALE', N'USAGE') THEN ABS(sm.quantity_delta) ELSE 0 END), 0) / 30.0 AS DECIMAL(10,2)) AS daily_velocity,
        CASE 
          WHEN (CAST(ISNULL(SUM(CASE WHEN sm.movement_type IN (N'SALE', N'USAGE') THEN ABS(sm.quantity_delta) ELSE 0 END), 0) / 30.0 AS DECIMAL(10,2)) * 10 - p.stock_quantity) > 0 
          THEN CEILING(CAST(ISNULL(SUM(CASE WHEN sm.movement_type IN (N'SALE', N'USAGE') THEN ABS(sm.quantity_delta) ELSE 0 END), 0) / 30.0 AS DECIMAL(10,2)) * 10 - p.stock_quantity)
          ELSE 0 
        END AS suggested_reorder_quantity
      FROM dbo.products p
      LEFT JOIN dbo.stock_movements sm ON p.product_id = sm.product_id 
        AND sm.created_at >= DATEADD(day, -30, SYSDATETIME())
      GROUP BY p.product_id, p.product_name, p.sku, p.stock_quantity, p.requires_prescription
      ORDER BY suggested_reorder_quantity DESC, daily_velocity DESC;
    `;
    return await mgr.query(query);
  }
}

export const managerRepository = new ManagerRepository();
export default managerRepository;
