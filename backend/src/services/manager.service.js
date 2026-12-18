// Author: ToanNgoDev & Animora Team (Group 14)
import ApiError from '../utils/ApiError.js';
import { StatusCodes } from 'http-status-codes';
import { managerRepository } from '../repositories/manager.repository.js';
import { computeInventoryReorderReport } from '../utils/reorderEngine.js';
import { parseCalendarDate } from '../repositories/staff-leave.repository.js';
import settingsCacheService from './settings-cache.service.js';

export class ManagerService {
  constructor(repo = managerRepository) {
    this.repo = repo;
  }

  // ==========================================
  // MODULE 1: SUBORDINATE STAFF & SALARY
  // ==========================================

  async getSubordinateStaff() {
    return await this.repo.findSubordinateStaff();
  }

  async updateStaffSalary({ targetUserId, newSalary, reason, currentUserId }) {
    // 1. Chặn cứng quản lý tự sửa lương của chính mình
    if (Number(targetUserId) === Number(currentUserId)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Quy tắc hệ thống: Quản lý không được phép tự điều chỉnh mức lương của chính mình! Lương Quản lý do Admin/Kế toán quản lý ngoài hệ thống.'
      );
    }

    // 2. Kiểm tra nhân sự cấp dưới có hợp lệ không
    const profile = await this.repo.findStaffProfileByUserId(targetUserId);
    if (!profile) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy hồ sơ nhân sự của nhân viên cần điều chỉnh lương');
    }

    if (!['BS', 'NVCS', 'LT'].includes(profile.staff_role)) {
      throw new ApiError(
        StatusCodes.FORBIDDEN,
        `Chỉ cho phép điều chỉnh lương của nhân sự cấp dưới (BS, NVCS, LT). Vai trò hiện tại: ${profile.staff_role}`
      );
    }

    // 3. Thực hiện cập nhật trong transaction có log
    return await this.repo.updateStaffSalary(targetUserId, newSalary, reason, currentUserId);
  }

  async getSalaryAuditLogs(targetUserId) {
    const profile = await this.repo.findStaffProfileByUserId(targetUserId);
    if (!profile) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy hồ sơ nhân sự');
    }
    return await this.repo.getSalaryAuditLogs(targetUserId);
  }

  async getAllSalaryAuditLogs() {
    return await this.repo.getAllSalaryAuditLogs();
  }

  // ==========================================
  // MODULE 2: EXTRA SHIFTS, LEAVE & EMERGENCY REASSIGNMENT
  // ==========================================

  async getExtraShifts(filter) {
    return await this.repo.findExtraShifts(filter);
  }

  async createExtraShift({ staffUserId, workDate, startTime, endTime, shiftKind = 'EXTRA_SHIFT', reason, currentUserId }) {
    const profile = await this.repo.findStaffProfileByUserId(staffUserId);
    if (!profile || !profile.is_active) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy nhân sự hoạt động phù hợp');
    }
    if (!['BS', 'NVCS'].includes(profile.staff_role)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Ca bổ sung / Khóa khung giờ tạm chỉ áp dụng cho Bác sĩ thú y (BS) và Nhân viên Chăm sóc (NVCS), không áp dụng cho Lễ tân (LT)',
        'EXTRA_SHIFT_ROLE_FORBIDDEN'
      );
    }

    const normalizedShiftKind =
      String(shiftKind || 'EXTRA_SHIFT').trim().toUpperCase() === 'TEMP_LOCK'
        ? 'TEMP_LOCK'
        : 'EXTRA_SHIFT';

    const targetDate = parseCalendarDate(workDate);
    const nowUtc7 = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const todayStr = nowUtc7.toISOString().slice(0, 10);
    if (workDate < todayStr) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Không thể tạo ca bổ sung hoặc khóa khung giờ cho ngày trong quá khứ');
    }
    if (targetDate.getUTCDay() === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Phòng khám đóng cửa Chủ Nhật, không thể tạo ca bổ sung hoặc khóa slot');
    }

    const settings = await settingsCacheService.getSystemSettings();
    const parseMin = (t) => {
      const [h, m] = String(t).split(':').map(Number);
      return h * 60 + m;
    };
    const startMin = parseMin(startTime);
    const endMin = parseMin(endTime);

    if (startMin < settings.clinicWorkStartMin || endMin > settings.clinicWorkEndMin) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Khung giờ phải nằm gọn trong giờ hoạt động phòng khám (${settings.clinicWorkStartTime} - ${settings.clinicWorkEndTime})`
      );
    }
    if (endMin - startMin < 30) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Thời lượng khung giờ tối thiểu là 30 phút');
    }
    if (startMin < settings.clinicLunchEndMin && endMin > settings.clinicLunchStartMin) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Khung giờ không được trùng hoặc tràn vào giờ nghỉ trưa (${settings.clinicLunchStartTime} - ${settings.clinicLunchEndTime})`
      );
    }

    return await this.repo.createExtraShift({
      staffUserId,
      workDate,
      startTime: startTime.length === 5 ? `${startTime}:00` : startTime,
      endTime: endTime.length === 5 ? `${endTime}:00` : endTime,
      shiftKind: normalizedShiftKind,
      reason,
      createdByUserId: currentUserId,
    });
  }

  async deleteExtraShift({ extraShiftId, currentUserId = null }) {
    const deleted = await this.repo.deleteExtraShift(extraShiftId, currentUserId);
    if (!deleted) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy ca bổ sung cần xóa');
    }
    return { deleted: true, extraShiftId: Number(extraShiftId) };
  }

  async getLeaveRequests(filter) {
    return await this.repo.findLeaveRequests(filter);
  }

  async getEmergencyReassignments(filter) {
    return await this.repo.findEmergencyReassignments(filter);
  }

  async reviewPlannedLeave({ leaveRequestId, leaveStatus, reviewNote, currentUserId }) {
    const leave = await this.repo.findLeaveRequestById(leaveRequestId);
    if (!leave) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy đơn xin nghỉ phép');
    }

    if (leave.leave_status !== 'PENDING') {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        `Đơn nghỉ phép này đã được xử lý trước đó với trạng thái: ${leave.leave_status}`
      );
    }

    if (leaveStatus === 'APPROVED') {
      try {
        return await this.repo.approvePlannedLeave(leaveRequestId, currentUserId, reviewNote);
      } catch (err) {
        if (err.message === 'MONTHLY_LEAVE_QUOTA_EXCEEDED') {
          throw new ApiError(
            StatusCodes.CONFLICT,
            'Không thể duyệt nghỉ phép thường: Nhân sự đã dùng hết định mức tối đa 4 ngày nghỉ/tháng!',
            'MONTHLY_LEAVE_QUOTA_EXCEEDED'
          );
        }
        if (err.message === 'HAS_PREFERRED_STAFF_APPOINTMENT') {
          throw new ApiError(
            StatusCodes.CONFLICT,
            'Không thể duyệt đơn: Nhân sự đang có lịch hẹn được khách hàng chọn đích danh (+10%). Cần điều phối hoặc dời lịch trước khi duyệt!'
          );
        }
        if (err.message === 'NO_AVAILABLE_PEER_TO_REALLOCATE') {
          throw new ApiError(
            StatusCodes.CONFLICT,
            'Không thể duyệt đơn: Không tìm được đồng nghiệp cùng vai trò nào đang rảnh để thay thế các ca hẹn tự gán!'
          );
        }
        throw err;
      }
    } else {
      const rejected = await this.repo.rejectPlannedLeave(leaveRequestId, currentUserId, reviewNote);
      if (rejected === false) throw new ApiError(409, 'Trạng thái đơn nghỉ đã thay đổi', 'LEAVE_NOT_PENDING');
      return { success: true, leaveStatus: 'REJECTED' };
    }
  }

  async createEmergencyLeave({
    staffUserId,
    leaveDate,
    leaveReasonGroup = 'EMERGENCY',
    reasonDetail,
    replacementStaffNote = null,
    currentUserId,
  }) {
    // 1. Kiểm tra nhân sự (mở rộng cho cả LT kèm bắt buộc ghi người trực quầy thay thế)
    const profile = await this.repo.findStaffProfileByUserId(staffUserId);
    if (!profile || profile.is_active === false) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy thông tin nhân viên');
    }

    if (!['BS', 'NVCS', 'LT'].includes(profile.staff_role)) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Nghỉ đột xuất chỉ áp dụng cho Bác sĩ (BS), Nhân viên chăm sóc (NVCS) và Lễ tân (LT)');
    }

    const cleanReplacementNote = replacementStaffNote ? String(replacementStaffNote).trim() : null;
    if (profile.staff_role === 'LT' && (!cleanReplacementNote || cleanReplacementNote.length < 2)) {
      throw new ApiError(
        StatusCodes.BAD_REQUEST,
        'Khi tạo nghỉ đột xuất cho Lễ tân (LT), Quản lý bắt buộc nhập tên người trực quầy thay thế (replacementStaffNote)!',
        'REPLACEMENT_STAFF_NOTE_REQUIRED'
      );
    }

    // 2. Chặn ngày quá khứ & Chủ Nhật
    const nowUtc7 = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const todayStr = nowUtc7.toISOString().slice(0, 10);
    const targetDate = parseCalendarDate(leaveDate);
    if (targetDate.getUTCDay() === 0) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Phòng khám nghỉ cố định Chủ Nhật, không thể tạo đơn nghỉ đột xuất vào ngày này');
    }
    if (leaveDate < todayStr) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Không thể tạo đơn nghỉ đột xuất cho ngày trong quá khứ');
    }

    // 3. Kiểm tra hạn mức nghỉ phép động từ system_settings (mặc định 4 ngày/tháng)
    const settings = await settingsCacheService.getSystemSettings();
    const year = targetDate.getUTCFullYear();
    const month = targetDate.getUTCMonth() + 1;
    const approvedDays = await this.repo.countStaffApprovedLeavesInMonth(staffUserId, year, month);

    const isOverQuotaUnpaid = approvedDays >= settings.leaveMonthlyQuotaDays;
    const blocksBookingSlots = profile.staff_role !== 'LT';

    // 4. Tạo bản ghi và quét ca ảnh hưởng (với LT: blocksBookingSlots = false, không ảnh hưởng lịch BS/NVCS)
    return await this.repo.createEmergencyLeaveAggregate({
      staffUserId,
      staffRole: profile.staff_role,
      leaveDate,
      leaveReasonGroup,
      reasonDetail,
      replacementStaffNote: cleanReplacementNote,
      isOverQuotaUnpaid,
      blocksBookingSlots,
      createdByUserId: currentUserId,
    });
  }

  async resolveReassignment({
    reassignmentId,
    resolutionOption,
    replacementStaffId,
    rescheduleDate,
    rescheduleStartTime,
    notes,
    currentUserId,
    actorRole,
  }) {
    try {
      return await this.repo.resolveReassignment({
        reassignmentId,
        resolutionOption,
        replacementStaffId,
        rescheduleDate,
        rescheduleStartTime,
        notes,
        qlUserId: currentUserId,
        actorRole,
      });
    } catch (err) {
      if (err.message === 'REASSIGNMENT_NOT_FOUND') {
        throw new ApiError(
          StatusCodes.NOT_FOUND,
          'Không tìm thấy bản ghi điều phối nghỉ đột xuất cần xử lý',
          'REASSIGNMENT_NOT_FOUND'
        );
      }
      if (err.message === 'REASSIGNMENT_ALREADY_RESOLVED') {
        throw new ApiError(
          StatusCodes.CONFLICT,
          'Lịch hẹn này đã được điều phối trước đó, không thể xử lý lặp lại',
          'REASSIGNMENT_ALREADY_RESOLVED'
        );
      }
      throw err;
    }
  }

  // ==========================================
  // MODULE 3: BOOKINGS, PETS DIRECTORY, SUPPLIERS, INVOICES & RESTORE HIDDEN PETS
  // ==========================================

  async getAllBookings(filter) {
    return await this.repo.findAllBookings(filter);
  }

  async getAllPets(filter) {
    return await this.repo.findAllPets(filter);
  }

  async getSuppliers() {
    return await this.repo.findAllSuppliers();
  }

  async getInvoices(filter) {
    return await this.repo.findAllInvoices(filter);
  }

  async getManualLedgers(filter) {
    return await this.repo.findAllManualLedgers(filter);
  }

  async getHiddenPets() {
    return await this.repo.findHiddenPets();
  }

  async restorePet({ petId, reason = null, currentUserId }) {
    const success =
      reason !== undefined && reason !== null && String(reason).trim()
        ? await this.repo.restorePet(petId, currentUserId, String(reason).trim())
        : await this.repo.restorePet(petId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy thú cưng bị ẩn hoặc thú cưng đã được khôi phục trước đó');
    }
    return { success: true, petId, restoredAt: new Date().toISOString() };
  }

  async getCustomerNotes(customerId) {
    return await this.repo.findCustomerInternalNotes(customerId);
  }

  async addCustomerNote({ customerId, note, currentUserId }) {
    const trimmed = String(note || '').trim();
    if (trimmed.length < 3) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Ghi chú nội bộ phải có tối thiểu 3 ký tự');
    }
    return await this.repo.addCustomerInternalNote({
      customerId: Number(customerId),
      note: trimmed,
      qlUserId: Number(currentUserId),
    });
  }

  async getAuditLogs(filter) {
    return await this.repo.findManagerAuditLogs(filter);
  }

  // ==========================================
  // MODULE 4: PRODUCTS, PROPOSALS & PURCHASE ORDERS
  // ==========================================

  async getManagerProducts() {
    return await this.repo.findManagerProducts();
  }

  async getSupplierOfferings(filter = {}) {
    return await this.repo.findSupplierOfferings(filter);
  }

  async adoptSupplierProduct({ payload, currentUserId }) {
    try {
      return await this.repo.adoptSupplierProduct({
        payload,
        qlUserId: currentUserId,
      });
    } catch (err) {
      if (err.message === 'PRODUCT_NOT_FOUND') {
        throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy sản phẩm trong danh mục Nhà cung cấp');
      }
      if (err.message === 'PRODUCT_ALREADY_IN_CATALOG') {
        throw new ApiError(
          StatusCodes.CONFLICT,
          'Sản phẩm này đã có trong kho hiện tại của Animora!'
        );
      }
      if (err.message === 'SUPPLIER_PRODUCT_DISCONTINUED') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Không thể đưa vào kho vì Nhà cung cấp đã tạm ngưng cung ứng sản phẩm này!'
        );
      }
      throw err;
    }
  }

  async createManagerProduct({ payload, currentUserId }) {
    try {
      return await this.repo.createManagerProduct({
        payload,
        qlUserId: currentUserId,
      });
    } catch (err) {
      if (err.message === 'CATEGORY_NOT_FOUND') {
        throw new ApiError(StatusCodes.BAD_REQUEST, 'Danh mục sản phẩm không tồn tại trong hệ thống');
      }
      if (err.message === 'SUPPLIER_NOT_FOUND') {
        throw new ApiError(StatusCodes.BAD_REQUEST, 'Nhà cung cấp mặc định không tồn tại trong hệ thống');
      }
      throw err;
    }
  }

  async updateManagerProduct({ productId, patch, reason, currentUserId }) {
    try {
      return await this.repo.updateManagerProduct({
        productId: Number(productId),
        patch,
        reason,
        qlUserId: currentUserId,
      });
    } catch (err) {
      if (err.message === 'PRODUCT_NOT_FOUND') {
        throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy sản phẩm ID #${productId}`);
      }
      if (err.message === 'SUPPLIER_NOT_FOUND') {
        throw new ApiError(StatusCodes.BAD_REQUEST, 'Nhà cung cấp mặc định không tồn tại trong hệ thống');
      }
      throw err;
    }
  }

  async getProposals(filter) {
    return await this.repo.findProposals(filter);
  }

  async reviewProposal({ proposalId, proposalStatus, reviewNote, createPoImmediately = false, currentUserId }) {
    const proposal =
      typeof this.repo.findProposalById === 'function'
        ? await this.repo.findProposalById(proposalId)
        : null;

    let createdProduct = null;
    let resolvedProductId = proposal?.product_id ? Number(proposal.product_id) : null;
    const pType = String(proposal?.proposal_type || '').toUpperCase();

    if (
      proposalStatus === 'APPROVED' &&
      proposal &&
      pType === 'DISCONTINUE' &&
      resolvedProductId &&
      typeof this.repo.hideProductForDiscontinueProposal === 'function'
    ) {
      try {
        await this.repo.hideProductForDiscontinueProposal(
          resolvedProductId,
          reviewNote || proposal.reason,
          currentUserId
        );
      } catch (err) {
        if (err.code === 'PRODUCT_HAS_ACTIVE_DEPENDENCIES' || err.message === 'PRODUCT_HAS_ACTIVE_DEPENDENCIES') {
          throw new ApiError(
            StatusCodes.CONFLICT,
            err.detail || 'Không thể ngừng kinh doanh: Sản phẩm vẫn đang nằm trong đơn hàng Shop hoặc đơn nhập hàng PO đang mở!',
            'PRODUCT_HAS_ACTIVE_DEPENDENCIES'
          );
        }
        throw err;
      }
    }

    const success = await this.repo.reviewProposal(proposalId, proposalStatus, reviewNote, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy đề xuất hoặc đề xuất đã được duyệt trước đó');
    }

    if (
      proposalStatus === 'APPROVED' &&
      proposal &&
      pType === 'NEW_DRUG' &&
      !resolvedProductId &&
      typeof this.repo.createNewDrugProductFromProposal === 'function'
    ) {
      createdProduct = await this.repo.createNewDrugProductFromProposal(proposal, currentUserId);
      if (createdProduct?.product_id) {
        resolvedProductId = Number(createdProduct.product_id);
      }
    }

    let linkedPoId = null;
    let createdPo = null;
    if (proposalStatus === 'APPROVED' && createPoImmediately && proposal && resolvedProductId) {
      const supplierId = Number(proposal.suggested_supplier_id || proposal.default_supplier_id || 0);
      if (supplierId > 0) {
        const qty = Math.max(1, Number(proposal.proposed_quantity || 10));
        const unitCost = Number(proposal.cost_price || proposal.unit_price || 50000);
        createdPo = await this.repo.createPurchaseOrderAggregate({
          supplierId,
          expectedDeliveryDate: null,
          items: [
            {
              productId: resolvedProductId,
              orderedQuantity: qty,
              unitCost,
              itemNote: `Tạo từ đề xuất ${proposal.proposal_code || proposalId}`,
            },
          ],
          note: reviewNote || `Tạo PO tự động từ đề xuất ${proposal.proposal_code || proposalId}`,
          qlUserId: currentUserId,
        });
        linkedPoId = Number(createdPo.poId);
        if (typeof this.repo.linkProposalToPo === 'function') {
          await this.repo.linkProposalToPo(proposalId, linkedPoId);
        }
      }
    }

    return {
      success: true,
      proposalId: Number(proposalId),
      proposalStatus,
      createdProductId: createdProduct?.product_id ? Number(createdProduct.product_id) : null,
      linked_po_id: linkedPoId,
      linkedPoId,
      po: createdPo,
    };
  }

  async getStockMovements(filter) {
    return await this.repo.findStockMovements(filter);
  }

  async getWarehouseUsageByDoctor(filter) {
    return this.repo.findWarehouseUsageByDoctor(filter);
  }

  async adjustWarehouseStock({ productId, changeQty, reason, currentUserId }) {
    if (!reason || String(reason).trim().length < 5) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Lý do điều chỉnh kho phải có ít nhất 5 ký tự');
    }
    try {
      return await this.repo.createManualStockAdjustment({
        productId: Number(productId),
        changeQty: Number(changeQty),
        reason: String(reason).trim(),
        qlUserId: currentUserId,
      });
    } catch (err) {
      if (err.message === 'PRODUCT_NOT_FOUND') {
        throw new ApiError(StatusCodes.NOT_FOUND, 'Không tìm thấy sản phẩm trong kho');
      }
      if (err.message === 'NEGATIVE_STOCK_NOT_ALLOWED') {
        throw new ApiError(StatusCodes.BAD_REQUEST, 'Không thể điều chỉnh tồn kho xuống giá trị âm');
      }
      throw err;
    }
  }

  async getPurchaseOrders(filter) {
    return await this.repo.findPurchaseOrders(filter);
  }

  async getPurchaseOrderById(poId) {
    const po = await this.repo.findPurchaseOrderById(poId);
    if (!po) {
      throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn nhập hàng PO #${poId}`);
    }
    return po;
  }

  async createPurchaseOrder({ supplierId, expectedDeliveryDate, items, note, submitMode = 'SENT', currentUserId }) {
    const productIds = [...new Set(items.map((it) => Number(it.productId)))];
    if (typeof this.repo.findProductsByIds === 'function') {
      const products = await this.repo.findProductsByIds(productIds);
      const prodMap = new Map(products.map((p) => [Number(p.product_id), p]));

      let catalogValidation = null;
      if (typeof this.repo.findSupplierCatalogForValidation === 'function') {
        catalogValidation = await this.repo.findSupplierCatalogForValidation(supplierId, productIds);
        if (catalogValidation?.supplier && !catalogValidation.supplier.is_active) {
          throw new ApiError(StatusCodes.BAD_REQUEST, 'Nhà cung cấp đang bị khóa, không thể tạo đơn nhập hàng');
        }
      }

      for (const it of items) {
        const prod = prodMap.get(Number(it.productId));
        if (!prod) {
          throw new ApiError(StatusCodes.BAD_REQUEST, `Sản phẩm ID ${it.productId} không tồn tại trong kho`);
        }
        const isInClinicCatalog = prod.in_clinic_catalog === undefined ? true : Boolean(prod.in_clinic_catalog);
        if (Boolean(prod.is_hidden) && isInClinicCatalog) {
          throw new ApiError(
            StatusCodes.BAD_REQUEST,
            `Không thể đặt nhập sản phẩm đã ẩn/ngừng kinh doanh (${prod.product_name})`
          );
        }
        if (Number(it.orderedQuantity) > 10000) {
          throw new ApiError(StatusCodes.BAD_REQUEST, 'Số lượng đặt nhập vượt quá giới hạn cho phép (tối đa 10.000/dòng)');
        }
        const cat = catalogValidation?.catalogMap?.get(Number(it.productId));
        if (cat) {
          const st = String(cat.supply_status || 'AVAILABLE').toUpperCase();
          const avail = Math.max(0, Number(cat.available_stock || 0));
          if (st === 'DISCONTINUED') {
            throw new ApiError(
              StatusCodes.BAD_REQUEST,
              `Sản phẩm "${prod.product_name}" đang được NCC đánh dấu Tạm ngưng cung cấp (EC-SHP-05)`
            );
          }
          if (Number(it.orderedQuantity) > avail) {
            throw new ApiError(
              StatusCodes.BAD_REQUEST,
              `Sản phẩm "${prod.product_name}": SL đặt (${it.orderedQuantity}) vượt tồn sẵn có tại NCC (${avail}) (EC-SHP-05)`
            );
          }
        }
      }
    }

    const created = await this.repo.createPurchaseOrderAggregate({
      supplierId,
      expectedDeliveryDate,
      items,
      note,
      submitMode,
      qlUserId: currentUserId,
    });

    if (created?.poId && typeof this.repo.linkApprovedProposalsForProducts === 'function') {
      await this.repo.linkApprovedProposalsForProducts(productIds, created.poId);
    }

    return created;
  }

  async createBatchPurchaseOrders({ batches, submitMode = 'SENT', draftConflictMode = 'MERGE_EXISTING_DRAFT', note, currentUserId }) {
    try {
      return await this.repo.createBatchPurchaseOrdersAtomic({
        batches,
        submitMode,
        draftConflictMode,
        globalNote: note || null,
        qlUserId: currentUserId,
      });
    } catch (err) {
      if (err.code === 'BATCH_PO_VALIDATION_FAILED') {
        const apiErr = new ApiError(StatusCodes.BAD_REQUEST, err.message);
        apiErr.errors = err.details;
        throw apiErr;
      }
      throw err;
    }
  }

  async sendPurchaseOrder({ poId, currentUserId }) {
    const success = await this.repo.sendPurchaseOrder(poId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Đơn nhập hàng không tồn tại hoặc không ở trạng thái DRAFT');
    }
    return { success: true, poId, status: 'SENT' };
  }

  async deleteDraftPurchaseOrder({ poId, currentUserId }) {
    try {
      const deleted = await this.repo.deleteDraftPurchaseOrder(poId, currentUserId);
      if (!deleted) {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Chỉ có thể xóa đơn nhập hàng đang ở trạng thái Nháp (DRAFT)'
        );
      }
      return { deleted: true, poId: Number(poId) };
    } catch (err) {
      if (err.message === 'PO_NOT_FOUND') {
        throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn nhập hàng PO #${poId}`);
      }
      if (err.message === 'PO_NOT_DRAFT') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Không thể xóa đơn đã gửi tới Nhà cung cấp (chỉ xóa được đơn DRAFT)'
        );
      }
      throw err;
    }
  }

  async cancelPurchaseOrder({ poId, reason, currentUserId }) {
    try {
      return await this.repo.cancelPurchaseOrder(poId, reason, currentUserId);
    } catch (err) {
      if (err.message === 'PO_NOT_FOUND') {
        throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn nhập hàng PO #${poId}`);
      }
      if (err.message === 'PO_CANNOT_CANCEL') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Chỉ có thể hủy đơn khi PO đang ở trạng thái DRAFT, SENT hoặc SUPPLIER_ADJUSTED'
        );
      }
      throw err;
    }
  }

  async acceptSupplierAdjustment({ poId, currentUserId }) {
    const success = await this.repo.acceptSupplierAdjustment(poId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Đơn nhập hàng không tồn tại hoặc NCC không có điều chỉnh số lượng');
    }
    return { success: true, poId, adjustmentAccepted: true };
  }

  async receivePurchaseOrder({ poId, currentUserId }) {
    const success = await this.repo.receivePurchaseOrder(poId, currentUserId);
    if (!success) {
      throw new ApiError(StatusCodes.BAD_REQUEST, 'Không thể xác nhận nhận hàng: PO không tồn tại hoặc chưa được giao');
    }
    return { success: true, poId, status: 'RECEIVED' };
  }

  async stockPurchaseOrder({ poId, items, shortDeliveryResolution = null, currentUserId }) {
    try {
      return await this.repo.stockPurchaseOrder(poId, items, currentUserId, shortDeliveryResolution);
    } catch (err) {
      if (err.message === 'PO_NOT_FOUND') {
        throw new ApiError(StatusCodes.NOT_FOUND, `Không tìm thấy đơn nhập hàng PO #${poId}`);
      }
      if (err.message === 'PO_NOT_RECEIVED') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          'Chỉ có thể kiểm đếm nhập kho khi đơn PO đang ở trạng thái RECEIVED (đã nhận hàng từ NCC)'
        );
      }
      if (err.message === 'PO_ITEM_NOT_FOUND' || err.message === 'PO_DUPLICATE_ITEM') {
        throw new ApiError(StatusCodes.BAD_REQUEST, 'Dòng kiểm đếm không thuộc PO hoặc bị trùng', err.message);
      }
      if (err.code === 'PO_OVER_RECEIVE' || err.message === 'PO_OVER_RECEIVE') {
        throw new ApiError(
          StatusCodes.BAD_REQUEST,
          err.detail || 'Tổng số lượng Đạt chuẩn + Hàng lỗi vượt quá số lượng còn lại phải nhận của PO',
          'PO_OVER_RECEIVE'
        );
      }
      throw err;
    }
  }

  // ==========================================
  // MODULE 5: 3 MÀN DASHBOARD CỐT LÕI
  // ==========================================

  async getServiceRevenueDashboard({ startDate, endDate } = {}) {
    return await this.repo.getServiceRevenueReport({ startDate, endDate });
  }

  async getDoctorPerformanceDashboard({ month, year } = {}) {
    return await this.repo.getDoctorPerformanceReport({ month, year });
  }

  async getInventoryReorderDashboard({ periodDays = null, reserveDays = null, includeHidden = false } = {}) {
    if (typeof this.repo.getInventoryReorderInputs === 'function') {
      const requestedPeriod = periodDays ? Number(periodDays) : 30;
      const inputs = await this.repo.getInventoryReorderInputs(Math.max(14, requestedPeriod));
      return computeInventoryReorderReport({
        ...inputs,
        periodDaysOverride: periodDays ? Number(periodDays) : null,
        reserveDaysOverride: reserveDays !== null && reserveDays !== undefined ? Number(reserveDays) : null,
        includeHidden: Boolean(includeHidden),
      });
    }
    return await this.repo.getInventoryReorderReport();
  }
}

export const managerService = new ManagerService();
export default managerService;
