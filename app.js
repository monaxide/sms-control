// Интерфейс прототипа. Правила — в logic.js, демо-данные — в data.js.
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtDate = (s) => (s ? s.split('-').reverse().join('.') : '—');
const pct = (x) => `${x > 0 ? '+' : ''}${(x * 100).toFixed(1).replace('.', ',')}%`;

// shortcut: добавленные проекты живут в localStorage браузера, сервер и общая база — следующий этап
const STORE = 'sms.projects';
function loadAdded() {
  try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch { return []; }
}
function saveAdded(list) {
  try { localStorage.setItem(STORE, JSON.stringify(list)); } catch { /* приватный режим: работаем в памяти */ }
}
let added = loadAdded();
const all = () => [...PROJECTS, ...added];

const status = (p) => (p.decision?.type === 'reuse' ? { code: 'rejected', flags: [] } : projectStatus(p, REPORT_DATE));

const EFFECT = {
  confirmed: ['b-ok', 'Эффект подтверждён'], failed: ['b-bad', 'Эффект не подтверждён'],
  nodata: ['b-none', 'Нет данных об эффекте'], pending: ['b-info', 'Запущен, эффект проверяется'],
};
function badges(p) {
  const s = status(p);
  const b = (cls, text) => `<span class="badge ${cls}">${text}</span>`;
  if (s.code === 'rejected') return b('b-none', 'Не финансируется: дубль');
  if (s.code === 'launched') return b(...EFFECT[s.effect]);
  if (s.code === 'nodata') return b('b-none', 'Нет данных');
  if (s.code === 'ok') return b('b-ok', p.added ? 'Готов к финансированию' : 'В срок и в бюджете');
  return s.flags.map((f) => b('b-bad', f === 'late' ? 'Просрочка' : 'Перерасход')).join('');
}

function renderPortfolio() {
  const org = $('#f-org').value, st = $('#f-status').value;
  const rows = all().filter((p) => (!org || p.org === org) && (!st || status(p).code === st));

  const active = all().filter((p) => !['launched', 'rejected'].includes(status(p).code));
  const count = (code) => active.filter((p) => status(p).code === code).length;
  const sum = (k) => active.reduce((a, p) => a + p[k], 0);
  $('#kpi').innerHTML = `
    <div><b>${active.length}</b><span>проектов в работе</span></div>
    <div><b>${sum('budgetPlan')} → ${sum('budgetForecast')}</b><span>бюджет: план → прогноз, млн тг</span></div>
    <div class="bad"><b>${count('deviation')}</b><span>с просрочкой или перерасходом</span></div>
    <div><b>${count('nodata')}</b><span>без свежих данных</span></div>`;

  $('#projects tbody').innerHTML = rows.map((p) => {
    const dev = budgetDeviation(p);
    return `<tr data-id="${esc(p.id)}" tabindex="0">
      <td>${esc(p.id)}</td><td><b>${esc(p.name)}</b></td><td>${esc(p.org)}</td>
      <td class="num">${p.budgetPlan}</td><td class="num">${p.budgetForecast}</td>
      <td class="num ${dev > RULES.overrun ? 'over' : ''}">${pct(dev)}</td>
      <td>${fmtDate(p.plannedEnd)}</td><td>${fmtDate(p.forecastEnd)}</td>
      <td>${badges(p)}</td><td>${fmtDate(p.updatedAt)}</td></tr>`;
  }).join('') || '<tr><td colspan="10">Нет проектов с такими условиями.</td></tr>';
}

function reason(p) {
  const s = status(p);
  if (s.code === 'nodata') return `Данные не обновлялись с ${fmtDate(p.updatedAt)}`;
  const parts = [];
  if (s.flags.includes('late')) parts.push(`срок сдвинут с ${fmtDate(p.plannedEnd)} на ${fmtDate(p.forecastEnd)}`);
  if (s.flags.includes('overrun')) parts.push(`перерасход ${pct(budgetDeviation(p))}`);
  return parts.join('; ') || 'Отклонение устранено';
}

