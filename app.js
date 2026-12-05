// Считалка — примеры по математике для начальной школы
'use strict';
const VERSION = 3;          // номер выпуска приложения
const DATA_VERSION = 1;     // номер версии структуры данных (см. CLAUDE.md)
const LS_KEY = 'math.v1';   // не менять: по другому ключу старые данные не найдутся
const HISTORY_MAX = 50;
const { LEVELS, OPS, COUNT } = window.Problems;

// ---------- Данные ----------
// Шаги миграции: MIGRATIONS[n](d) переводит данные версии n-1 в версию n. Выпущенные шаги не менять.
const MIGRATIONS = {};
let S, readOnly = false;

function load() {
  const raw = localStorage.getItem(LS_KEY);
  if (raw == null) return {};
  try {
    const d = JSON.parse(raw);
    if (d && typeof d === 'object' && !Array.isArray(d)) return d;
  } catch (e) { /* ниже */ }
  try { localStorage.setItem(LS_KEY + '.unreadable', raw); } catch (e) { /* нет места */ }
  return {};
}
function migrate(d) {
  const from = Number(d.dataVersion) || (Object.keys(d).length ? 1 : DATA_VERSION);
  if (from > DATA_VERSION) { readOnly = true; return d; }
  if (from < DATA_VERSION) {
    try { localStorage.setItem(LS_KEY + '.backup.' + from, JSON.stringify(d)); } catch (e) { /* нет места */ }
    for (let v = from + 1; v <= DATA_VERSION; v++) if (MIGRATIONS[v]) d = MIGRATIONS[v](d) || d;
  }
  d.dataVersion = DATA_VERSION;
  return d;
}
function ensureState() {
  if (!LEVELS[S.level]) S.level = 'easy';
  if (!Array.isArray(S.ops)) S.ops = Object.keys(OPS);
  S.ops = S.ops.filter(o => OPS[o]);
  if (!S.ops.length) S.ops = Object.keys(OPS);
  if (!Array.isArray(S.history)) S.history = [];
  S.history = S.history.filter(h => h && typeof h === 'object');
  const g = S.game;
  if (g && !(Array.isArray(g.items) && g.items.length && g.items.every(p => p && OPS[p.op] && Number.isFinite(p.answer)))) S.game = null;
}
function save() {
  if (readOnly) return;
  try { localStorage.setItem(LS_KEY, JSON.stringify(S)); }
  catch (e) { toast('Не удалось сохранить: память телефона заполнена'); }
}

// ---------- Помощники ----------
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let toastTimer;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
const opsLabel = ops => ops.map(o => OPS[o]).join(' ');
const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};
const fmtDate = t => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// ---------- Игра ----------
// Ответ набирается как в столбик: с последнего разряда (единиц) — каждая новая цифра встаёт слева.
let typed = '';          // ответ, который набирается сейчас (в обычном порядке цифр)
let nextTimer = null;    // автопереход после верного ответа
const AUTO_NEXT_MS = 900;
const MAX_LEN = 7;
const RETRIES = 3;       // вторых попыток на всю игру: после неверного ответа можно попробовать ещё раз (одна на пример)

const game = () => S.game;
const current = () => game() && game().items[game().i];
const finished = g => g && g.items.every(p => p.given != null);
const score = g => g.items.filter(p => p.given === p.answer).length;
const second = g => g.items.filter(p => p.first != null && p.given === p.answer).length; // верно со второй попытки
// Сколько вторых попыток осталось. В играх, начатых до появления попыток, поля нет — попытки целы.
const retriesLeft = g => Number.isInteger(g.retries) ? Math.max(0, g.retries) : RETRIES;
const retrying = p => p.first != null && p.given == null; // первая попытка неверна, ждём вторую
const RETRY_WORD = n => plural(n, 'попытка', 'попытки', 'попыток');

function start() {
  clearTimeout(nextTimer);
  S.game = { level: S.level, ops: S.ops.slice(), items: window.Problems.game(S.level, S.ops, COUNT), i: 0, retries: RETRIES, at: Date.now() };
  typed = '';
  save(); render();
}
function quit() {
  clearTimeout(nextTimer);
  S.game = null; typed = '';
  save(); render();
}
function press(k) {
  const g = game(); if (!g || g.showResult) return;
  const p = current();
  if (p.given != null) { if (k === 'ok') next(); return; }
  if (k === 'ok') return check();
  if (k === 'back') typed = typed.slice(1); // стирается последняя набранная (самая левая) цифра
  else if (/^\d$/.test(k) && typed.length < MAX_LEN) typed = k + typed;
  updateAnswer();
}
function check() {
  if (!typed) return;
  const g = game(), p = current(), val = Number(typed);
  typed = '';
  if (val !== p.answer && p.first == null && retriesLeft(g) > 0) {
    p.first = val; // право второй попытки: правильный ответ пока не показываем
    g.retries = retriesLeft(g) - 1;
    save(); return render();
  }
  p.given = val;
  const last = g.i === g.items.length - 1;
  if (last) finish(); else save();
  render();
  if (p.given === p.answer) nextTimer = setTimeout(next, AUTO_NEXT_MS);
}
function next() {
  clearTimeout(nextTimer);
  const g = game(); if (!g) return;
  if (current().given == null) return;
  if (g.i < g.items.length - 1) { g.i++; typed = ''; save(); }
  else g.showResult = true;
  render();
}
function finish() {
  const g = game();
  if (g.saved) return;
  g.saved = true;
  S.history.unshift({ at: Date.now(), level: g.level, ops: g.ops, score: score(g), total: g.items.length, second: second(g) });
  S.history.length = Math.min(S.history.length, HISTORY_MAX);
  save();
}

