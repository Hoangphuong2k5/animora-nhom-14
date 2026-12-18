import productRepository from '../repositories/product.repository.js';
import ApiError from '../utils/ApiError.js';

export const getProductCategories = async () => {
  return await productRepository.findPublicCategories();
};

export const getProducts = async (query = {}) => {
  return await productRepository.findPublicProducts({
    page: query.page,
    limit: query.limit,
    category: query.category,
    product_category_id: query.product_category_id,
    species: query.species,
    search: query.search,
    sort: query.sort,
    include_rx: query.include_rx,
    in_stock: query.in_stock,
    product_type: query.product_type,
  });
};

export const getProductDetail = async (idOrSlug) => {
  const product = await productRepository.findPublicProductByIdOrSlug(idOrSlug);
  if (!product) {
    throw new ApiError(404, 'Không tìm thấy sản phẩm trong cửa hàng', 'PRODUCT_NOT_FOUND');
  }
  return product;
};

export default {
  getProductCategories,
  getProducts,
  getProductDetail,
};