function renderSignals() {
  const list = all().filter((p) => p.signal);
  const open = list.filter((p) => signalState(p, REPORT_DATE) !== 'reacted');
  $('#signals-count').textContent = open.length || '';
  $('#signals-table tbody').innerHTML = list.map((p) => {
    const st = signalState(p, REPORT_DATE);
    const days = businessDays(p.signal.date, REPORT_DATE);
    const badge = {
      reacted: `<span class="badge b-ok">Реакция получена ${fmtDate(p.signal.reactedAt)}</span>`,
      waiting: `<span class="badge b-warn">Ждёт реакции, ${days} раб. дн.</span>`,
      escalated: `<span class="badge b-bad">Эскалация: нет реакции ${days} раб. дн.</span>`,
    }[st];
    const btn = st === 'reacted' ? '' : `<button type="button" data-react="${esc(p.id)}">Отметить реакцию</button>`;
    return `<tr><td><b>${esc(p.name)}</b></td><td>${esc(p.org)}</td><td>${esc(reason(p))}</td>
      <td>${fmtDate(p.signal.date)}</td><td>${badge}</td><td>${btn}</td></tr>`;
  }).join('');
}

function renderQuality() {
  $('#quality-table tbody').innerHTML = ORGS.map((org) => {
    const ps = all().filter((p) => p.org === org && !['launched', 'rejected'].includes(status(p).code));
    if (!ps.length) return `<tr><td>${esc(org)}</td><td class="num">0</td><td class="num">—</td><td>—</td></tr>`;
    const fresh = ps.filter((p) => status(p).code !== 'nodata').length;
    const oldest = ps.map((p) => p.updatedAt).sort()[0];
    return `<tr><td>${esc(org)}</td><td class="num">${ps.length}</td>
      <td class="num ${fresh < ps.length ? 'over' : ''}">${fresh} из ${ps.length}</td><td>${fmtDate(oldest)}</td></tr>`;
  }).join('');
}

function openCard(id) {
  const p = all().find((x) => x.id === id);
  if (!p) return;
  const e = p.effect;
  const effect = e ? `${esc(e.metric)}: цель ${esc(e.target)}, факт ${e.fact == null ? 'не внесён' : esc(e.fact)}` : '—';
  const decision = p.decision
    ? `<dt>Решение по дублям</dt><dd>${p.decision.type === 'reuse' ? 'Использовать существующую систему или объединить' : 'Обоснованное исключение'}${p.decision.note ? ': ' + esc(p.decision.note) : ''}</dd>`
    : '';
  $('#card').innerHTML = `
    <h2>${esc(p.name)}</h2>
    <div>${badges(p)}</div>
    <dl>
      <dt>Номер</dt><dd>${esc(p.id)}</dd>
      <dt>Ведомство</dt><dd>${esc(p.org)}</dd>
      <dt>Руководитель проекта</dt><dd>${esc(p.owner)}</dd>
      <dt>Цель</dt><dd>${esc(p.goal)}</dd>
      <dt>Функции</dt><dd>${p.functions.map(esc).join(', ')}</dd>
      <dt>Бюджет</dt><dd>план ${p.budgetPlan} млн тг, прогноз ${p.budgetForecast} млн тг (${pct(budgetDeviation(p))})</dd>
      <dt>Сроки</dt><dd>${fmtDate(p.start)} — ${fmtDate(p.plannedEnd)} по плану, прогноз ${fmtDate(p.forecastEnd)}</dd>
      ${p.launchedAt ? `<dt>Запущен</dt><dd>${fmtDate(p.launchedAt)}</dd>` : ''}
      <dt>Эффект</dt><dd>${effect}</dd>
      ${decision}
    </dl>
    <p class="src">Источник цифр: ${esc(p.source)} · внесено ${fmtDate(p.updatedAt)} · автор: ${esc(p.owner)}</p>
    <form method="dialog" style="border:0;padding:0"><button class="primary">Закрыть</button></form>`;
  $('#card').showModal();
}

function exportCsv() {
  const head = ['Номер', 'Проект', 'Ведомство', 'Бюджет план, млн тг', 'Бюджет прогноз, млн тг', 'Отклонение бюджета', 'Срок по плану', 'Прогноз срока', 'Статус', 'Обновлено', 'Источник'];
  const text = (html) => html.replace(/<\/span>/g, '; ').replace(/<[^>]+>/g, '').replace(/; $/, '');
  const rows = all().map((p) => [p.id, p.name, p.org, p.budgetPlan, p.budgetForecast, pct(budgetDeviation(p)), p.plannedEnd, p.forecastEnd, text(badges(p)), p.updatedAt, p.source]);
  // Excel открывает CSV с кириллицей только с BOM и разделителем «;»
  const csv = '﻿' + [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `sms-portfolio-${REPORT_DATE}.csv` });
  a.click();
  URL.revokeObjectURL(a.href);
}