// ---------- Экраны ----------
function render() {
  const g = game();
  const view = !g ? 'home' : g.showResult ? 'result' : 'game';
  document.body.dataset.view = view;
  $('#quit').hidden = view !== 'game';
  $('#main').innerHTML = (readOnly ? '<div class="card warn">Эти данные сохранены более новой версией. Обновите страницу, чтобы открыть новую версию. Пока ничего не сохраняется.</div>' : '')
    + (view === 'home' ? homeView() : view === 'game' ? gameView() : resultView());
}

function homeView() {
  const lv = Object.entries(LEVELS).map(([k, L]) => `
    <button class="level ${S.level === k ? 'on' : ''}" data-level="${k}" role="radio" aria-checked="${S.level === k}">
      <b>${L.name}</b><span>${L.hint}</span></button>`).join('');
  const NAMES = { add: 'Сложение', sub: 'Вычитание', mul: 'Умножение' };
  const ops = Object.keys(OPS).map(o => `
    <button class="chip op ${S.ops.includes(o) ? 'on' : ''}" data-op="${o}" role="checkbox" aria-checked="${S.ops.includes(o)}">
      <i>${OPS[o]}</i>${NAMES[o]}</button>`).join('');
  const hist = S.history.slice(0, 10).map(h => `
    <li><span class="when">${h.at ? fmtDate(h.at) : ''}</span><span class="what">${esc((LEVELS[h.level] || {}).name || h.level)} · ${esc(opsLabel(h.ops || []))}</span>
      <b class="${h.score === h.total ? 'good' : ''}">${h.score ?? '?'} из ${h.total ?? COUNT}</b></li>`).join('');
  return `
    <section class="card">
      <h2>Уровень</h2>
      <div class="levels" role="radiogroup" aria-label="Уровень">${lv}</div>
    </section>
    <section class="card">
      <h2>Примеры</h2>
      <div class="chips wrap">${ops}</div>
      <p class="meta">Числа и ответы — без отрицательных. Умножение — на однозначное число.
        Если ошибся — можно попробовать ещё раз: ${RETRIES} ${plural(RETRIES, 'вторая попытка', 'вторые попытки', 'вторых попыток')} на всю игру.</p>
    </section>
    <button class="btn primary wide big" id="start">Начать · ${COUNT} примеров</button>
    ${hist ? `<section class="card"><h2>Прошлые игры</h2><ul class="hist">${hist}</ul></section>` : ''}`;
}

