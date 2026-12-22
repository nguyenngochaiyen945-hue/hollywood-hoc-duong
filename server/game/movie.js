// Phòng chơi Hollywood Học Đường – Bộ Phim Siêu Quậy.
// Nhịp chơi: bấm máy → (câu hỏi → đáp án → bỏ phiếu → công bố lựa chọn) × N → công chiếu phim → vinh danh.
// Máy chủ quyết định thời gian, chấm điểm, nhận phiếu bầu (mỗi học sinh một phiếu mỗi vòng) và ghép bộ phim.
'use strict';
const crypto = require('crypto');
const { db } = require('../db');
const Q = require('../questions');
const M = require('../../public/js/shared/movie.mjs');
const { sanitizeLook, DEFAULT_SETTINGS } = require('./catalog');

const GRACE_MS = 1500;
const now = () => Date.now();
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const stmt = {
  insPlayer: db.prepare(`INSERT INTO session_players (session_id, player_key, name, student_code, hero, team, joined_at) VALUES (?,?,?,?,?,?,?)`),
  updPlayer: db.prepare(`UPDATE session_players SET name=?, hero=?, knowledge=?, correct=?, wrong=?, answered=?, total_time_ms=?, best_streak=?, coins=?, popped=?, race_detail=? WHERE id=?`),
  delPlayer: db.prepare(`DELETE FROM session_players WHERE id=?`),
  insAnswer: db.prepare(`INSERT INTO answers (session_id, player_id, q_index, question_id, round, answer, ratio, is_correct, points, speed_bonus, time_ms, needs_grading, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`),
  sessSettings: db.prepare('UPDATE game_sessions SET settings=? WHERE id=?'),
  sessStatus: db.prepare(`UPDATE game_sessions SET status=?, started_at=COALESCE(started_at, ?), ended_at=?, boss_defeated=? WHERE id=?`),
  sessCase: db.prepare('UPDATE game_sessions SET case_info=? WHERE id=?'),
};

class MovieRoom {
  constructor({ io, code, sessionId, teacherId, setTitle, questions, settings, solo = false }) {
    this.io = io; this.code = code; this.sessionId = sessionId; this.teacherId = teacherId; this.setTitle = setTitle; this.solo = solo;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.questions = questions;
    const n = clamp(this.settings.questionCount || M.suggestCount(this.settings.minutes || 6, this.settings.answerSec || 24, this.settings.voteSec), 1, questions.length);
    let idx = questions.map((_, i) => i);
    if (this.settings.shuffleQuestions) for (let i = idx.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    this.order = idx.slice(0, n);
    this.plan = M.votePlan(n); // vị trí bỏ phiếu theo từng vòng
    this.players = new Map(); this.byKey = new Map();
    this.phase = 'lobby'; this.phaseAt = now(); this.phaseUntil = 0; this.locked = false; this.paused = false; this.pausedAt = 0; this.pausedRemain = -1;
    this.createdAt = now(); this.lastActivity = now(); this.timer = null; this.timerFn = null; this.timerAt = 0;
    this.seed = crypto.randomInt(1, 2 ** 31);
    this.round = 0; this.cq = null; this.summary = null; this.history = [];
    this.classStats = { correctSum: 0, possible: 0 };
    this.choices = {}; this.voteLog = []; this.vote = null; this.announce = null;
    this.movie = null; this.results = null;
    this.leaderboardVisible = this.settings.showLeaderboard;
    this.slowTimer = setInterval(() => this.slowTick(), 300); this.slowTimer.unref?.();
  }
  get rid() { return `room:${this.code}`; }
  get hostRoom() { return `host:${this.code}`; }
  dbOn() { return !!this.sessionId; }
  qkey(i) { return `${this.code}:${this.sessionId || 'solo'}:${i}`; }
  connectedPlayers() { return [...this.players.values()].filter(p => p.connected); }
  qTime(qi) { const s = this.settings.answerSec || this.questions[qi].time_limit || 24; return clamp(s, 5, 300); }

  // ---------------- Người chơi ----------------
  newPlayer({ name, studentCode, look }) {
    const key = crypto.randomBytes(18).toString('base64url');
    let id;
    if (this.dbOn()) id = Number(stmt.insPlayer.run(this.sessionId, key, name, studentCode || '', JSON.stringify(look), -1, now()).lastInsertRowid);
    else id = this.players.size + 1;
    const p = {
      id, key, name, studentCode: studentCode || '', look, socketId: null, connected: false,
      knowledge: 0, correct: 0, wrong: 0, answered: 0, totalTime: 0, streak: 0, bestStreak: 0,
      items: [], votes: {}, ratios: [], lastResult: null,
    };
    this.players.set(p.id, p); this.byKey.set(key, p);
    return p;
  }
  persist(p) {
    if (!this.dbOn()) return;
    stmt.updPlayer.run(p.name, JSON.stringify(p.look), r2(p.knowledge), p.correct, p.wrong, p.answered, p.totalTime, p.bestStreak, p.items.length, Object.keys(p.votes).length,
      JSON.stringify({ items: p.items, votes: p.votes, ratios: p.ratios }).slice(0, 4000), p.id);
  }
  persistAll() { if (!this.dbOn()) return; db.exec('BEGIN'); try { for (const p of this.players.values()) this.persist(p); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); console.error(e); } }

