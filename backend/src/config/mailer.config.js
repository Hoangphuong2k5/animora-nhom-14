import { env } from './environment.js';

let transporterInstance = null;

try {
  const nodemailer = await import('nodemailer');
  transporterInstance = nodemailer.default.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
} catch (err) {
  if (env.NODE_ENV === 'test') {
    transporterInstance = {
      sendMail: async ({ to, subject }) => ({
        messageId: `<test_${Date.now()}@animora.vn>`,
        to,
        subject,
      }),
    };
  } else {
    throw new Error(`Không thể khởi tạo SMTP mailer: ${err?.message || 'nodemailer unavailable'}`);
  }
}

export const transporter = transporterInstance;
export default { transporter };
