// Thiết bị học sinh – Hollywood Học Đường: vào phòng không cần tài khoản, chọn nhân vật, trả lời câu hỏi,
// bỏ phiếu chọn diễn biến bộ phim và xem bộ phim cả lớp cùng làm. Mọi điểm số và phiếu bầu do máy chủ xác nhận.
import { io } from '/socket.io/socket.io.esm.min.js';
import * as M from './shared/movie.mjs';
import { $, $$, esc, api, toast, renderMath, icon, rich } from './common.js';
import { sfx, playMusic, ensureAudio, audioSettings, setMuted, setVolume, setCalm, setDuck } from './audio.js';
import { renderAnswerUI, questionHeader } from './qrender.js';
import { avatarSvg, makeCanvas, COLORS } from './art.js';
import { drawStudio } from './film.js';
import { MoviePlayer, thumb } from './player.js';

const qs = new URLSearchParams(location.search);
let code = qs.get('code') || ''; const practice = qs.get('tuhoc') || qs.get('practice') || '';
let sock = null, myKey = null, me = null, ph = null, offset = 0, finalData = null;
let qUI = null, qCur = null, submitted = false, timerInt = null, lastResult = null, myVote = null, voteRound = 0;
let player = null, movieKey = '';
const keyFor = (c) => `hw_key_${c}`;
const ENCOURAGE = ['Không sao cả! Em vẫn được bỏ phiếu cho bộ phim.', 'Cố lên! Đọc lời giải rồi câu sau sẽ đúng.', 'Gần đúng rồi! Đạo diễn giỏi nào cũng từng quay hỏng vài cảnh.', 'Mỗi lần sai là một lần học thêm điều mới.'];
const serverNow = () => Date.now() + offset;
const thumbUrl = new Map();
const thumbImg = (slot, key, choices) => { const k = `${slot}:${key}:${slot === 'costume' ? choices?.actor : ''}`; if (!thumbUrl.has(k)) thumbUrl.set(k, thumb(slot, key, choices || {}, 320, 200).toDataURL('image/png')); return thumbUrl.get(k); };

const soundIcon = () => { $('#btnSound').innerHTML = icon(audioSettings.muted ? 'mute' : 'sound'); }; soundIcon();
$('#btnSettings').innerHTML = icon('settings');
$('#btnSound').onclick = () => { ensureAudio(); setMuted(!audioSettings.muted); soundIcon(); };
$('#btnSettings').onclick = openSettings;
$('#sheetX').onclick = () => $('#sheet').classList.add('hidden');

// ================= Phim trường làm nền =================
class StudioBg {
  constructor(el) {
    const c = makeCanvas(el); this.ctx = c.ctx; this.st = c.st; this.added = {}; this.choices = {}; this.t0 = performance.now(); this.last = 0;
    const loop = (now) => { this.raf = requestAnimationFrame(loop); if (now - this.last < 42 || document.hidden || this.paused) return; this.last = now; this.draw(); };
    this.raf = requestAnimationFrame(loop);
  }
  setChoices(ch) { const t = (performance.now() - this.t0) / 1000; for (const k of Object.keys(ch || {})) if (!this.choices[k]) this.added[k] = t; this.choices = { ...(ch || {}) }; }
  draw() { const t = (performance.now() - this.t0) / 1000; drawStudio(this.ctx, this.st.w, this.st.h, t, { choices: this.choices, added: this.added, rec: ph && !['lobby', 'results', 'ended'].includes(ph.phase), dim: 0.15, cover: true }); }
  stop() { cancelAnimationFrame(this.raf); }
}
let studio = new StudioBg($('#bgStudio'));