  join(socket, { name, studentCode, look, key }) {
    this.lastActivity = now();
    let p = key ? this.byKey.get(key) : null;
    if (!p) {
      if (this.phase === 'ended') return { error: 'Trò chơi đã kết thúc.' };
      if (this.locked) return { error: 'Phòng đã khóa. Hãy nhờ giáo viên mở khóa.' };
      name = String(name || '').trim().slice(0, 40);
      if (!name) return { error: 'Vui lòng nhập họ tên.' };
      if (this.settings.requireStudentCode && !String(studentCode || '').trim()) return { error: 'Vui lòng nhập mã học sinh.' };
      if (this.players.size >= (this.solo ? 1 : 200)) return { error: 'Phòng đã đủ người chơi.' };
      p = this.newPlayer({ name, studentCode: String(studentCode || '').trim().slice(0, 30), look: sanitizeLook(look) });
    }
    if (p.socketId && p.socketId !== socket.id) {
      const old = this.io.sockets.sockets.get(p.socketId);
      if (old) { old.emit('kicked', { reason: 'Em vừa vào từ thiết bị khác.' }); old.leave(this.rid); old.data.playerId = null; }
    }
    p.socketId = socket.id; p.connected = true;
    socket.join(this.rid); socket.data.room = this.code; socket.data.playerId = p.id;
    this.fx({ type: 'join', id: p.id, name: p.name, avatar: p.look.avatar });
    this.pushState(); this.pushRoster();
    return { ok: true, key: p.key, playerId: p.id };
  }
  leave(socket) {
    const p = this.players.get(socket.data.playerId);
    if (p && p.socketId === socket.id) { p.connected = false; this.pushState(); this.maybeAllAnswered(); this.maybeAllVoted(); }
  }
  kick(id) {
    const p = this.players.get(id); if (!p) return;
    const s = p.socketId && this.io.sockets.sockets.get(p.socketId);
    if (s) { s.emit('kicked', { reason: 'Giáo viên đã mời em rời phòng (có thể do tên chưa đúng). Hãy tham gia lại.' }); s.leave(this.rid); s.data.playerId = null; }
    this.players.delete(id); this.byKey.delete(p.key);
    if (this.phase === 'lobby' && this.dbOn()) stmt.delPlayer.run(id);
    this.pushState(); this.pushRoster();
  }
  setLook(p, look) {
    if (!['lobby', 'intro'].includes(this.phase)) return { error: 'Chỉ đổi nhân vật khi đang ở phòng chờ.' };
    p.look = sanitizeLook(look); this.persist(p); this.pushState(); this.pushRoster(); this.sendSelf(p);
    return { ok: true };
  }

  // ---------------- Hẹn giờ ----------------
  schedule(ms, fn) { clearTimeout(this.timer); this.timerFn = fn; this.timerAt = now() + ms; this.timer = setTimeout(() => { this.timer = null; if (!this.paused) fn(); }, ms); }
  unschedule() { clearTimeout(this.timer); this.timer = null; this.timerFn = null; this.timerAt = 0; }
  go(phase, ms, fn, extra) {
    this.phase = phase; this.phaseAt = now(); this.phaseUntil = ms ? now() + ms : 0; this.lastActivity = now();
    if (ms) this.schedule(ms, fn); else this.unschedule();
    this.broadcastPhase(extra); this.broadcastSelves(); this.pushState(true);
  }

