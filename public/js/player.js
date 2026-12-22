// Trình chiếu phim: dựng bộ phim hoạt hình từ kịch bản (buildMovie) theo thời gian thực bằng Canvas.
// Mỗi phân cảnh vẽ đúng diễn viên, bối cảnh, phương tiện, đạo cụ, biến cố và cái kết mà lớp đã chọn.
import { buildMovie, ACTORS } from './shared/movie.mjs';
import * as F from './film.js';
import { cue, playMusic } from './audio.js';

const { W, H, GROUND, TAU, ease, easeOutBack, hrand } = F;
const OTHER = (a, b) => Object.keys(ACTORS).filter(k => k !== a && k !== b);

// ---------------- Hạt hiệu ứng trong phim ----------------
class FX {
  constructor() { this.l = []; }
  add(p) { this.l.push({ life: 1.5, max: 1.5, vx: 0, vy: 0, g: 0, rot: 0, vr: 0, ...p }); }
  burst(kind, x, y, n, sp = 300, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (0.3 + Math.random()); this.add({ k: kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, g: o.g ?? 600, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, sz: (o.sz || 10) * (0.6 + Math.random() * 0.8), c: o.c || ['#ff4b5c', '#ffd23f', '#2fa8ff', '#4cd964', '#a855f7', '#ff9f1c'][i % 6], life: o.life || 1.6, max: o.life || 1.6, kind: i % 3 }); } }
  update(dt) { for (const p of this.l) { p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; if (p.k === 'bub') p.x += Math.sin(p.life * 4) * 0.6; } this.l = this.l.filter(p => p.life > 0 && p.y < H + 200); }
  draw(c, t) {
    for (const p of this.l) {
      c.globalAlpha = Math.min(1, p.life / p.max * 2);
      if (p.k === 'conf') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.abs(Math.cos(p.rot * 1.3)) + 0.2); c.fillStyle = p.c; c.fillRect(-p.sz / 2, -p.sz / 4, p.sz, p.sz / 2); c.restore(); }
      else if (p.k === 'bub') { c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; c.fillStyle = 'rgba(170,225,255,.22)'; c.beginPath(); c.arc(p.x, p.y, p.sz, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(p.x - p.sz * 0.35, p.y - p.sz * 0.35, p.sz * 0.2, 0, TAU); c.fill(); }
      else if (p.k === 'dust') { c.fillStyle = 'rgba(240,230,210,.8)'; c.beginPath(); c.arc(p.x, p.y, p.sz * (1.6 - p.life / p.max), 0, TAU); c.fill(); }
      else if (p.k === 'spark') { c.fillStyle = p.c; F.star(c, p.x, p.y, p.sz, p.sz * 0.4); c.fill(); }
      else if (p.k === 'cream') F.blob(c, p.x, p.y, p.sz, p.sz * 0.8, '#ffd1e6', { line: false });
      else if (p.k === 'cakebit') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = '#ffe9a8'; c.beginPath(); c.moveTo(-14, 10); c.lineTo(14, 10); c.lineTo(0, -14); c.fill(); c.fillStyle = '#ff9ec6'; c.fillRect(-14, 4, 28, 6); c.restore(); }
      else if (p.k === 'candy') F.drawCandy(c, p.x, p.y, p.sz / 20, p.rot, p.kind, p.c);
      else if (p.k === 'duckling') { c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(t * 10 + p.rot) * 0.2); F.blob(c, 0, 0, 16, 13, '#ffd23f'); F.blob(c, 10, -12, 10, 9, '#ffd23f'); F.blob(c, 20, -11, 6, 3, '#ff9b1f', { line: false }); c.restore(); }
      else if (p.k === 'note') { c.fillStyle = p.c; c.font = `900 ${p.sz * 2}px serif`; c.fillText('♪', p.x, p.y); }
      else if (p.k === 'heart') { c.fillStyle = '#ff5d8f'; c.save(); c.translate(p.x, p.y); c.scale(p.sz / 12, p.sz / 12); c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-14, -4, -6, -14, 0, -6); c.bezierCurveTo(6, -14, 14, -4, 0, 6); c.fill(); c.restore(); }
      else if (p.k === 'pan') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = '#5a6070'; c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill(); c.fillRect(14, -4, 28, 8); c.restore(); }
    }
    c.globalAlpha = 1;
  }
}

