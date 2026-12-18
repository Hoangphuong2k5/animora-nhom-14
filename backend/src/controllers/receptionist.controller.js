// Author: ToanNgoDev & Animora Team (Group 14)
import { StatusCodes } from 'http-status-codes';
import { receptionistService } from '../services/receptionist.service.js';

class ReceptionistController {
  constructor(service = receptionistService) {
    this.service = service;
  }

  // 0. Danh sách vận hành quầy
  listAppointments = async (req, res, next) => {
    try {
      const data = await this.service.listCounterAppointments(req.query);
      return res.status(StatusCodes.OK).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listCustomers = async (req, res, next) => {
    try {
      const data = await this.service.listCustomers(req.query);
      return res.status(StatusCodes.OK).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listMyLeaves = async (req, res, next) => {
    try {
      const data = await this.service.listMyLeaves(req.user);
      return res.status(StatusCodes.OK).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listInvoices = async (req, res, next) => {
    try {
      const data = await this.service.listInvoices(req.query);
      return res.status(StatusCodes.OK).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listManualLedgers = async (req, res, next) => {
    try {
      const data = await this.service.listManualLedgers(req.query);
      return res.status(StatusCodes.OK).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  createManualLedger = async (req, res, next) => {
    try {
      const data = await this.service.createManualLedger(req.user, req.body);
      return res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Ghi nhận giao dịch thu bù / hoàn tiền thủ công thành công',
        data,
      });
    } catch (error) {
      next(error);
    }
  };

  listAuditLogs = async (req, res, next) => {
    try {
      const data = await this.service.listAuditLogs(req.query);
      return res.status(StatusCodes.OK).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  // 1. Tra cứu khách hàng theo SĐT
  lookupCustomer = async (req, res, next) => {
    try {
      const { phone } = req.query;
      const result = await this.service.lookupCustomer(phone);
      return res.status(StatusCodes.OK).json({
        success: true,
        ...result,
      });
    } catch (error) {
      next(error);
    }
  };

  // 2. Tiếp nhận khách vãng lai
  createWalkInCustomer = async (req, res, next) => {
    try {
      const result = await this.service.createWalkInCustomer(req.user, req.body);
      return res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Tiếp nhận khách vãng lai thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  // 3. Tạo nhanh Thú cưng
  quickCreatePet = async (req, res, next) => {
    try {
      const result = await this.service.quickCreatePet(req.user, req.body);
      return res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Tạo nhanh thú cưng thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  // 4. Tạo Lịch hẹn tại quầy
  createCounterBooking = async (req, res, next) => {
    try {
      const result = await this.service.createCounterBooking(req.user, req.body);
      return res.status(StatusCodes.CREATED).json({
        success: true,
        message: 'Tạo lịch hẹn tại quầy thành công',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  // 5. Check-in khách tại quầy
  checkInOnlineBooking = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.checkInOnlineBooking(req.user, id);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 6. Dời 30 phút tại quầy
  delay30Minutes = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.delay30Minutes(req.user, id, req.body);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 7. Đánh dấu Không đến (NO_SHOW)
  markNoShow = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.markNoShow(req.user, id, req.body);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 8. Hoàn tác Không đến
  revertNoShow = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.revertNoShow(req.user, id, req.body);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 9. Cân thú cưng & Điều chỉnh bảng giá
  adjustWeight = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.adjustWeightAndPrices(req.user, id, req.body);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 10. Thu tiền mặt & Xuất hóa đơn quầy
  collectCashPayment = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.collectCashPayment(req.user, id, req.body);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 10b. Tạo mã QR chuyển khoản PayOS VietQR tại quầy
  createCounterPayosLink = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.createCounterPayosLink(req.user, id, req.body);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 11. Nâng cấp khách vãng lai lên tài khoản Web
  upgradeCustomerToWeb = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.upgradeCustomerToWeb(req.user, id, req.body);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 12. Xin nghỉ phép Lễ tân
  requestLeave = async (req, res, next) => {
    try {
      const result = await this.service.requestReceptionistLeave(req.user, req.body);
      return res.status(StatusCodes.CREATED).json(result);
    } catch (error) {
      next(error);
    }
  };

  // 13. Hủy đơn xin nghỉ phép Lễ tân
  cancelLeave = async (req, res, next) => {
    try {
      const { id } = req.params;
      const result = await this.service.cancelReceptionistLeave(req.user, id);
      return res.status(StatusCodes.OK).json(result);
    } catch (error) {
      next(error);
    }
  };
}

export const receptionistController = new ReceptionistController();
export default receptionistController;
