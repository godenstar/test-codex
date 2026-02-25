const GRID = 24;
const CELL = 30;

const skins = {
  neon: {
    bg: '#050910', grid: 'rgba(65,120,180,0.15)', snake: '#48f6ff', head: '#a7fdff', food: '#ff6fa8', obstacle: '#ffbf4f',
    items: { speedUp: '#ff4040', slowDown: '#6db6ff', ghost: '#d18bff', magnet: '#44ff99', shrink: '#f8ff8f' }
  },
  retro: {
    bg: '#131f13', grid: 'rgba(88,160,88,0.2)', snake: '#5fee5f', head: '#c8ffc8', food: '#ff8f5f', obstacle: '#9ca66e',
    items: { speedUp: '#ff6363', slowDown: '#65b3ff', ghost: '#b886ff', magnet: '#7ef5a8', shrink: '#ffe285' }
  }
};

const itemTypes = ['speedUp', 'slowDown', 'ghost', 'magnet', 'shrink'];

export class SnakeGame {
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.seed = Math.floor(Math.random() * 9999999);
    this.state = 'menu';
    this.mode = 'classic';
    this.skin = 'neon';
    this.baseStep = 130;
    this.stepMs = this.baseStep;
    this.last = 0;
    this.acc = 0;
    this.fps = 0;
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.onStats = null;
    this.onDebug = null;
    this.restart();
  }

  restart() {
    this.snake = [{ x: 12, y: 12 }, { x: 11, y: 12 }, { x: 10, y: 12 }];
    this.dir = { x: 1, y: 0 };
    this.nextDir = { x: 1, y: 0 };
    this.food = this.randomFreeCell();
    this.item = null;
    this.itemTimer = 0;
    this.score = 0;
    this.level = 1;
    this.eaten = 0;
    this.effects = {};
    this.effectEnds = {};
    this.obstacles = [];
    this.particles = [];
    this.generateLevelObstacles();
    this.updateSpeed();
  }

  setMode(mode) { this.mode = mode; }
  setSkin(skin) { this.skin = skin; }

  start() {
    this.restart();
    this.state = 'playing';
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  gameOver(reason = '撞到了！') {
    this.state = 'over';
    this.audio.play('crash');
    this.onStats?.({ gameOver: true, reason, score: this.score, level: this.level });
  }

  setDirection(x, y) {
    if (x === -this.dir.x && y === -this.dir.y) return;
    this.nextDir = { x, y };
  }

  applyEffect(name, duration) {
    this.effects[name] = true;
    this.effectEnds[name] = performance.now() + duration;
    this.audio.play(name === 'shrink' ? 'item' : 'buff');
    if (name === 'shrink') {
      this.snake = this.snake.slice(0, Math.max(3, this.snake.length - 3));
    }
    this.updateSpeed();
  }

  updateSpeed() {
    let mult = 1;
    if (this.effects.speedUp) mult = 1.7;
    if (this.effects.slowDown) mult = 0.6;
    if (this.mode === 'level') mult += (this.level - 1) * 0.08;
    this.stepMs = this.baseStep / mult;
  }

  tick(now) {
    Object.entries(this.effectEnds).forEach(([k, end]) => {
      if (now > end) {
        delete this.effectEnds[k];
        delete this.effects[k];
        this.updateSpeed();
      }
    });

    this.dir = this.nextDir;
    const head = { x: this.snake[0].x + this.dir.x, y: this.snake[0].y + this.dir.y };

    if (this.effects.ghost) {
      head.x = (head.x + GRID) % GRID;
      head.y = (head.y + GRID) % GRID;
    }

    if (!this.effects.ghost && (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID)) {
      return this.gameOver('撞墙了');
    }

    if (this.hitObstacle(head) && !this.effects.ghost) return this.gameOver('撞到障碍物');
    if (this.hitSelf(head)) return this.gameOver('撞到自己');

    this.snake.unshift(head);
    let grow = false;

    if (head.x === this.food.x && head.y === this.food.y) {
      this.score += 10;
      this.eaten += 1;
      grow = true;
      this.audio.play('food');
      this.spawnParticles(head, skins[this.skin].food);
      this.food = this.randomFreeCell();

      if (this.mode === 'level' && this.eaten % 5 === 0) {
        this.level += 1;
        this.generateLevelObstacles();
        this.updateSpeed();
        this.audio.play('levelup');
      }
    }

    if (!grow) this.snake.pop();

    if (!this.item || now > this.itemTimer) this.maybeSpawnItem(now);
    if (this.item && head.x === this.item.x && head.y === this.item.y) {
      this.applyEffect(this.item.type, 4500);
      this.item = null;
    }

    if (this.effects.magnet) this.pullFood();

    this.particles.forEach((p) => {
      p.x += p.vx; p.y += p.vy; p.life -= 1;
    });
    this.particles = this.particles.filter((p) => p.life > 0);

    this.onStats?.({ score: this.score, level: this.level, speed: (this.baseStep / this.stepMs).toFixed(2), effects: Object.keys(this.effects) });
  }

  pullFood() {
    const head = this.snake[0];
    const dx = this.food.x - head.x;
    const dy = this.food.y - head.y;
    if (Math.abs(dx) + Math.abs(dy) <= 5) {
      if (dx) this.food.x -= Math.sign(dx);
      else if (dy) this.food.y -= Math.sign(dy);
      this.food.x = Math.max(0, Math.min(GRID - 1, this.food.x));
      this.food.y = Math.max(0, Math.min(GRID - 1, this.food.y));
    }
  }

  randomFreeCell() {
    let tries = 0;
    while (tries++ < 1000) {
      const c = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
      if (!this.hitSelf(c) && !this.hitObstacle(c) && !(this.item && this.item.x === c.x && this.item.y === c.y)) return c;
    }
    return { x: 0, y: 0 };
  }

  maybeSpawnItem(now) {
    if (Math.random() < 0.28) {
      this.item = this.randomFreeCell();
      this.item.type = itemTypes[Math.floor(Math.random() * itemTypes.length)];
      this.itemTimer = now + 7000;
    }
  }

  hitSelf(c) { return this.snake.some((s) => s.x === c.x && s.y === c.y); }
  hitObstacle(c) { return this.obstacles.some((o) => o.x === c.x && o.y === c.y); }

  generateLevelObstacles() {
    this.obstacles = [];
    const count = this.mode === 'classic' ? 0 : Math.min(30, this.level * 3);
    for (let i = 0; i < count; i++) {
      const c = this.randomFreeCell();
      this.obstacles.push(c);
    }
    if (this.mode === 'level' && this.level >= 4) {
      // 简易传送门规则：四角穿越效果
      this.effects.ghost = this.effects.ghost || false;
    }
  }

  spawnParticles(cell, color) {
    for (let i = 0; i < 14; i++) {
      this.particles.push({
        x: cell.x * CELL + CELL / 2,
        y: cell.y * CELL + CELL / 2,
        vx: (Math.random() - 0.5) * 2.4,
        vy: (Math.random() - 0.5) * 2.4,
        life: 18 + Math.random() * 10,
        color
      });
    }
  }

  drawCell(c, color, pad = 3) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(c.x * CELL + pad, c.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);
  }

  render() {
    const theme = skins[this.skin];
    this.ctx.fillStyle = theme.bg;
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.ctx.strokeStyle = theme.grid;
    for (let i = 0; i <= GRID; i++) {
      this.ctx.beginPath();
      this.ctx.moveTo(i * CELL, 0); this.ctx.lineTo(i * CELL, GRID * CELL); this.ctx.stroke();
      this.ctx.beginPath();
      this.ctx.moveTo(0, i * CELL); this.ctx.lineTo(GRID * CELL, i * CELL); this.ctx.stroke();
    }

    this.obstacles.forEach((o) => this.drawCell(o, theme.obstacle, 4));
    this.drawCell(this.food, theme.food, 5);
    if (this.item) {
      const col = theme.items[this.item.type];
      this.drawCell(this.item, col, 7);
      this.ctx.strokeStyle = col;
      this.ctx.strokeRect(this.item.x * CELL + 2, this.item.y * CELL + 2, CELL - 4, CELL - 4);
    }

    this.snake.forEach((s, i) => this.drawCell(s, i === 0 ? theme.head : theme.snake, 4));

    this.particles.forEach((p) => {
      this.ctx.globalAlpha = Math.max(0, p.life / 30);
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.globalAlpha = 1;
    });

    if (this.effects.magnet || this.effects.speedUp || this.effects.slowDown || this.effects.ghost) {
      this.ctx.fillStyle = 'rgba(255,255,255,0.14)';
      this.ctx.fillRect(0, 0, this.canvas.width, 30);
      this.ctx.fillStyle = '#fff';
      this.ctx.font = '14px sans-serif';
      this.ctx.fillText(`状态: ${Object.keys(this.effects).join(', ') || '无'}`, 8, 20);
    }

    if (this.mode === 'level' && this.level >= 3) {
      // 迷雾效果
      this.ctx.fillStyle = 'rgba(0,0,0,0.35)';
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      const h = this.snake[0];
      const gx = h.x * CELL + CELL / 2;
      const gy = h.y * CELL + CELL / 2;
      const grad = this.ctx.createRadialGradient(gx, gy, 20, gx, gy, 150);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.95)');
      this.ctx.globalCompositeOperation = 'destination-out';
      this.ctx.fillStyle = grad;
      this.ctx.beginPath();
      this.ctx.arc(gx, gy, 150, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.globalCompositeOperation = 'source-over';
    }
  }

  loop(t) {
    if (this.state !== 'playing') return this.render();
    const dt = t - this.last;
    this.last = t;
    this.acc += dt;

    this.fpsTimer += dt;
    this.fpsFrames += 1;
    if (this.fpsTimer >= 500) {
      this.fps = Math.round((this.fpsFrames * 1000) / this.fpsTimer);
      this.fpsTimer = 0;
      this.fpsFrames = 0;
    }

    while (this.acc >= this.stepMs) {
      this.tick(t);
      this.acc -= this.stepMs;
      if (this.state !== 'playing') break;
    }
    this.render();
    this.onDebug?.({ fps: this.fps, state: this.state, seed: this.seed, effects: Object.keys(this.effects).join(',') || 'none' });
    requestAnimationFrame((n) => this.loop(n));
  }
}
