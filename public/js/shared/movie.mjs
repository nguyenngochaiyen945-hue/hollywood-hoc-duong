// Hollywood Học Đường – Bộ Phim Siêu Quậy: dữ liệu dùng chung cho máy chủ và trình duyệt.
// Danh mục lựa chọn của từng vòng, thời gian, gợi ý số câu, và bộ ghép kịch bản phim từ lựa chọn của lớp.

export const PHASES = {
  lobby: 'Phòng chờ', intro: 'Bấm máy!', question: 'Trả lời câu hỏi', reveal: 'Công bố đáp án', vote: 'Bỏ phiếu',
  announce: 'Công bố lựa chọn', premiere: 'Công chiếu phim', results: 'Vinh danh', ended: 'Đã kết thúc',
};
export const DEFAULTS = { answerSec: 24, revealSec: 6, voteSec: 8, announceSec: 3, introSec: 10, premiereSec: 31, resultsSec: 20, joinSec: 60 };
export const MAX_VOTE_ROUNDS = 10;

// ---------------- Danh mục lựa chọn ----------------
export const ACTORS = {
  duck: { name: 'Vịt đại ca', desc: 'Đeo kính râm, cực ngầu', color: '#ffd23f', intro: 'chỉnh lại cặp kính râm thật ngầu', cheer: 'Quạc quạc! Đại ca đây!' },
  monkey: { name: 'Khỉ hậu đậu', desc: 'Vụng về nhưng tốt bụng', color: '#a8683a', intro: 'vừa đi vừa vấp chân… lần thứ ba', cheer: 'Ối ối, hay quá!' },
  panda: { name: 'Gấu trúc võ thuật', desc: 'Cao thủ tre xanh', color: '#f4f4f4', intro: 'tung một cú đá võ chào khán giả', cheer: 'Hi-ya!' },
  dino: { name: 'Khủng long ham ăn', desc: 'Lúc nào cũng đói', color: '#5cc96b', intro: 'xoa bụng kêu ọc ọc vì đói', cheer: 'Gràooo… ăn mừng thôi!' },
  cat: { name: 'Mèo siêu quậy', desc: 'Quậy tưng bừng', color: '#ff9a3c', intro: 'lén giật đuôi mọi người rồi cười khúc khích', cheer: 'Meo meo, quậy tiếp!' },
  robot: { name: 'Robot ngốc nghếch', desc: 'Hay bị lỗi… dễ thương', color: '#9fb8d6', intro: 'tự chào nhầm cái cột điện', cheer: 'BÍP BÍP! VUI QUÁ!' },
};
export const SETTINGS = {
  city: { name: 'Thành phố tương lai', at: 'thành phố tương lai', short: 'thành phố' },
  candy: { name: 'Thế giới kẹo ngọt', at: 'thế giới kẹo ngọt', short: 'thế giới kẹo' },
  jungle: { name: 'Khu rừng khủng long', at: 'khu rừng khủng long', short: 'khu rừng' },
  planet: { name: 'Hành tinh bí ẩn', at: 'một hành tinh bí ẩn ngoài vũ trụ', short: 'hành tinh' },
  castle: { name: 'Lâu đài cổ tích', at: 'vùng đất lâu đài cổ tích', short: 'lâu đài' },
  ocean: { name: 'Đại dương kỳ diệu', at: 'lòng đại dương kỳ diệu', short: 'đại dương' },
};
export const VEHICLES = {
  banana: { name: 'Xe quả chuối', go: 'phóng vèo vèo', sound: 'còi xe chuối “bin bin”' },
  bathtub: { name: 'Bồn tắm bay', go: 'bay lơ lửng giữa trời, bọt xà phòng bay khắp nơi', sound: 'tiếng bồn tắm sủi bọt' },
  rocket: { name: 'Tên lửa siêu tốc', go: 'phóng đi nhanh như chớp', sound: 'tiếng tên lửa gầm rú' },
  flydino: { name: 'Khủng long biết bay', go: 'vỗ cánh bay vút lên', sound: 'tiếng khủng long bay kêu “quéc quéc”' },
  icecream: { name: 'Xe kem', go: 'chạy leng keng, vừa chạy vừa phát kem', sound: 'tiếng nhạc xe kem leng keng' },
  carpet: { name: 'Thảm thần kỳ', go: 'lướt êm ru trên không', sound: 'tiếng thảm bay vù vù' },
};
export const PROPS = {
  bubble: { name: 'Máy phun bong bóng', try: 'bong bóng nhiều đến mức cả người bay lơ lửng!', solve: (o) => `thổi một quả bong bóng khổng lồ bọc gọn ${o}` },
  umbrella: { name: 'Chiếc ô thần kỳ', try: 'chiếc ô tự bung ra và kéo cả người xoay vòng vòng!', solve: (o) => `bung chiếc ô thần kỳ, xoay một vòng là ${o} ngoan ngoãn đứng yên` },
  pencil: { name: 'Bút chì khổng lồ', try: 'vẽ thử một cái ghế… và ngồi được lên luôn!', solve: (o) => `dùng bút chì khổng lồ vẽ ngay một sân khấu thật to cho ${o}` },
  cake: { name: 'Súng bắn bánh kem', try: 'bánh kem bay tứ tung, dính đầy mặt!', solve: (o) => `bắn bánh kem lia lịa – ${o} mải ăn bánh, quên luôn việc quậy` },
  magnet: { name: 'Nam châm siêu mạnh', try: 'hút dính cả nồi, xoong và… một cái cột đèn!', solve: (o) => `bật nam châm siêu mạnh, hút ${o} về một chỗ` },
  wand: { name: 'Đũa phép hậu đậu', try: 'phép bị lỗi, bắn ra toàn… vịt cao su!', solve: (o) => `vẫy đũa phép hậu đậu – phép lỗi biến ${o} thành… một đàn vịt con biết hát` },
};
export const EVENTS = {
  robots: { name: 'Robot nổi loạn và nhảy múa', title: 'ĐỘI ROBOT NHẢY MÚA', obj: 'đội robot nổi loạn' },
  chicken: { name: 'Gà khổng lồ xuất hiện', title: 'CON GÀ KHỔNG LỒ', obj: 'con gà khổng lồ' },
  runcake: { name: 'Bánh kem biết chạy', title: 'CHIẾC BÁNH KEM NỔI LOẠN', obj: 'chiếc bánh kem biết chạy' },
  aliens: { name: 'Người ngoài hành tinh đến tham quan', title: 'VỊ KHÁCH TỪ VŨ TRỤ', obj: 'những vị khách ngoài hành tinh' },
  candyrain: { name: 'Cơn mưa kẹo khổng lồ', title: 'CƠN MƯA KẸO KHỔNG LỒ', obj: 'cơn mưa kẹo' },
  babies: { name: 'Mọi người biến thành em bé', title: 'ĐOÀN PHIM TÍ HON', obj: 'cả đoàn em bé' },
};
export const ENDINGS = {
  party: { name: 'Đại tiệc bánh kem' },
  dance: { name: 'Cuộc thi nhảy múa' },
  confetti: { name: 'Lễ hội pháo giấy' },
  candycity: { name: 'Biến thành thế giới kẹo ngọt' },
  balloons: { name: 'Bay lên trời bằng bóng bay' },
  surprise: { name: 'Cái kết bất ngờ', desc: 'Hãng phim bí mật chọn' },
};
export const COSTUMES = {
  cape: { name: 'Áo choàng siêu anh hùng' }, cowboy: { name: 'Mũ cao bồi' }, crown: { name: 'Vương miện' },
  astro: { name: 'Mũ phi hành gia' }, chef: { name: 'Mũ đầu bếp' }, bowtie: { name: 'Nơ bướm khổng lồ' },
};
export const GAGS = {
  wrongway: { name: 'Chạy nhầm hướng' }, slip: { name: 'Trượt vỏ chuối' }, sneeze: { name: 'Hắt hơi ra kẹo' },
  dance: { name: 'Bất ngờ nhảy múa' }, tiny: { name: 'Biến thành tí hon' }, color: { name: 'Đạo cụ đổi màu' },
};
export const MUSIC = {
  fun: { name: 'Vui nhộn tưng bừng' }, epic: { name: 'Hoành tráng điện ảnh' }, mystery: { name: 'Hồi hộp bí ẩn' }, disco: { name: 'Sôi động disco' },
};

