// Правила контроля SMS. Чистые функции: работают и в браузере, и в node (test.js).
const RULES = {
  dupThreshold: 0.6, // FR-3: доля функций проекта, уже закрытых существующей системой
  overrun: 0.1, // FR-6: перерасход больше 10%
  staleDays: 30, // FR-10 / EC-1: данные не обновлялись дольше отчётного периода
  escalateAfter: 5, // FR-9: рабочих дней без реакции
  effectAfterMonths: 12, // FR-2
};

const day = (s) => new Date(s + 'T00:00:00Z');
const daysBetween = (a, b) => Math.round((day(b) - day(a)) / 864e5);

// shortcut: рабочие дни без учёта праздников РК, нужен производственный календарь перед пилотом
function businessDays(from, to) {
  let n = 0;
  for (let d = day(from); d < day(to); ) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

// FR-3: системы, которые уже закрывают не меньше порога функций нового проекта
function findDuplicates(functions, registry) {
  if (!functions.length) return [];
  return registry
    .map((system) => {
      const common = functions.filter((f) => system.functions.includes(f));
      return { system, common, share: common.length / functions.length };
    })
    .filter((m) => m.share >= RULES.dupThreshold)
    .sort((a, b) => b.share - a.share);
}

const budgetDeviation = (p) => (p.budgetForecast - p.budgetPlan) / p.budgetPlan;

function addMonths(date, months) {
  const d = day(date);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

// FR-2: эффект проверяется через 12 месяцев после запуска
function effectStatus(p, today) {
  if (!p.launchedAt) return null;
  if (today < addMonths(p.launchedAt, RULES.effectAfterMonths)) return 'pending';
  const e = p.effect;
  if (!e || e.fact == null) return 'nodata';
  const reached = e.better === 'min' ? e.fact <= e.target : e.fact >= e.target;
  return reached ? 'confirmed' : 'failed';
}

// Статус проекта на отчётную дату. Запущенный проект оценивается только по эффекту.
function projectStatus(p, today) {
  if (p.launchedAt) return { code: 'launched', flags: [], effect: effectStatus(p, today) };
  if (daysBetween(p.updatedAt, today) > RULES.staleDays) return { code: 'nodata', flags: ['nodata'] };
  const flags = [];
  if (p.forecastEnd > p.plannedEnd || today > p.plannedEnd) flags.push('late');
  if (budgetDeviation(p) > RULES.overrun) flags.push('overrun');
  return { code: flags.length ? 'deviation' : 'ok', flags };
}

// FR-8 / FR-9: сигнал руководителю и эскалация, если реакции нет дольше 5 рабочих дней
function signalState(p, today) {
  if (!p.signal) return null;
  if (p.signal.reactedAt) return 'reacted';
  return businessDays(p.signal.date, today) > RULES.escalateAfter ? 'escalated' : 'waiting';
}

const api = { RULES, daysBetween, businessDays, findDuplicates, budgetDeviation, effectStatus, projectStatus, signalState };
if (typeof module !== 'undefined') module.exports = api;
