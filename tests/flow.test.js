// Игра целиком: выбор уровня и действий, примеры по одному, ответы, итог, история.
const test = require('node:test');
const assert = require('node:assert/strict');
const { open, close, state, stored, items, answer, rev } = require('./helpers');

test.after(close);

test('10 верных ответов — 10 из 10, игра попадает в историю', async () => {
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
    assert.equal(await p.textContent('.fb'), 'Верно!', `${list[i].a} ${list[i].op} ${list[i].b}`);
    if (i < 9) await p.waitForFunction(n => window.__math.state.game.i === n, i + 1); // следующий появляется сам
  }
  await p.waitForSelector('.result');
  assert.match(await p.textContent('.score'), /10\s*из 10/);
  assert.equal(await p.locator('.review li.ok').count(), 10);
  const s = await stored(p);
  assert.equal(s.history.length, 1);
  assert.deepEqual([s.history[0].score, s.history[0].total, s.history[0].level], [10, 10, 'medium']);
  await p.click('#home');
  assert.match(await p.textContent('.hist'), /Средний.*10 из 10/s);
  assert.deepEqual(p.errs, []);
});

test('неверный ответ: показан правильный, дальше — по кнопке; в итоге ошибки видны', async () => {
  const p = await open();
  await p.click('#start');
  const list = await items(p);
  for (let i = 0; i < 10; i++) {
    const wrong = i % 3 === 0;
    await answer(p, wrong ? list[i].answer + 1 : list[i].answer);
    if (wrong) {
      assert.match(await p.textContent('.fb.bad'), new RegExp(`Правильный ответ: ${list[i].answer}`));
      if (i === 0) {
        await p.waitForTimeout(1100);
        assert.equal((await state(p)).game.i, i, 'после ошибки пример не уходит сам');
      }
      assert.ok(await p.locator('.key[data-key="5"]').isDisabled());
      await p.click('#next');
    } else if (i < 9) await p.waitForFunction(n => window.__math.state.game.i === n, i + 1);
  }
  await p.waitForSelector('.result');
  assert.match(await p.textContent('.score'), /6\s*из 10/);
  assert.equal(await p.locator('.review li.bad').count(), 4);
  assert.match(await p.textContent('.review li.bad'), new RegExp(`${list[0].answer + 1}\\s+${list[0].answer}`));
  await p.click('#again');
  assert.equal((await state(p)).game.i, 0);
  assert.equal((await stored(p)).history.length, 1);
  assert.deepEqual(p.errs, []);
});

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
  assert.equal(await p.textContent('.fb'), 'Верно!');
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