// các "vị trí" trong phim, theo thứ tự xuất hiện; 6 vòng chính + 4 vòng phụ khi có nhiều câu hỏi
export const SLOTS = {
  actor: { round: 'Tuyển diễn viên', ask: 'Ai sẽ là diễn viên chính?', list: ACTORS },
  sidekick: { round: 'Diễn viên phụ', ask: 'Ai đóng vai bạn thân?', list: ACTORS, extra: true },
  costume: { round: 'Trang phục', ask: 'Diễn viên chính mặc gì?', list: COSTUMES, extra: true },
  setting: { round: 'Chọn bối cảnh', ask: 'Bộ phim diễn ra ở đâu?', list: SETTINGS },
  vehicle: { round: 'Chọn phương tiện', ask: 'Diễn viên đi bằng gì?', list: VEHICLES },
  prop: { round: 'Chọn đạo cụ', ask: 'Đạo cụ bí mật là gì?', list: PROPS },
  gag: { round: 'Tình huống hài', ask: 'Chuyện gì buồn cười sẽ xảy ra?', list: GAGS, extra: true },
  event: { round: 'Biến cố bất ngờ', ask: 'Biến cố nào ập đến?', list: EVENTS },
  music: { round: 'Nhạc phim', ask: 'Nhạc phim theo phong cách nào?', list: MUSIC, extra: true },
  ending: { round: 'Cái kết không tưởng', ask: 'Bộ phim kết thúc thế nào?', list: ENDINGS },
};
export const SLOT_ORDER = ['actor', 'sidekick', 'costume', 'setting', 'vehicle', 'prop', 'gag', 'event', 'music', 'ending'];
const CORE = ['actor', 'setting', 'vehicle', 'prop', 'event', 'ending'];
const CORE_PRIORITY = ['actor', 'setting', 'event', 'ending', 'vehicle', 'prop'];
const EXTRA_PRIORITY = ['sidekick', 'gag', 'costume', 'music'];

