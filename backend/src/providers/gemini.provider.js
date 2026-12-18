import { StatusCodes } from 'http-status-codes';
import defaultGeminiClient from '../utils/gemini.client.js';
import ApiError from '../utils/ApiError.js';

export const generateReply = async (prompt, systemInstruction = null) => {
  if (!defaultGeminiClient.isAvailable()) {
    throw new ApiError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Dịch vụ AI chưa được cấu hình API key',
      'AI_PROVIDER_NOT_CONFIGURED'
    );
  }
  try {
    return await defaultGeminiClient.generate({
      history: [],
      message: prompt,
      ...(systemInstruction ? { systemInstruction } : {}),
    });
  } catch (error) {
    if (error?.code === 'GEMINI_NOT_CONFIGURED') {
      throw new ApiError(
        StatusCodes.SERVICE_UNAVAILABLE,
        'Dịch vụ AI chưa được cấu hình API key',
        'AI_PROVIDER_NOT_CONFIGURED'
      );
    }
    throw new ApiError(
      StatusCodes.BAD_GATEWAY,
      'Trợ lý AI đang bận, vui lòng thử lại sau',
      'AI_PROVIDER_ERROR'
    );
  }
};

export default { generateReply };
