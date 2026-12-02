import crypto from 'node:crypto';

const secret = () => process.env.OTP_SECRET || process.env.RESEND_API_KEY;
const key = () => crypto.createHash('sha256').update(secret()).digest();
const cooldowns = new Map();

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ message: 'POST required' });
  if (!secret() || !process.env.RESEND_API_KEY) return res.status(503).json({ message: 'Email verification is not configured.' });
  const { action, email, code, token, otpToken } = req.body || {};
  const normalized = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return res.status(400).json({ message: 'Enter a valid email address.' });
  if (action === 'send') {
    if (Date.now() - (cooldowns.get(normalized) || 0) < 60000) return res.status(429).json({ message: 'Wait before requesting another code.' });
    const otp = String(crypto.randomInt(100000, 1000000));
    const expires = Date.now() + 5 * 60 * 1000;
    const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
    const encrypted = Buffer.concat([cipher.update(JSON.stringify({ email: normalized, otp, expires })), cipher.final()]);
    const payload = [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64url')).join('.');
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:32px 12px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#172554"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden"><div style="padding:30px 28px;background:#071b50;text-align:center"><div style="font-size:13px;font-weight:700;letter-spacing:3px;color:#67e8f9">PW NEW MEDIA</div><h1 style="margin:14px 0 0;color:#fff;font-size:24px">Verify your email</h1></div><div style="padding:32px 28px;text-align:center"><p style="margin:0 0 12px;color:#475569;font-size:15px;line-height:1.6">Use this one-time code to verify your email address and finish creating your account.</p><div style="display:inline-block;margin:16px 0 18px;padding:16px 24px;border:1px solid #bae6fd;border-radius:12px;background:#f0f9ff;color:#0369a1;font-size:34px;font-weight:700;letter-spacing:9px">${otp}</div><p style="margin:0;color:#64748b;font-size:14px;line-height:1.6">This code expires in <strong>5 minutes</strong>. Do not share it with anyone.</p><p style="margin:24px 0 0;color:#94a3b8;font-size:12px;line-height:1.6">If you didn’t request this code, you can safely ignore this email.</p></div><div style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;color:#94a3b8;font-size:11px">Automated security message · PW New Media</div></div></body></html>`;
    const sent = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev', to: [normalized], subject: `${otp} is your PW New Media verification code`, html, text: `Your PW New Media verification code is ${otp}. It expires in 5 minutes. Do not share it with anyone.` }) });
    if (!sent.ok) return res.status(502).json({ message: 'Could not send verification email.' });
    cooldowns.set(normalized, Date.now());
    return res.status(200).json({ success: true, token: payload, message: 'Verification code sent.' });
  }
  if (action === 'verify') {
    try {
      const [iv, tag, ciphertext] = String(otpToken || '').split('.').map(part => Buffer.from(part, 'base64url'));
      const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv);
      decipher.setAuthTag(tag);
      const data = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString());
      if (data.email !== normalized || Date.now() >= data.expires) throw new Error();
      if (!/^\d{6}$/.test(String(code || '')) || String(code) !== data.otp) return res.status(400).json({ verified: false, message: 'Incorrect verification code.' });
    } catch (e) { return res.status(400).json({ verified: false, message: 'Code expired or invalid. Request a new code.' }); }
    return res.status(200).json({ verified: true });
  }
  return res.status(400).json({ message: 'Invalid action.' });
}
