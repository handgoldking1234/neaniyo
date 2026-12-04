// AI 분신 예약 작업 3단계: 쓴 한줄평을 검사하고 넣을 SQL 만들기
// node scripts/delegate-sql.mjs <plan.json> <drafts.json> > insert.sql
// drafts.json = [{user_id, poll_id, side, text}] — plan 에 없는 글, 보기 번호가 틀린 글, 운영 규칙에 막히는 글은 버린다
import fs from 'node:fs';
import { judge } from '../api/_lib.js';
const [planPath, draftPath] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8')).plan || [];
const drafts = JSON.parse(fs.readFileSync(draftPath, 'utf8'));
const mod = JSON.parse(fs.readFileSync(new URL('../data/moderation.json', import.meta.url), 'utf8'));
const allowed = {};
plan.forEach(d => d.items.forEach(it => { allowed[d.user_id + '|' + it.poll_id] = it; }));
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const rows = [], skipped = [], users = new Set();
for (const x of drafts) {
  const it = allowed[x.user_id + '|' + x.poll_id];
  const text = String(x.text || '').replace(/\s+/g, ' ').replace(/#\S+/g, '').trim();
  const side = it && it.side != null ? it.side : Number(x.side);
  if (!it) { skipped.push([x.poll_id, 'not-in-plan']); continue; }
  if (!Number.isInteger(side) || side < 0 || side >= it.o.length) { skipped.push([x.poll_id, 'side']); continue; }
  if (!/^[0-9a-f-]{36}$/.test(x.user_id) || !/^[\w-]{1,40}$/.test(x.poll_id)) { skipped.push([x.poll_id, 'id']); continue; }
  const jd = judge(text, mod, []);
  if (jd.action === 'block') { skipped.push([x.poll_id, 'block:' + jd.rule]); continue; }
  delete allowed[x.user_id + '|' + x.poll_id];
  users.add(x.user_id);
  rows.push(`(${q(x.poll_id)}, ${q(x.user_id)}::uuid, ${side}, ${q(text)}, ${q(jd.action === 'review' ? 'review' : 'visible')}, ${jd.rule ? q(jd.rule) : 'null'}, true)`);
}
let sql = '';
if (rows.length) sql += `insert into public.ny_comments (poll_id, user_id, side, body, status, rule, by_ai) values\n${rows.join(',\n')};\n`;
const all = [...new Set(plan.map(d => d.user_id))].filter(u => /^[0-9a-f-]{36}$/.test(u));
if (all.length) sql += `update public.ny_delegates set last_run_at = now() where user_id in (${all.map(u => q(u) + '::uuid').join(', ')});\n`;
process.stdout.write(sql);
process.stderr.write(`insert ${rows.length}, skipped ${skipped.length} ${JSON.stringify(skipped)}\n`);
