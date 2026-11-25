import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
process.chdir(fs.mkdtempSync('/tmp/botdb-'));
const { parseMessage } = await import('../src/parser.js');
const { handlers } = await import('../src/handlers.js');

test('أمر يوت مع طلب', () => {
  const p = parseMessage('.يوت اغنية محمد رمضان نمبر وان', 'u1');
  assert.equal(p.cmd, 'youtube');
  assert.equal(p.args, 'اغنية محمد رمضان نمبر وان');
});
test('مش أمر', () => {
  assert.equal(parseMessage('يوت كلام', 'u1'), null);
  assert.equal(parseMessage('.مجهول x', 'u1'), null);
});
test('تغيير اسم الأمر لكل مستخدم', async () => {
  const r = await handlers.rename({ user: 'u2', args: 'يوت يو' });
  assert.match(r.text, /يو/);
  assert.equal(parseMessage('.يو بحث', 'u2').cmd, 'youtube');
  assert.equal(parseMessage('.يوت بحث', 'u2'), null);
  assert.equal(parseMessage('.يوتيوب بحث', 'u2').cmd, 'youtube'); // الاسم الطويل شغال
  assert.equal(parseMessage('.يوت بحث', 'u3').cmd, 'youtube');    // مستخدم تاني مش متأثر
});
test('رجوع للافتراضي', async () => {
  await handlers.reset({ user: 'u2' });
  assert.equal(parseMessage('.يوت x', 'u2').cmd, 'youtube');
});