// ================= Tham gia =================
$('#inCode').value = code;
$('#btnCode').onclick = checkCode;
$('#inCode').addEventListener('keydown', e => { if (e.key === 'Enter') checkCode(); });
let roomInfo = null; let look = JSON.parse(localStorage.getItem('hw_look') || 'null') || { avatar: M.AVATAR_KEYS[Math.floor(Math.random() * M.AVATAR_KEYS.length)], color: Math.floor(Math.random() * COLORS.length) };
async function checkCode() {
  ensureAudio();
  code = $('#inCode').value.replace(/\D/g, '');
  if (code.length !== 6) return toast('Mã phòng gồm 6 chữ số', 'err');
  const r = await api(`/api/public/room/${code}`).catch(() => ({}));
  if (!r.exists) return toast('Không tìm thấy phòng. Kiểm tra lại mã nhé.', 'err');
  history.replaceState(null, '', `/play?code=${code}`);
  if (localStorage.getItem(keyFor(code))) return connect({ key: localStorage.getItem(keyFor(code)) });
  if (r.locked) return toast('Phòng đã khóa. Nhờ thầy cô mở khóa nhé.', 'err');
  roomInfo = r; showProfile();
}
function showProfile() {
  $('#stepCode').classList.add('hidden'); $('#stepHero').classList.remove('hidden');
  $('#roomTitle').textContent = roomInfo?.title || '';
  if (roomInfo?.requireStudentCode) { $('#codeLbl').textContent = 'Mã học sinh (bắt buộc)'; $('#inSid').placeholder = 'Nhập mã học sinh'; }
  $('#inName').value = $('#inName').value || localStorage.getItem('hw_name') || '';
  renderLook();
}
function renderLook() {
  $('#avGrid').innerHTML = M.AVATAR_KEYS.map(k => `<button type="button" class="av ${look.avatar === k ? 'on' : ''}" data-a="${k}">${avatarSvg(k, 58, COLORS[look.color])}<span>${esc(M.AVATARS[k].name)}</span></button>`).join('');
  $('#colGrid').innerHTML = COLORS.map((c, i) => `<button type="button" class="${look.color === i ? 'on' : ''}" data-c="${i}" style="background:${c}" aria-label="Màu ${i + 1}"></button>`).join('');
  $$('#avGrid .av').forEach(b => b.onclick = () => { look.avatar = b.dataset.a; sfx.select(); renderLook(); });
  $$('#colGrid button').forEach(b => b.onclick = () => { look.color = +b.dataset.c; sfx.select(); renderLook(); });
}
if (practice) api(`/api/practice/${encodeURIComponent(practice)}`).then(p => { roomInfo = { title: `Tự học: ${p.title}` }; showProfile(); }).catch(e => toast(e.message, 'err'));
else if (code.length === 6) checkCode();
$('#btnJoin').onclick = () => {
  ensureAudio();
  const name = $('#inName').value.trim(); if (!name) return toast('Em hãy nhập họ tên nhé', 'err');
  if (roomInfo?.requireStudentCode && !$('#inSid').value.trim()) return toast('Em hãy nhập mã học sinh', 'err');
  localStorage.setItem('hw_name', name); localStorage.setItem('hw_look', JSON.stringify(look));
  if (practice) return connect({ solo: true, name, look, studentCode: $('#inSid').value.trim() });
  connect({ name, studentCode: $('#inSid').value.trim(), look });
};

function connect(data) {
  if (sock) sock.disconnect();
  sock = io({ transports: ['websocket', 'polling'], reconnectionDelay: 500, reconnectionDelayMax: 3000 });
  let first = true;
  sock.on('connect', () => {
    if (data.solo) {
      if (!first) { showOverlay(`<div class="panel fancy center"><h2>Mất kết nối</h2><p>Buổi tự học đã dừng. Em hãy bắt đầu lại nhé.</p><button class="btn gold" onclick="location.reload()">Chơi lại</button></div>`); return; }
      sock.emit('solo:join', { practiceCode: practice, name: data.name, look: data.look, studentCode: data.studentCode }, (r) => { if (r.error) { toast(r.error, 'err'); return; } myKey = r.key; enterGame(); setTimeout(() => sock.emit('solo:start', null, () => {}), 400); });
      first = false; return;
    }
    const payload = first ? { code, ...data } : { code, key: myKey };
    sock.emit('player:join', payload, (r) => {
      if (r.error) { if (data.key && first) { localStorage.removeItem(keyFor(code)); location.reload(); return; } toast(r.error, 'err'); return; }
      myKey = r.key; localStorage.setItem(keyFor(code), r.key); if (first) enterGame(); else toast('Đã kết nối lại – điểm và phiếu bầu của em vẫn còn nguyên', 'ok');
      first = false;
    });
  });
  sock.on('disconnect', () => { if (ph?.phase !== 'ended') toast('Mất kết nối… đang thử kết nối lại', 'err'); });
  sock.on('kicked', (d) => { localStorage.removeItem(keyFor(code)); showOverlay(`<div class="panel fancy center"><h2>Đã rời phòng</h2><p>${esc(d.reason)}</p><button class="btn gold" onclick="location.href='/play'">Tham gia lại</button></div>`); sock.disconnect(); });
  sock.on('phase', onPhase);
  sock.on('self', onSelf);
  sock.on('cresult', onResult);
  sock.on('voteResult', onVoteResult);
  sock.on('final', (d) => { finalData = d; if (ph && ['results', 'ended'].includes(ph.phase)) showFinal(); });
}