  // ---------------- Điều khiển của giáo viên ----------------
  start() {
    if (this.phase !== 'lobby') return;
    if (!this.players.size) return { error: 'Chưa có học sinh nào tham gia.' };
    if (!this.order.length) return { error: 'Bộ câu hỏi chưa có câu hỏi.' };
    if (this.dbOn()) stmt.sessStatus.run('running', now(), null, 0, this.sessionId);
    this.persistAll();
    this.go('intro', (this.solo ? 6 : M.DEFAULTS.introSec) * 1000, () => this.nextQuestion());
  }
  pause() {
    if (this.paused || ['lobby', 'ended', 'results', 'premiere'].includes(this.phase)) return;
    this.paused = true; this.pausedAt = now(); this.pausedRemain = this.timerAt ? Math.max(0, this.timerAt - now()) : -1; clearTimeout(this.timer);
    this.broadcastPhase(); this.pushState(true);
  }
  resume() {
    if (!this.paused) return;
    const dur = now() - this.pausedAt; this.paused = false;
    if (this.phaseUntil) this.phaseUntil += dur;
    if (this.cq) { this.cq.deadline += dur; this.cq.startsAt += dur; }
    if (this.vote) this.vote.until += dur;
    if (this.timerFn && this.pausedRemain >= 0) this.schedule(this.pausedRemain, this.timerFn);
    this.broadcastPhase(); this.broadcastSelves(); this.pushState(true);
  }
  setLock(v) { this.locked = !!v; this.pushState(true); }
  next() {
    if (this.paused) return { error: 'Trò chơi đang tạm dừng.' };
    if (now() - this.phaseAt < 800) return { error: 'Vừa chuyển bước, vui lòng bấm lại sau giây lát.' };
    if (['lobby', 'ended'].includes(this.phase)) return;
    if (this.phase === 'results') return this.finish();
    const fn = this.timerFn; this.unschedule(); if (fn) fn();
  }
  extend(sec) {
    if (!this.phaseUntil || !this.timerFn || this.paused || !['question', 'vote', 'reveal'].includes(this.phase)) return;
    const ms = (+sec || 10) * 1000; this.phaseUntil += ms;
    if (this.cq) this.cq.deadline += ms; if (this.vote) this.vote.until += ms;
    this.schedule(this.phaseUntil - now(), this.timerFn); this.broadcastPhase();
  }
  // kết thúc sớm → hãng phim tự chọn các phần còn lại và công chiếu ngay
  end() {
    if (['lobby', 'results', 'ended', 'premiere'].includes(this.phase)) return;
    this.paused = false;
    if (this.cq && !this.cq.revealed) this.reveal(true);
    if (this.vote && !this.vote.closed) this.closeVote(true);
    return this.startPremiere();
  }
  finish() {
    this.unschedule(); this.phase = 'ended'; this.phaseUntil = 0; this.persistAll();
    if (this.dbOn()) stmt.sessStatus.run('ended', now(), now(), this.movie ? 1 : 0, this.sessionId);
    this.broadcastPhase(); this.pushState(true);
  }
  destroy() { clearInterval(this.slowTimer); clearTimeout(this.timer); }

