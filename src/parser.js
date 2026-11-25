// الأمر: نقطة + اسم + الطلب.  مثال:  .يوت اغنية محمد رمضان نمبر وان
import { getAlias } from './db.js';

// مفتاح الأمر -> الاسم الافتراضي والاسم الطويل (الطويل دايما شغال)
export const COMMANDS = {
  youtube:   { short: 'يوت',   long: 'يوتيوب', help: 'تنزيل فيديو من يوتيوب (رابط أو بحث)' },
  audio:     { short: 'صوت',   long: 'صوتيوتيوب', help: 'تنزيل صوت mp3 من يوتيوب (رابط أو بحث)' },
  pinterest: { short: 'بن',    long: 'بنترست', help: 'صورة/فيديو من رابط بنترست' },
  google:    { short: 'جوجل',  long: 'جوجلصور', help: 'بحث صور جوجل' },
  instagram: { short: 'انستا', long: 'انستجرام', help: 'إنستجرام (قريبا)' },
  tiktok:    { short: 'تيك',   long: 'تيكتوك', help: 'تيك توك (قريبا)' },
  spotify:   { short: 'سبوت',  long: 'سبوتيفاي', help: 'سبوتيفاي (قريبا)' },
  rename:    { short: 'غير',   long: 'تغيير', help: 'تغيير اسم أمر:  .غير يوت يو' },
  reset:     { short: 'رجع',   long: 'ارجاع', help: 'ارجاع كل الأسماء للافتراضي' },
  list:      { short: 'اوامر', long: 'الاوامر', help: 'عرض الأوامر' },
};

const norm = (s) => s.normalize('NFKC').replace(/[\u064B-\u065F\u0640]/g, '').trim();

// يرجع مفتاح الأمر للاسم ده عند المستخدم ده، أو null
export function resolveName(user, rawName) {
  const name = norm(rawName);
  const custom = getAlias(user, name);
  if (custom !== undefined) return custom || null; // '' = اتعطل
  for (const [key, c] of Object.entries(COMMANDS)) {
    if (c.long === name) return key;
    if (c.short === name && getAlias(user, c.short) === undefined) return key;
  }
  return null;
}

export function parseMessage(text, user) {
  if (typeof text !== 'string') return null;
  const t = text.trim();
  if (!t.startsWith('.') || t.length < 2) return null;
  const body = t.slice(1).trim();
  const [first, ...rest] = body.split(/\s+/);
  if (!first) return null;
  const cmd = resolveName(user, first);
  if (!cmd) return null;
  return { cmd, args: rest.join(' ').trim(), name: first };
}
