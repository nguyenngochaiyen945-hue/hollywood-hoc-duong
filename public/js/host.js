// Màn hình trình chiếu – Hollywood Học Đường: phim trường toàn màn hình, mã QR lớn, danh sách học sinh,
// câu hỏi + đồng hồ + biểu đồ đáp án, bỏ phiếu trực tiếp, công bố lựa chọn, buổi công chiếu và bảng vinh danh.
import { io } from '/socket.io/socket.io.esm.min.js';
import * as M from './shared/movie.mjs';
import { $, $$, esc, api, toast, icon, copyText, rich, renderMath, confirmBox } from './common.js';
import { sfx, playMusic, audioSettings, setMuted, ensureAudio, setDuck } from './audio.js';
import { renderQuestionDisplay } from './qrender.js';
import { avatarSvg, makeCanvas, COLORS } from './art.js';
import { drawStudio } from './film.js';
import { MoviePlayer, thumb } from './player.js';

const code = new URLSearchParams(location.search).get('code');
if (!code) location.href = '/giao-vien';
const OPT_COLORS = ['#e8455a', '#2f86e8', '#e8a21f', '#23a85d', '#b27cff', '#ff8a3d', '#3bc4ff', '#ff4f8b'];
let st = null, ph = null, offset = 0, info = null, roster = [], lastQ = null, timerInt = null, player = null, movieKey = '', liveVotes = null;
const serverNow = () => Date.now() + offset;
const nameOf = (id) => st?.players.find(p => p.id === id)?.name || roster.find(p => p.id === id)?.name || '';
const thumbUrl = new Map();
const thumbImg = (slot, key, choices, wide = false) => { const k = `${slot}:${key}:${slot === 'costume' ? choices?.actor : ''}:${wide}`; if (!thumbUrl.has(k)) thumbUrl.set(k, thumb(slot, key, choices || {}, wide ? 480 : 320, wide ? 170 : 200).toDataURL('image/png')); return thumbUrl.get(k); };

// ================= Phim trường trên màn hình chung =================
class Studio {
  constructor(el) {
    const c = makeCanvas(el); this.ctx = c.ctx; this.st = c.st; this.choices = {}; this.added = {}; this.t0 = performance.now(); this.dim = 0; this.dimTo = 0; this.paused = false;
    this.confetti = [];
    const loop = () => { this.raf = requestAnimationFrame(loop); if (!this.paused && !document.hidden) this.frame(); }; loop();
  }
  now() { return (performance.now() - this.t0) / 1000; }
  setChoices(ch) {
    const t = this.now(); let fresh = null;
    for (const k of Object.keys(ch || {})) if (!this.choices[k]) { this.added[k] = t; fresh = k; }
    this.choices = { ...(ch || {}) }; return fresh;
  }
  burst(n = 120) { const w = this.st.w, h = this.st.h; const cols = ['#ffd23f', '#ff5fa2', '#3fa9f5', '#7ee06a', '#ffffff', '#a855f7']; for (let i = 0; i < (audioSettings.calm ? n / 4 : n); i++) this.confetti.push({ x: w * Math.random(), y: -20 - Math.random() * h * 0.4, vx: (Math.random() - 0.5) * 60, vy: 80 + Math.random() * 160, r: Math.random() * 6, s: 5 + Math.random() * 7, c: cols[i % cols.length], life: 4 + Math.random() * 2 }); }
  frame() {
    const c = this.ctx, w = this.st.w, h = this.st.h; const t = this.now();
    this.dim += (this.dimTo - this.dim) * 0.08;
    drawStudio(c, w, h, t, { choices: this.choices, added: this.added, rec: ph && !['lobby', 'results', 'ended'].includes(ph.phase), dim: this.dim });
    if (this.confetti.length) {
      const dt = 1 / 60;
      for (const p of this.confetti) { p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 4; p.life -= dt; c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.c; c.globalAlpha = Math.min(1, p.life); c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); c.restore(); }
      this.confetti = this.confetti.filter(p => p.life > 0 && p.y < h + 30);
    }
  }
}
const studio = new Studio($('#stage'));