// vòng nào được bỏ phiếu, theo số câu hỏi (mặc định 6 câu → 6 vòng chính)
export function votePlan(n) {
  n = Math.max(0, Math.min(MAX_VOTE_ROUNDS, n | 0));
  const picked = n <= 6 ? CORE_PRIORITY.slice(0, n) : [...CORE, ...EXTRA_PRIORITY.slice(0, n - 6)];
  return SLOT_ORDER.filter(s => picked.includes(s));
}
// lựa chọn hợp lệ của một vị trí (diễn viên phụ không trùng diễn viên chính)
export function optionKeys(slot, choices = {}) {
  let keys = Object.keys(SLOTS[slot].list);
  if (slot === 'sidekick' && choices.actor) keys = keys.filter(k => k !== choices.actor);
  return keys;
}
export function optionName(slot, key) { return SLOTS[slot]?.list[key]?.name || key; }

// ---------------- Thời lượng ----------------
export function roundSec(answerSec = DEFAULTS.answerSec, voteSec = DEFAULTS.voteSec) { return answerSec + DEFAULTS.revealSec + voteSec + DEFAULTS.announceSec; }
export function suggestCount(minutes, answerSec = DEFAULTS.answerSec, voteSec = DEFAULTS.voteSec) {
  const play = minutes * 60 - DEFAULTS.joinSec - DEFAULTS.introSec - DEFAULTS.premiereSec - DEFAULTS.resultsSec;
  return Math.max(1, Math.round(play / roundSec(answerSec, voteSec)));
}
export function estimateSec(n, answerSec = DEFAULTS.answerSec, voteSec = DEFAULTS.voteSec) {
  return DEFAULTS.joinSec + DEFAULTS.introSec + n * roundSec(answerSec, voteSec) + DEFAULTS.premiereSec + DEFAULTS.resultsSec;
}
export const SLOW_TYPES = { essay: 'Tự luận', order: 'Sắp xếp', match: 'Nối cặp', dragdrop: 'Kéo thả', tfgroup: 'Đúng/sai nhiều nhận định' };

// ---------------- Nhân vật đại diện của học sinh & vật phẩm trang trí ----------------
export const AVATARS = {
  bunny: { name: 'Thỏ Bông', color: '#ffb3d1' }, bear: { name: 'Gấu Mật', color: '#c98a52' }, cat: { name: 'Mèo Mây', color: '#ffcf6b' },
  pup: { name: 'Cún Nhí', color: '#f4e1c1' }, frog: { name: 'Ếch Xanh', color: '#7ad96b' }, chick: { name: 'Gà Con', color: '#ffe14d' },
  panda: { name: 'Gấu Trúc', color: '#f5f5f5' }, fox: { name: 'Cáo Lửa', color: '#ff8a3d' },
};
export const AVATAR_KEYS = Object.keys(AVATARS);
// trả lời đúng → nhận một vật phẩm trang trí (theo thứ tự này)
export const ITEMS = {
  beret: { name: 'Mũ nồi đạo diễn' }, shades: { name: 'Kính râm ngôi sao' }, scarf: { name: 'Khăn quàng điện ảnh' },
  headset: { name: 'Tai nghe phim trường' }, medal: { name: 'Huy chương vàng' }, crown: { name: 'Vương miện Oscar nhí' },
};
export const ITEM_ORDER = ['beret', 'shades', 'scarf', 'headset', 'medal', 'crown'];

