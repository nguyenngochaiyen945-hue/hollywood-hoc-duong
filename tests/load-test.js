// Kiểm thử tải: 1 giáo viên + N học sinh mô phỏng chơi trọn Hollywood Học Đường qua HTTP và Socket.IO thật.
// Mỗi học sinh mô phỏng: trả lời câu hỏi (đúng/sai ngẫu nhiên), bỏ phiếu một lần mỗi vòng (thử bỏ phiếu lần hai và
// phiếu không hợp lệ – phải bị chặn), kết nối lại giữa chừng, nhận kết quả cuối buổi.
// Chỉ dùng cho kiểm thử – các phòng chơi thực tế không bao giờ có học sinh ảo.
// Cách dùng: node tests/load-test.js [URL] [số học sinh]   (mặc định http://localhost:3000, 45)
// Biến môi trường: QCOUNT=6 ANSWER_SEC=12 VOTE_SEC=8
'use strict';
const { io } = require('socket.io-client');
const M = require('../public/js/shared/movie.mjs');

const BASE = process.argv[2] || process.env.TEST_URL || 'http://localhost:3000';
const N = +(process.argv[3] || process.env.PLAYERS || 45);
const QCOUNT = +(process.env.QCOUNT || 6);
const ANSWER_SEC = +(process.env.ANSWER_SEC || 12);
const VOTE_SEC = +(process.env.VOTE_SEC || 8);
const AGENT = process.env.HTTPS_AGENT ? require(process.env.HTTPS_AGENT) : null;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const lat = { answer: [], join: [], vote: [] };
const stats = { answers: 0, correct: 0, rejected: 0, errors: [], reconnects: 0, phases: {}, dupBlocked: 0, votes: 0, voteDupBlocked: 0, voteBadBlocked: 0, voteResults: 0, items: 0, finals: 0, actErr: {}, myVotes: {} };
let cookie = '';
async function http(path, opts = {}) {
  const r = await fetch(BASE + path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', cookie }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const ct = r.headers.get('content-type') || '';
  const data = ct.includes('json') ? await r.json() : await r.arrayBuffer();
  if (!r.ok) throw new Error(`${path}: ${data.error || r.status}`);
  return { status: r.status, data };
}
const sock = (extra = {}) => io(BASE, { transports: ['websocket'], forceNew: true, ...(AGENT ? { agent: AGENT } : {}), ...extra });
const emit = (s, ev, d) => new Promise(res => { const t = setTimeout(() => res({ error: 'timeout' }), 15000); s.emit(ev, d, (r) => { clearTimeout(t); res(r); }); });
const err = (k, r) => { if (r && r.error) { const key = `${k}: ${r.error}`; stats.actErr[key] = (stats.actErr[key] || 0) + 1; } };

// câu trả lời ngẫu nhiên hợp lệ theo dạng câu hỏi (đúng hay sai tùy may mắn)
function randomAnswer(q) {
  switch (q.type) {
    case 'single': case 'media': return pick(q.options).id;
    case 'multiple': return q.options.filter(() => Math.random() < 0.5).map(o => o.id).concat(q.options[0].id).filter((x, i, a) => a.indexOf(x) === i);
    case 'truefalse': return Math.random() < 0.5;
    case 'tfgroup': return (q.statements || []).map(() => Math.random() < 0.5);
    case 'short': return 'đáp án';
    case 'fill': return (q.blanks || [1]).map(() => 'x');
    case 'match': return (q.left || []).map((l, i) => [l.id, (q.right || [])[i]?.id]);
    case 'order': return (q.items || []).map(x => x.id);
    case 'dragdrop': return Object.fromEntries((q.items || []).map(it => [it.id, (q.zones || [])[0]?.id]));
    case 'hotspot': return { x: Math.random(), y: Math.random() };
    case 'essay': return 'Bài làm của em.';
    default: return null;
  }
}

class Bot {
  constructor(i, code) { this.i = i; this.code = code; this.s = null; this.key = null; this.id = null; this.self = null; this.phase = null; this.final = null; this.answerFn = null; this.voteFn = null; this.offset = 0; this.answeredQ = new Set(); this.votedR = new Set(); this.attach(); }
  attach() {
    this.s = sock();
    this.s.on('self', d => { this.self = d; if (d.serverNow) this.offset = d.serverNow - Date.now(); });
    this.s.on('phase', d => { this.phase = d; if (d.serverNow) this.offset = d.serverNow - Date.now(); if (this.i === 0) stats.phases[d.phase] = (stats.phases[d.phase] || 0) + 1; this.onPhase(d); });
    this.s.on('final', d => { if (!this.final) stats.finals++; this.final = d; });
    this.s.on('cresult', r => { if (r.correct) stats.correct++; if (r.item) stats.items++; this.lastResult = r; });
    this.s.on('voteResult', r => { if (this.i === 0) stats.voteResults++; this.lastVote = r; });
    this.s.on('kicked', () => stats.errors.push(`học sinh ${this.i + 1} bị mời ra`));
  }
  async join() {
    const t = Date.now();
    const r = await emit(this.s, 'player:join', this.key ? { code: this.code, key: this.key } : { code: this.code, name: `Học sinh thử ${this.i + 1}`, look: { avatar: M.AVATAR_KEYS[this.i % M.AVATAR_KEYS.length], color: this.i % 8 } });
    lat.join.push(Date.now() - t);
    if (r.error) { stats.errors.push('vào phòng: ' + r.error); return; }
    this.key = r.key; this.id = r.playerId;
  }
  reconnect() { const old = this.s; old.disconnect(); this.attach(); stats.reconnects++; return this.join(); }
  onPhase(p) {
    if (p.paused) return;
    if (p.phase === 'question' && p.cq && !this.answeredQ.has(p.cq.qIndex)) { this.answeredQ.add(p.cq.qIndex); setTimeout(() => this.answer(p.cq).catch(e => stats.errors.push('bot: ' + e.message)), 1500 + Math.random() * Math.min(9000, (p.cq.deadline - p.cq.startsAt) * 0.6)); }
    if (p.phase === 'vote' && p.vote && !this.votedR.has(p.vote.round)) {
      this.votedR.add(p.vote.round);
      if (p.vote.counts) stats.errors.push('học sinh nhận được số phiếu trực tiếp');
      const ms = Math.max(200, Math.min((p.vote.until - Date.now() - this.offset) * 0.7, 300 + Math.random() * 5000));
      setTimeout(() => this.castVote(p.vote).catch(e => stats.errors.push('bot phiếu: ' + e.message)), ms);
    }
  }
  async answer(pl) {
    const q = pl.question;
    const ans = this.answerFn ? this.answerFn(pl.qIndex, q) : (Math.random() < 0.92 ? randomAnswer(q) : null);
    if (ans === null || ans === undefined) return;
    const t = Date.now(); const r = await emit(this.s, 'player:answer', { qIndex: pl.qIndex, answer: ans }); lat.answer.push(Date.now() - t);
    if (r?.error) { stats.rejected++; err('answer', r); } else stats.answers++;
    if (!r?.error && Math.random() < 0.05) { const d = await emit(this.s, 'player:answer', { qIndex: pl.qIndex, answer: ans }); if (d?.error) stats.dupBlocked++; else stats.errors.push('nhận trả lời trùng'); }
  }
  async castVote(v) {
    const key = this.voteFn ? this.voteFn(v) : (Math.random() < 0.95 ? (Math.random() < 0.4 ? v.options[0] : pick(v.options)) : null);
    if (!key) return;
    if (Math.random() < 0.05) { const b = await emit(this.s, 'player:vote', { round: v.round, key: 'khong-hop-le' }); if (b?.error) stats.voteBadBlocked++; else stats.errors.push('nhận phiếu không hợp lệ'); }
    const t = Date.now(); const r = await emit(this.s, 'player:vote', { round: v.round, key }); lat.vote.push(Date.now() - t);
    if (r?.error) { err('vote', r); return; }
    stats.votes++; ((stats.myVotes[v.round] ||= {})[key] = (stats.myVotes[v.round][key] || 0) + 1);
    if (Math.random() < 0.08) { const d = await emit(this.s, 'player:vote', { round: v.round, key: pick(v.options) }); if (d?.error) stats.voteDupBlocked++; else stats.errors.push('nhận bỏ phiếu hai lần'); }
  }
}

async function main() {
  console.log(`Kiểm thử tải ${BASE} với ${N} học sinh mô phỏng, ${QCOUNT} câu, trả lời ${ANSWER_SEC}s, bỏ phiếu ${VOTE_SEC}s`);
  await http('/api/auth/register', { method: 'POST', body: { email: `tai${Date.now()}@kiem-thu.vn`, name: 'Giáo viên kiểm thử', password: 'matkhau123' } });
  const sets = (await http('/api/sets')).data; const set = sets.find(s => /Khởi động/.test(s.title)) || sets[0];
  const room = (await http('/api/rooms', { method: 'POST', body: { setId: set.id, settings: { minutes: 6, questionCount: QCOUNT, answerSec: ANSWER_SEC, voteSec: VOTE_SEC, className: '7A', showCredits: true } } })).data;
  const host = sock({ extraHeaders: { cookie } });
  let hphase = null, hstate = null; const hPhases = []; let liveVotes = 0; host.on('phase', p => { hphase = p; if (hPhases[hPhases.length - 1] !== p.phase) hPhases.push(p.phase); }); host.on('state', s => { hstate = s; }); host.on('votes', () => liveVotes++);
  const hj = await emit(host, 'host:join', room.code); if (hj?.error) throw new Error(hj.error);
  const bots = [];
  for (let i = 0; i < N; i++) { const b = new Bot(i, room.code); bots.push(b); await b.join(); await sleep(20); }
  console.log(`Đã vào phòng ${room.code}: ${bots.length} học sinh`);
  await sleep(1000);
  const t0 = Date.now();
  const st = await emit(host, 'host:start'); if (st?.error) throw new Error(st.error);
  setTimeout(() => { for (const b of bots.slice(0, 5)) b.reconnect(); }, 30000);
  while (true) {
    await sleep(1000);
    if (hphase?.phase === 'results' && bots.every(b => b.final || !b.id)) break;
    if (Date.now() - t0 > 15 * 60000) { stats.errors.push('quá thời gian chờ'); break; }
  }
  const dur = (Date.now() - t0) / 1000;
  if (stats.finals < bots.filter(b => b.id).length) stats.errors.push(`chỉ ${stats.finals}/${bots.length} học sinh nhận kết quả cuối`);
  const log = hstate?.voteLog || [];
  for (const v of log) { const mine = stats.myVotes[v.round] || {}; const sum = Object.values(v.counts).reduce((a, b) => a + b, 0); const bot = Object.values(mine).reduce((a, b) => a + b, 0); if (sum !== bot) stats.errors.push(`vòng ${v.round}: máy chủ đếm ${sum} phiếu, bot gửi ${bot}`); const max = Math.max(...Object.values(v.counts)); if (v.counts[v.winner] !== max) stats.errors.push(`vòng ${v.round}: lựa chọn thắng không có nhiều phiếu nhất`); }
  await emit(host, 'host:finish');
  const rep = (await http(`/api/sessions/${room.sessionId}/report`)).data;
  for (const f of ['xlsx', 'csv', 'pdf']) { const r = await http(`/api/sessions/${room.sessionId}/export.${f}`); if (!r.data.byteLength) stats.errors.push('xuất ' + f + ' rỗng'); }
  if ((rep.film?.votes?.length || 0) !== log.length) stats.errors.push('báo cáo thiếu lịch sử bỏ phiếu');
  const mv = (await http(`/api/sessions/${room.sessionId}/movie`)).data; if (!mv.movie?.choices) stats.errors.push('không xem lại được phim');
  const q = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? `trung vị ${s[Math.floor(s.length / 2)]} ms, lớn nhất ${s[s.length - 1]} ms` : '-'; };
  console.log(`\nHoàn thành sau ${dur.toFixed(0)} giây (${(dur / 60).toFixed(1)} phút)`);
  console.log('Giai đoạn:', hPhases.join(' → '));
  console.log(`Đáp án: ${stats.answers} (đúng ${stats.correct}), bị từ chối ${stats.rejected}, chặn gửi trùng ${stats.dupBlocked}, vật phẩm ${stats.items}`);
  console.log(`Bỏ phiếu: ${stats.votes} phiếu qua ${log.length} vòng; chặn phiếu lần hai ${stats.voteDupBlocked}, chặn phiếu sai ${stats.voteBadBlocked}; màn chiếu nhận ${liveVotes} lần cập nhật phiếu`);
  console.log('Bộ phim:', hphase?.results?.title || hphase?.movie?.title, '·', log.map(v => `${v.label}: ${v.winnerName} (${v.counts[v.winner]}/${v.total})`).join(' | '));
  console.log(`Kết nối lại ${stats.reconnects}; nhận kết quả cuối ${stats.finals}; đúng cả lớp ${hstate?.classAccuracy}%`);
  console.log('Lỗi hành động (bình thường khi bấm sát giờ):', JSON.stringify(stats.actErr));
  console.log(`Độ trễ: vào phòng ${q(lat.join)}; gửi đáp án ${q(lat.answer)}; bỏ phiếu ${q(lat.vote)}`);
  console.log(`Báo cáo: ${rep.players.length} học sinh, ${rep.questions.length} câu hỏi, ${rep.film?.votes?.length} vòng bỏ phiếu`);
  if (stats.errors.length) console.log('LỖI:', stats.errors.slice(0, 20)); else console.log('Không có lỗi.');
  for (const b of bots) b.s.disconnect(); host.disconnect();
  process.exit(stats.errors.length ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { Bot, stats, randomAnswer };
