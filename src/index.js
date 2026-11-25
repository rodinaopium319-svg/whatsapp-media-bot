import fs from 'node:fs';
import pino from 'pino';
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from '@whiskeysockets/baileys';
import { parseMessage } from './parser.js';
import { handlers } from './handlers.js';
import { UserError } from './media.js';


// تحميل .env بسيط من غير مكتبات
if (fs.existsSync('.env')) {
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#') && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const logger = pino({ level: 'silent' });
const digits = (s) => (s || '').replace(/\D/g, '');
const allowed = new Set((process.env.ALLOWED || '').split(',').map(digits).filter(Boolean));

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version, auth: state, logger, printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
  });
  sock.ev.on('creds.update', saveCreds);

  // ربط بكود من رقم الهاتف (من غير باركود)
  if (!sock.authState.creds.registered) {
    const number = digits(process.env.PAIRING_NUMBER);
    if (!number) { console.error('حط PAIRING_NUMBER في ملف .env (بصيغة دولية).'); process.exit(1); }
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(number);
        console.log(`\nكود الربط: ${code}\nواتساب > الأجهزة المرتبطة > ربط برقم الهاتف > اكتب الكود\n`);
      } catch (e) { console.error('فشل طلب الكود:', e.message); }
    }, 3000);
  }

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') console.log('البوت شغال ✅');
    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        console.log('تم تسجيل الخروج. امسح مجلد auth وشغل تاني.');
        process.exit(0);
      }
      setTimeout(start, 3000);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      try {
        if (!msg.message) continue;
        const jid = msg.key.remoteJid;
        const sender = digits((msg.key.participant || jid).split('@')[0]);
        const me = digits((sock.user?.id || '').split(/[:@]/)[0]);
        // مسموح: الأرقام في ALLOWED، أو الرقم المربوط نفسه لو ALLOWED فاضي
        const ok = msg.key.fromMe || (allowed.size ? allowed.has(sender) : sender === me);
        if (!ok) continue;
        const text = msg.message.conversation || msg.message.extendedTextMessage?.text;
        const user = msg.key.fromMe ? me : sender;
        const parsed = parseMessage(text, user);
        if (!parsed) continue;
        const h = handlers[parsed.cmd];
        const out = await h({ user, args: parsed.args, sock, jid, msg });
        if (out?.text) await sock.sendMessage(jid, { text: out.text }, { quoted: msg });
      } catch (e) {
        console.error('خطأ:', e);
        const text = e instanceof UserError ? e.message : 'حصل خطأ، جرب تاني بعد شوية.';
        try { await sock.sendMessage(msg.key.remoteJid, { text }, { quoted: msg }); } catch {}
      }
    }
  });
}

start();
