import fs from 'node:fs';
import { COMMANDS } from './parser.js';
import { setAlias, removeAlias, getAlias, resetAliases } from './db.js';
import { resolveName } from './parser.js';
import { ytdlp, fetchBuffer, ogMedia, cleanup, isUrl, MAX_MB } from './media.js';

const soon = (n) => `${n} لسه مش جاهز، جاي في نسخة جاية.`;

function listText(user) {
  const lines = Object.entries(COMMANDS).map(([k, c]) => {
    const short = getAlias(user, c.short) === undefined ? c.short : c.long;
    return `.${short} : ${c.help}`;
  });
  return ['الأوامر:', ...lines].join('\n');
}

// كل handler بياخد ({ user, args, sock, jid, msg }) ويرجع { text } أو يبعت بنفسه
export const handlers = {
  async list({ user }) {
    return { text: listText(user) };
  },

  async rename({ user, args }) {
    const [from, to] = args.split(/\s+/);
    if (!from || !to) return { text: 'الصيغة: .غير الاسم_القديم الاسم_الجديد' };
    if (/[.\s]/.test(to)) return { text: 'الاسم الجديد لازم يكون كلمة واحدة من غير نقطة.' };
    const key = resolveName(user, from);
    if (!key) return { text: `مفيش أمر اسمه "${from}".` };
    if (resolveName(user, to)) return { text: `الاسم "${to}" مستخدم قبل كده.` };
    // نعطل الاسم القديم لو كان افتراضي، ونمسحه لو كان مخصص
    if (getAlias(user, from) === undefined) setAlias(user, from, '');
    else removeAlias(user, from);
    setAlias(user, to, key);
    return { text: `تمام، دلوقتي الأمر بقى .${to}` };
  },

  async reset({ user }) {
    resetAliases(user);
    return { text: 'رجعت كل الأسماء للافتراضي.' };
  },

  async youtube({ args, sock, jid, msg }) {
    if (!args) return { text: 'اكتب رابط أو اسم الفيديو، مثال: .يوت اغنية محمد رمضان نمبر وان' };
    await sock.sendMessage(jid, { text: 'ثواني، بنزل...' }, { quoted: msg });
    const { file, title } = await ytdlp(args);
    try {
      await sock.sendMessage(jid, { video: fs.readFileSync(file), caption: title }, { quoted: msg });
    } finally { await cleanup(file); }
    return null;
  },

  async audio({ args, sock, jid, msg }) {
    if (!args) return { text: 'اكتب رابط أو اسم الصوت، مثال: .صوت اغنية محمد رمضان نمبر وان' };
    await sock.sendMessage(jid, { text: 'ثواني، بنزل...' }, { quoted: msg });
    const { file, title } = await ytdlp(args, { audio: true });
    try {
      await sock.sendMessage(jid, { audio: fs.readFileSync(file), mimetype: 'audio/mpeg' }, { quoted: msg });
      await sock.sendMessage(jid, { text: title });
    } finally { await cleanup(file); }
    return null;
  },

  async pinterest({ args, sock, jid, msg }) {
    if (!args) return { text: 'ابعت رابط بنترست، مثال: .بن https://pin.it/xxxx' };
    if (!isUrl(args)) {
      return { text: `بحث بنترست مش متاح رسميا. افتح: https://www.pinterest.com/search/pins/?q=${encodeURIComponent(args)}\nوابعت رابط البن بعد ما تختاره.` };
    }
    const { video, image, title } = await ogMedia(args);
    if (video && /\.mp4/i.test(video)) {
      const { buf } = await fetchBuffer(video);
      await sock.sendMessage(jid, { video: buf, caption: title || '' }, { quoted: msg });
    } else if (image) {
      const { buf } = await fetchBuffer(image.replace(/\/\d+x\//, '/originals/'));
      await sock.sendMessage(jid, { image: buf, caption: title || '' }, { quoted: msg });
    } else {
      return { text: 'مقدرتش ألاقي صورة أو فيديو في الرابط ده.' };
    }
    return null;
  },

  async google({ args, sock, jid, msg }) {
    if (!args) return { text: 'اكتب اللي بتدور عليه، مثال: .جوجل قطط' };
    const key = process.env.GOOGLE_API_KEY, cx = process.env.GOOGLE_CX;
    if (!key || !cx) {
      return { text: `بحث الصور محتاج GOOGLE_API_KEY و GOOGLE_CX في ملف .env (راجع SETUP.md).\nمؤقتا: https://www.google.com/search?tbm=isch&q=${encodeURIComponent(args)}` };
    }
    const u = new URL('https://www.googleapis.com/customsearch/v1');
    u.search = new URLSearchParams({ key, cx, q: args, searchType: 'image', num: '3', safe: 'active' });
    const res = await fetch(u);
    if (!res.ok) { console.error('[google]', res.status); return { text: 'بحث جوجل فشل، راجع المفاتيح في .env.' }; }
    const items = (await res.json()).items || [];
    if (!items.length) return { text: 'مفيش نتائج.' };
    for (const it of items) {
      try {
        const { buf } = await fetchBuffer(it.link);
        await sock.sendMessage(jid, { image: buf, caption: it.title || '' }, { quoted: msg });
        return null;
      } catch { /* جرب اللي بعده */ }
    }
    return { text: `ملقتش صورة تتنزل، دي الروابط:\n${items.map((i) => i.link).join('\n')}` };
  },

  async instagram() { return { text: soon('إنستجرام') }; },
  async tiktok() { return { text: soon('تيك توك') }; },
  async spotify() { return { text: soon('سبوتيفاي') }; },
};

export { MAX_MB };
