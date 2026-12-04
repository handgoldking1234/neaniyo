// AI 분신 예약 작업 1단계: 오늘 쓸 목록 만들기 (API 키 없이 Claude 예약 작업으로 돌릴 때)
// node scripts/delegate-plan.mjs <feed polls.json> <db.json> > plan.json
// db.json = Supabase SQL 결과 {delegates, user_polls, done, votes} (docs/DELEGATE.md 의 조회 SQL)
import fs from 'node:fs';
import { normalizePolls, planFor } from '../api/_delegate.js';
const [feedPath, dbPath] = process.argv.slice(2);
const feed = JSON.parse(fs.readFileSync(feedPath, 'utf8'));
const dbj = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
const polls = normalizePolls(feed, dbj.user_polls || []);
const out = [];
for (const d of dbj.delegates || []) {
  const done = (dbj.done || []).filter(x => x.user_id === d.user_id).map(x => x.poll_id);
  const votes = (dbj.votes || []).filter(x => x.user_id === d.user_id);
  const items = planFor(d, polls, done, votes, Math.min(3, Math.max(1, d.daily || 2)));
  if (items.length) out.push({ user_id: d.user_id, persona: d.persona || '', style: d.style || '',
    items: items.map(({ poll: p, side }) => ({ poll_id: p.id, q: p.q, o: p.o, desc: p.desc, side })) });
}
process.stdout.write(JSON.stringify({ polls: polls.length, delegates: (dbj.delegates || []).length, plan: out }, null, 1));