function enterGame() {
  $('#joinView').classList.add('hidden'); $('#gameView').classList.remove('hidden');
  playMusic('lobby');
}
function onSelf(s) {
  if (s.serverNow) offset = s.serverNow - Date.now();
  const first = !me; me = s; renderStats();
  if (s.voted_now) myVote = s.voted_now;
  if (first && ph?.phase === 'lobby') showOverlay(lobbyHtml(), 'lobby');
}
function renderStats() {
  if (!me) return;
  $('#hStats').innerHTML = `<span class="chip-s" title="Điểm kiến thức">${icon('star')}<b>${me.knowledge}</b></span><span class="chip-s gold" title="Vật phẩm trang trí">${icon('gift')}<b>${me.items.length}</b></span><span class="me-mini">${avatarSvg(me.look.avatar, 34, COLORS[me.look.color], me.items)}</span>`;
}

// ================= Giai đoạn =================
let timerTick = null;
function onPhase(p) {
  if (p.serverNow) offset = p.serverNow - Date.now();
  const prev = ph; ph = p; const changed = !prev || prev.phase !== p.phase || prev.round !== p.round;
  studio.setChoices(p.choices);
  const slotOf = (r) => p.plan?.[r - 1];
  $('#hRound').textContent = p.total && p.round && ['question', 'reveal', 'vote', 'announce'].includes(p.phase) ? `Vòng ${Math.min(p.round, p.total)}/${p.total}${slotOf(p.round) ? ' · ' + M.SLOTS[slotOf(p.round)].round : ''}` : (p.title || '');
  $('#hPhase').textContent = p.paused ? 'Tạm dừng' : (M.PHASES[p.phase] || p.name || '');
  clearInterval(timerTick); const tt = () => { const l = p.until && !p.paused ? Math.max(0, Math.ceil((p.until - serverNow()) / 1000)) : null; $('#hTimer').textContent = l != null && p.phase !== 'premiere' ? `${l}s` : ''; $('#hTimer').classList.toggle('low', l != null && l <= 3); }; tt(); timerTick = setInterval(tt, 250);
  if (p.paused) { showOverlay(`<div class="panel fancy center"><h2>${icon('pause')} Tạm dừng</h2><p>Đạo diễn trưởng (thầy cô) đang tạm dừng. Em chờ một chút nhé.</p></div>`); return; }
  if (p.phase !== 'premiere') stopMovie();
  if (!['vote'].includes(p.phase)) $('#voteView').classList.add('hidden');
  switch (p.phase) {
    case 'lobby': hideQuestion(); showOverlay(lobbyHtml(), 'lobby'); playMusic('lobby'); break;
    case 'intro': hideQuestion(); if (changed) { sfx.clapper(); setTimeout(() => sfx.projector(2), 300); playMusic('studio'); } showOverlay(introHtml(), 'round'); break;
    case 'question': hideOverlay(); if (p.cq && (!qCur || qCur.qIndex !== p.cq.qIndex)) showQuestion(p.cq); playMusic('quiz'); break;
    case 'reveal': hideOverlay(); break;
    case 'vote': hideQuestion(); hideOverlay(); if (changed) { myVote = me?.voted_now || null; voteRound = p.vote?.round; } showVote(p.vote); playMusic('suspense'); break;
    case 'announce': hideQuestion(); if (p.announce && (!lastAnnounce || lastAnnounce.round !== p.announce.round)) onVoteResult({ ...p.announce, mine: myVote }); playMusic('suspense'); break;
    case 'premiere': hideQuestion(); hideOverlay(); if (p.movie) startMovie(p.movie); break;
    case 'results': case 'ended':
      hideQuestion(); stopMovie(); if (changed && p.phase === 'results') { sfx.cheer(); setTimeout(() => sfx.victory(), 400); playMusic('results'); }
      if (finalData) showFinal(); else showOverlay(`<div class="panel fancy center"><h2>Đang tổng kết…</h2></div>`);
      break;
  }
}
function lobbyHtml() {
  return `<div class="panel fancy center lobby-card"><div class="me-av">${avatarSvg(me?.look?.avatar || look.avatar, 96, COLORS[me?.look?.color ?? look.color], me?.items || [])}</div><h2>Chào đạo diễn nhí ${esc(me?.name || '')}!</h2><p>Em đã vào phim trường. Chờ thầy cô hô “Bấm máy!” nhé.</p>
    <div class="how-grid"><div>${icon('check')}<b>Trả lời câu hỏi</b><span>đúng được điểm và vật phẩm trang trí</span></div><div>${icon('vote')}<b>Bỏ phiếu</b><span>chọn diễn viên, bối cảnh, biến cố…</span></div><div>${icon('film')}<b>Công chiếu</b><span>xem bộ phim cả lớp cùng làm</span></div></div>
    <p class="muted small">Trả lời sai vẫn được bỏ phiếu. Phiếu bầu không ảnh hưởng điểm kiến thức.</p></div>`;
}
function introHtml() {
  const plan = ph?.plan || [];
  return `<div class="panel fancy center round-card"><div class="rn">${icon('film')} Bấm máy!</div><h2>${esc(ph?.className ? `Hãng phim lớp ${ph.className}` : 'Hãng phim học đường')}</h2><p>${ph?.total || 6} vòng · mỗi vòng: trả lời câu hỏi → xem đáp án → bỏ phiếu cho bộ phim</p>
    <ol class="plan-list">${plan.map((s, i) => `<li><b>Vòng ${i + 1}</b> ${esc(M.SLOTS[s].round)}</li>`).join('')}</ol><p class="muted small">Không ai biết trước bộ phim sẽ kết thúc thế nào – kể cả thầy cô!</p></div>`;
}

