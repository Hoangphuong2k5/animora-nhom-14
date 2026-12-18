// Author: Animora Team (Group 14)
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { StatusCodes } from 'http-status-codes';
import ApiError from '../utils/ApiError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_ROOT_DIR = path.resolve(__dirname, '../../uploads');
export const PET_UPLOADS_DIR = path.join(UPLOADS_ROOT_DIR, 'pets');
export const MAX_PET_AVATAR_BYTES = 5 * 1024 * 1024; // 5MB

const DATA_URL_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i;

/**
 * Detect actual image type from file magic bytes (never trust client headers/extensions alone).
 */
export function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }

  // GIF: 47 49 46 38 (GIF87a / GIF89a)
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { mimeType: 'image/gif', ext: 'gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }

  return null;
}

/**
 * Extract raw image buffer from either a binary Buffer body or a JSON data_url payload.
 */
export function extractImageBuffer(input) {
  if (Buffer.isBuffer(input)) {
    return input;
  }

  const dataUrl =
    typeof input === 'string'
      ? input.trim()
      : typeof input?.data_url === 'string'
        ? input.data_url.trim()
        : typeof input?.dataUrl === 'string'
          ? input.dataUrl.trim()
          : '';

  if (!dataUrl) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Vui lòng chọn tệp ảnh hợp lệ để tải lên (JPG, PNG, WEBP, GIF).',
      'MISSING_IMAGE_FILE'
    );
  }

  const match = DATA_URL_REGEX.exec(dataUrl);
  if (!match) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Định dạng ảnh không được hỗ trợ. Vui lòng chọn ảnh JPG, PNG, WEBP hoặc GIF.',
      'INVALID_IMAGE_FORMAT'
    );
  }

  const base64Clean = match[2].replace(/\s+/g, '');
  return Buffer.from(base64Clean, 'base64');
}

/**
 * Validate and persist a pet avatar image to backend/uploads/pets.
 * Returns a clean same-origin URL under /api/v1/uploads/pets/<filename>.
 */
export async function savePetAvatarImage(input, userId = 'guest') {
  const buffer = extractImageBuffer(input);

  if (!buffer || buffer.length === 0) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Tệp ảnh trống hoặc không hợp lệ.',
      'EMPTY_IMAGE_FILE'
    );
  }

  if (buffer.length > MAX_PET_AVATAR_BYTES) {
    throw new ApiError(
      StatusCodes.REQUEST_TOO_LONG,
      'Ảnh tải lên vượt quá dung lượng tối đa 5MB. Vui lòng chọn ảnh nhẹ hơn.',
      'IMAGE_TOO_LARGE'
    );
  }

  const detected = detectImageSignature(buffer);
  if (!detected) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'Tệp không phải là ảnh hợp lệ. Chỉ hỗ trợ định dạng JPG, PNG, WEBP hoặc GIF.',
      'INVALID_IMAGE_SIGNATURE'
    );
  }

  const safeUser = String(userId).replace(/[^a-zA-Z0-9_-]/g, '') || 'user';
  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  const fileName = `pet-${safeUser}-${Date.now()}-${uniqueSuffix}.${detected.ext}`;

  await fs.mkdir(PET_UPLOADS_DIR, { recursive: true });
  const targetPath = path.join(PET_UPLOADS_DIR, fileName);
  await fs.writeFile(targetPath, buffer);

  const publicUrl = `/api/v1/uploads/pets/${fileName}`;

  return Object.freeze({
    url: publicUrl,
    avatar_url: publicUrl,
    avatarUrl: publicUrl,
    file_name: fileName,
    mime_type: detected.mimeType,
    size_bytes: buffer.length,
  });
}

export default {
  UPLOADS_ROOT_DIR,
  PET_UPLOADS_DIR,
  MAX_PET_AVATAR_BYTES,
  detectImageSignature,
  extractImageBuffer,
  savePetAvatarImage,
};