export class MoviePlayer {
  constructor(el, opts = {}) {
    this.el = el; this.opts = opts; this.sound = opts.sound !== false;
    this.cv = document.createElement('canvas'); this.cv.className = 'movie-canvas'; el.appendChild(this.cv);
    this.ctx = this.cv.getContext('2d');
    this.fit = () => { const r = el.getBoundingClientRect(); const d = Math.min(2, window.devicePixelRatio || 1); this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.cv.width = Math.round(this.w * d); this.cv.height = Math.round(this.h * d); this.cv.style.width = this.w + 'px'; this.cv.style.height = this.h + 'px'; this.dpr = d; };
    this.ro = new ResizeObserver(this.fit); this.ro.observe(el); this.fit();
    this.raf = 0; this.fx = new FX();
  }
  play(args, startLocal = performance.now(), onEnd) {
    this.movie = buildMovie(args); this.start = startLocal; this.onEnd = onEnd; this.fired = new Set(); this.ended = false; this.fx = new FX(); this.lastShot = -1; this.state = {};
    if (this.sound) playMusic('film-' + (this.movie.music || 'fun'));
    cancelAnimationFrame(this.raf); this.prev = performance.now();
    const loop = (now) => { this.raf = requestAnimationFrame(loop); this.frame(now); };
    this.raf = requestAnimationFrame(loop);
    return this.movie;
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  destroy() { this.stop(); this.ro.disconnect(); this.cv.remove(); }
  frame(now) {
    const dt = Math.min(0.05, (now - this.prev) / 1000); this.prev = now;
    const T = (now - this.start) / 1000; const m = this.movie;
    const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#000'; c.fillRect(0, 0, this.w, this.h);
    if (T < 0) { this.countdown(c, -T); return; }
    if (T >= m.duration) { this.drawShot(c, m.shots[m.shots.length - 1], m.shots[m.shots.length - 1].dur - 0.001, dt); if (!this.ended) { this.ended = true; if (this.sound) playMusic(null); this.onEnd?.(); } return; }
    let si = m.shots.findIndex(s => T >= s.t0 && T < s.t0 + s.dur); if (si < 0) si = m.shots.length - 1;
    const shot = m.shots[si]; const lt = T - shot.t0;
    if (si !== this.lastShot) { this.lastShot = si; this.fx = new FX(); this.state = {}; if (si > 0 && this.sound) cue('clapper'); }
    // âm thanh của phân cảnh
    if (this.sound) shot.sfx?.forEach(([at, name], i) => { const id = si + ':' + i; if (lt >= at && !this.fired.has(id)) { this.fired.add(id); if (lt - at < 0.6) cue(name); } });
    this.drawShot(c, shot, lt, dt);
  }
  countdown(c, left) {
    const k = Math.min(this.w / W, this.h / H); c.save(); c.translate((this.w - W * k) / 2, (this.h - H * k) / 2); c.scale(k, k);
    c.fillStyle = '#1a1208'; c.fillRect(0, 0, W, H);
    const n = Math.ceil(left); c.strokeStyle = '#c9b48a'; c.lineWidth = 8; c.beginPath(); c.arc(W / 2, H / 2, 260, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(W / 2 - 400, H / 2); c.lineTo(W / 2 + 400, H / 2); c.moveTo(W / 2, H / 2 - 360); c.lineTo(W / 2, H / 2 + 360); c.stroke();
    c.fillStyle = 'rgba(201,180,138,.35)'; c.beginPath(); c.moveTo(W / 2, H / 2); c.arc(W / 2, H / 2, 260, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - (left % 1 || 1))); c.fill();
    c.fillStyle = '#f5e6c0'; c.font = '900 280px Baloo, system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(Math.min(3, n)), W / 2, H / 2 + 10);
    c.restore();
  }
  drawShot(c, shot, lt, dt) {
    const k = Math.min(this.w / W, this.h / H); const ox = (this.w - W * k) / 2, oy = (this.h - H * k) / 2;
    c.save(); c.translate(ox, oy); c.scale(k, k);
    c.beginPath(); c.rect(0, 0, W, H); c.clip();
    // thời gian quay chậm
    let at = lt; const sm = shot.slowmo; let slow = false;
    if (sm) { if (lt > sm[0] && lt < sm[1]) { at = sm[0] + (lt - sm[0]) * 0.35; slow = true; } else if (lt >= sm[1]) at = sm[0] + (sm[1] - sm[0]) * 0.35 + (lt - sm[1]); }
    this.fx.update(slow ? dt * 0.35 : dt);
    const fn = this['s_' + shot.kind]; fn?.call(this, c, shot, at, lt, slow);
    if (slow) { c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, 0, W, H); c.fillStyle = '#e3263b'; F.rrect(c, 40, 70, 300, 56, 12); c.fill(); c.fillStyle = '#fff'; c.font = '900 32px Baloo, system-ui'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('● QUAY CHẬM', 58, 99); }
    // khung điện ảnh: viền đen, tối góc, phụ đề
    if (shot.kind !== 'title' && shot.kind !== 'credits') {
      const v = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
      c.fillStyle = '#000'; c.fillRect(0, 0, W, 46); c.fillRect(0, H - 46, W, 46);
      const sub = [...shot.subs].reverse().find(s => lt >= s[0]);
      if (sub) this.subtitle(c, sub[1], Math.min(1, (lt - sub[0]) * 4));
    }
    if (lt < 0.3 && shot.kind !== 'title') { c.fillStyle = `rgba(0,0,0,${1 - lt / 0.3})`; c.fillRect(0, 0, W, H); }
    c.restore();
  }
  subtitle(c, text, a) {
    c.save(); c.globalAlpha = a; c.font = '800 40px Baloo, "Baloo 2", system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const words = text.split(' '); const lines = []; let line = '';
    for (const w of words) { const tryL = line ? line + ' ' + w : w; if (c.measureText(tryL).width > W - 220 && line) { lines.push(line); line = w; } else line = tryL; } lines.push(line);
    const y0 = H - 70 - (lines.length - 1) * 48;
    const bw = Math.max(...lines.map(l => c.measureText(l).width)) + 60;
    c.fillStyle = 'rgba(10,5,25,.6)'; F.rrect(c, W / 2 - bw / 2, y0 - 34, bw, lines.length * 48 + 20, 16); c.fill();
    lines.forEach((l, i) => { c.lineWidth = 7; c.strokeStyle = '#1a0a2e'; c.strokeText(l, W / 2, y0 + i * 48); c.fillStyle = '#fff8d6'; c.fillText(l, W / 2, y0 + i * 48); });
    c.restore();
  }
  // vẽ diễn viên chính / phụ với lựa chọn của lớp
  lead(c, x, y, s, t, o = {}) { const ch = this.movie.choices; F.drawActor(c, ch.actor, x, y, s * (this.state.tiny ? 0.42 : 1), t, { costume: ch.costume, ...o }); }
  side(c, x, y, s, t, o = {}) { const ch = this.movie.choices; if (ch.sidekick) F.drawActor(c, ch.sidekick, x, y, s, t, o); }
  cam(c, zoom, fx, fy, shake = 0) { c.translate(fx, fy); c.scale(zoom, zoom); c.translate(-fx + (shake ? (Math.random() - 0.5) * shake : 0), -fy + (shake ? (Math.random() - 0.5) * shake : 0)); }

