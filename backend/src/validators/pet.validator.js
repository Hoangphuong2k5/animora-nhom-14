// Author: ToanNgoDev & Animora Team (Group 14)
import Joi from 'joi';

const petIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    'number.base': 'ID thú cưng phải là số nguyên dương',
    'any.required': 'Vui lòng cung cấp ID thú cưng',
  }),
});

const petQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  search: Joi.string().trim().max(100).allow('').optional(),
});

const createPetSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120).required().messages({
    'any.required': 'Tên thú cưng là bắt buộc',
  }),
  species_id: Joi.number().integer().positive().optional(),
  species: Joi.string().trim().max(100).optional(),
  species_code: Joi.string().trim().uppercase().valid('DOG', 'CAT', 'RODENT', 'RABBIT').optional(),
  breed_id: Joi.number().integer().positive().allow(null).optional(),
  breed: Joi.string().trim().max(120).allow('', null).optional(),
  custom_breed_name: Joi.string().trim().max(120).allow('', null).optional(),
  birth_date: Joi.date().iso().allow(null).optional(),
  estimated_age_months: Joi.number().integer().min(0).max(600).allow(null).optional(),
  gender: Joi.string()
    .valid('MALE', 'FEMALE', 'UNKNOWN', 'Male', 'Female', 'Unknown', 'male', 'female', 'unknown')
    .default('UNKNOWN'),
  color: Joi.string().trim().max(100).allow('', null).optional(),
  coat_color: Joi.string().trim().max(100).allow('', null).optional(),
  avatar_url: Joi.string().trim().max(1000).allow('', null).optional(),

  // 4 trường y tế ban đầu do khách hoặc lễ tân khai báo
  weight_kg: Joi.number().positive().max(500).allow(null).optional(),
  allergies: Joi.string().trim().max(2000).allow('', null).optional(),
  special_behaviors: Joi.string().trim().max(2000).allow('', null).optional(),
  neutered_status: Joi.string()
    .valid('NEUTERED', 'INTACT', 'UNKNOWN', 'neutered', 'intact', 'unknown')
    .default('UNKNOWN'),
  is_neutered: Joi.boolean().optional(),
  general_notes: Joi.string().trim().max(1000).allow('', null).optional(),
  notes: Joi.string().trim().max(1000).allow('', null).optional(),
})
  .rename('pet_name', 'name', { ignoreUndefined: true })
  .rename('PetName', 'name', { ignoreUndefined: true })
  .rename('weight', 'weight_kg', { ignoreUndefined: true })
  .rename('avatar', 'avatar_url', { ignoreUndefined: true })
  .rename('coatColor', 'coat_color', { ignoreUndefined: true })
  .rename('color', 'coat_color', { ignoreUndefined: true })
  .rename('birthDate', 'birth_date', { ignoreUndefined: true })
  .rename('estimatedAgeMonths', 'estimated_age_months', { ignoreUndefined: true })
  .rename('specialBehaviors', 'special_behaviors', { ignoreUndefined: true })
  .rename('neuteredStatus', 'neutered_status', { ignoreUndefined: true })
  .or('species_id', 'species', 'species_code')
  .messages({
    'object.missing': 'Vui lòng cung cấp loài thú cưng hợp lệ (Chó, Mèo, Chuột, Thỏ)',
  });

const updatePetSchema = Joi.object({
  name: Joi.string().trim().min(1).max(120).optional(),
  species_id: Joi.number().integer().positive().optional(),
  species: Joi.string().trim().max(100).optional(),
  species_code: Joi.string().trim().uppercase().valid('DOG', 'CAT', 'RODENT', 'RABBIT').optional(),
  breed_id: Joi.number().integer().positive().allow(null).optional(),
  breed: Joi.string().trim().max(120).allow('', null).optional(),
  custom_breed_name: Joi.string().trim().max(120).allow('', null).optional(),
  birth_date: Joi.date().iso().allow(null).optional(),
  estimated_age_months: Joi.number().integer().min(0).max(600).allow(null).optional(),
  gender: Joi.string().valid('MALE', 'FEMALE', 'UNKNOWN', 'Male', 'Female', 'Unknown', 'male', 'female', 'unknown').optional(),
  color: Joi.string().trim().max(100).allow('', null).optional(),
  coat_color: Joi.string().trim().max(100).allow('', null).optional(),
  avatar_url: Joi.string().trim().max(1000).allow('', null).optional(),

  // 4 trường y tế (sẽ bị service chặn nếu pet.medical_locked = 1)
  weight_kg: Joi.number().positive().max(500).allow(null).optional(),
  allergies: Joi.string().trim().max(2000).allow('', null).optional(),
  special_behaviors: Joi.string().trim().max(2000).allow('', null).optional(),
  neutered_status: Joi.string().valid('NEUTERED', 'INTACT', 'UNKNOWN', 'neutered', 'intact', 'unknown').optional(),
  is_neutered: Joi.boolean().optional(),
  general_notes: Joi.string().trim().max(1000).allow('', null).optional(),
  notes: Joi.string().trim().max(1000).allow('', null).optional(),
})
  .rename('pet_name', 'name', { ignoreUndefined: true })
  .rename('PetName', 'name', { ignoreUndefined: true })
  .rename('weight', 'weight_kg', { ignoreUndefined: true })
  .rename('avatar', 'avatar_url', { ignoreUndefined: true })
  .rename('coatColor', 'coat_color', { ignoreUndefined: true })
  .rename('color', 'coat_color', { ignoreUndefined: true })
  .rename('birthDate', 'birth_date', { ignoreUndefined: true })
  .rename('estimatedAgeMonths', 'estimated_age_months', { ignoreUndefined: true })
  .rename('specialBehaviors', 'special_behaviors', { ignoreUndefined: true })
  .rename('neuteredStatus', 'neutered_status', { ignoreUndefined: true })
  .min(1)
  .messages({
    'object.min': 'Vui lòng cung cấp ít nhất một thông tin cần cập nhật',
  });

const addNoteSchema = Joi.object({
  content: Joi.string().trim().min(2).max(1000).required().messages({
    'any.required': 'Nội dung ghi chú là bắt buộc',
    'string.min': 'Nội dung ghi chú phải có ít nhất 2 ký tự',
    'string.max': 'Nội dung ghi chú không được vượt quá 1000 ký tự',
  }),
});

const hidePetSchema = Joi.object({
  reason: Joi.string().trim().min(3).max(500).required().messages({
    'any.required': 'Vui lòng cung cấp lý do ẩn thú cưng',
    'string.min': 'Lý do ẩn thú cưng phải có ít nhất 3 ký tự',
    'string.max': 'Lý do ẩn thú cưng không được vượt quá 500 ký tự',
  }),
}).rename('hidden_reason', 'reason', { ignoreUndefined: true });

export {
  petIdParamSchema,
  petQuerySchema,
  createPetSchema,
  updatePetSchema,
  addNoteSchema,
  hidePetSchema,
};

export default {
  petIdParamSchema,
  petQuerySchema,
  createPetSchema,
  updatePetSchema,
  addNoteSchema,
  hidePetSchema,
};