// ================= Câu hỏi =================
function showQuestion(p) {
  const q = p.question; if (!q) return;
  qCur = { qIndex: p.qIndex, deadline: p.deadline, startsAt: p.startsAt }; lastResult = null;
  submitted = !!me?.answered_now;
  setDuck(true);
  const box = $('#qcard'); const lv = { 1: 'Nhận biết', 2: 'Thông hiểu', 3: 'Vận dụng' }[q.level] || '';
  const slot = ph?.plan?.[(ph?.round || 1) - 1];
  const head = `<div class="q-mission">${icon('film')} ${slot ? `Sau câu này: bỏ phiếu “${esc(M.SLOTS[slot].round)}”` : 'Trả lời đúng để nhận vật phẩm trang trí'}</div>`;
  box.innerHTML = `${head}<div class="q-top"><span class="badge">Câu ${Math.min(ph?.round || 1, ph?.total || 1)}/${ph?.total || 1}</span>${lv ? `<span class="badge l${q.level}">${lv}</span>` : ''}<span class="grow"></span><div class="q-timer"><i id="qBar"></i><b id="qSec"></b></div></div>
    <div class="q-body">${q.type === 'hotspot' ? `<div class="q-text rich">${rich(q.text || '')}</div>` : questionHeader(q)}<div id="qAns"></div></div>
    <div class="q-foot"><button class="btn gold lg" id="qSubmit" disabled>Gửi đáp án</button></div>`;
  renderMath(box);
  qUI = renderAnswerUI($('#qAns'), q, { onChange: (ok) => { $('#qSubmit').disabled = !ok || submitted; sfx.select(); } });
  $('#qSubmit').onclick = submit;
  if (submitted) waitingState();
  $('#qwrap').classList.remove('hidden'); $('#qwrap').scrollTop = 0;
  clearInterval(timerInt);
  const tick = () => {
    const total = qCur.deadline - qCur.startsAt; const left = Math.max(0, qCur.deadline - serverNow());
    const b = $('#qBar'); if (!b) return clearInterval(timerInt);
    b.style.width = (left / total * 100) + '%'; $('#qSec').textContent = Math.ceil(left / 1000); b.classList.toggle('low', left < 5000);
    if (left < 5000 && left > 0 && Math.ceil(left / 1000) !== tick.last) { tick.last = Math.ceil(left / 1000); sfx.tick(); }
    if (left <= 0) { clearInterval(timerInt); if (!submitted) { qUI.lock(); $('#qSubmit').disabled = true; $('#qSubmit').textContent = 'Hết giờ'; } }
  };
  tick(); timerInt = setInterval(tick, 200);
}
function submit() {
  if (submitted || !qUI) return;
  submitted = true; $('#qSubmit').disabled = true; sfx.submit();
  sock.emit('player:answer', { qIndex: qCur.qIndex, answer: qUI.getAnswer() }, (r) => {
    if (r.error) { toast(r.error, 'err'); if (!/đã gửi/.test(r.error) && !/hết thời gian|thay đổi|chưa nhận/i.test(r.error)) { submitted = false; $('#qSubmit').disabled = false; } return; }
    waitingState();
  });
}
function waitingState() { qUI?.lock(); const f = $('#qSubmit'); if (f) { f.disabled = true; f.textContent = 'Đã gửi – chờ các bạn…'; } }
function onResult(r) {
  lastResult = r; clearInterval(timerInt); setDuck(false);
  const ok = r.correct, part = !ok && r.ratio > 0;
  if (!r.restored) { if (ok || r.pending) sfx.correct(); else sfx.encourage(); }
  const head = !r.answered ? `<h3 class="res-h">Em chưa trả lời câu này</h3>` : r.pending ? `<h3 class="res-h ok">Đã ghi nhận bài làm – thầy cô sẽ chấm sau</h3>`
    : ok ? `<h3 class="res-h ok">Chính xác!${r.knowledge ? ` +${r.knowledge} điểm kiến thức` : ''}</h3>` : part ? `<h3 class="res-h part">Đúng một phần (${Math.round(r.ratio * 100)}%)${r.knowledge ? ` +${r.knowledge} điểm` : ''}</h3>` : `<h3 class="res-h bad">Chưa đúng rồi</h3><p class="muted">${esc(ENCOURAGE[Math.floor(Math.random() * ENCOURAGE.length)])}</p>`;
  const item = r.item ? `<div class="item-won">${avatarSvg(me?.look?.avatar || 'bunny', 70, COLORS[me?.look?.color ?? 0], [...(me?.items || []).filter(x => x !== r.item), r.item])}<div><small>Vật phẩm mới</small><b>${esc(M.ITEMS[r.item].name)}</b></div></div>` : '';
  if (r.item && !r.restored) setTimeout(() => sfx.item(), 500);
  const slot = ph?.plan?.[(ph?.round || 1) - 1];
  const next = slot ? `<div class="rewards"><span class="rw big">${icon('vote')} Chuẩn bị bỏ phiếu: ${esc(M.SLOTS[slot].round)}</span></div>` : '';
  const ans = `<div class="ans-line"><b>Đáp án đúng:</b> <span class="rich">${rich(r.answerText || '', { inline: true })}</span></div>${r.explanation ? `<div class="explain-box"><b>Giải thích:</b> <span class="rich">${rich(r.explanation, { inline: true })}</span></div>` : ''}`;
  $('#qcard').innerHTML = `<div class="result-card ${ok ? 'ok' : part ? 'part' : 'bad'}">${head}${item}${ans}${next}</div>`;
  renderMath($('#qcard'));
  $('#qwrap').classList.remove('hidden');
}
function hideQuestion() { $('#qwrap').classList.add('hidden'); clearInterval(timerInt); setDuck(false); qCur = null; qUI = null; }

