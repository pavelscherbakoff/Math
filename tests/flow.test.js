// Игра целиком: выбор уровня и действий, примеры по одному, ответы, итог, история.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, close, state, stored, items, answer, rev } = require('./helpers');

test.after(close);

test('10 верных ответов с первой попытки на среднем — 20 из 20 очков, игра в истории', async () => {
  const p = await open();
  await p.click('[data-level=medium]');
  await p.click('#start');
  const list = await items(p);
  assert.equal(list.length, 10);
  for (let i = 0; i < 10; i++) {
    // виден ровно один пример — текущий
    assert.equal(await p.textContent('.progress span'), `Пример ${i + 1} из 10`);
    assert.equal((await p.textContent('.line')).trim(), `${list[i].a} ${{ add: '+', sub: '−', mul: '×' }[list[i].op]} ${list[i].b} = ?`);
    await answer(p, list[i].answer);
    assert.equal(await p.textContent('.fb'), 'Верно! +2', `${list[i].a} ${list[i].op} ${list[i].b}`);
    assert.equal(await p.textContent('.tries b'), String(2 * (i + 1)));
    if (i < 9) await p.waitForFunction(n => window.__math.state.game.i === n, i + 1); // следующий появляется сам
  }
  await p.waitForSelector('.result');
  assert.match(await p.textContent('.score'), /20\s*из 20 очков/);
  assert.match(await p.textContent('.result .meta'), /верно 10 из 10/);
  assert.equal(await p.locator('.review li.ok').count(), 10);
  const s = await stored(p);
  assert.equal(s.history.length, 1);
  const h = s.history[0];
  assert.deepEqual([h.score, h.total, h.level, h.points, h.max], [10, 10, 'medium', 20, 20]);
  await p.click('#home');
  assert.match(await p.textContent('.hist'), /Средний.*20 из 20/s);
  assert.deepEqual(p.errs, []);
});

// Сыграть игру по плану: ok — верно сразу, second — верно со второй попытки, wrong — обе попытки неверны
async function play(p, plan) {
  const list = await items(p);
  for (let i = 0; i < plan.length; i++) {
    const x = list[i];
    if (plan[i] !== 'ok') {
      await answer(p, x.answer + 1);
      const fb = await p.textContent('.fb.retry');
      assert.match(fb, /Попробуй ещё раз/, `пример ${i + 1}: вторая попытка есть у каждого примера`);
      assert.doesNotMatch(fb, /Правильный ответ/, 'правильный ответ не подсказан');
      assert.equal((await p.textContent('.col .ans')).trim(), '', 'поле ответа очищено');
    }
    if (plan[i] === 'wrong') {
      await answer(p, x.answer + 2);
      assert.match(await p.textContent('.fb.bad'), new RegExp(`Правильный ответ: ${x.answer}`));
      assert.ok(await p.locator('.key[data-key="5"]').isDisabled(), 'третьей попытки нет');
      await p.click('#next');
    } else {
      await answer(p, x.answer);
      if (i < plan.length - 1) await p.waitForFunction(n => window.__math.state.game.i === n, i + 1);
    }
  }
  await p.waitForSelector('.result');
  return list;
}
const PLAN = ['ok', 'second', 'wrong', 'ok', 'second', 'second', 'ok', 'ok', 'wrong', 'ok']; // 5 сразу, 3 со второй, 2 нет

for (const [level, first, sec, total, max] of [['easy', 1, 0.5, '6,5', 10], ['medium', 2, 1, '13', 20], ['hard', 3, 1, '18', 30]]) {
  test(`очки на уровне ${level}: ${first} с первой попытки, ${sec} со второй`, async () => {
    const p = await open();
    await p.click(`[data-level=${level}]`);
    assert.match(await p.textContent(`[data-level=${level}] .pts`), new RegExp(`${String(first)} за ответ с первой попытки, ${String(sec).replace('.', ',')} — со второй`));
    await p.click('#start');
    if (level === 'easy') {
      // на экране игры: сообщения с очками и счёт по ходу
      const l = await items(p);
      await answer(p, l[0].answer);
      assert.equal(await p.textContent('.fb'), 'Верно! +1');
      await p.waitForFunction(() => window.__math.state.game.i === 1);
      await answer(p, l[1].answer + 1);
      assert.match(await p.textContent('.fb.retry small'), /0,5 очка/);
      await p.waitForTimeout(500);
      assert.equal((await state(p)).game.i, 1, 'после ошибки пример не уходит сам');
      await answer(p, l[1].answer);
      assert.equal(await p.textContent('.fb'), 'Верно, со второй попытки! +0,5');
      assert.equal(await p.textContent('.tries b'), '1,5');
      p.once('dialog', d => d.accept());
      await p.click('#quit');
      await p.click('#start');
    }
    const list = await play(p, PLAN);
    assert.match(await p.textContent('.score'), new RegExp(`${total}\\s*из ${max} очков`));
    assert.match(await p.textContent('.result .meta'), /верно 8 из 10, из них со второй попытки — 3/);
    assert.equal(await p.locator('.review li.bad').count(), 2);
    assert.equal(await p.locator('.review li.two').count(), 5);
    const marks = await p.locator('.review .mark').allTextContents();
    const f = n => '+' + String(n).replace('.', ',');
    assert.deepEqual(marks, PLAN.map(x => x === 'ok' ? f(first) : x === 'second' ? f(sec) : '0'));
    assert.match(await p.textContent('.review li:nth-child(3)'), new RegExp(`${list[2].answer + 1}\\s+${list[2].answer + 2}\\s+${list[2].answer}`));
    const h = (await stored(p)).history[0];
    assert.deepEqual([h.level, h.score, h.second, h.points, h.max], [level, 8, 3, Number(total.replace(',', '.')), max]);
    await p.click('#home');
    assert.match(await p.textContent('.hist li'), new RegExp(`${total} из ${max}`));
    assert.deepEqual(p.errs, []);
  });
}

