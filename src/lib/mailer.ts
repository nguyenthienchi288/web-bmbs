import nodemailer from 'nodemailer';
import type { CellValue } from './googleSheets';

export interface EmailSystemFlags {
  AUTO_EMAIL_ENABLED: boolean;
  EMAIL_ON_DISCIPLINE: boolean;
  EMAIL_ON_LEAVE: boolean;
  EMAIL_ON_DUES: boolean;
  EMAIL_ON_SCHEDULE: boolean;
  EMAIL_ON_ANNOUNCEMENT: boolean;
}

const gmailUser = process.env.GMAIL_USER || '';
const gmailPass = process.env.GMAIL_APP_PASSWORD || '';
const DEFAULT_SMTP_TIMEOUT_MS = 10000;

function getSmtpTimeoutMs(): number {
  const raw = Number(process.env.SMTP_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw >= 1000) {
    return Math.floor(raw);
  }
  return DEFAULT_SMTP_TIMEOUT_MS;
}

type MailTransporter = ReturnType<typeof nodemailer.createTransport>;
let cachedTransporter: MailTransporter | null = null;

function getTransporter(): MailTransporter | null {
  if (!gmailUser || !gmailPass) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: getSmtpTimeoutMs(),
    });
  }
  return cachedTransporter;
}

export function nowVNString(): string {
  return new Date().toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour12: false,
  });
}

export function buildNotificationRow(
  recipientName: string,
  personId: string,
  title: string,
  content: string,
  suffix = ''
): CellValue[] {
  const id = `TB-${Date.now()}${suffix ? '-' + suffix : ''}-${Math.floor(10 + Math.random() * 89)}`;
  return [id, nowVNString(), recipientName, title, content, 'Unread', personId];
}

export async function sendTnttEmail(params: {
  to: string | string[];
  subject: string;
  heading: string;
  bodyLines: string[];
  flags?: Partial<EmailSystemFlags>;
  categoryKey?: keyof Omit<EmailSystemFlags, 'AUTO_EMAIL_ENABLED'>;
}): Promise<{ sent: boolean; reason?: string }> {
  const flags = params.flags;
  if (flags && flags.AUTO_EMAIL_ENABLED === false) {
    return { sent: false, reason: 'AUTO_EMAIL_ENABLED=FALSE' };
  }
  if (flags && params.categoryKey && flags[params.categoryKey] === false) {
    return { sent: false, reason: `${params.categoryKey}=FALSE` };
  }

  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, reason: 'Missing GMAIL_USER / GMAIL_APP_PASSWORD' };
  }

  const recipients = (Array.isArray(params.to) ? params.to : [params.to])
    .map((e) => String(e || '').trim())
    .filter((e) => e.includes('@'));

  if (recipients.length === 0) {
    return { sent: false, reason: 'No valid email address' };
  }

  const htmlBody = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #f8fafc; padding: 20px; border-radius: 16px; border: 1px solid #e2e8f0;">
      <div style="background: linear-gradient(135deg, #1d4ed8, #4338ca); color: #fff; padding: 16px 20px; border-radius: 12px;">
        <div style="font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85;">Xứ Đoàn Lòng Chúa Thương Xót • GX Bến Siêu</div>
        <h2 style="margin: 6px 0 0; font-size: 17px;">${params.heading}</h2>
      </div>
      <div style="background: #ffffff; padding: 18px 20px; border-radius: 12px; margin-top: 14px; color: #1e293b; font-size: 14px; line-height: 1.6;">
        ${params.bodyLines.map((line) => `<p style="margin: 0 0 10px;">${line}</p>`).join('')}
      </div>
      <div style="margin-top: 14px; text-align: center; font-size: 12px; color: #64748b; line-height: 1.5;">
        <div><strong>"Cầu nguyện - Rước lễ - Hy sinh - Làm việc Tông đồ" • Phụng sự</strong></div>
        <div>Hệ thống Hiệp thông & Điều hành Ban Huynh Trưởng BMBS</div>
      </div>
    </div>
  `;

  const timeoutMs = getSmtpTimeoutMs();
  let timer: ReturnType<typeof setTimeout> | null = null;

  try {
    const sendPromise = transporter.sendMail({
      from: `"Xứ Đoàn GX Bến Siêu (BMBS)" <${gmailUser}>`,
      to: recipients.length === 1 ? recipients[0] : gmailUser,
      bcc: recipients.length > 1 ? recipients : undefined,
      subject: params.subject,
      html: htmlBody,
    });
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`SMTP timeout after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    await Promise.race([sendPromise, timeoutPromise]);
    return { sent: true };
  } catch (err: any) {
    const reason = err?.message || 'SMTP error';
    console.warn('[BMBS Mailer] sendTnttEmail failed:', reason);
    return { sent: false, reason };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
