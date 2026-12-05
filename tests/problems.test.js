// Генератор примеров: правила каждого уровня на большом числе случайных примеров.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../problems.js');

const N = 3000;
const len = n => String(n).length;
const between = (n, [lo, hi]) => len(n) >= lo && len(n) <= hi;

for (const [level, L] of Object.entries(P.LEVELS)) {
  test(`${level}: сложение`, () => {
    for (let i = 0; i < N; i++) {
      const { a, b, answer } = P.make('add', level);
      assert.equal(answer, a + b);
      const [big, small] = len(a) >= len(b) ? [a, b] : [b, a];
      assert.ok(between(big, L.add.a) && between(small, L.add.b), `${a} + ${b}`);
      assert.ok(len(answer) <= L.add.maxDigits, `${a} + ${b} = ${answer}`);
      const c = P.carries(a, b);
      if (L.add.carry === 'none') assert.equal(c, 0, `${a} + ${b}`);
      if (L.add.carry === 'some') assert.ok(c >= 1, `${a} + ${b}`);
      if (L.add.carry === 'many') assert.ok(c >= 2, `${a} + ${b}`);
    }
  });
  test(`${level}: вычитание без отрицательных`, () => {
    for (let i = 0; i < N; i++) {
      const { a, b, answer } = P.make('sub', level);
      assert.equal(answer, a - b);
      assert.ok(a > 0 && b > 0 && answer >= 10, `${a} − ${b}`);
      assert.ok(between(a, L.sub.a) && between(b, L.sub.b), `${a} − ${b}`);
      const c = P.borrows(a, b);
      if (L.sub.carry === 'none') assert.equal(c, 0, `${a} − ${b}`);
      if (L.sub.carry === 'some') assert.ok(c >= 1, `${a} − ${b}`);
      if (L.sub.carry === 'many') assert.ok(c >= 2, `${a} − ${b}`);
    }
  });
  test(`${level}: умножение на однозначное`, () => {
    for (let i = 0; i < N; i++) {
      const { a, b, answer } = P.make('mul', level);
      assert.equal(answer, a * b);
      assert.ok(between(a, L.mul.a), `${a} × ${b}`);
      assert.ok(b >= L.mul.m[0] && b <= L.mul.m[1] && b <= 9 && b >= 2, `${a} × ${b}`);
    }
  });
}

test('все числа во всех уровнях — от 3 до 5 знаков (кроме однозначного множителя)', () => {
  for (const level of Object.keys(P.LEVELS)) for (const op of Object.keys(P.OPS)) for (let i = 0; i < 500; i++) {
    const { a, b } = P.make(op, level);
    assert.ok(len(a) >= 3 && len(a) <= 5);
    if (op !== 'mul') assert.ok(len(b) >= 3 && len(b) <= 5);
  }
});

test('уровни усложняются: лёгкий — 3 знака, средний — 4, сложный — 5', () => {
  assert.deepEqual(['easy', 'medium', 'hard'].map(l => P.LEVELS[l].add.a[1]), [3, 4, 5]);
});

test('игра: 10 разных примеров, выбранные действия поровну', () => {
  for (let i = 0; i < 200; i++) {
    const g = P.game('medium', ['add', 'sub', 'mul']);
    assert.equal(g.length, 10);
    assert.equal(new Set(g.map(p => p.op + p.a + ':' + p.b)).size, 10);
    const n = op => g.filter(p => p.op === op).length;
    for (const op of ['add', 'sub', 'mul']) assert.ok(n(op) >= 3 && n(op) <= 4, JSON.stringify(g.map(p => p.op)));
  }
  const two = P.game('easy', ['add', 'mul']);
  assert.equal(two.filter(p => p.op === 'add').length, 5);
  assert.equal(two.filter(p => p.op === 'mul').length, 5);
  assert.ok(P.game('hard', ['sub']).every(p => p.op === 'sub'));
});

test('игра без выбранных действий берёт все', () => {
  const g = P.game('easy', []);
  assert.equal(g.length, 10);
  assert.ok(new Set(g.map(p => p.op)).size >= 2);
});

test('переходы через разряд считаются правильно', () => {
  assert.equal(P.carries(123, 456), 0);
  assert.equal(P.carries(158, 245), 2);
  assert.equal(P.carries(999, 1), 3);
  assert.equal(P.borrows(987, 123), 0);
  assert.equal(P.borrows(1000, 1), 3);
  assert.equal(P.borrows(5312, 1210), 0);
  assert.equal(P.borrows(5302, 1210), 1);
});