  // ---------------- Câu hỏi ----------------
  nextQuestion() {
    if (this.round >= this.order.length) return this.startPremiere();
    const qi = this.order[this.round]; this.round++;
    const t = now(); const ms = this.qTime(qi) * 1000;
    this.cq = { qIndex: qi, startsAt: t + 400, deadline: t + 400 + ms, answers: new Map(), revealed: false };
    this.summary = null; this.vote = null; this.announce = null;
    this.go('question', ms + 400 + GRACE_MS, () => this.reveal());
  }
  submit(p, { qIndex, answer } = {}) {
    const cq = this.cq;
    if (!cq || cq.revealed || this.paused || this.phase !== 'question') return { error: 'Hiện chưa nhận đáp án.' };
    if (qIndex !== cq.qIndex) return { error: 'Câu hỏi đã thay đổi.' };
    if (cq.answers.has(p.id)) return { error: 'Em đã gửi đáp án cho câu này.' };
    const t = now(); if (t > cq.deadline + GRACE_MS) return { error: 'Đã hết thời gian.' };
    let ansStr; try { ansStr = JSON.stringify(answer ?? null); } catch { return { error: 'Đáp án không hợp lệ.' }; }
    if (ansStr.length > 20000) return { error: 'Đáp án quá dài.' };
    const q = this.questions[qIndex]; const g = Q.grade(q, this.qkey(qIndex), answer);
    const timeMs = Math.max(0, Math.min(t, cq.deadline) - cq.startsAt);
    let points = 0, speed = 0;
    if (!g.needsGrading) { points = q.points * g.ratio; if (this.settings.speedBonus && g.correct) speed = Math.round(q.points * 0.2 * Math.max(0, (cq.deadline - t) / (cq.deadline - cq.startsAt))); }
    if (this.dbOn()) {
      try { stmt.insAnswer.run(this.sessionId, p.id, qIndex, q.id || null, 'main', ansStr, g.ratio, g.correct ? 1 : 0, points, speed, timeMs, g.needsGrading ? 1 : 0, t); }
      catch (e) { if (String(e.message).includes('UNIQUE')) return { error: 'Em đã gửi đáp án cho câu này.' }; throw e; }
    }
    cq.answers.set(p.id, { ...g, points, speed, timeMs, answer });
    this.lastActivity = t; this.fx({ type: 'answered', id: p.id, avatar: p.look.avatar }); this.pushState(); this.maybeAllAnswered();
    return { ok: true };
  }
  maybeAllAnswered() {
    const cq = this.cq; if (!cq || cq.revealed || this.paused || this.phase !== 'question') return;
    const conn = this.connectedPlayers();
    if (conn.length && conn.every(p => cq.answers.has(p.id)) && this.timerAt - now() > 1200) this.schedule(900, () => this.reveal());
  }
  reveal(silent) {
    const cq = this.cq; if (!cq || cq.revealed) return;
    cq.revealed = true;
    const q = this.questions[cq.qIndex];
    let correctCount = 0, ratioSum = 0;
    const n = this.connectedPlayers().length || this.players.size;
    for (const p of this.players.values()) {
      const a = cq.answers.get(p.id);
      const res = { qIndex: cq.qIndex, answered: !!a, correct: !!a?.correct, ratio: a ? (a.needsGrading ? 0 : a.ratio) : 0, pending: !!a?.needsGrading, knowledge: 0, item: null };
      if (a) {
        if (a.correct) correctCount++; ratioSum += a.needsGrading ? 0 : a.ratio;
        p.answered++; p.totalTime += a.timeMs; p.knowledge += a.points + a.speed; res.knowledge = Math.round(a.points + a.speed);
        if (!a.needsGrading) { if (a.correct) p.correct++; else p.wrong++; p.ratios.push(r2(a.ratio)); }
        if (a.correct) {
          p.streak++; p.bestStreak = Math.max(p.bestStreak, p.streak);
          const it = M.ITEM_ORDER.find(k => !p.items.includes(k)); if (it) { p.items.push(it); res.item = it; }
        } else if (!a.needsGrading) p.streak = 0;
      } else if (p.connected) { p.streak = 0; p.ratios.push(0); }
      res.explanation = this.settings.showExplanation ? q.data.explanation || '' : '';
      res.reveal = Q.reveal(q, this.qkey(cq.qIndex)); res.answerText = Q.answerText(q, true);
      res.total = Math.round(p.knowledge);
      p.lastResult = res; this.toPlayer(p, 'cresult', res);
    }
    const rate = n ? correctCount / n : 0;
    this.classStats.correctSum += ratioSum; this.classStats.possible += n;
    const summary = { qIndex: cq.qIndex, answeredCount: cq.answers.size, correctCount, correctRate: Math.round(rate * 100), dist: this.distribution(q, cq),
      reveal: Q.reveal(q, this.qkey(cq.qIndex)), explanation: this.settings.showExplanation ? q.data.explanation || '' : '', answerText: Q.answerText(q, true), question: Q.sanitize(q, this.qkey(cq.qIndex)) };
    this.summary = summary;
    this.history.push({ qIndex: cq.qIndex, round: this.round, correctRate: summary.correctRate, answeredCount: summary.answeredCount });
    if (this.dbOn()) stmt.sessSettings.run(JSON.stringify({ ...this.settings, played: this.history.map(h => h.qIndex) }), this.sessionId);
    this.persistAll();
    if (silent) return;
    const slot = this.plan[this.round - 1];
    this.go('reveal', M.DEFAULTS.revealSec * 1000, () => (slot ? this.startVote(slot) : this.nextQuestion()), { summary });
  }
  distribution(q, cq) {
    const counts = {}; let correct = 0, partial = 0, wrong = 0, pending = 0;
    for (const a of cq.answers.values()) {
      if (a.needsGrading) pending++; else if (a.correct) correct++; else if (a.ratio > 0) partial++; else wrong++;
      if (['single', 'media'].includes(q.type)) counts[a.answer] = (counts[a.answer] || 0) + 1;
      else if (q.type === 'multiple' && Array.isArray(a.answer)) a.answer.forEach(t => { counts[t] = (counts[t] || 0) + 1; });
      else if (q.type === 'truefalse') { const k = String(a.answer === true || a.answer === 'true'); counts[k] = (counts[k] || 0) + 1; }
    }
    return { counts, correct, partial, wrong, pending, noAnswer: Math.max(0, this.players.size - cq.answers.size) };
  }