// ================= Kết nối =================
$('#bSound').onclick = () => { ensureAudio(); setMuted(!audioSettings.muted); soundIco(); };
const soundIco = () => { $('#bSound').innerHTML = icon(audioSettings.muted ? 'mute' : 'sound'); }; soundIco();
$('#bFull').innerHTML = icon('full'); $('#bFull').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); };
document.addEventListener('pointerdown', () => { ensureAudio(); if (ph) musicFor(ph); }, { once: true });

const socket = io({ transports: ['websocket', 'polling'] });
socket.on('connect', () => socket.emit('host:join', code, (r) => { if (r?.error) { toast(r.error, 'err'); setTimeout(() => { location.href = '/giao-vien'; }, 2000); } }));
socket.on('disconnect', () => toast('Mất kết nối máy chủ – đang kết nối lại…', 'err'));
api(`/api/rooms/${code}/info`).then(r => { info = r; $('#qrImg').src = r.qr; $('#qrBig').src = r.qr; $('#joinHost').textContent = r.url.replace(/^https?:\/\//, '').replace(/\?.*/, ''); $('#bigCode').textContent = r.code; $('#qrCode2').textContent = r.code; $('#tCode').textContent = r.code; }).catch(() => toast('Không tải được thông tin phòng', 'err'));
$('#bQrBig').onclick = () => $('#qrFull').classList.remove('hidden');
$('#qrFull').onclick = () => $('#qrFull').classList.add('hidden');
$('#bCopy').onclick = () => { if (info) copyText(info.url).then(() => toast('Đã sao chép đường link', 'ok')); };

socket.on('state', (s) => {
  const prevN = st?.players.length || 0; st = s;
  $('#tPlayers').textContent = s.connectedCount;
  $('#tAns').textContent = `${s.answeredCount}/${s.connectedCount}`;
  $('#tVote').textContent = `${s.votedCount}/${s.connectedCount}`;
  $('#tAcc').textContent = s.classAccuracy + '%'; $('#tAccBox').classList.toggle('hidden', !s.history?.length);
  if (s.players.length > prevN && s.phase === 'lobby') sfx.select();
  renderLobby(); renderControls(); renderBoard(); renderStrip();
});
socket.on('roster', (l) => { roster = l; renderLobby(); });
socket.on('phase', (p) => { const prev = ph; ph = p; offset = p.serverNow - Date.now(); onPhase(p, prev); });
socket.on('votes', (v) => { if (ph?.phase === 'vote' && ph.vote?.round === v.round) { liveVotes = v; renderVoteBars(); } });
socket.on('replay', (mv) => { startMovie(mv, true); });
socket.on('fx', (e) => { if (e.type === 'join') feed(`${e.name} đã vào phim trường`); });

// ================= Giai đoạn =================
function musicFor(p) {
  if (p.phase === 'premiere' && player) return;
  const m = { lobby: 'lobby', intro: 'studio', question: 'quiz', reveal: 'quiz', vote: 'suspense', announce: 'suspense', results: 'results' }[p.phase] || null;
  playMusic(p.paused ? 'lobby' : m); setDuck(p.phase === 'question');
}
function onPhase(p, prev) {
  const changed = !prev || prev.phase !== p.phase || prev.round !== p.round;
  const fresh = studio.setChoices(p.choices);
  $('#tPhase').textContent = p.paused ? 'Tạm dừng' : (M.PHASES[p.phase] || p.name || '');
  const slot = p.plan?.[(p.round || 1) - 1];
  $('#tRound').textContent = p.total && p.round && ['question', 'reveal', 'vote', 'announce'].includes(p.phase) ? `Vòng ${Math.min(p.round, p.total)}/${p.total}${slot ? ' · ' + M.SLOTS[slot].round : ''}` : '';
  $('#tAnsBox').classList.toggle('hidden', p.phase !== 'question');
  $('#tVoteBox').classList.toggle('hidden', p.phase !== 'vote');
  musicFor(p);
  clearInterval(timerInt);
  const tick = () => { const l = p.until && !p.paused && p.phase !== 'premiere' ? Math.max(0, Math.ceil((p.until - serverNow()) / 1000)) : null; $('#tTimerBox').classList.toggle('hidden', l == null); $('#tTimer').textContent = l ?? ''; $('#tTimerBox').classList.toggle('low', l != null && l <= 5); const rn = $('#ringN'); if (rn && l != null) rn.textContent = l; if (p.phase === 'vote' && l != null && l <= 3 && l > 0 && tick.last !== l) { tick.last = l; sfx.tick(); } };
  tick(); timerInt = setInterval(tick, 250);
  $('#lobby').classList.toggle('hidden', p.phase !== 'lobby');
  if (!['results', 'ended'].includes(p.phase)) $('#results').classList.add('hidden');
  if (!['question', 'reveal'].includes(p.phase)) $('#qpanel').classList.add('hidden');
  if (p.phase !== 'vote') $('#votePanel').classList.add('hidden');
  if (p.phase !== 'announce') $('#announce').classList.add('hidden');
  if (p.phase !== 'intro') $('#intro').classList.add('hidden');
  if (p.phase !== 'premiere' && !(player && !player.ended)) stopMovie();
  studio.dimTo = ['question', 'reveal', 'vote'].includes(p.phase) ? 0.55 : ['results', 'ended'].includes(p.phase) ? 0.45 : 0;
  if (p.paused) banner('Tạm dừng', 'Đạo diễn trưởng đang giải thích – học sinh chờ một chút nhé');
  switch (p.phase) {
    case 'intro': if (changed) { sfx.clapper(); setTimeout(() => sfx.fanfare(), 350); } showIntro(p); break;
    case 'question': if (p.cq) showQuestion(p.cq); break;
    case 'reveal': if (p.summary) showReveal(p.summary); break;
    case 'vote': if (changed) { liveVotes = { counts: p.vote?.counts || {}, total: p.vote?.total || 0 }; sfx.whoosh(); } showVote(p.vote); break;
    case 'announce': if (p.announce) showAnnounce(p.announce, changed, fresh); break;
    case 'premiere': if (p.movie) startMovie(p.movie); break;
    case 'results': case 'ended':
      if (changed && p.phase === 'results') { studio.burst(160); sfx.applause(); setTimeout(() => sfx.victory(), 500); }
      showResults(p.results, p.movie); break;
  }
  renderControls(); renderBoard(); renderStrip();
}
function showIntro(p) {
  const el = $('#intro'); el.classList.remove('hidden');
  el.innerHTML = `<div class="clapboard"><div class="cb-top"></div><div class="cb-body"><small>HÃNG PHIM</small><b>${esc(p.className ? `LỚP ${p.className}` : 'HỌC ĐƯỜNG')}</b><div class="cb-row"><span>Cảnh 1</span><span>Lần quay 1</span><span>${p.total} vòng</span></div></div></div>
    <div class="intro-plan">${(p.plan || []).map((s, i) => `<div class="ip" style="--d:${i * 0.12}s"><b>${i + 1}</b><span>${esc(M.SLOTS[s].round)}</span></div>`).join('')}</div>
    <p class="intro-note">Trả lời câu hỏi → xem đáp án → cả lớp bỏ phiếu quyết định bộ phim!</p>`;
}
function showQuestion(cq) {
  const el = $('#qpanel'); const q = cq.question; lastQ = { qIndex: cq.qIndex, q };
  el.classList.remove('hidden'); el.className = 'qpanel panel fancy';
  el.innerHTML = `<div class="q-head"><span class="badge gold">Câu ${ph.round}/${ph.total}</span><span class="badge">${esc(({ single: 'Một đáp án', multiple: 'Nhiều đáp án', truefalse: 'Đúng/Sai', tfgroup: 'Đúng/sai nhiều nhận định', short: 'Trả lời ngắn', fill: 'Điền khuyết', match: 'Nối cặp', dragdrop: 'Kéo thả', order: 'Sắp xếp', hotspot: 'Câu hỏi hình ảnh', media: 'Âm thanh / video', essay: 'Tự luận' })[q.type] || '')}</span><span class="grow"></span><div class="ring"><b class="n" id="ringN"></b><small>giây</small></div></div>
    <div id="qDisp"></div><div id="qOpts"></div><div class="q-note">Học sinh trả lời trên máy của mình · <b id="qAnsN">${st?.answeredCount || 0}/${st?.connectedCount || 0}</b> bạn đã trả lời</div>`;
  renderQuestionDisplay($('#qDisp'), q);
  if (q.type === 'hotspot' && q.media?.url) $('#qDisp').insertAdjacentHTML('beforeend', `<div class="qmedia"><img src="${esc(q.media.url)}" alt=""></div>`);
  if (q.options && ['single', 'multiple', 'media'].includes(q.type)) $('#qOpts').innerHTML = `<div class="host-opts">${q.options.map((o, i) => `<div class="hopt" style="--c:${OPT_COLORS[i % 8]}"><b>${String.fromCharCode(65 + i)}</b><span class="rich">${rich(o.text || '', { inline: true })}</span></div>`).join('')}</div>`;
  else if (q.type === 'truefalse') $('#qOpts').innerHTML = `<div class="host-opts two"><div class="hopt" style="--c:#23a85d"><b>Đ</b><span>Đúng</span></div><div class="hopt" style="--c:#e8455a"><b>S</b><span>Sai</span></div></div>`;
  renderMath(el);
}
setInterval(() => { const n = $('#qAnsN'); if (n && st) n.textContent = `${st.answeredCount}/${st.connectedCount}`; }, 400);
function showReveal(s) {
  const el = $('#qpanel'); el.classList.remove('hidden'); el.className = 'qpanel panel fancy reveal';
  const d = s.dist; const q = s.question || (lastQ?.qIndex === s.qIndex ? lastQ.q : null); let cols = [];
  if (q && ['single', 'media', 'multiple'].includes(q.type)) cols = q.options.map((o, i) => ({ k: String.fromCharCode(65 + i), v: d.counts?.[o.id] || 0, ok: s.reveal?.correct?.includes?.(o.id), c: OPT_COLORS[i % 8] }));
  else if (q && q.type === 'truefalse') cols = [{ k: 'Đúng', v: d.counts?.true || 0, ok: s.reveal?.correct === true, c: '#23a85d' }, { k: 'Sai', v: d.counts?.false || 0, ok: s.reveal?.correct === false, c: '#e8455a' }];
  else cols = [{ k: 'Đúng', v: d.correct, ok: true, c: '#23a85d' }, { k: 'Một phần', v: d.partial, c: '#e8a21f' }, { k: 'Chưa đúng', v: d.wrong, c: '#e8455a' }, ...(d.pending ? [{ k: 'Chờ chấm', v: d.pending, c: '#8f7bff' }] : [])];
  cols.push({ k: 'Chưa trả lời', v: d.noAnswer, c: '#7a86b8' });
  const max = Math.max(1, ...cols.map(c => c.v));
  const slot = ph.plan?.[ph.round - 1];
  el.innerHTML = `<div class="q-head"><span class="badge gold">Đáp án câu ${ph.round}</span><span class="grow"></span><span class="rate">${s.correctRate}% trả lời đúng</span></div>
    <div class="rev-grid"><div><div id="qDisp"></div><div class="ans-line big"><b>Đáp án đúng:</b> <span class="rich">${rich(s.answerText || '', { inline: true })}</span></div>${s.explanation ? `<div class="explain-box"><b>Giải thích:</b> <span class="rich">${rich(s.explanation, { inline: true })}</span></div>` : ''}</div>
    <div class="dist">${cols.map(c => `<div class="col ${c.ok ? 'ok' : ''}"><span class="v">${c.v}</span><i style="height:${Math.round(c.v / max * 100)}%;background:${c.c}"></i><span class="k">${esc(c.k)}${c.ok ? ' ✓' : ''}</span></div>`).join('')}</div></div>
    <div class="q-note">${slot ? `${icon('vote')} Tiếp theo: cả lớp bỏ phiếu <b>${esc(M.SLOTS[slot].round)}</b> – trả lời sai vẫn được bỏ phiếu!` : 'Trả lời đúng nhận một vật phẩm trang trí cho nhân vật.'}</div>`;
  if (q) renderQuestionDisplay($('#qDisp'), q);
  renderMath(el);
  if (s.correctRate >= 70) sfx.correct(); else sfx.encourage();
}
function showVote(v) {
  if (!v) return; const el = $('#votePanel'); el.classList.remove('hidden');
  el.innerHTML = `<div class="vp-head"><div><small>${icon('vote')} Vòng ${v.round} · ${esc(v.label)}</small><h2>${esc(v.ask)}</h2></div><div class="vp-count"><b id="vpN">0</b><small>phiếu</small></div></div>
    <div class="vp-grid n${v.options.length}">${v.options.map(k => `<div class="vp-opt" data-k="${k}"><img alt="" src="${thumbImg(v.slot, k, ph.choices, v.options.length > 3)}"><div class="vp-info"><b>${esc(M.optionName(v.slot, k))}</b><div class="vp-bar"><i></i></div><span class="vp-v">0</span></div></div>`).join('')}</div>
    <p class="vp-note">Bỏ phiếu trên điện thoại · mỗi bạn một phiếu · phiếu bầu không ảnh hưởng điểm kiến thức</p>`;
  renderVoteBars();
}
function renderVoteBars() {
  if (!liveVotes) return; const total = liveVotes.total || 0; const max = Math.max(1, ...Object.values(liveVotes.counts || {}));
  const n = $('#vpN'); if (n) { if (+n.textContent !== total && total) sfx.vote(); n.textContent = total; }
  $$('.vp-opt').forEach(o => { const v = liveVotes.counts?.[o.dataset.k] || 0; o.querySelector('.vp-bar i').style.width = (v / max * 100) + '%'; o.querySelector('.vp-v').textContent = v; o.classList.toggle('lead', v === max && v > 0); });
}
function showAnnounce(a, changed, fresh) {
  const el = $('#announce'); el.classList.remove('hidden');
  const total = Math.max(1, a.total);
  const rows = Object.entries(a.counts).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, n]) => `<div class="vbar ${k === a.winner ? 'win' : ''}"><span>${esc(M.optionName(a.slot, k))}</span><i style="width:${Math.round(n / total * 100)}%"></i><b>${n}</b></div>`).join('');
  el.innerHTML = `<div class="an-card"><div class="an-clap">${icon('film')} CẮT! CẢ LỚP ĐÃ CHỌN</div><img alt="" src="${thumbImg(a.slot, a.winner, ph.choices)}"><h1>${esc(a.winnerName)}</h1><p>${esc(a.label)}${a.tie ? ' · hòa phiếu – hãng phim bốc thăm' : ''}${a.auto ? ' · chưa có phiếu – hãng phim tự chọn' : ''}</p><div class="vbars">${rows}</div></div>`;
  if (changed) { sfx.reveal(); setTimeout(() => sfx.clapper(), 150); if (fresh) setTimeout(() => sfx.magic?.(), 700); studio.burst(50); }
}

