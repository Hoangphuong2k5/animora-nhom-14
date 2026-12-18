import asyncHandler from '../utils/asyncHandler.js';
import { successResponse } from '../utils/apiResponse.js';
import shopCommerceService from '../services/shop_commerce.service.js';

export const getCart = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.getCart(req.user.id);
  return successResponse(res, data, 'Lấy giỏ hàng thành công');
});

export const addCartItem = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.addCartItem(req.user.id, req.body);
  return successResponse(res, data, 'Đã thêm sản phẩm vào giỏ hàng', 201);
});

export const updateCartItem = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.updateCartItem(req.user.id, req.params.id, req.body.quantity);
  return successResponse(res, data, 'Đã cập nhật số lượng sản phẩm');
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.removeCartItem(req.user.id, req.params.id);
  return successResponse(res, data, 'Đã xóa sản phẩm khỏi giỏ hàng');
});

export const clearCart = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.clearCart(req.user.id);
  return successResponse(res, data, 'Đã làm trống giỏ hàng');
});

export const createOrder = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.createOrder(req.user.id, req.body);
  return successResponse(res, data, 'Đặt hàng thành công', 201);
});

export const listOrders = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.listOrders(req.user, req.query);
  return successResponse(res, data, 'Lấy danh sách đơn hàng thành công');
});

export const getOrderDetail = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.getOrderDetail(req.user, req.params.id);
  return successResponse(res, data, 'Lấy chi tiết đơn hàng thành công');
});

export const cancelOrder = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.cancelOrder(req.user, req.params.id, req.body?.reason);
  return successResponse(res, data, 'Hủy đơn hàng thành công');
});

export const confirmReceiveOrder = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.confirmReceiveOrder(req.user, req.params.id);
  return successResponse(res, data, 'Xác nhận đã nhận hàng thành công');
});

export const packOrderByManager = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.packOrderByManager(req.user, req.params.id);
  return successResponse(res, data, 'Đã xác nhận đóng gói và xuất kho thành công');
});

export const updateOrderStatusByManager = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.updateOrderStatusByManager(req.user, req.params.id, req.body);
  return successResponse(res, data, 'Cập nhật trạng thái đơn hàng thành công');
});

export const createReturnRequest = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.createReturnRequest(req.user, req.body);
  return successResponse(res, data, 'Gửi yêu cầu đổi trả thành công', 201);
});

export const listReturns = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.listReturns(req.user, req.query);
  return successResponse(res, data, 'Lấy danh sách yêu cầu đổi trả thành công');
});

export const reviewReturnByManager = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.reviewReturnByManager(req.user, req.params.id, req.body);
  return successResponse(res, data, 'Đã xử lý yêu cầu đổi trả thành công');
});

export const createProductReview = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.createProductReview(req.user, req.body);
  return successResponse(res, data, 'Đánh giá sản phẩm thành công', 201);
});

export const createServiceReview = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.createServiceReview(req.user, req.body);
  return successResponse(res, data, 'Đánh giá dịch vụ thành công', 201);
});

export const moderateReviewByManager = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.moderateReviewByManager(req.user, req.params.id, req.body);
  return successResponse(res, data, 'Cập nhật trạng thái kiểm duyệt đánh giá thành công');
});

export const getProductReviews = asyncHandler(async (req, res) => {
  const data = await shopCommerceService.getProductReviews(req.params.id);
  return successResponse(res, data, 'Lấy đánh giá sản phẩm thành công');
});

export default {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  createOrder,
  listOrders,
  getOrderDetail,
  cancelOrder,
  confirmReceiveOrder,
  packOrderByManager,
  updateOrderStatusByManager,
  createReturnRequest,
  listReturns,
  reviewReturnByManager,
  createProductReview,
  createServiceReview,
  moderateReviewByManager,
  getProductReviews,
};