  // ---------------- Bỏ phiếu ----------------
  startVote(slot) {
    this.cq = null;
    const ms = (this.settings.voteSec || M.DEFAULTS.voteSec) * 1000;
    this.vote = { slot, round: this.round, options: M.optionKeys(slot, this.choices), ballots: new Map(), until: now() + ms, closed: false };
    this.go('vote', ms + 300, () => this.closeVote(), { vote: this.votePayload(true) });
  }
  counts() { const c = {}; for (const k of this.vote.options) c[k] = 0; for (const k of this.vote.ballots.values()) c[k]++; return c; }
  votePayload(host) {
    const v = this.vote; if (!v) return null;
    return { slot: v.slot, round: v.round, label: M.SLOTS[v.slot].round, ask: M.SLOTS[v.slot].ask, options: v.options, until: v.until, ...(host ? { counts: this.counts(), total: v.ballots.size } : {}) };
  }
  castVote(p, { round, key } = {}) {
    const v = this.vote;
    if (!v || v.closed || this.phase !== 'vote' || this.paused) return { error: 'Hiện chưa mở bỏ phiếu.' };
    if (round !== v.round) return { error: 'Vòng bỏ phiếu đã thay đổi.' };
    if (v.ballots.has(p.id)) return { error: 'Em đã bỏ phiếu ở vòng này rồi.' };
    if (!v.options.includes(key)) return { error: 'Lựa chọn không hợp lệ.' };
    if (now() > v.until + GRACE_MS) return { error: 'Đã hết thời gian bỏ phiếu.' };
    v.ballots.set(p.id, key); p.votes[v.slot] = key;
    this.lastActivity = now(); this._voteDirty = true; this.pushState(); this.maybeAllVoted();
    return { ok: true, key };
  }
  maybeAllVoted() {
    const v = this.vote; if (!v || v.closed || this.paused || this.phase !== 'vote') return;
    const conn = this.connectedPlayers();
    if (conn.length && conn.every(p => v.ballots.has(p.id)) && this.timerAt - now() > 1200) this.schedule(800, () => this.closeVote());
  }
  closeVote(silent) {
    const v = this.vote; if (!v || v.closed) return;
    v.closed = true;
    const counts = this.counts(); const max = Math.max(0, ...Object.values(counts));
    const top = v.options.filter(k => counts[k] === max);
    const winner = top[crypto.randomInt(top.length)];
    const entry = { round: v.round, slot: v.slot, label: M.SLOTS[v.slot].round, counts, total: v.ballots.size, winner, winnerName: M.optionName(v.slot, winner), tie: top.length > 1 && max > 0, auto: max === 0 };
    this.choices[v.slot] = winner; this.voteLog.push(entry); this.announce = entry;
    for (const p of this.players.values()) this.toPlayer(p, 'voteResult', { ...entry, mine: v.ballots.get(p.id) || null });
    this.saveCase();
    if (silent) return;
    this.go('announce', M.DEFAULTS.announceSec * 1000, () => this.nextQuestion(), { announce: entry, choices: this.choices });
  }