  // ---------- Phân cảnh: mở màn ----------
  s_title(c, shot, t) {
    c.fillStyle = '#07040f'; c.fillRect(0, 0, W, H);
    // rèm nhung mở ra
    const open = ease((t - 0.2) / 1.2);
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? 0 : W, wdt = W / 2 * (1 - open * 0.85);
      for (let i = 0; i < 8; i++) { const xx = side < 0 ? x0 + i * wdt / 8 : x0 - (i + 1) * wdt / 8; c.fillStyle = F.lin(c, xx, 0, xx + wdt / 8, 0, [[0, '#6a0a1a'], [0.5, '#c4142e'], [1, '#6a0a1a']]); c.fillRect(xx, 0, wdt / 8 + 1, H); }
    }
    const beam = c.createRadialGradient(W / 2, H * 0.45, 20, W / 2, H * 0.45, 700); beam.addColorStop(0, `rgba(255,240,200,${0.25 * open})`); beam.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = beam; c.fillRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const a1 = ease((t - 0.6) / 0.5); c.globalAlpha = a1; c.fillStyle = '#e8dcc0'; c.font = '700 44px Baloo, system-ui'; c.fillText(shot.studio, W / 2, 300); c.font = '600 32px Baloo, system-ui'; c.fillText('TRÂN TRỌNG GIỚI THIỆU', W / 2, 356);
    const a2 = easeOutBack((t - 1.3) / 0.7); c.globalAlpha = Math.min(1, Math.max(0, (t - 1.3) * 3));
    c.save(); c.translate(W / 2, 520); c.scale(a2, a2);
    const lines = splitTitle(shot.title);
    lines.forEach((l, i) => { c.font = `900 ${lines.length > 1 ? 84 : 96}px Baloo, system-ui`; const y = (i - (lines.length - 1) / 2) * 96; c.lineWidth = 14; c.strokeStyle = '#3a1a00'; c.strokeText(l, 0, y); c.fillStyle = F.lin(c, 0, y - 50, 0, y + 40, [[0, '#fff6c0'], [0.5, '#ffc928'], [1, '#d18e00']]); c.fillText(l, 0, y); });
    c.restore(); c.globalAlpha = 1;
    for (let i = 0; i < 24; i++) { const a = t * 0.8 + i; const x = W / 2 + Math.cos(a * 1.3 + i) * (300 + i * 18), y = 520 + Math.sin(a + i * 2) * 140; c.fillStyle = `rgba(255,230,140,${0.5 + 0.5 * Math.sin(t * 6 + i)})`; F.star(c, x, y, 8, 3); c.fill(); }
    c.font = '600 26px Baloo, system-ui'; c.fillStyle = 'rgba(232,220,192,.8)'; c.globalAlpha = a1; c.fillText(`Sản xuất bởi ${this.movie.shots.at(-1).n || ''} đạo diễn nhí`, W / 2, 760); c.globalAlpha = 1;
  }
  // ---------- Phân cảnh 1: giới thiệu ----------
  s_intro(c, shot, t) {
    const ch = this.movie.choices; const camX = 200 * ease(t / shot.dur);
    c.save(); this.cam(c, 1 + 0.06 * ease(t / shot.dur), W / 2, GROUND);
    F.drawBackdrop(c, ch.setting, t, camX);
    let x, pose = 'walk', facing = 1;
    if (shot.gag === 'wrongway') {
      if (t < 1.2) x = -200 + 800 * ease(t / 1.2);
      else if (t < 2.0) { x = 600 + 1400 * ((t - 1.2) / 0.8); pose = 'run'; }
      else if (t < 2.4) { x = 2000; }
      else { x = 2000 - 1250 * ease((t - 2.4) / 0.9); pose = t < 3.3 ? 'run' : 'idle'; facing = -1; }
      if (t > 2.0 && t < 2.5) { c.fillStyle = '#fff'; c.strokeStyle = '#2a1146'; c.lineWidth = 6; c.font = '900 90px Baloo, system-ui'; c.textAlign = 'center'; c.strokeText('?', W - 120, 360); c.fillText('?', W - 120, 360); }
      if (t > 1.25 && t < 2.0 && Math.random() < 0.5) this.fx.add({ k: 'dust', x: x - 40, y: GROUND - 10, sz: 20, vx: -60, vy: -20, life: 0.6, max: 0.6 });
    } else { x = -200 + 900 * ease(t / 2.0); if (t > 2.0) pose = 'wave'; }
    this.side(c, x - 190 * (facing), GROUND + 20, 0.85, t + 0.4, { pose: pose === 'wave' ? 'idle' : pose, facing });
    this.lead(c, x, GROUND + 30, 1.05, t, { pose, facing });
    c.restore(); this.fx.draw(c, t);
  }
  // ---------- Phân cảnh 2: đạo cụ ----------
  s_prop(c, shot, t) {
    const ch = this.movie.choices; const P = ch.prop; const lx = t < 1.2 ? 640 : 640 + 160 * ease((t - 1.2) / 0.3);
    c.save(); this.cam(c, 1.05, W / 2, GROUND, t > 0.9 && t < 1.05 ? 14 : 0);
    F.drawBackdrop(c, ch.setting, t, 220);
    const hue = shot.gag === 'color' && t > 2.3 ? (t - 2.3) * 500 : 0;
    if (t < 1.4) { // đạo cụ rơi
      const k = Math.min(1, t / 0.85); const py = -150 + (GROUND - 80 + 150) * k * k; const bounce = t > 0.85 ? Math.abs(Math.sin((t - 0.85) * 10)) * 30 * Math.max(0, 1 - (t - 0.85) * 2) : 0;
      F.drawProp(c, P, 960, py - bounce, 1.0, t, { rot: (1 - k) * 3 });
      if (t > 0.85 && !this.state.thud) { this.state.thud = 1; this.fx.burst('dust', 960, GROUND - 20, 14, 220, { g: -40, sz: 22, life: 0.8 }); }
    }
    let pose = t < 1.2 ? 'idle' : 'use', lift = 0, rot = 0; const hold = t >= 1.4 ? (cc) => F.drawProp(cc, P, 34, -10, 0.55, t, { hue, active: true, rot: P === 'pencil' ? -0.6 : 0 }) : null;
    let eyes = t > 0.85 && t < 1.3 ? 'wide' : undefined;
    if (t >= 1.5) {
      switch (P) {
        case 'bubble': lift = Math.min(170, (t - 1.6) * 160); pose = lift > 10 ? 'float' : 'use'; if (Math.random() < 0.6) this.fx.add({ k: 'bub', x: lx + 120, y: GROUND - 170 - lift, vx: 140 + Math.random() * 120, vy: -60 - Math.random() * 100, sz: 10 + Math.random() * 20, life: 2, max: 2 }); for (let i = 0; i < 3; i++) F.blob(c, lx - 30 + i * 30, GROUND + 6 - lift + 20, 30, 30, '#cdeeff', { line: false }); break;
        case 'umbrella': rot = (t - 1.6) * 7; lift = Math.min(60, (t - 1.6) * 80); pose = 'float'; break;
        case 'pencil': { const k = ease((t - 1.6) / 0.8); c.strokeStyle = '#2a2a33'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); const pts = [[lx + 60, GROUND], [lx + 60, GROUND - 90], [lx + 160, GROUND - 90], [lx + 160, GROUND], [lx + 160, GROUND - 90], [lx + 160, GROUND - 200]]; const n = Math.floor(k * (pts.length - 1)); pts.slice(0, n + 1).forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py)); c.stroke(); if (t > 2.5) { pose = 'sit'; } break; }
        case 'cake': if (!this.state.splat && t > 1.7) { this.state.splat = 1; this.fx.burst('cakebit', lx + 120, GROUND - 180, 14, 500, { g: 700 }); this.fx.burst('cream', lx + 30, GROUND - 230, 10, 260, { sz: 16, g: 400 }); } if (t > 2.0) { eyes = 'happy'; } break;
        case 'magnet': if (Math.random() < 0.15 && t < 2.6) this.fx.add({ k: 'pan', x: W + 40, y: 300 + Math.random() * 300, vx: -(W + 40 - lx - 140) / 0.6, vy: 0, life: 0.6, max: 0.6, vr: 8 }); if (t > 2.2) { c.save(); c.translate(lx + 150, GROUND - 120); c.rotate(-0.2); c.fillStyle = '#5a6070'; c.fillRect(0, -10, 260, 20); F.blob(c, 260, 0, 30, 26, '#fff8b0'); c.restore(); } break;
        case 'wand': if (!this.state.poof && t > 1.8) { this.state.poof = 1; this.fx.burst('spark', lx + 160, GROUND - 200, 18, 300, { g: 0, c: '#ffe14d', sz: 14 }); for (let i = 0; i < 6; i++) this.fx.add({ k: 'duckling', x: lx + 160, y: GROUND - 200, vx: 80 + i * 60, vy: -300 - i * 30, g: 900, life: 2.2, max: 2.2, rot: i }); } this.fx.l.forEach(p => { if (p.k === 'duckling' && p.y > GROUND - 10) { p.y = GROUND - 10; p.vy = -Math.abs(p.vy) * 0.5; } }); break;
      }
    }
    if (P === 'umbrella' && t >= 1.5) F.drawProp(c, 'umbrella', lx + 30, GROUND - 230 - lift, 1.1, t, { hue });
    this.lead(c, lx, GROUND + 30 - (pose === 'sit' ? 30 : 0), 1.05, t, { pose, lift, rot: Math.sin(rot) * 0.3, hold: P === 'umbrella' ? null : hold, eyes });
    if (P === 'cake' && t > 1.9) { F.blob(c, lx + 18, GROUND - 230, 34, 26, '#fff0f6', { line: false }); F.blob(c, lx + 30, GROUND - 252, 6, 6, '#e3263b', { line: false }); }
    this.side(c, 300, GROUND + 20, 0.85, t, { pose: t > 2.3 ? 'cheer' : 'idle' });
    c.restore(); this.fx.draw(c, t);
  }
  // ---------- Phân cảnh 3: phương tiện ----------
  s_ride(c, shot, t) {
    const ch = this.movie.choices; const V = ch.vehicle; const fly = ['bathtub', 'rocket', 'flydino', 'carpet'].includes(V);
    const go = Math.max(0, t - 1.4); const camX = 240 + go * go * 500 + go * 400;
    c.save(); this.cam(c, 1, W / 2, GROUND);
    F.drawBackdrop(c, ch.setting, t, camX);
    const vx = t < 1.0 ? -400 + 1000 * ease(t / 1.0) : 600 + Math.min(200, go * 260);
    let rot = 0, dizzy = false;
    if (shot.gag === 'slip' && t > 2.0) { const k = Math.min(1, (t - 2.0) / 0.9); rot = ease(k) * TAU * 2; dizzy = k >= 1; if (k < 1 && Math.random() < 0.5) this.fx.add({ k: 'dust', x: vx + (Math.random() - 0.5) * 200, y: GROUND, sz: 26, vy: -30, life: 0.7, max: 0.7 }); }
    if (go > 0) for (let i = 0; i < 10; i++) { c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 4; const yy = 150 + hrand(i) * 520, xx = (hrand(i, 3) * W * 2 - (t * 2400) % (W * 2)); c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + 180, yy); c.stroke(); }
    const riding = t >= 1.35;
    const alt = fly ? (t < 1.4 ? 60 : 60 + Math.min(150, go * 160)) : 0;
    const rider = riding ? (cc, rs) => this.lead(cc, 0, 0, rs * 1.25, t, { pose: dizzy ? 'dizzy' : 'sit', noShadow: true, eyes: shot.gag === 'slip' && t > 2.0 && !dizzy ? 'wide' : undefined, marks: false }) : null;
    F.drawVehicle(c, V, vx, GROUND + 40, 1.0, t, { alt, rot, wheelSpeed: t < 1.0 || go > 0 ? 14 : 0 }, rider);
    if (!riding) { const jx = 900 - (900 - vx) * ease((t - 1.0) / 0.35); const jy = t > 1.0 ? -Math.sin(Math.min(1, (t - 1.0) / 0.35) * Math.PI) * 160 : 0; this.lead(c, t < 1.0 ? 900 : jx, GROUND + 30 + jy, 1.0, t, { pose: t > 1.0 ? 'startle' : 'idle', marks: false, facing: -1 }); }
    if (dizzy) for (let i = 0; i < 4; i++) { const a = t * 5 + i * TAU / 4; c.fillStyle = '#ffe14d'; F.star(c, vx + Math.cos(a) * 70, GROUND - 330 - alt + Math.sin(a) * 16, 14, 6); c.fill(); }
    if (V === 'rocket' && go > 0 && Math.random() < 0.6) this.fx.add({ k: 'dust', x: vx - 280, y: GROUND - alt - 40 + (Math.random() - 0.5) * 30, sz: 22, vx: -400, vy: 0, g: 0, life: 0.6, max: 0.6 });
    if (V === 'bathtub' && Math.random() < 0.5) this.fx.add({ k: 'bub', x: vx + (Math.random() - 0.5) * 240, y: GROUND - alt - 90, vx: -100, vy: -80, sz: 8 + Math.random() * 14, life: 1.6, max: 1.6 });
    if (V === 'icecream' && Math.random() < 0.06) this.fx.add({ k: 'note', x: vx, y: GROUND - 260, vx: -60, vy: -60, g: 0, sz: 18, c: '#ff5d8f', life: 1.2, max: 1.2 });
    c.restore(); this.fx.draw(c, t);
  }
  // ---------- Phân cảnh 4: biến cố ----------
  s_event(c, shot, t, lt, slow) {
    const ch = this.movie.choices; const E = ch.event;
    const focus = slow || (lt > 2.4 && lt < 3.7);
    const zk = focus ? 1 + 0.45 * ease((lt - 2.4) / 0.3) : 1;
    c.save(); this.cam(c, zk, 480, GROUND - 160, E === 'chicken' && t > 0.3 && t < 1.6 && Math.sin(t * 12) > 0.6 ? 16 : 0);
    F.drawBackdrop(c, ch.setting, t, 1800);
    const startled = t > 0.9;
    const baby = E === 'babies' && t > 1.0;
    // biến cố
    if (E === 'robots') { if (t > 0.5) for (let i = 0; i < 4; i++) { const col = ['#ff4b5c', '#4ff0ff', '#ffd23f', '#a855f7'][i]; c.fillStyle = col.replace(')', ''); c.globalAlpha = 0.18; c.beginPath(); c.moveTo(900 + i * 160, 0); c.lineTo(820 + i * 160 + Math.sin(t * 3 + i) * 200, GROUND); c.lineTo(980 + i * 160 + Math.sin(t * 3 + i) * 200, GROUND); c.fill(); c.globalAlpha = 1; } for (let i = 0; i < 4; i++) { const k = ease((t - 0.3 - i * 0.15) / 0.4); if (k > 0) F.drawActor(c, 'robot', 900 + i * 170, GROUND + 30 + (1 - k) * 300, 0.75, t * 1.2 + i * 0.25, { pose: t > 1.0 ? 'dance' : 'startle', marks: false }); } }
    if (E === 'chicken') { const x = 1900 - 650 * ease(t / 1.5); F.drawChicken(c, x, GROUND + 40, 1.0, t, { cluck: t > 1.6 && Math.sin(t * 14) > 0, facing: -1 }); if (t > 1.6 && Math.random() < 0.15) this.fx.add({ k: 'spark', x: x - 180, y: GROUND - 360, vx: -200, vy: -100, g: 300, sz: 10, c: '#fff', life: 1, max: 1 }); }
    if (E === 'runcake') { const x = 1800 - ((t * 520) % 2200); F.drawCake(c, x, GROUND + 40, 0.9, t, { run: true, facing: -1 }); }
    if (E === 'aliens') { const uy = -200 + 450 * ease(t / 1.2); F.drawUFO(c, 1150, uy, 1.2, t, { beam: t > 1.1 }); if (t > 1.2) for (let i = 0; i < 3; i++) { const k = ease((t - 1.2 - i * 0.2) / 0.6); F.drawAlien(c, 1000 + i * 150, GROUND + 30 - (1 - k) * 380, 1.1, t, { camera: i !== 1, ph: i }); } }
    if (E === 'candyrain' || shot.gag === 'sneeze') { const from = E === 'candyrain' ? 0.6 : 2.6; if (t > from && Math.random() < 0.8) this.fx.add({ k: 'candy', x: Math.random() * W, y: -40, vx: (Math.random() - 0.5) * 60, vy: 200, g: 500, rot: Math.random() * 6, vr: 3, sz: 18 + Math.random() * 14, kind: Math.floor(Math.random() * 3), c: ['#ff5d8f', '#ffd23f', '#4ff0c0', '#a855f7', '#7fd6ff'][Math.floor(Math.random() * 5)], life: 3, max: 3 }); }
    if (E === 'babies') { if (t > 0.9 && t < 1.2) { c.fillStyle = `rgba(255,255,255,${1 - Math.abs(t - 1.05) / 0.15})`; c.fillRect(-500, -500, W + 1000, H + 1000); } if (baby) OTHER(ch.actor, ch.sidekick).slice(0, 3).forEach((a, i) => F.drawActor(c, a, 950 + i * 190, GROUND + 30, 0.7, t + i, { baby: true, pose: i % 2 ? 'cheer' : 'idle' })); }
    // diễn viên phản ứng (có thể teo nhỏ / hắt hơi / nhảy)
    if (shot.gag === 'tiny' && lt > 2.6 && !this.state.tinyDone) { this.state.tinyDone = 1; this.state.tiny = true; this.fx.burst('spark', 480, GROUND - 120, 16, 260, { g: 0, c: '#fff', sz: 12 }); }
    let pose = startled ? 'startle' : 'idle';
    if (shot.gag === 'dance' && lt > 2.6) pose = 'dance';
    if (shot.gag === 'sneeze' && lt > 2.5 && lt < 2.9) pose = 'startle';
    this.side(c, 260, GROUND + 20, 0.85, t + 0.3, { pose: startled ? 'startle' : 'idle', baby, marks: false });
    this.lead(c, 480, GROUND + 30, 1.05, t, { pose, baby });
    if (shot.gag === 'sneeze' && lt > 2.5 && lt < 3.4) { c.fillStyle = '#fff'; c.strokeStyle = '#2a1146'; c.lineWidth = 8; c.font = '900 72px Baloo, system-ui'; c.textAlign = 'center'; c.strokeText('HẮT XÌ!', 600, GROUND - 330); c.fillText('HẮT XÌ!', 600, GROUND - 330); }
    if (E === 'candyrain' && t > 0.5 && t < 1.0) { c.fillStyle = '#fff'; c.strokeStyle = '#2a1146'; c.lineWidth = 8; c.font = '900 72px Baloo, system-ui'; c.textAlign = 'center'; c.strokeText('HẮT XÌ!', 1100, 300); c.fillText('HẮT XÌ!', 1100, 300); }
    c.restore(); this.fx.draw(c, t);
  }
  // biến cố sau khi bị đạo cụ "xử lý"
  eventObj(c, x, y, t, mood) {
    const ch = this.movie.choices; const happy = mood === 'happy';
    switch (ch.event) {
      case 'robots': for (let i = 0; i < 3; i++) F.drawActor(c, 'robot', x - 160 + i * 160, y, 0.7, t + i * 0.3, { pose: happy ? 'dance' : 'idle', eyes: happy ? 'happy' : undefined }); break;
      case 'chicken': F.drawChicken(c, x + 60, y + 10, 0.75, t, { facing: -1, eyes: happy ? 'happy' : 'open' }); break;
      case 'runcake': F.drawCake(c, x, y + 10, 0.8, t, { run: !happy, facing: -1, eyes: happy ? 'happy' : 'wide' }); break;
      case 'aliens': for (let i = 0; i < 3; i++) F.drawAlien(c, x - 150 + i * 150, y, 1.0, t, { camera: i === 0, ph: i }); break;
      case 'candyrain': for (let i = 0; i < 14; i++) F.drawCandy(c, x - 180 + hrand(i) * 360, y - 20 - hrand(i, 2) * 120, 1, hrand(i, 3) * 6, i % 3, ['#ff5d8f', '#ffd23f', '#4ff0c0', '#a855f7'][i % 4]); break;
      case 'babies': OTHER(ch.actor, ch.sidekick).slice(0, 3).forEach((a, i) => F.drawActor(c, a, x - 160 + i * 160, y, 0.7, t + i, { baby: !happy, pose: happy ? 'cheer' : 'idle' })); break;
    }
  }
  // ---------- Phân cảnh 5: giải quyết ----------
  s_solve(c, shot, t) {
    const ch = this.movie.choices; const P = ch.prop; const ox = 1120, oy = GROUND + 30;
    c.save(); this.cam(c, 1.0, W / 2, GROUND);
    F.drawBackdrop(c, ch.setting, t, 1900);
    const k = ease((t - 0.5) / 1.4); const done = t > 1.9;
    let dy = 0;
    if (P === 'bubble') { dy = done ? -Math.min(180, (t - 1.9) * 140) : 0; }
    if (P === 'pencil' && t > 0.4) { const kk = ease((t - 0.4) / 1.2); c.strokeStyle = '#2a2a33'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(ox - 280, oy + 10); c.lineTo(ox - 280 + 560 * kk, oy + 10); c.stroke(); if (kk >= 1) { c.fillStyle = 'rgba(255,200,60,.35)'; c.fillRect(ox - 280, oy - 20, 560, 30); for (let i = 0; i < 5; i++) { c.fillStyle = ['#ff4b5c', '#ffd23f', '#2fa8ff', '#4cd964', '#a855f7'][i]; c.beginPath(); c.arc(ox - 240 + i * 120, oy - 380, 12, 0, TAU); c.fill(); } } }
    if (P === 'umbrella' && t > 0.4) { F.drawProp(c, 'umbrella', ox, oy - 300, 2.4 * Math.min(1, k * 1.3), t, { open: Math.min(1, k * 1.5), rot: Math.sin(t * 3) * 0.1 }); if (Math.random() < 0.3) this.fx.add({ k: 'heart', x: ox + (Math.random() - 0.5) * 300, y: oy - 200, vy: -80, g: 0, sz: 14, life: 1.4, max: 1.4 }); }
    if (P === 'magnet') { const pull = ease((t - 0.5) / 1.2) * 300; c.save(); c.translate(-pull, 0); this.eventObj(c, ox, oy, t, done ? 'happy' : 'calm'); c.restore(); }
    else if (P === 'wand' && done) { if (!this.state.poof) { this.state.poof = 1; this.fx.burst('spark', ox, oy - 120, 30, 420, { g: 0, c: '#ffe14d', sz: 16 }); this.fx.burst('dust', ox, oy - 80, 20, 260, { g: -60, sz: 40, life: 1 }); } for (let i = 0; i < 7; i++) { const xx = ox - 300 + ((t - 1.9) * 160 + i * 70) % 700; c.save(); c.translate(xx, oy - 10 - Math.abs(Math.sin(t * 10 + i)) * 12); F.blob(c, 0, 0, 22, 18, '#ffd23f'); F.blob(c, 16, -18, 14, 13, '#ffd23f'); F.blob(c, 30, -16, 8, 4, '#ff9b1f', { line: false }); c.restore(); } if (Math.random() < 0.08) this.fx.add({ k: 'note', x: ox, y: oy - 160, vx: 30, vy: -80, g: 0, sz: 22, c: '#2a1146', life: 1.3, max: 1.3 }); }
    else { c.save(); c.translate(0, dy); this.eventObj(c, ox, oy, t, done || P === 'cake' && t > 1.2 ? 'happy' : 'calm'); c.restore(); }
    if (P === 'bubble' && t > 0.5) { const r = 330 * Math.min(1, k * 1.2); c.save(); c.translate(0, dy); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 5; c.fillStyle = 'rgba(160,220,255,.22)'; c.beginPath(); c.arc(ox, oy - 160, r, 0, TAU); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(ox - r * 0.45, oy - 160 - r * 0.45, r * 0.15, r * 0.08, -0.7, 0, TAU); c.fill(); c.restore(); }
    if (P === 'cake' && t > 0.3 && t < 1.6 && Math.random() < 0.5) this.fx.add({ k: 'cakebit', x: 560, y: GROUND - 160, vx: 900, vy: -300, g: 500, vr: 8, life: 0.75, max: 0.75 });
    if (P === 'magnet' && t > 0.4) { F.drawProp(c, 'magnet', 640, GROUND - 170, 0.9, t, { active: true, rot: Math.PI / 2 }); }
    this.lead(c, 440, GROUND + 30, 1.05, t, { pose: t < 1.9 ? 'use' : 'cheer', hold: P === 'magnet' || P === 'umbrella' && t > 0.4 ? null : (cc) => F.drawProp(cc, P, 34, -10, 0.55, t, { active: true }) });
    this.side(c, 230, GROUND + 20, 0.85, t + 0.2, { pose: done ? 'cheer' : 'idle' });
    if (done && !this.state.cele) { this.state.cele = 1; this.fx.burst('conf', 800, 200, 40, 500, { g: 500, sz: 14, life: 2 }); }
    c.restore(); this.fx.draw(c, t);
  }
  // ---------- Phân cảnh 6: cái kết ----------
  s_ending(c, shot, t) {
    const ch = this.movie.choices; const E = ch.ending;
    c.save(); this.cam(c, 1 + 0.04 * Math.sin(t), W / 2, GROUND);
    F.drawBackdrop(c, ch.setting, t, 2100, { candy: E === 'candycity' ? ease((t - 0.3) / 1.8) : 0 });
    if (E === 'dance') { c.fillStyle = 'rgba(10,0,30,.35)'; c.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { c.globalAlpha = 0.22; c.fillStyle = ['#ff4b5c', '#4ff0ff', '#ffd23f', '#a855f7', '#4cd964', '#ff9f1c'][i]; c.beginPath(); c.moveTo(W / 2, 120); c.lineTo(W / 2 + Math.sin(t * 2 + i) * 900 - 120, GROUND + 60); c.lineTo(W / 2 + Math.sin(t * 2 + i) * 900 + 120, GROUND + 60); c.fill(); } c.globalAlpha = 1; c.strokeStyle = '#ccc'; c.lineWidth = 3; c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, 60); c.stroke(); F.blob(c, W / 2, 120, 60, 60, '#d9dee8'); for (let i = 0; i < 16; i++) { c.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * Math.abs(Math.sin(t * 6 + i))})`; c.fillRect(W / 2 - 50 + (i % 4) * 25, 80 + Math.floor(i / 4) * 20, 12, 12); } for (let i = 0; i < 10; i++) { c.fillStyle = (Math.floor(t * 4) + i) % 2 ? '#ff5d8f' : '#4ff0ff'; c.globalAlpha = 0.5; c.fillRect(i * 160, GROUND + 50, 158, 80); } c.globalAlpha = 1; }
    if (E === 'party') { c.fillStyle = '#ffffff'; F.rrect(c, 560, GROUND - 120, 480, 30, 10); c.fill(); c.fillStyle = '#e8c0d0'; c.fillRect(600, GROUND - 90, 20, 110); c.fillRect(980, GROUND - 90, 20, 110); F.drawCake(c, 800, GROUND - 118, 0.95, t, { legs: false, eyes: 'happy', mouth: 'smile' }); }
    if (E === 'confetti') { for (let i = 0; i < 12; i++) { c.fillStyle = ['#ff4b5c', '#ffd23f', '#2fa8ff', '#4cd964'][i % 4]; c.beginPath(); c.moveTo(i * 140, 60); c.lineTo(i * 140 + 140, 60); c.lineTo(i * 140 + 70, 130); c.fill(); } if (Math.random() < 0.9) { for (const sx of [0, W]) this.fx.add({ k: 'conf', x: sx, y: GROUND, vx: (sx ? -1 : 1) * (300 + Math.random() * 400), vy: -700 - Math.random() * 300, g: 600, rot: Math.random() * 6, vr: 8, sz: 14, c: ['#ff4b5c', '#ffd23f', '#2fa8ff', '#4cd964', '#a855f7'][Math.floor(Math.random() * 5)], life: 2.5, max: 2.5 }); } }
    if (E === 'candycity' && t > 0.3 && t < 2.2 && Math.random() < 0.6) this.fx.add({ k: 'spark', x: Math.random() * W, y: 200 + Math.random() * 500, g: 0, vy: -30, sz: 12, c: '#fff', life: 0.8, max: 0.8 });
    const rise = E === 'balloons' ? ease((t - 1.0) / 3.2) * 300 : 0;
    const pose = E === 'dance' ? 'dance' : E === 'party' ? (t % 2 < 1 ? 'eat' : 'cheer') : 'cheer';
    const cast = [];
    if (shot.extras) OTHER(ch.actor, ch.sidekick).forEach((a, i) => cast.push([a, 150 + i * 330 + (i > 1 ? 330 : 0), 0.75, i]));
    cast.forEach(([a, x, s, i]) => { const by = GROUND + 20 - rise * (0.8 + i * 0.1); if (E === 'balloons') F.drawBalloonBunch(c, x + 20, by - 230 * s, 0.8, t + i); F.drawActor(c, a, x, by, s, t + i * 0.37, { pose: E === 'dance' ? 'dance' : i % 2 ? 'cheer' : 'wave', marks: false }); });
    if (ch.sidekick) { const by = GROUND + 20 - rise * 0.95; if (E === 'balloons') F.drawBalloonBunch(c, 560, by - 200, 0.9, t + 3); this.side(c, 540, by, 0.85, t + 0.5, { pose, marks: false }); }
    const ly = GROUND + 30 - rise; if (E === 'balloons') F.drawBalloonBunch(c, 1030, ly - 270, 1.1, t);
    this.lead(c, 1000, ly, 1.1, t, { pose, marks: false });
    if (t > 2.8 && !this.state.cele) { this.state.cele = 1; this.fx.burst('conf', W / 2, 260, 60, 600, { g: 500, sz: 14, life: 2.2 }); }
    c.restore(); this.fx.draw(c, t);
  }
  // ---------- Danh đề cuối phim ----------
  s_credits(c, shot, t) {
    c.fillStyle = '#07040f'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 80; i++) { c.fillStyle = `rgba(255,255,255,${0.2 + 0.4 * Math.abs(Math.sin(t * 2 + i))})`; c.fillRect(hrand(i) * W, hrand(i, 2) * H, 2, 2); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const a = ease(t / 0.5); c.globalAlpha = a;
    c.font = '900 110px Baloo, system-ui'; c.lineWidth = 12; c.strokeStyle = '#3a1a00'; c.strokeText('HẾT', W / 2, 130); c.fillStyle = F.lin(c, 0, 80, 0, 180, [[0, '#fff6c0'], [1, '#ffb800']]); c.fillText('HẾT', W / 2, 130);
    c.globalAlpha = 1;
    const total = 330 + Math.ceil((shot.names || []).length / 3) * 42; const sc = Math.max(0, t - 0.8) / (shot.dur - 0.9) * Math.max(0, total - 380);
    c.save(); c.beginPath(); c.rect(0, 210, W, 520); c.clip();
    let y = 300 - sc; const line = (txt, font, col) => { c.font = font; c.fillStyle = col; c.fillText(txt, W / 2, y); y += font.includes('900') ? 64 : 48; };
    line(shot.title, '900 48px Baloo, system-ui', '#ffc928');
    line(`Diễn viên chính: ${shot.lead}`, '700 36px Baloo, system-ui', '#fff');
    if (shot.side) line(`Diễn viên phụ: ${shot.side}`, '700 36px Baloo, system-ui', '#fff');
    line(`Sản xuất bởi ${shot.n} đạo diễn nhí`, '700 36px Baloo, system-ui', '#ffd1e6');
    line(shot.studio, '700 32px Baloo, system-ui', '#c9b4ff');
    y += 10;
    const names = shot.names || []; c.font = '600 30px Baloo, system-ui'; c.fillStyle = '#e8dcc0';
    for (let i = 0; i < names.length; i += 3) { for (let k = 0; k < 3 && i + k < names.length; k++) c.fillText(names[i + k], W / 2 + (k - 1) * 440, y); y += 42; }
    c.restore();
    // các diễn viên cúi chào
    const ch = this.movie.choices; const xs = ch.sidekick ? [620, 980] : [800];
    F.drawActor(c, ch.actor, xs[xs.length - 1], 880, 0.55, t, { pose: t % 1.6 < 0.8 ? 'bow' : 'wave', costume: ch.costume, noShadow: true });
    if (ch.sidekick) F.drawActor(c, ch.sidekick, xs[0], 880, 0.5, t + 0.3, { pose: (t + 0.4) % 1.6 < 0.8 ? 'bow' : 'wave', noShadow: true });
  }
}
function splitTitle(t) { if (t.length < 22) return [t]; const i = t.indexOf(' VÀ '); return i > 0 ? [t.slice(0, i), t.slice(i + 1)] : [t]; }

// ---------------- Ảnh đại diện cho thẻ lựa chọn ----------------
const thumbCache = new Map();
export function thumb(slot, key, choices = {}, w = 320, h = 200) {
  const ck = `${slot}:${key}:${slot === 'costume' ? choices.actor : ''}:${w}`; if (thumbCache.has(ck)) return thumbCache.get(ck);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d');
  const k = h / 300; const t = 0.7;
  const bgc = { actor: ['#ffe0f0', '#d9c6ff'], sidekick: ['#ffe0f0', '#d9c6ff'], costume: ['#fff0c9', '#ffd1e6'], vehicle: ['#c9f0ff', '#e0ffe9'], prop: ['#fff6c9', '#e9dcff'], event: ['#2a1a5a', '#5a2a7a'], ending: ['#ffd1e6', '#fff0c9'], gag: ['#d6f5ff', '#ffe9c9'], music: ['#1f1440', '#5a2f8f'] }[slot] || ['#eee', '#ccc'];
  c.fillStyle = F.lin(c, 0, 0, 0, h, [[0, bgc[0]], [1, bgc[1]]]); c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2, h * 0.92);
  switch (slot) {
    case 'actor': case 'sidekick': c.scale(k, k); F.drawActor(c, key, 0, 0, 0.74, t, { pose: 'wave' }); break;
    case 'costume': c.scale(k, k); F.drawActor(c, choices.actor || 'duck', 0, 0, 0.74, t, { costume: key, pose: 'cheer', eyes: 'happy' }); break;
    case 'setting': { c.restore(); c.save(); const sc = Math.max(w / W, h / H); c.translate((w - W * sc) / 2, (h - H * sc) / 2); c.scale(sc, sc); F.drawBackdrop(c, key, t, 300); break; }
    case 'vehicle': c.scale(k * 0.85, k * 0.85); F.drawVehicle(c, key, 0, -10, 1, t, { alt: 40 }); break;
    case 'prop': c.translate(0, -h * 0.42); c.scale(k * 1.4, k * 1.4); F.drawProp(c, key, 0, key === 'umbrella' ? 40 : 0, 1, t, { active: true }); break;
    case 'event': c.scale(k * 0.95, k * 0.95); F.drawEventIcon(c, key, 0, 0, 0.8, t); break;
    case 'ending': c.scale(k, k); thumbEnding(c, key, t); break;
    case 'gag': c.scale(k, k); thumbGag(c, key, t); break;
    case 'music': c.translate(0, -h * 0.45); c.scale(k, k); thumbMusic(c, key); break;
  }
  c.restore();
  thumbCache.set(ck, cv); return cv;
}
function thumbEnding(c, key, t) {
  switch (key) {
    case 'party': F.drawCake(c, 0, 0, 0.85, t, { legs: false, eyes: 'happy', mouth: 'smile' }); break;
    case 'dance': F.blob(c, 0, -250, 30, 30, '#d9dee8'); F.drawActor(c, 'cat', -80, 0, 0.75, 0.2, { pose: 'dance' }); F.drawActor(c, 'robot', 80, 0, 0.75, 0.6, { pose: 'dance' }); break;
    case 'confetti': for (let i = 0; i < 40; i++) { c.fillStyle = ['#ff4b5c', '#ffd23f', '#2fa8ff', '#4cd964', '#a855f7'][i % 5]; c.save(); c.translate((hrand(i) - 0.5) * 420, -hrand(i, 2) * 280); c.rotate(i); c.fillRect(-8, -4, 16, 8); c.restore(); } F.drawActor(c, 'panda', 0, 0, 0.75, t, { pose: 'cheer' }); break;
    case 'candycity': for (let i = 0; i < 9; i++) F.drawCandy(c, (hrand(i) - 0.5) * 380, -40 - hrand(i, 2) * 220, 1.1, i, i % 3, ['#ff5d8f', '#ffd23f', '#4ff0c0', '#a855f7'][i % 4]); break;
    case 'balloons': F.drawBalloonBunch(c, 0, -170, 1.2, t); F.drawActor(c, 'monkey', 0, -20, 0.7, t, { pose: 'float', noShadow: true }); break;
    case 'surprise': c.fillStyle = '#7a3aff'; F.rrect(c, -110, -200, 220, 190, 16); c.fill(); c.fillStyle = '#ffd23f'; c.fillRect(-16, -200, 32, 190); c.fillRect(-110, -120, 220, 30); c.fillStyle = '#fff'; c.font = '900 120px Baloo, system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 10; c.strokeStyle = '#2a1146'; c.strokeText('?', 0, -230); c.fillText('?', 0, -230); break;
  }
}
function thumbGag(c, key, t) {
  switch (key) {
    case 'wrongway': F.drawActor(c, 'monkey', -40, 0, 0.85, t, { pose: 'run' }); c.fillStyle = '#2a1146'; c.font = '900 90px Baloo, system-ui'; c.fillText('?', 90, -170); break;
    case 'slip': F.drawVehicle(c, 'banana', 0, -10, 0.9, t, { rot: 0.5 }); break;
    case 'sneeze': F.drawActor(c, 'dino', -50, 0, 0.8, t, { pose: 'startle', marks: false }); for (let i = 0; i < 5; i++) F.drawCandy(c, 60 + i * 30, -200 + hrand(i) * 120, 0.7, i, i % 3, ['#ff5d8f', '#ffd23f', '#4ff0c0'][i % 3]); break;
    case 'dance': F.drawActor(c, 'robot', 0, 0, 0.85, 0.3, { pose: 'dance' }); break;
    case 'tiny': F.drawActor(c, 'duck', -80, 0, 0.85, t); F.drawActor(c, 'duck', 80, 0, 0.35, t, { pose: 'cheer' }); break;
    case 'color': [0, 120, 240].forEach((h2, i) => F.drawProp(c, 'umbrella', -110 + i * 110, -60, 0.8, t, { hue: h2 })); break;
  }
}
function thumbMusic(c, key) {
  const col = { fun: '#ffd23f', epic: '#ff9f1c', mystery: '#7fd6ff', disco: '#ff5d8f' }[key];
  c.fillStyle = col; c.font = '900 150px serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText({ fun: '♫', epic: '♪', mystery: '♩', disco: '♬' }[key], 0, 20);
  for (let i = 0; i < 6; i++) { c.fillStyle = col; c.globalAlpha = 0.5; c.fillRect(-150 + i * 52, 120 - (20 + hrand(i, key.length) * 80), 34, 20 + hrand(i, key.length) * 80); } c.globalAlpha = 1;
}