// ================= Bỏ phiếu =================
let voteTimer = null;
function showVote(v) {
  if (!v) return;
  const choices = ph?.choices || {};
  const el = $('#voteView'); el.classList.remove('hidden');
  el.innerHTML = `<div class="vote-head"><div class="vh-l"><small>${icon('vote')} Vòng ${v.round} · ${esc(v.label)}</small><h2>${esc(v.ask)}</h2></div><div class="vote-timer" id="vTimer"></div></div>
    <p class="vote-note" id="vNote">${myVote ? '' : 'Chạm vào một lựa chọn – mỗi bạn chỉ có <b>một phiếu</b>.'}</p>
    <div class="vote-grid n${v.options.length}">${v.options.map(k => `<button class="vopt ${myVote === k ? 'mine' : ''} ${myVote && myVote !== k ? 'dim' : ''}" data-k="${k}" ${myVote ? 'disabled' : ''}><img alt="" src="${thumbImg(v.slot, k, choices)}"><b>${esc(M.optionName(v.slot, k))}</b>${M.SLOTS[v.slot].list[k].desc ? `<small>${esc(M.SLOTS[v.slot].list[k].desc)}</small>` : ''}${myVote === k ? `<span class="tick">${icon('check')} Phiếu của em</span>` : ''}</button>`).join('')}</div>`;
  $$('.vopt', el).forEach(b => b.onclick = () => castVote(v, b.dataset.k));
  if (myVote) $('#vNote').innerHTML = `${icon('check')} Em đã bỏ phiếu. Chờ cả lớp nhé!`;
  clearInterval(voteTimer);
  const tick = () => { const l = Math.max(0, Math.ceil((v.until - serverNow()) / 1000)); const t = $('#vTimer'); if (!t) return clearInterval(voteTimer); t.textContent = l; t.classList.toggle('low', l <= 3); };
  tick(); voteTimer = setInterval(tick, 250);
}
function castVote(v, key) {
  if (myVote) return;
  myVote = key; sfx.vote(); vibrate(15);
  showVote(v);
  sock.emit('player:vote', { round: v.round, key }, (r) => { if (r.error) { if (!/đã bỏ phiếu/.test(r.error)) { myVote = null; showVote(v); } toast(r.error, 'err'); } });
}
let lastAnnounce = null;
function onVoteResult(a) {
  if (lastAnnounce && lastAnnounce.round === a.round && $('#ov').classList.contains('announce')) return;
  lastAnnounce = a; $('#voteView').classList.add('hidden');
  const total = Math.max(1, a.total); const choices = ph?.choices || {};
  const rows = Object.entries(a.counts).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, n]) => `<div class="vbar ${k === a.winner ? 'win' : ''}"><span>${esc(M.optionName(a.slot, k))}</span><i style="width:${Math.round(n / total * 100)}%"></i><b>${n}</b></div>`).join('');
  const mine = a.mine ? (a.mine === a.winner ? `${icon('check')} Lựa chọn của em đã thắng!` : `Em chọn “${esc(M.optionName(a.slot, a.mine))}” – ý tưởng hay lắm!`) : 'Em chưa bỏ phiếu ở vòng này.';
  showOverlay(`<div class="panel fancy center announce-card"><div class="clap">${icon('film')} CẮT! ĐÃ CHỌN</div><img class="win-img" alt="" src="${thumbImg(a.slot, a.winner, choices)}"><h2>${esc(a.winnerName)}</h2>
    <p class="muted small">${esc(a.label)}${a.tie ? ' · hòa phiếu – hãng phim bốc thăm' : ''}${a.auto ? ' · chưa có phiếu – hãng phim tự chọn' : ''}</p><div class="vbars">${rows}</div><p class="mine-line">${mine}</p></div>`, 'announce');
  sfx.reveal();
}