function column(p, answerHtml) {
  return `
    <div class="col">
      <span class="sign">${OPS[p.op]}</span>
      <span class="n">${p.a}</span>
      <span class="n">${p.b}</span>
      <span class="bar"></span>
      <span class="n ans">${answerHtml}</span>
    </div>`;
}
function answerHtml(p) {
  if (p.given != null) return `<span class="${p.given === p.answer ? 'ok' : 'bad'}">${p.given}</span>`;
  return `<i class="caret"></i>${typed}`;
}
function dots(g) {
  return `<ol class="dots" aria-label="Пример ${g.i + 1} из ${g.items.length}">${g.items.map((p, i) =>
    `<li class="${p.given == null ? (i === g.i ? 'cur' : '') : p.given !== p.answer ? 'bad' : p.first != null ? 'ok2' : 'ok'}"></li>`).join('')}</ol>`;
}
function triesHtml(g) {
  const n = retriesLeft(g);
  return `<span class="tries" aria-label="Вторых попыток осталось: ${n}">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(Math.max(0, RETRIES - n))}<span>${n}</span></span>`;
}
function gameView() {
  const g = game(), p = current();
  const answered = p.given != null, right = answered && p.given === p.answer;
  const fb = retrying(p) ? `<div class="fb retry">Ответ ${p.first} неверный. Попробуй ещё раз!<small>Осталось вторых попыток: ${retriesLeft(g)}</small></div>`
    : !answered ? `<div class="fb hint">${typed ? '' : 'Пиши ответ с единиц — справа налево'}</div>`
    : right ? `<div class="fb ok">${p.first != null ? 'Верно, со второй попытки!' : 'Верно!'}</div>`
    : `<div class="fb bad">Неверно. Правильный ответ: <b>${p.answer}</b></div>`;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'].map(k => {
    if (k === 'back') return `<button class="key fn" data-key="back" aria-label="Стереть" ${answered ? 'disabled' : ''}>⌫</button>`;
    if (k === 'ok') return answered
      ? `<button class="key primary" data-key="ok" id="next">${g.i === g.items.length - 1 ? 'Итог' : 'Дальше'} →</button>`
      : `<button class="key primary" data-key="ok" id="ok" ${typed ? '' : 'disabled'} aria-label="Проверить">✓</button>`;
    return `<button class="key" data-key="${k}" ${answered ? 'disabled' : ''}>${k}</button>`;
  }).join('');
  return `
    <div class="play">
      <div class="progress"><span>Пример <b>${g.i + 1}</b> из ${g.items.length}</span>${triesHtml(g)}</div>
      ${dots(g)}
      <div class="task" aria-live="polite">
        <div class="line">${p.a} ${OPS[p.op]} ${p.b} = ?</div>
        ${column(p, answerHtml(p))}
        ${fb}
      </div>
      <div class="pad">${keys}</div>
    </div>`;
}
function updateAnswer() {
  const p = current(), el = $('.col .ans');
  if (el) el.innerHTML = answerHtml(p);
  const ok = $('#ok'); if (ok) ok.disabled = !typed;
  const fb = $('.fb.hint'); if (fb) fb.textContent = typed ? '' : 'Пиши ответ с единиц — справа налево';
}

function resultView() {
  const g = game(), n = score(g), total = g.items.length;
  const msg = n === total ? 'Отлично! Все примеры решены верно.'
    : n >= total - 2 ? 'Очень хорошо! Посмотри, где ошибка.'
    : n >= total / 2 ? 'Хорошо, но есть ошибки. Посмотри их ниже.'
    : 'Нужно ещё потренироваться. Попробуй ещё раз!';
  const rows = g.items.map((p, i) => {
    const ok = p.given === p.answer;
    const first = p.first != null ? `<s>${p.first}</s> ` : '';
    return `<li class="${ok ? 'ok' : 'bad'}${p.first != null ? ' two' : ''}"><span class="no">${i + 1}.</span>
      <span class="ex">${p.a} ${OPS[p.op]} ${p.b} = ${first}<b>${p.given}</b>${ok ? '' : ` <em>${p.answer}</em>`}</span>
      <span class="mark">${ok ? '✓' : '✗'}</span></li>`;
  }).join('');
  return `
    <section class="card result">
      <div class="score"><b>${n}</b> из ${total}</div>
      <p>${msg}</p>
      <p class="meta">${esc(LEVELS[g.level].name)} уровень · ${n} ${plural(n, 'верный ответ', 'верных ответа', 'верных ответов')}${second(g) ? `, из них со второй попытки — ${second(g)}` : ''}</p>
    </section>
    <section class="card"><h2>Примеры</h2><ol class="review">${rows}</ol></section>
    <div class="row two">
      <button class="btn" id="home">На главную</button>
      <button class="btn primary" id="again">Ещё раз</button>
    </div>`;
}

// ---------- События ----------
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.key) return press(b.dataset.key);
  if (b.dataset.level) { S.level = b.dataset.level; save(); return render(); }
  if (b.dataset.op) {
    const o = b.dataset.op;
    if (S.ops.includes(o)) {
      if (S.ops.length === 1) return toast('Нужно оставить хотя бы одно действие');
      S.ops = S.ops.filter(x => x !== o);
    } else S.ops = Object.keys(OPS).filter(x => x === o || S.ops.includes(x));
    save(); return render();
  }
  if (b.id === 'start' || b.id === 'again') return start();
  if (b.id === 'home') return quit();
  if (b.id === 'quit') {
    const g = game();
    if (g && !finished(g) && g.items.some(p => p.given != null) && !confirm('Закончить игру? Решённые примеры не сохранятся.')) return;
    return quit();
  }
});
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || document.body.dataset.view !== 'game') return;
  const k = /^\d$/.test(e.key) ? e.key : e.key === 'Backspace' ? 'back' : e.key === 'Enter' ? 'ok' : null;
  if (!k) return;
  e.preventDefault();
  press(k);
});

// ---------- Запуск ----------
S = migrate(load());
ensureState();
if (S.game && finished(S.game)) S.game.showResult = true;
render();
window.__math = { get state() { return S; }, VERSION, DATA_VERSION, render, start, quit };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
