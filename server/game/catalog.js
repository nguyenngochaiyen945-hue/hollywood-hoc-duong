// Danh mục trò chơi: nhân vật đại diện và thiết lập mặc định của phòng
'use strict';
const M = require('../../public/js/shared/movie.mjs');

const LOOKS = {
  avatars: Object.fromEntries(Object.entries(M.AVATARS).map(([k, v]) => [k, v.name])),
  colors: ['#ff5fa2', '#3fa9f5', '#ffc83d', '#7ee06a', '#a855f7', '#ff7a3d', '#22d3c5', '#ff4b5c'],
};
function sanitizeLook(l) {
  l = l && typeof l === 'object' ? l : {};
  const idx = (v, n, d) => { v = Math.floor(+v); return Number.isFinite(v) ? Math.max(0, Math.min(n - 1, v)) : d; };
  return { avatar: Object.prototype.hasOwnProperty.call(M.AVATARS, l.avatar) ? l.avatar : 'bunny', color: idx(l.color, LOOKS.colors.length, 0) };
}

const DEFAULT_SETTINGS = {
  minutes: 6,                // thời lượng dự kiến: 5, 6, 7 hoặc tùy chỉnh
  questionCount: 6,          // mặc định 6 câu hỏi = 6 vòng bỏ phiếu cho 6 phút
  answerSec: 24,             // thời gian trả lời mỗi câu (0 = dùng thời gian riêng của từng câu)
  voteSec: 8,                // thời gian bỏ phiếu mỗi vòng
  className: '',             // tên lớp hiện trên phim: "HÃNG PHIM LỚP …"
  showCredits: true,         // hiện tên các bạn trong lớp ở danh đề cuối phim
  speedBonus: false,
  showLeaderboard: true,
  shuffleQuestions: false,
  shuffleOptions: true,
  showExplanation: true,
  requireStudentCode: false,
};

module.exports = { LOOKS, sanitizeLook, DEFAULT_SETTINGS };
