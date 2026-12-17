import { OTP_TTL_MS } from '../models/EmailOtp.js';
import { EVENT } from './passes.js';

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** First origin in FRONTEND_URL: the public site that serves /pass/[bookingCode] and /my-pass. */
const site = () => process.env.FRONTEND_URL!.split(',')[0].trim().replace(/\/+$/, '');
/** The pass page link that opens on any device: ?t= (the pass's QR token) proves the booking is theirs. */
export const passUrl = (bookingCode: string, qrToken: string) =>
  `${site()}/pass/${encodeURIComponent(bookingCode)}?t=${encodeURIComponent(qrToken)}`;

// Resend's HTTP API: one fetch, no SDK. In development without a key, the email is only logged.
export async function sendEmail(to: string, subject: string, html: string, text?: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    if (process.env.NODE_ENV === 'development') return console.log(`[email not sent: no RESEND_API_KEY/EMAIL_FROM] ${to}: ${subject}`);
    throw new Error('Email is not configured: set RESEND_API_KEY and EMAIL_FROM');
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html, text }), // text: undefined is dropped
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

const shell = (body: string) =>
  `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#faf7f2;color:#1c1b1a;border:1px solid #e2d9c8;border-radius:12px;overflow:hidden">` +
  `<div style="background:#b82925;color:#fff;padding:14px 24px;font-weight:bold;letter-spacing:4px">WABI-SABI WORKSHOP</div>` +
  `<div style="padding:24px">${body}<p style="margin-top:24px;font-size:12px;color:#57534e">${esc(EVENT.name)} · ${EVENT.date} · ${EVENT.venue}</p></div></div>`;

const HELPLINE = { label: '+91 9898675423', tel: '+919898675423' };
const SANS = 'font-family:Arial,Helvetica,sans-serif';
const BOX = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

/**
 * The OTP email: a Wabi-Sabi card built from tables with inline styles only, which is what Gmail (web and app)
 * renders reliably. The rounded top border is the gold bar: it follows the card's corners without overflow tricks.
 */
export const otpEmailHtml = (otp: string) => {
  const code = esc(otp);
  const minutes = OTP_TTL_MS / 60_000;
  return (
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">` +
    `<title>Your Wabi-Sabi verification code</title></head>` +
    `<body style="margin:0;padding:0;background:#F4EFE6">` +
    // Inbox preview line; otherwise the preview would start with the pill text.
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0">Your code is ${code}. Valid for ${minutes} minutes.</div>` +
    `<table ${BOX} style="background:#F4EFE6"><tr><td align="center" style="padding:32px 16px">` +
    `<table ${BOX} style="max-width:480px;background:#FAF7F2;border:1px solid #E2D9C8;border-top:4px solid #C8A24A;border-radius:16px">` +
    // Header
    `<tr><td align="center" style="padding:32px 28px 0;${SANS}">` +
    `<span style="display:inline-block;padding:6px 12px;border-radius:999px;background:#FBE9E7;color:#B82925;font-size:11px;line-height:13px;font-weight:bold;letter-spacing:2px">VERIFICATION CODE</span>` +
    `<h1 style="margin:16px 0 4px;font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:36px;font-weight:normal;color:#1C1B1A">Wabi-Sabi</h1>` +
    // ponytail: weekday is written out; update it with EVENT.date.
    `<p style="margin:0;font-size:13px;line-height:18px;color:#57534E">Thursday, ${esc(EVENT.date)} &bull; ${esc(EVENT.venue)}</p>` +
    `</td></tr>` +
    `<tr><td align="center" style="padding:24px 28px 0;${SANS};font-size:15px;line-height:22px;color:#1C1B1A">Enter this code to verify your email and continue your booking.</td></tr>` +
    // The code. user-select:all: one tap selects all six digits. The left padding balances the last digit's letter-spacing.
    `<tr><td style="padding:16px 28px 0"><table ${BOX}><tr>` +
    `<td align="center" style="padding:18px 12px;background:#FFFFFF;border:1.5px solid #C8A24A;border-radius:12px">` +
    `<span style="font-family:'SFMono-Regular',Menlo,Consolas,'Liberation Mono','Courier New',monospace;font-size:34px;line-height:40px;font-weight:bold;letter-spacing:10px;padding-left:10px;color:#1C1B1A;user-select:all;-webkit-user-select:all">${code}</span>` +
    `</td></tr></table></td></tr>` +
    `<tr><td align="center" style="padding:12px 28px 0;${SANS};font-size:13px;line-height:18px;color:#57534E">Valid for ${minutes} minutes &bull; One-time use only</td></tr>` +
    // Security note
    `<tr><td style="padding:24px 28px 0"><table ${BOX}><tr>` +
    `<td style="padding:14px 16px;background:#F4EFE6;border-radius:10px;${SANS};font-size:13px;line-height:19px;color:#57534E">` +
    `<b style="color:#1C1B1A">Didn&rsquo;t request this?</b> Someone may have typed your email by mistake. You can ignore this email: nothing is booked without the code. Never share it with anyone.` +
    `</td></tr></table></td></tr>` +
    // Footer
    `<tr><td align="center" style="padding:24px 28px 28px;${SANS};font-size:12px;line-height:18px;color:#57534E">` +
    `Questions? Call <a href="tel:${HELPLINE.tel}" style="color:#B82925;font-weight:bold;text-decoration:none">${HELPLINE.label}</a><br>${esc(EVENT.name)}` +
    `</td></tr>` +
    `</table></td></tr></table></body></html>`
  );
};

