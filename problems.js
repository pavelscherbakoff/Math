// Генератор примеров. Логики интерфейса здесь нет: файл подключается и в браузере (window.Problems),
// и в Node для тестов (require('./problems.js')).
(function (root) {
  'use strict';

  // Уровни сложности. Числа — количество знаков в слагаемых / уменьшаемом / множимом.
  //   carry: 'none' — без перехода через разряд, 'some' — хотя бы один переход, 'any' — как получится.
  //   maxDigits — сколько знаков может быть в сумме (сумма не выходит за этот предел).
  //   points — очки за верный ответ [с первой попытки, со второй].
  const LEVELS = {
    easy: {
      name: 'Лёгкий', points: [1, 0.5], hint: 'Трёхзначные числа без перехода через разряд, умножение на 2–4',
      add: { a: [3, 3], b: [3, 3], carry: 'none', maxDigits: 3 },
      sub: { a: [3, 3], b: [3, 3], carry: 'none' },
      mul: { a: [3, 3], m: [2, 4] },
    },
    medium: {
      name: 'Средний', points: [2, 1], hint: 'Четырёхзначные числа с переходом через разряд, умножение на 2–9',
      add: { a: [4, 4], b: [3, 4], carry: 'some', maxDigits: 4 },
      sub: { a: [4, 4], b: [3, 4], carry: 'some' },
      mul: { a: [3, 4], m: [2, 9] },
    },
    hard: {
      name: 'Сложный', points: [3, 1], hint: 'Пятизначные числа, несколько переходов через разряд, умножение на 3–9',
      add: { a: [5, 5], b: [4, 5], carry: 'many', maxDigits: 5 },
      sub: { a: [5, 5], b: [4, 5], carry: 'many' },
      mul: { a: [4, 5], m: [3, 9] },
    },
  };
  const OPS = { add: '+', sub: '−', mul: '×' };
  const COUNT = 10;

  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const num = ([lo, hi]) => { const d = rnd(lo, hi); return rnd(10 ** (d - 1), 10 ** d - 1); };
  const digitsOf = n => String(n).length;

  // Сколько раз при сложении «переходит десяток» в следующий разряд
  function carries(a, b) {
    let n = 0, c = 0;
    while (a > 0 || b > 0) {
      const s = (a % 10) + (b % 10) + c;
      c = s >= 10 ? 1 : 0; n += c;
      a = Math.floor(a / 10); b = Math.floor(b / 10);
    }
    return n;
  }
  // Сколько раз при вычитании (a ≥ b) приходится «занимать» из старшего разряда
  function borrows(a, b) {
    let n = 0, c = 0;
    while (a > 0 || b > 0) {
      const d = (a % 10) - (b % 10) - c;
      c = d < 0 ? 1 : 0; n += c;
      a = Math.floor(a / 10); b = Math.floor(b / 10);
    }
    return n;
  }
  const carryOk = (rule, n) => rule === 'none' ? n === 0 : rule === 'some' ? n >= 1 : rule === 'many' ? n >= 2 : true;

  function make(op, level) {
    const L = LEVELS[level] || LEVELS.easy;
    for (let i = 0; i < 10000; i++) {
      if (op === 'add') {
        const c = L.add, a = num(c.a), b = num(c.b);
        if (digitsOf(a + b) > c.maxDigits || !carryOk(c.carry, carries(a, b))) continue;
        return Math.random() < .5 || digitsOf(a) !== digitsOf(b) ? { op, a, b, answer: a + b } : { op, a: b, b: a, answer: a + b };
      }
      if (op === 'sub') {
        const c = L.sub; let a = num(c.a), b = num(c.b);
        if (a < b) [a, b] = [b, a];
        if (a - b < 10 || !carryOk(c.carry, borrows(a, b))) continue;
        return { op, a, b, answer: a - b };
      }
      if (op === 'mul') {
        const c = L.mul, a = num(c.a), b = rnd(c.m[0], c.m[1]);
        if (a % 100 === 0) continue; // 300 × 4 — слишком просто
        return { op, a, b, answer: a * b };
      }
      throw new Error('unknown op ' + op);
    }
    throw new Error('cannot make ' + op + ' ' + level);
  }

  // Игра: COUNT разных примеров, действия поровну и вперемешку
  function game(level, ops, count = COUNT) {
    ops = (ops || []).filter(o => OPS[o]);
    if (!ops.length) ops = Object.keys(OPS);
    const plan = [];
    while (plan.length < count) plan.push(...shuffle(ops.slice()));
    plan.length = count;
    shuffle(plan);
    const seen = new Set(), list = [];
    for (const op of plan) {
      let p;
      do p = make(op, level); while (seen.has(p.op + p.a + ':' + p.b));
      seen.add(p.op + p.a + ':' + p.b);
      list.push(p);
    }
    return list;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  const api = { LEVELS, OPS, COUNT, make, game, carries, borrows };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Problems = api;
})(this);