// ================= Công chiếu =================
function startMovie(mv) {
  const key = mv.title + ':' + mv.startAt; if (movieKey === key) return; movieKey = key;
  const el = $('#movieView'); el.classList.remove('hidden'); el.querySelector('.mv-screen').innerHTML = '';
  studio.paused = true;
  player = new MoviePlayer(el.querySelector('.mv-screen'), { sound: !!ph?.solo });
  if (!ph?.solo) playMusic(null);
  const startLocal = performance.now() + (mv.startAt - serverNow());
  player.play(mv.args, startLocal);
  $('#mvNote').innerHTML = (ph?.solo ? `${icon('film')} Bộ phim của em` : `${icon('film')} Nhìn lên màn chiếu để xem cùng cả lớp nhé!`) + (innerHeight > innerWidth ? '<br><small>Xoay ngang điện thoại để xem phim to hơn</small>' : '');
}
function stopMovie() { if (player) { player.destroy(); player = null; } movieKey = ''; $('#movieView').classList.add('hidden'); studio.paused = false; }

// ================= Kết quả =================
function showFinal() {
  const d = finalData; if (!d) return;
  const r = ph?.results || {};
  const badges = [];
  if (d.top3) badges.push(`<span class="title-badge">${icon('trophy')} Top ${d.top3} điểm kiến thức</span>`);
  if (d.improved) badges.push(`<span class="title-badge gold">${icon('up')} Tiến bộ vượt bậc</span>`);
  if (d.star) badges.push(`<span class="title-badge rainbow">${icon('star')} Ngôi sao chính xác</span>`);
  if (d.votesWon >= 3) badges.push(`<span class="title-badge">${icon('vote')} Đạo diễn có “con mắt vàng”</span>`);
  showOverlay(`<div class="panel fancy center final-card"><div class="me-av">${avatarSvg(d.avatar, 100, COLORS[d.color ?? 0], d.items)}</div><h2>Đóng máy!</h2><p class="muted">${esc(d.name)} · đạo diễn nhí của phim<br><b class="film-name">${esc(d.title || r.title || '')}</b></p>
    <div class="final-grid"><div><b>${d.knowledge}</b><span>Điểm kiến thức</span></div><div><b>${d.correct}/${d.total}</b><span>Câu đúng</span></div><div><b>${d.accuracy}%</b><span>Độ chính xác</span></div><div><b>${d.items.length}</b><span>Vật phẩm</span></div></div>
    <div class="titles">${badges.join('')}</div>
    <p class="small muted">Em đã bỏ ${d.votes} phiếu, ${d.votesWon} lựa chọn của em lên phim. Tỉ lệ đúng của cả lớp: <b>${r.classAccuracy ?? '-'}%</b>.</p>
    ${practice ? `<button class="btn gold" onclick="location.reload()">Làm phim mới</button>` : ''}</div>`, 'final');
}