const otpEmailText = (otp: string) =>
  `Your Wabi-Sabi verification code: ${otp}\n\n` +
  `Enter this code to verify your email and continue your booking.\n` +
  `Valid for ${OTP_TTL_MS / 60_000} minutes. One-time use only.\n\n` +
  `Didn't request this? You can ignore this email: nothing is booked without the code. Never share it with anyone.\n\n` +
  `Questions? Call ${HELPLINE.label}\n${EVENT.name} · Thursday, ${EVENT.date} · ${EVENT.venue}\n`;

export const sendOtpEmail = (to: string, otp: string) =>
  sendEmail(to, `Your Wabi-Sabi verification code: ${otp}`, otpEmailHtml(otp), otpEmailText(otp));

type PassInfo = {
  bookingCode: string;
  fullName: string;
  email: string;
  passName: string;
  seats: number;
  totalAmountInr: number;
  razorpayPaymentId?: string | null;
  qrToken?: string | null; // always set by the time the booking is paid
};

export const sendPassEmail = (b: PassInfo) => {
  const link = b.qrToken ? passUrl(b.bookingCode, b.qrToken) : `${site()}/my-pass`;
  const row = (k: string, v: unknown) => `<tr><td style="padding:4px 12px 4px 0;color:#57534e">${k}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`;
  return sendEmail(
    b.email,
    `Your Wabi-Sabi pass: ${b.bookingCode}`,
    shell(
      `<h2 style="margin:0 0 8px">You're in, ${esc(b.fullName)}!</h2><p>Payment received. Show the QR code on your pass at the entrance.</p>` +
        `<table style="margin:16px 0;font-size:14px">${row('Booking code', b.bookingCode)}${row('Pass', b.passName)}${row('Seats', b.seats)}` +
        `${row('Paid', `₹${b.totalAmountInr.toLocaleString('en-IN')}`)}${b.razorpayPaymentId ? row('Payment ID', b.razorpayPaymentId) : ''}` +
        `${row('Facilitator', EVENT.facilitator)}</table>` +
        `<a href="${esc(link)}" style="display:inline-block;background:#b82925;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Open my QR pass</a>` +
        // The button works on any device; /my-pass needs the session from the browser that paid.
        `<p style="font-size:13px;color:#57534e">On the device you paid from, all your passes are at <a href="${esc(site())}/my-pass" style="color:#b82925">My Pass</a>. ` +
        `Each pass admits its seats once. Don't share the QR code.</p>`,
    ),
  );
};