  // ---------------- Công chiếu & vinh danh ----------------
  movieArgs() {
    const names = this.settings.showCredits ? [...this.players.values()].map(p => p.name) : [];
    return { choices: this.choices, seed: this.seed, className: this.settings.className || '', credits: names, directors: this.players.size };
  }
  saveCase() {
    if (!this.dbOn()) return;
    stmt.sessCase.run(JSON.stringify({ movie: this.movieArgs(), votes: this.voteLog, classAccuracy: this.classAccuracy() }), this.sessionId);
  }
  startPremiere() {
    this.unschedule(); this.cq = null; this.vote = null;
    const args = this.movieArgs();
    const film = M.buildMovie(args);
    this.movie = { args, title: film.title, duration: film.duration, startAt: now() + 1500, choices: film.choices };
    this.saveCase(); this.persistAll();
    if (this.dbOn()) stmt.sessStatus.run('running', now(), null, 1, this.sessionId);
    this.go('premiere', (film.duration + 2.5) * 1000, () => this.toResults(), { movie: this.movie });
  }
  toResults() {
    this.unschedule();
    this.results = this.buildResults();
    this.persistAll(); this.saveCase();
    for (const p of this.players.values()) this.toPlayer(p, 'final', this.personalFinal(p));
    this.go('results', (this.solo ? 90 : 240) * 1000, () => this.finish(), { results: this.results });
  }
  improvement(p) {
    const r = p.ratios; if (r.length < 2) return 0;
    const h = Math.floor(r.length / 2); const avg = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
    return avg(r.slice(h)) - avg(r.slice(0, h));
  }
  accuracy(p) { return p.ratios.length ? p.ratios.reduce((s, x) => s + x, 0) / p.ratios.length : 0; }
  buildResults() {
    const ps = [...this.players.values()];
    const card = (p) => ({ id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color, items: p.items, knowledge: Math.round(p.knowledge), correct: p.correct, accuracy: Math.round(this.accuracy(p) * 100) });
    const top = ps.slice().sort((a, b) => b.knowledge - a.knowledge || b.correct - a.correct || a.totalTime - b.totalTime).filter(p => p.knowledge > 0).slice(0, 3).map(card);
    const topIds = new Set(top.map(t => t.id));
    const imp = ps.filter(p => !topIds.has(p.id) && this.improvement(p) > 0.2).sort((a, b) => this.improvement(b) - this.improvement(a))[0];
    const stars = ps.filter(p => !topIds.has(p.id) && p.ratios.length >= 2 && this.accuracy(p) >= 0.8).sort((a, b) => this.accuracy(b) - this.accuracy(a) || b.knowledge - a.knowledge).slice(0, 8).map(card);
    return { top, improved: imp ? { ...card(imp), delta: Math.round(this.improvement(imp) * 100) } : null, stars, classAccuracy: this.classAccuracy(), rounds: this.history.length, players: ps.length,
      votes: this.voteLog.length, ballots: this.voteLog.reduce((s, v) => s + v.total, 0), title: this.movie?.title || '', choices: this.movie?.choices || this.choices };
  }
  personalFinal(p) {
    const r = this.results || this.buildResults();
    const rank = [...this.players.values()].sort((a, b) => b.knowledge - a.knowledge).findIndex(x => x.id === p.id) + 1;
    const won = this.voteLog.filter(v => p.votes[v.slot] === v.winner).length;
    return { name: p.name, avatar: p.look.avatar, color: p.look.color, knowledge: Math.round(p.knowledge), correct: p.correct, answered: p.answered, total: this.history.length,
      accuracy: Math.round(this.accuracy(p) * 100), bestStreak: p.bestStreak, items: p.items, votes: Object.keys(p.votes).length, votesWon: won,
      top3: r.top.some(t => t.id === p.id) ? rank : 0, improved: r.improved?.id === p.id, star: r.stars.some(s => s.id === p.id), title: r.title };
  }
  classAccuracy() { return this.classStats.possible ? Math.round(this.classStats.correctSum / this.classStats.possible * 100) : 0; }
  replay() { if (!this.movie) return { error: 'Chưa có phim để chiếu lại.' }; this.movie.startAt = now() + 800; this.io.to(this.hostRoom).emit('replay', this.movie); return { ok: true }; }

  slowTick() {
    if (this._voteDirty && this.phase === 'vote' && this.vote) { this._voteDirty = false; this.io.to(this.hostRoom).emit('votes', { round: this.vote.round, counts: this.counts(), total: this.vote.ballots.size }); }
    if (this._stateDirty) this.pushState(true);
  }

