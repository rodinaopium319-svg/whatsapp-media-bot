import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';

fs.mkdirSync('data', { recursive: true });
const db = new DatabaseSync('data/bot.db');
db.exec(`
CREATE TABLE IF NOT EXISTS aliases (
  user TEXT NOT NULL,
  alias TEXT NOT NULL,
  cmd TEXT NOT NULL,          -- مفتاح الأمر، أو '' لو الاسم اتعطل
  PRIMARY KEY (user, alias)
)`);

const get = db.prepare('SELECT cmd FROM aliases WHERE user = ? AND alias = ?');
const put = db.prepare('INSERT OR REPLACE INTO aliases (user, alias, cmd) VALUES (?, ?, ?)');
const del = db.prepare('DELETE FROM aliases WHERE user = ? AND alias = ?');
const all = db.prepare('SELECT alias, cmd FROM aliases WHERE user = ?');
const clear = db.prepare('DELETE FROM aliases WHERE user = ?');

export const getAlias = (user, alias) => get.get(user, alias)?.cmd;
export const setAlias = (user, alias, cmd) => put.run(user, alias, cmd);
export const removeAlias = (user, alias) => del.run(user, alias);
export const listAliases = (user) => all.all(user);
export const resetAliases = (user) => clear.run(user);