// --- Регистрация проекта: обязательные поля (FR-11) и проверка на дубли (FR-3, FR-4)
const form = $('#reg-form');
const selectedFns = () => [...form.querySelectorAll('input[name=fn]:checked')].map((i) => i.value);
const registry = () => [...SYSTEMS, ...all().filter((p) => status(p).code !== 'rejected')];

function renderDups() {
  const fns = selectedFns();
  const dups = findDuplicates(fns, registry());
  if (!fns.length) return ($('#dups').innerHTML = '');
  if (!dups.length) return ($('#dups').innerHTML = '<p class="nodup">Совпадений выше 60% не найдено. После сохранения проект получит статус «Готов к финансированию».</p>');
  $('#dups').innerHTML = `<div class="dup">
    <h3>Найдены совпадения функций: нужно решение ИТ-блока</h3>
    <ul>${dups.map((d) => `<li><b>${esc(d.system.id)} ${esc(d.system.name)}</b> (${esc(d.system.org)}): совпадение ${Math.round(d.share * 100)}% — ${d.common.map(esc).join(', ')}</li>`).join('')}</ul>
    <label><input type="radio" name="decision" value="reuse" required> Использовать существующую систему или объединить — отдельный проект не финансируется</label>
    <label><input type="radio" name="decision" value="exception" required> Обоснованное исключение — проект нужен отдельно</label>
    <label style="display:grid">Обоснование решения <textarea name="note" required></textarea></label>
  </div>`;
}

form.addEventListener('change', (e) => e.target.name === 'fn' && renderDups());
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(form));
  const fns = selectedFns();
  const err = !fns.length ? 'Выберите хотя бы одну функцию проекта.' : f.plannedEnd <= f.start ? 'Срок по плану должен быть позже начала.' : '';
  $('#reg-error').textContent = err;
  if (err) return;
  const p = {
    id: `П-${201 + added.length}`, added: true, name: f.name.trim(), org: f.org, owner: f.owner.trim(), goal: f.goal.trim(), functions: fns,
    budgetPlan: +f.budgetPlan, budgetForecast: +f.budgetPlan, start: f.start, plannedEnd: f.plannedEnd, forecastEnd: f.plannedEnd,
    updatedAt: REPORT_DATE, source: 'Карточка регистрации', effect: { metric: f.metric.trim(), target: +f.target, fact: null, better: 'max' },
    decision: f.decision ? { type: f.decision, note: f.note.trim() } : undefined,
  };
  added.push(p);
  saveAdded(added);
  form.reset();
  renderDups();
  renderAll();
  showTab('portfolio');
  openCard(p.id);
});

$('#reset-added').addEventListener('click', () => { added = []; saveAdded(added); renderAll(); });

// --- Навигация и события
function showTab(name) {
  document.querySelectorAll('[role=tab]').forEach((t) => t.setAttribute('aria-selected', t.dataset.tab === name));
  document.querySelectorAll('[role=tabpanel]').forEach((s) => (s.hidden = s.id !== name));
}
function renderAll() { renderPortfolio(); renderSignals(); renderQuality(); }

document.querySelector('.tabs').addEventListener('click', (e) => e.target.closest('[role=tab]') && showTab(e.target.closest('[role=tab]').dataset.tab));
$('#f-org').addEventListener('change', renderPortfolio);
$('#f-status').addEventListener('change', renderPortfolio);
$('#export').addEventListener('click', exportCsv);
$('#projects tbody').addEventListener('click', (e) => openCard(e.target.closest('tr')?.dataset.id));
$('#projects tbody').addEventListener('keydown', (e) => e.key === 'Enter' && openCard(e.target.closest('tr')?.dataset.id));
$('#signals-table').addEventListener('click', (e) => {
  const p = all().find((x) => x.id === e.target.dataset.react);
  if (!p) return;
  p.signal.reactedAt = REPORT_DATE; // в демо отметка живёт до перезагрузки страницы
  renderSignals();
});

$('#report-date').textContent = fmtDate(REPORT_DATE);
const orgOptions = ORGS.map((o) => `<option>${esc(o)}</option>`).join('');
$('#f-org').innerHTML = '<option value="">Все</option>' + orgOptions;
form.org.innerHTML = '<option value="" disabled selected>Выберите</option>' + orgOptions;
$('#fn-list').innerHTML = FUNCTIONS.map((f) => `<label><input type="checkbox" name="fn" value="${esc(f)}"> ${esc(f)}</label>`).join('');
renderAll();