  // ---------------- Gửi dữ liệu ----------------
  emitAll(ev, data) { this.io.to(this.rid).emit(ev, data); this.io.to(this.hostRoom).emit(ev, data); }
  toPlayer(p, ev, data) { if (p.socketId) this.io.to(p.socketId).emit(ev, data); }
  fx(ev) { this.io.to(this.hostRoom).emit('fx', ev); }
  leaderboard(limit = 10) { return [...this.players.values()].sort((a, b) => b.knowledge - a.knowledge).slice(0, limit).map((p, i) => ({ rank: i + 1, id: p.id, name: p.name, avatar: p.look.avatar, knowledge: Math.round(p.knowledge) })); }
  cqPayload() {
    const cq = this.cq; if (!cq || cq.revealed) return null;
    return { qIndex: cq.qIndex, question: Q.sanitize(this.questions[cq.qIndex], this.qkey(cq.qIndex)), startsAt: cq.startsAt, deadline: cq.deadline };
  }
  phasePayload(extra = {}) {
    const base = {
      phase: this.phase, name: M.PHASES[this.phase] || '', round: this.round, total: this.order.length, plan: this.plan,
      until: this.phaseUntil, serverNow: now(), paused: this.paused, solo: this.solo, title: this.setTitle, className: this.settings.className || '',
      cq: this.cqPayload(), choices: this.choices, leaderboard: this.leaderboardVisible ? this.leaderboard(5) : null,
    };
    if (this.phase === 'reveal' && this.summary) base.summary = this.summary;
    if (this.phase === 'vote' && this.vote) base.vote = this.votePayload(false);
    if (this.phase === 'announce' && this.announce) base.announce = this.announce;
    if (this.phase === 'premiere' && this.movie) base.movie = this.movie;
    if (this.phase === 'results' || this.phase === 'ended') { base.results = this.results; base.movie = this.movie; }
    return { ...base, ...extra };
  }
  broadcastPhase(extra = {}) {
    const payload = this.phasePayload(extra);
    // điện thoại không nhận số phiếu trực tiếp (tránh chạy theo số đông); màn chiếu nhận đầy đủ
    const forPlayers = payload.vote ? { ...payload, vote: this.votePayload(false) } : payload;
    this.io.to(this.rid).emit('phase', forPlayers);
    this.io.to(this.hostRoom).emit('phase', payload.vote ? { ...payload, vote: this.votePayload(true) } : payload);
  }
  selfPayload(p) {
    return {
      id: p.id, name: p.name, look: p.look, knowledge: Math.round(p.knowledge), correct: p.correct, answered: p.answered, streak: p.streak, items: p.items,
      answered_now: !!(this.cq && !this.cq.revealed && this.cq.answers.has(p.id)),
      voted_now: this.vote && !this.vote.closed ? this.vote.ballots.get(p.id) || null : null, serverNow: now(),
    };
  }
  sendSelf(p) { if (p.socketId) this.io.to(p.socketId).emit('self', this.selfPayload(p)); }
  broadcastSelves() { for (const p of this.players.values()) this.sendSelf(p); }
  rosterPayload() { return [...this.players.values()].map(p => ({ id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color, items: p.items, connected: p.connected })); }
  pushRoster() {
    if (this._rosterTimer) return; this._rosterTimer = setTimeout(() => { this._rosterTimer = null; this.io.to(this.hostRoom).emit('roster', this.rosterPayload()); }, 400);
  }
  hostState() {
    const players = [...this.players.values()].map(p => ({ id: p.id, name: p.name, avatar: p.look.avatar, color: p.look.color, items: p.items, connected: p.connected, knowledge: Math.round(p.knowledge),
      answered: !!(this.cq && !this.cq.revealed && this.cq.answers.has(p.id)), voted: !!(this.vote && !this.vote.closed && this.vote.ballots.has(p.id)) }));
    return {
      code: this.code, sessionId: this.sessionId, setTitle: this.setTitle, settings: this.settings, phase: this.phase, paused: this.paused, locked: this.locked,
      round: this.round, total: this.order.length, plan: this.plan, players, connectedCount: this.connectedPlayers().length,
      answeredCount: this.cq && !this.cq.revealed ? this.cq.answers.size : 0, votedCount: this.vote && !this.vote.closed ? this.vote.ballots.size : 0,
      leaderboard: this.leaderboard(10), leaderboardVisible: this.leaderboardVisible, classAccuracy: this.classAccuracy(), choices: this.choices, voteLog: this.voteLog,
      history: this.history, estimateSec: M.estimateSec(this.order.length, this.settings.answerSec || 24, this.settings.voteSec),
    };
  }
  pushState(immediate) {
    if (!immediate) { this._stateDirty = true; return; }
    this._stateDirty = false; this.io.to(this.hostRoom).emit('state', this.hostState());
  }
}

module.exports = { MovieRoom };