test('клавиатура телефона и компьютера: ввод с последнего разряда, стереть, проверить', async () => {
  const p = await open();
  await p.click('#start');
  const ans = () => p.textContent('.col .ans').then(t => t.trim());
  assert.ok(await p.locator('#ok').isDisabled(), 'пустой ответ не проверяется');
  assert.match(await p.textContent('.fb'), /с единиц/);
  // каждая новая цифра встаёт слева: 1, потом 2 → «21»
  await p.click('.key[data-key="1"]'); await p.click('.key[data-key="2"]');
  assert.equal(await ans(), '21');
  assert.equal(await p.textContent('.fb'), '');
  await p.click('.key[data-key="back"]'); // стирается последняя набранная цифра — левая
  assert.equal(await ans(), '1');
  await p.keyboard.type('234');
  assert.equal(await ans(), '4321');
  await p.keyboard.press('Backspace');
  assert.equal(await ans(), '321');
  // ноль в единицах не теряется: 0, потом 5 → «50»
  for (let i = 0; i < 3; i++) await p.click('.key[data-key="back"]');
  await p.keyboard.type('05');
  assert.equal(await ans(), '50');
  await p.click('.key[data-key="back"]'); await p.click('.key[data-key="back"]');
  const { answer: a } = (await items(p))[0];
  await p.keyboard.type(rev(a)); await p.keyboard.press('Enter');
  assert.equal(await p.textContent('.fb'), 'Верно! +1');
  assert.deepEqual(p.errs, []);
});

test('уровень и действия запоминаются, хотя бы одно действие остаётся', async () => {
  const p = await open();
  await p.click('[data-level=hard]');
  await p.click('[data-op=add]'); await p.click('[data-op=mul]');
  await p.click('[data-op=sub]'); // последнее — не снимается
  await p.waitForSelector('#toast.show');
  let s = await stored(p);
  assert.equal(s.level, 'hard');
  assert.deepEqual(s.ops, ['sub']);
  await p.reload(); await p.waitForFunction(() => window.__math);
  assert.equal(await p.getAttribute('[data-level=hard]', 'aria-checked'), 'true');
  await p.click('#start');
  assert.ok((await items(p)).every(x => x.op === 'sub' && String(x.a).length === 5));
  assert.deepEqual(p.errs, []);
});

test('игра продолжается после перезагрузки, ✕ заканчивает её', async () => {
  const p = await open();
  await p.click('#start');
  const list = await items(p);
  await answer(p, list[0].answer);
  await p.waitForFunction(() => window.__math.state.game.i === 1);
  await answer(p, list[1].answer + 1);
  await p.reload(); await p.waitForFunction(() => window.__math);
  assert.equal(await p.textContent('.progress span'), 'Пример 2 из 10');
  assert.ok(await p.isVisible('.fb.retry'), 'вторая попытка не пропала');
  await answer(p, list[1].answer + 2);
  assert.ok(await p.isVisible('.fb.bad'));
  await p.reload(); await p.waitForFunction(() => window.__math);
  assert.ok(await p.isVisible('.fb.bad'));
  await p.click('#next');
  assert.equal(await p.textContent('.progress span'), 'Пример 3 из 10');
  p.once('dialog', d => d.accept());
  await p.click('#quit');
  await p.waitForSelector('#start');
  const s = await stored(p);
  assert.equal(s.game, null);
  assert.equal(s.history.length, 0, 'незаконченная игра не попадает в историю');
  assert.deepEqual(p.errs, []);
});
