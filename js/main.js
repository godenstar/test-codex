import { AudioManager } from './audio.js';
import { StorageManager } from './storage.js';
import { SnakeGame } from './game.js';

const $ = (id) => document.getElementById(id);
const panels = ['menuPanel', 'modePanel', 'settingsPanel', 'helpPanel', 'gameOverPanel'];
const showPanel = (id) => panels.forEach((p) => $(p).classList.toggle('active', p === id));

const audio = new AudioManager();
const storage = new StorageManager();
const data = storage.load();

const game = new SnakeGame($('gameCanvas'), audio);
game.setMode(data.settings.mode);
game.setSkin(data.settings.skin);
audio.setMuted(data.settings.mute);
audio.setVolume(data.settings.volume);

$('bestScore').textContent = data.bestScore;
$('bestLevel').textContent = data.bestLevel;
$('modeHint').textContent = `当前模式：${data.settings.mode === 'classic' ? '经典模式' : '关卡模式'}`;
$('skinSelect').value = data.settings.skin;
$('muteToggle').checked = data.settings.mute;
$('volumeRange').value = data.settings.volume;
$('debugToggle').checked = data.settings.debug;
$('debugPanel').classList.toggle('hidden', !data.settings.debug);

const persist = () => storage.save(data);

function updateLeaderboard() {
  $('leaderboard').innerHTML = '';
  data.records.slice(0, 10).forEach((r) => {
    const li = document.createElement('li');
    li.textContent = `${r.mode} | 分数 ${r.score} | 关卡 ${r.level} | ${new Date(r.time).toLocaleString()}`;
    $('leaderboard').appendChild(li);
  });
}
updateLeaderboard();

function setStatePlaying() {
  showPanel('');
  game.start();
}

$('startBtn').onclick = () => { audio.play('ui'); setStatePlaying(); };
$('modeBtn').onclick = () => { audio.play('ui'); showPanel('modePanel'); };
$('settingsBtn').onclick = () => { audio.play('ui'); showPanel('settingsPanel'); };
$('helpBtn').onclick = () => { audio.play('ui'); showPanel('helpPanel'); };
$('retryBtn').onclick = () => { audio.play('ui'); setStatePlaying(); };
document.querySelectorAll('.back-menu').forEach((b) => b.onclick = () => { audio.play('ui'); showPanel('menuPanel'); });

Array.from(document.querySelectorAll('.mode-select')).forEach((btn) => {
  btn.onclick = () => {
    const mode = btn.dataset.mode;
    data.settings.mode = mode;
    game.setMode(mode);
    $('modeHint').textContent = `当前模式：${mode === 'classic' ? '经典模式' : '关卡模式'}`;
    persist();
    audio.play('ui');
  };
});

$('skinSelect').onchange = (e) => { data.settings.skin = e.target.value; game.setSkin(e.target.value); persist(); };
$('muteToggle').onchange = (e) => { data.settings.mute = e.target.checked; audio.setMuted(e.target.checked); persist(); };
$('volumeRange').oninput = (e) => { data.settings.volume = Number(e.target.value); audio.setVolume(e.target.value); persist(); };
$('debugToggle').onchange = (e) => {
  data.settings.debug = e.target.checked;
  $('debugPanel').classList.toggle('hidden', !e.target.checked);
  persist();
};

const keyMap = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0]
};
window.addEventListener('keydown', (e) => {
  const v = keyMap[e.key];
  if (!v) return;
  e.preventDefault();
  game.setDirection(v[0], v[1]);
});

// touch swipe
let startX = 0, startY = 0;
$('gameCanvas').addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  startX = t.clientX; startY = t.clientY;
}, { passive: true });
$('gameCanvas').addEventListener('touchend', (e) => {
  const t = e.changedTouches[0];
  const dx = t.clientX - startX;
  const dy = t.clientY - startY;
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 20) game.setDirection(Math.sign(dx), 0);
  else if (Math.abs(dy) > 20) game.setDirection(0, Math.sign(dy));
});

document.querySelectorAll('.touch-controls button').forEach((b) => {
  b.onclick = () => {
    const dir = b.dataset.dir;
    const map = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    game.setDirection(...map[dir]);
  };
});

game.onStats = ({ score = game.score, level = game.level, speed, effects, gameOver, reason }) => {
  $('score').textContent = score;
  $('level').textContent = level;
  if (speed) $('speed').textContent = `${speed}x`;
  if (gameOver) {
    data.bestScore = Math.max(data.bestScore, score);
    data.bestLevel = Math.max(data.bestLevel, level);
    data.records.unshift({ score, level, mode: data.settings.mode, time: Date.now(), reason });
    data.records = data.records.slice(0, 20);
    persist();
    $('bestScore').textContent = data.bestScore;
    $('bestLevel').textContent = data.bestLevel;
    updateLeaderboard();
    $('gameOverText').textContent = `${reason}，得分 ${score}，到达第 ${level} 关。`;
    showPanel('gameOverPanel');
  }
};

game.onDebug = ({ fps, state, seed, effects }) => {
  $('dbgFps').textContent = fps;
  $('dbgState').textContent = state;
  $('dbgSeed').textContent = seed;
  $('dbgEffects').textContent = effects;
};

showPanel('menuPanel');
game.render();