// ================= Công chiếu =================
function startMovie(mv, replay) {
  const key = mv.title + ':' + mv.startAt; if (movieKey === key) return; movieKey = key;
  stopMovie(true);
  const el = $('#cinema'); el.classList.remove('hidden'); el.querySelector('.cin-screen').innerHTML = '';
  studio.paused = true; ensureAudio();
  player = new MoviePlayer(el.querySelector('.cin-screen'), { sound: true }); player.replaying = !!replay;
  const startLocal = performance.now() + (mv.startAt - serverNow());
  player.play(mv.args, startLocal, () => { setTimeout(() => { if (player?.replaying || ['results', 'ended'].includes(ph?.phase)) { stopMovie(); musicFor(ph); } }, 1500); });
  sfx.projector?.(3);
  renderControls();
}
function stopMovie(keepKey) { if (player) { player.destroy(); player = null; } if (!keepKey) movieKey = ''; $('#cinema').classList.add('hidden'); studio.paused = false; renderControls(); }

// ================= Kết quả =================
function showResults(r, movie) {
  if (!r) return; const el = $('#results'); el.classList.remove('hidden');
  const pod = [r.top[1], r.top[0], r.top[2]];
  const ch = r.choices || {};
  const chosen = M.SLOT_ORDER.filter(s => ch[s] && M.SLOTS[s].list[ch[s]]).map(s => `<div class="ch"><img alt="" src="${thumbImg(s, ch[s], ch)}"><small>${esc(M.SLOTS[s].round)}</small><b>${esc(M.optionName(s, ch[s]))}</b></div>`).join('');
  el.innerHTML = `<div class="res-title">${icon('trophy')} ĐÊM CÔNG CHIẾU</div>
    <div class="res-sub">“${esc(r.title || movie?.title || '')}” – một bộ phim của ${r.players} đạo diễn nhí</div>
    <div class="res-grid">
      ${r.top.length ? `<div class="podium">${pod.map((p, i) => p ? `<div class="pd p${[2, 1, 3][i]}"><div class="av">${avatarSvg(p.avatar, 84, COLORS[p.color ?? 0], p.items)}</div><b>${esc(p.name)}</b><small>${p.knowledge} điểm · ${p.correct} câu đúng</small><div class="blk">${[2, 1, 3][i]}</div></div>` : '<div class="pd empty"></div>').join('')}</div>` : `<div class="no-top panel fancy">${icon('film')}<b>Cả lớp đã cùng làm nên bộ phim!</b><span>Lần sau mình cùng ôn lại để có thêm nhiều câu đúng nhé.</span></div>`}
      <div class="res-side">
        <div class="stat-big"><b>${r.classAccuracy}%</b><span>Tỉ lệ trả lời đúng của cả lớp</span></div>
        ${r.improved ? `<div class="honor panel">${avatarSvg(r.improved.avatar, 60, COLORS[r.improved.color ?? 0], r.improved.items)}<div><small>${icon('up')} Tiến bộ vượt bậc</small><b>${esc(r.improved.name)}</b><span>Nửa sau đúng nhiều hơn ${r.improved.delta}%</span></div></div>` : ''}
        ${r.stars?.length ? `<div class="stars panel"><small>${icon('star')} Ngôi sao chính xác (từ 80% trở lên)</small><div class="star-list">${r.stars.map(s => `<span>${avatarSvg(s.avatar, 30, COLORS[s.color ?? 0], s.items)}${esc(s.name)}</span>`).join('')}</div></div>` : ''}
        <div class="stat-row"><div><b>${r.rounds}</b><span>câu hỏi</span></div><div><b>${r.ballots}</b><span>phiếu bầu</span></div><div><b>${r.players}</b><span>đạo diễn</span></div></div>
      </div>
    </div>
    <div class="chosen-row">${chosen}</div>`;
}