// ---------------- Số ngẫu nhiên có hạt giống ----------------
export function hashSeed(...xs) { let h = 2166136261; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 0x9e37; } return h >>> 0; }
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

// hoàn thiện các vị trí chưa bỏ phiếu và "cái kết bất ngờ" (chọn trong các kết thúc hợp lệ)
export function completeChoices(choices, seed) {
  const r = rng(seed ^ 0x51ed);
  const c = { ...choices }; const auto = {};
  for (const s of CORE) if (!c[s]) { const keys = optionKeys(s, c).filter(k => k !== 'surprise'); c[s] = pick(r, keys); auto[s] = true; }
  if (c.ending === 'surprise') {
    const valid = Object.keys(ENDINGS).filter(k => k !== 'surprise');
    c.ending = pick(r, valid); c.surprise = true;
  }
  if (!c.gag) { const opts = ['wrongway', 'tiny', 'color', 'dance', 'sneeze']; if (c.vehicle === 'banana') opts.push('slip', 'slip'); c.gag = pick(r, opts); auto.gag = true; }
  if (!c.music) { c.music = { candy: 'fun', city: 'disco', planet: 'mystery', jungle: 'epic', castle: 'epic', ocean: 'fun' }[c.setting] || 'fun'; auto.music = true; }
  return { choices: c, auto };
}

