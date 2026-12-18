import asyncHandler from '../utils/asyncHandler.js';
import { successResponse, paginatedResponse } from '../utils/apiResponse.js';
import productService from '../services/product.service.js';

export const getProductCategories = asyncHandler(async (req, res) => {
  const data = await productService.getProductCategories();
  return successResponse(res, data, 'Lấy danh mục sản phẩm thành công');
});

export const getProducts = asyncHandler(async (req, res) => {
  const { items, page, limit, totalItems } = await productService.getProducts(req.query);
  return paginatedResponse(
    res,
    items,
    page,
    limit,
    totalItems,
    'Lấy danh sách sản phẩm thành công'
  );
});

export const getProductDetail = asyncHandler(async (req, res) => {
  const data = await productService.getProductDetail(req.params.idOrSlug);
  return successResponse(res, data, 'Lấy chi tiết sản phẩm thành công');
});

export default {
  getProductCategories,
  getProducts,
  getProductDetail,
};
