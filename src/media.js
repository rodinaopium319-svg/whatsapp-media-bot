import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const run = promisify(execFile);

// خطأ رسالته آمنة تتبعت للمستخدم في الشات (من غير تفاصيل تقنية)
export class UserError extends Error {}

export const MAX_MB = Number(process.env.MAX_MB || 50);
const TMP = 'tmp';

const isUrl = (s) => /^https?:\/\/\S+$/i.test(s);

// نستخدم execFile (من غير shell) عشان الطلب ما يتنفذش كأمر
export async function ytdlp(query, { audio = false } = {}) {
  fs.mkdirSync(TMP, { recursive: true });
  const id = crypto.randomBytes(6).toString('hex');
  const out = path.join(TMP, `${id}.%(ext)s`);
  const target = isUrl(query) ? query : `ytsearch1:${query}`;
  const args = [
    '--no-playlist', '--no-warnings', '--max-filesize', `${MAX_MB}M`,
    '--print', 'after_move:filepath', '--print', 'title',
    '-o', out,
  ];
  if (audio) args.push('-x', '--audio-format', 'mp3');
  else args.push('-f', `best[height<=480][ext=mp4]/best[height<=480]/best`, '--merge-output-format', 'mp4');
  const cookies = process.env.YTDLP_COOKIES;
  if (cookies) {
    if (!fs.existsSync(cookies)) throw new UserError('ملف الكوكيز مش موجود. راجع YTDLP_COOKIES في ملف .env.');
    args.push('--cookies', cookies);
  }
  args.push('--', target);
  let stdout;
  try {
    ({ stdout } = await run('yt-dlp', args, { timeout: 5 * 60 * 1000, maxBuffer: 10 * 1024 * 1024 }));
  } catch (e) {
    // التفاصيل الكاملة في التيرمنال بس، مش في الشات
    const detail = String(e.stderr || e.message || '');
    console.error('[yt-dlp] فشل:\n' + detail.slice(0, 2000));
    if (e.code === 'ENOENT') throw new UserError('yt-dlp مش متثبت على الجهاز.');
    if (/not a bot|sign in to confirm|cookies/i.test(detail)) {
      throw new UserError('يوتيوب طالب تأكيد إنك مش بوت. قفل الـ VPN وجرب تاني، ولو فضل كده ضيف ملف كوكيز (الخطوات في SETUP.md).');
    }
    if (/unavailable|private|not available|removed/i.test(detail)) throw new UserError('الفيديو مش متاح.');
    if (/max-filesize|larger than/i.test(detail)) throw new UserError('الملف أكبر من الحد المسموح.');
    if (e.killed) throw new UserError('التنزيل أخد وقت طويل وتوقف، جرب تاني.');
    throw new UserError('معرفتش أنزل. جرب رابط تاني أو بعد شوية.');
  }
  const lines = stdout.trim().split('\n').filter(Boolean);
  const file = lines[lines.length - 1];
  const title = lines.length > 1 ? lines[0] : path.basename(file);
  if (!file || !fs.existsSync(file)) throw new UserError('الملف ماتنزلش (ممكن يكون أكبر من الحد المسموح).');
  return { file, title };
}

export async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'follow' });
  if (!res.ok) throw new UserError('فشل تحميل الملف.');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_MB * 1024 * 1024) throw new UserError('الملف أكبر من الحد المسموح.');
  return { buf, type: res.headers.get('content-type') || '' };
}

export async function ogMedia(pageUrl) {
  const res = await fetch(pageUrl, { headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'follow' });
  const html = await res.text();
  const pick = (p) => html.match(new RegExp(`<meta[^>]+property=["']${p}["'][^>]+content=["']([^"']+)`, 'i'))?.[1];
  return { video: pick('og:video'), image: pick('og:image'), title: pick('og:title') };
}

export const cleanup = (file) => fs.promises.unlink(file).catch(() => {});
export { isUrl };