// ---------------- Bộ ghép kịch bản phim ----------------
// Kết quả là danh sách phân cảnh có thời lượng, phụ đề và âm thanh. Trình duyệt vẽ từng phân cảnh bằng các
// nhân vật, bối cảnh, phương tiện, đạo cụ và biến cố tương ứng – mỗi bộ lựa chọn cho ra một bộ phim khác nhau.
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function buildMovie({ choices: raw, seed = 1, className = '', credits = [], directors = 0 } = {}) {
  const { choices: c } = completeChoices(raw || {}, seed);
  const r = rng(seed);
  const A = ACTORS[c.actor], S = SETTINGS[c.setting], V = VEHICLES[c.vehicle], P = PROPS[c.prop], E = EVENTS[c.event];
  const lead = A.name, side = c.sidekick ? ACTORS[c.sidekick].name : null;
  const title = `${lead} và ${E.title.toLowerCase()}`.toUpperCase();
  const studio = className ? `HÃNG PHIM LỚP ${String(className).toUpperCase()}` : 'HÃNG PHIM HỌC ĐƯỜNG';
  const shots = [];
  const add = (kind, dur, subs, extra = {}) => { shots.push({ kind, dur, subs, ...extra }); };

  add('title', 3.0, [], { studio, title, sfx: [[0, 'projector'], [2.0, 'fanfare']] });

  // 1. mở đầu: giới thiệu bối cảnh và nhân vật chính (có thể chạy nhầm hướng)
  const wrongway = c.gag === 'wrongway';
  const introLine = `Một ngày đẹp trời ở ${S.at}, ${lead} ${A.intro}${side ? ` cùng bạn thân ${side}` : ''}.`;
  add('intro', 3.6, [[0.2, introLine], ...(wrongway ? [[2.2, `${lead} chạy thật nhanh… nhưng nhầm hướng rồi!`]] : [])],
    { gag: wrongway ? 'wrongway' : null, cam: pick(r, ['pan', 'dolly']), sfx: [[0.2, 'clapper'], [0.6, 'steps'], ...(wrongway ? [[2.2, 'slidewhistle'], [3.0, 'laugh']] : [])] });

  // 2. đạo cụ xuất hiện, thử ngay (đạo cụ có thể tự đổi màu)
  const colorGag = c.gag === 'color';
  add('prop', 3.5, [[0.2, `Bỗng ${P.name.toLowerCase()} rơi từ trên trời xuống. ${lead} thử ngay: ${P.try}`],
    ...(colorGag ? [[2.3, `Ơ kìa… đạo cụ tự đổi màu liên tục!`]] : [])], { gag: colorGag ? 'color' : null, sfx: [[0.1, 'whistleDown'], [0.9, 'thud'], [1.4, 'prop:' + c.prop], ...(colorGag ? [[2.3, 'magic']] : []), [2.8, 'laugh']] });

  // 3. phương tiện (xe quả chuối có thể trượt quay vòng)
  const slip = c.gag === 'slip' || (c.vehicle === 'banana' && r() < 0.5);
  add('ride', 3.6, [[0.2, `${lead} nhảy lên ${V.name.toLowerCase()} và ${V.go}${slip ? '…' : '.'}`],
    ...(slip ? [[2.0, c.vehicle === 'banana' ? 'Xe quả chuối trượt vỏ chuối, quay tít như chong chóng!' : `Ối! ${V.name} trượt vỏ chuối, quay tít như chong chóng!`]] : [])],
    { gag: slip ? 'slip' : null, cam: 'track', sfx: [[0.2, 'veh:' + c.vehicle], ...(slip ? [[2.0, 'skid'], [2.8, 'laugh']] : [])] });

  // 4. biến cố có nguyên nhân từ các lựa chọn trước
  const cause = {
    robots: `Nghe ${V.sound}, cả đội robot giật mình tỉnh giấc – chúng nổi loạn… và nhảy múa!`,
    chicken: `Mùi bánh thơm bay khắp ${S.short}, đánh thức một con gà khổng lồ!`,
    runcake: `${lead} định cắn một miếng bánh kem sinh nhật – chiếc bánh mọc chân và bỏ chạy!`,
    aliens: `Thấy ${V.name.toLowerCase()} lạ quá, một đĩa bay hạ cánh: người ngoài hành tinh đến tham quan!`,
    candyrain: `${c.actor === 'dino' ? lead : 'Một chú khủng long đi ngang qua'} hắt hơi thật to… và trời đổ mưa kẹo khổng lồ!`,
    babies: `${side || 'Ai đó'} bấm nhầm nút trên máy quay – cả đoàn phim biến thành em bé!`,
  }[c.event];
  const tiny = c.gag === 'tiny';
  const sneeze = c.gag === 'sneeze' && c.event !== 'candyrain';
  const danceGag = c.gag === 'dance' && c.event !== 'robots';
  const evSubs = [[0.2, cause], [2.6, tiny ? `Giật mình quá, ${lead} teo lại thành ${lead.toLowerCase()} tí hon!` : sneeze ? `${lead} sợ quá hắt hơi – ra cả một trận mưa kẹo nhỏ!` : danceGag ? `${lead} sợ quá… bất ngờ nhảy một điệu thật sung!` : `${lead} giật mình nhảy dựng lên!`]];
  add('event', 4.4, evSubs, { slowmo: [2.4, 3.6], gag: tiny ? 'tiny' : sneeze ? 'sneeze' : danceGag ? 'dance' : null, sfx: [[0.1, 'ev:' + c.event], [2.4, tiny ? 'shrink' : sneeze ? 'sneeze' : danceGag ? 'disco' : 'startle'], [3.7, 'laugh']] });

  // 5. dùng đạo cụ giải quyết biến cố
  const solveLine = `${lead} ${P.solve(E.obj)}${c.event === 'babies' ? ', rồi mọi người lớn trở lại' : ''}!`;
  add('solve', 3.6, [[0.2, cap(solveLine)]], { sfx: [[0.3, 'prop:' + c.prop], [1.6, 'boing'], [2.6, 'applause']] });

  // 6. cái kết
  const end = {
    party: `Cuối cùng, cả ${S.short} mở đại tiệc bánh kem – ai cũng được một miếng thật to!`,
    dance: `Mọi người tổ chức cuộc thi nhảy múa – ${E.obj} nhảy giỏi nhất!`,
    confetti: `Pháo giấy tung bay khắp trời trong lễ hội mừng ${lead}!`,
    candycity: c.setting === 'candy' ? 'Thế giới kẹo ngọt càng ngọt hơn: nhà cửa, cây cối đều thành kẹo dẻo!' : `Phép màu lan tỏa: ${S.short} biến thành thế giới kẹo ngọt!`,
    balloons: `Tất cả nắm những chùm bóng bay và cùng bay lên trời!`,
  }[c.ending];
  add('ending', 4.0, [[0.2, (c.surprise ? 'Cái kết bất ngờ: ' : '') + end], [2.8, A.cheer]], { extras: c.ending === 'dance' || c.ending === 'confetti' || r() < 0.5, sfx: [[0.1, 'end:' + c.ending], [1.2, 'cheer'], [2.8, 'applause']] });

  // 7. danh đề cuối phim
  const n = directors || credits.length;
  add('credits', 4.0, [], { studio, title, lead, side, n, names: credits.slice(0, 60), sfx: [[0, 'credits']] });

  let t = 0; for (const s of shots) { s.t0 = t; t += s.dur; }
  return { title, studio, choices: c, seed, duration: t, shots, music: c.music };
}