// ================= Phòng chờ, dải lựa chọn, bảng, điều khiển =================
function renderLobby() {
  if (!st || st.phase !== 'lobby') return;
  const list = st.players;
  $('#plTitle').textContent = list.length ? `${st.connectedCount} đạo diễn nhí đã vào phim trường` : 'Đang chờ học sinh…';
  $('#estTxt').textContent = `${st.total} câu · dự kiến khoảng ${Math.round(st.estimateSec / 60)} phút`;
  $('#plist').innerHTML = list.map(p => `<button class="pl ${p.connected ? '' : 'off'}" data-id="${p.id}" title="Mời ra khỏi phòng">${avatarSvg(p.avatar, 40, COLORS[p.color ?? 0], p.items)}<span>${esc(p.name)}</span></button>`).join('');
  $$('#plist .pl').forEach(b => b.onclick = async () => { if (await confirmBox(`Mời ${nameOf(+b.dataset.id)} ra khỏi phòng?`, 'Mời ra')) socket.emit('host:kick', +b.dataset.id); });
}
function renderStrip() {
  const el = $('#strip'); if (!ph || !ph.plan) return;
  const show = ['question', 'reveal'].includes(ph.phase);
  el.classList.toggle('hidden', !show); if (!show) return;
  const ch = ph.choices || {};
  el.innerHTML = ph.plan.map((s, i) => { const k = ch[s]; const cur = ph.round === i + 1 && ['question', 'reveal', 'vote', 'announce'].includes(ph.phase); return `<div class="sp ${k ? 'done' : ''} ${cur ? 'cur' : ''}">${k ? `<img alt="" src="${thumbImg(s, k, ch)}">` : `<i>${i + 1}</i>`}<small>${esc(M.SLOTS[s].round)}</small>${k ? `<b>${esc(M.optionName(s, k))}</b>` : '<b>?</b>'}</div>`; }).join('');
}
function renderBoard() {
  const el = $('#board'); if (!st || !ph) return;
  const on = st.leaderboardVisible && ph.phase === 'announce' && st.leaderboard.some(r => r.knowledge > 0);
  el.classList.toggle('hidden', !on);
  if (!on) return;
  el.innerHTML = `<h3>${icon('trophy')} Điểm kiến thức</h3>${st.leaderboard.slice(0, 5).filter(r => r.knowledge > 0).map(r => `<div class="lb-row"><span class="r">${r.rank}</span>${avatarSvg(r.avatar, 26)}<span class="nm">${esc(r.name)}</span><b>${r.knowledge}</b></div>`).join('')}`;
}
function feed(text, kind = '') {
  const el = document.createElement('div'); el.className = 'fd ' + kind; el.textContent = text; $('#feed').prepend(el);
  while ($('#feed').children.length > 5) $('#feed').lastChild.remove();
  setTimeout(() => el.classList.add('out'), 4000); setTimeout(() => el.remove(), 4600);
}
function banner(t, s, kind = '') {
  const el = document.createElement('div'); el.className = `hw-banner ${kind}`; el.innerHTML = `<div class="t">${esc(t)}</div>${s ? `<div class="s">${esc(s)}</div>` : ''}`;
  $('#banners').innerHTML = ''; $('#banners').appendChild(el); setTimeout(() => el.classList.add('out'), 3000); setTimeout(() => el.remove(), 3600);
}
function renderControls() {
  if (!st || !ph) return; const p = ph.phase;
  $('#cStart').classList.toggle('hidden', p !== 'lobby'); $('#cStart').disabled = !st.players.length;
  $('#cLock').textContent = st.locked ? 'Mở khóa phòng' : 'Khóa phòng';
  const live = !['lobby', 'results', 'ended', 'premiere'].includes(p);
  $('#cPause').classList.toggle('hidden', !live); $('#cPause').textContent = st.paused ? 'Tiếp tục' : 'Tạm dừng';
  $('#cNext').classList.toggle('hidden', !live && p !== 'results'); $('#cNext').textContent = p === 'results' ? 'Kết thúc buổi chơi' : 'Bỏ qua bước này';
  $('#cExtend').classList.toggle('hidden', !['question', 'reveal', 'vote'].includes(p));
  $('#cEnd').classList.toggle('hidden', !live);
  $('#cReplay').classList.toggle('hidden', !['results', 'ended'].includes(p) || !!player);
  $('#cBoard').textContent = `Bảng xếp hạng: ${st.leaderboardVisible ? 'Bật' : 'Tắt'}`;
  $('#cReport').classList.toggle('hidden', !['results', 'ended'].includes(p));
}
const Hx = (ev, arg) => new Promise(res => socket.emit(ev, arg, (r) => { if (r?.error) toast(r.error, 'err'); res(r); }));
$('#cStart').onclick = () => { ensureAudio(); Hx('host:start'); };
$('#cLock').onclick = () => Hx('host:lock', !st?.locked);
$('#cPause').onclick = () => Hx(st?.paused ? 'host:resume' : 'host:pause');
$('#cNext').onclick = () => Hx('host:next');
$('#cExtend').onclick = () => Hx('host:extend', 10);
$('#cBoard').onclick = () => Hx('host:leaderboard', !st?.leaderboardVisible);
$('#cReplay').onclick = () => { ensureAudio(); Hx('host:replay'); };
$('#cEnd').onclick = async () => { if (await confirmBox('Kết thúc sớm? Các vòng còn lại sẽ được hãng phim tự chọn và bộ phim được công chiếu ngay.', 'Kết thúc sớm')) Hx('host:end'); };
$('#cReport').onclick = () => { if (st?.sessionId) window.open(`/giao-vien#bao-cao/${st.sessionId}`, '_blank'); };
$('#cinema').addEventListener('dblclick', () => { if (player?.replaying) { stopMovie(); musicFor(ph); } });
