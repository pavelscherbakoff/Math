// Обратная совместимость данных: каждая версия открывает данные всех прежних (см. CLAUDE.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { open, close, state, stored, LS_KEY } = require('./helpers');

test.after(close);
const FIX = path.join(__dirname, 'fixtures');
const fixtures = fs.readdirSync(FIX).filter(f => f.endsWith('.json'));

for (const f of fixtures) {
  test(`данные ${f} открываются без потерь`, async () => {
    const data = JSON.parse(fs.readFileSync(path.join(FIX, f), 'utf8'));
    const p = await open({ data });
    const s = await state(p);
    assert.equal(s.dataVersion, (await p.evaluate(() => window.__math.DATA_VERSION)));
    assert.equal(s.history.length, data.history.length, 'история на месте');
    assert.equal(s.level, data.level);
    // начатая игра продолжается или показан её итог
    if (data.game) assert.ok(await p.isVisible('.play, .result'));
    else assert.ok(await p.isVisible('#start'));
    if (await p.isVisible('#quit')) { p.once('dialog', d => d.accept()); await p.click('#quit'); }
    else if (await p.isVisible('#home')) await p.click('#home');
    await p.waitForSelector('#start');
    if (data.history.length) assert.ok(await p.isVisible('.hist'));
    const from = Number(data.dataVersion) || 1, now = s.dataVersion;
    if (from < now) assert.ok(await p.evaluate(k => localStorage.getItem(k), `${LS_KEY}.backup.${from}`), 'копия сохранена');
    assert.deepEqual(p.errs, []);
  });
}

test('игра, начатая до появления вторых попыток, получает все 3', async () => {
  const data = JSON.parse(fs.readFileSync(path.join(FIX, 'data-1.json'), 'utf8'));
  assert.equal(data.game.retries, undefined);
  const p = await open({ data });
  assert.match(await p.getAttribute('.tries', 'aria-label'), /: 3$/);
  if (await p.isVisible('#next')) await p.click('#next');
  const g = (await state(p)).game, cur = g.items[g.i];
  for (const d of [...String(cur.answer + 1)].reverse()) await p.click(`.key[data-key="${d}"]`);
  await p.click('#ok');
  assert.ok(await p.isVisible('.fb.retry'));
  assert.equal((await state(p)).game.retries, 2);
  assert.deepEqual(p.errs, []);
});

test('неизвестные поля не теряются', async () => {
  const p = await open({ data: { dataVersion: 1, level: 'easy', ops: ['add'], history: [], futureField: { x: 1 } } });
  await p.click('[data-level=medium]');
  assert.deepEqual((await stored(p)).futureField, { x: 1 });
});

test('испорченные данные: приложение открывается, сырой текст сохранён', async () => {
  const p = await open({ data: '{не json' });
  assert.ok(await p.isVisible('#start'));
  assert.equal(await p.evaluate(k => localStorage.getItem(k + '.unreadable'), LS_KEY), '{не json');
  assert.deepEqual(p.errs, []);
});

test('странные значения не ломают экран', async () => {
  const p = await open({ data: { level: 'nope', ops: ['div', 7], history: [null, { at: 1 }], game: { items: [{ op: 'pow' }] } } });
  assert.ok(await p.isVisible('#start'));
  const s = await state(p);
  assert.equal(s.level, 'easy');
  assert.deepEqual(s.ops, ['add', 'sub', 'mul']);
  assert.equal(s.game, null);
  assert.deepEqual(p.errs, []);
});

test('данные более новой версии: работает, но ничего не записывает', async () => {
  const data = { dataVersion: 99, level: 'hard', ops: ['mul'], history: [] };
  const p = await open({ data });
  assert.ok(await p.isVisible('.card.warn'));
  await p.click('[data-level=easy]');
  assert.deepEqual(await stored(p), data);
  assert.deepEqual(p.errs, []);
});