// ================= Giao diện phụ =================
function showOverlay(html, cls = '') { const o = $('#ov'); o.className = 'overlay ' + cls; o.innerHTML = html; o.classList.remove('hidden'); }
function hideOverlay() { $('#ov').classList.add('hidden'); }
function vibrate(ms) { try { if (!audioSettings.calm) navigator.vibrate?.(ms); } catch { /* bỏ qua */ } }
function openSettings() {
  const s = audioSettings; $('#sheet').classList.remove('hidden');
  $('#sheetBody').innerHTML = `<h2>Cài đặt</h2>
    <label class="f">Âm lượng nhạc nền</label><input type="range" min="0" max="1" step="0.05" value="${s.music}" id="stMusic">
    <label class="f">Âm lượng hiệu ứng</label><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" id="stSfx">
    <label class="tog"><input type="checkbox" id="stCalm" ${s.calm ? 'checked' : ''}> Giảm hiệu ứng nhấp nháy và rung</label>
    <p class="muted small">Nhạc nền tự nhỏ lại khi em đang đọc câu hỏi.</p>`;
  $('#stMusic').oninput = (e) => { ensureAudio(); setVolume('music', +e.target.value); };
  $('#stSfx').oninput = (e) => { ensureAudio(); setVolume('sfx', +e.target.value); sfx.select(); };
  $('#stCalm').onchange = (e) => setCalm(e.target.checked);
}
