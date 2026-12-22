/* todo-core.js — منطق القايمة بدون واجهة، مشترك بين النسخ التلاتة (To-do · to-do-list- · to-do-list-with-simple-chat-bot-). عدّله في التلاتة سوا. */
(function (root) {
'use strict';
const pad2 = (n) => String(n).padStart(2, '0');
const isoDate = (d = new Date()) => { const x = d instanceof Date ? d : new Date(d); return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`; };
const addDays = (d, n) => { const x = new Date(d instanceof Date ? d : d + 'T00:00:00'); x.setDate(x.getDate() + n); return x; };
const validDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.slice(0, 10)) && !isNaN(new Date(v.slice(0, 10) + 'T00:00:00')) ? v.slice(0, 10) : null);
const diffDays = (iso, now = new Date()) => Math.round((new Date(iso + 'T12:00:00') - new Date(isoDate(now) + 'T12:00:00')) / 864e5);
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* المعرّفات بتتحط في data-* وقيم الاختيارات؛ أي معرّف فيه علامات HTML بيترفض */
const okId = (v) => (v != null && /^[^<>"'`&\\\s]{1,200}$/.test(String(v)) ? String(v) : null);
const FREQ = ['daily', 'weekly', 'monthly'];
function cleanGoal(g) { const id = g && okId(g.id); if (!id) return null; return { ...g, id, name: String(g.name || 'هدف'), note: String(g.note || ''), startDate: validDate(g.startDate), endDate: validDate(g.endDate), progress: Math.max(0, Math.min(100, Math.round(Number(g.progress)) || 0)) }; }
function cleanTask(t) {
  const id = t && okId(t.id); if (!id) return null; const r = t.recurrence, o = { ...t, id, name: String(t.name || ''), goalId: okId(t.goalId), dueDate: validDate(t.dueDate), completed: !!t.completed };
  if (r && FREQ.includes(r.freq)) o.recurrence = { ...r, interval: Math.max(1, Number(r.interval) || 1) }; else if (r && r.freq === 'biweekly') o.recurrence = { ...r, freq: 'weekly', interval: 2 }; else delete o.recurrence;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.remindAt || '')) delete o.remindAt; if (t.repeatOf !== undefined) o.repeatOf = okId(t.repeatOf); if (t.assignedToUid !== undefined) o.assignedToUid = okId(t.assignedToUid); return o;
}
const clean = (list, fn) => (Array.isArray(list) ? list : []).map(fn).filter(Boolean);
const bucket = (t, now) => { if (t.completed) return 'done'; if (!t.dueDate) return 'nodate'; const d = diffDays(t.dueDate, now); return d < 0 ? 'overdue' : d === 0 ? 'today' : d <= 7 ? 'week' : 'later'; };
function dueText(iso, now) { const d = diffDays(iso, now); if (d === 0) return 'النهارده'; if (d === 1) return 'بكرة'; if (d === -1) return 'امبارح'; if (d < 0) return `متأخرة ${d === -2 ? 'يومين' : -d <= 10 ? -d + ' أيام' : -d + ' يوم'}`; if (d < 7) return new Date(iso + 'T12:00:00').toLocaleDateString('ar-EG', { weekday: 'long' }); return new Date(iso + 'T12:00:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }); }
const progressOf = (goal, tasks) => { const l = tasks.filter((t) => t.goalId === goal.id); return l.length ? Math.round((l.filter((t) => t.completed).length / l.length) * 100) : goal.progress || 0; };
function csv(tasks, goals, now) { const G = new Map(goals.map((g) => [g.id, g.name])), q = (v) => { v = String(v == null ? '' : v); return `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`; }; const S = { done: 'خلصت', overdue: 'متأخرة' }; return '\ufeff' + [['المهمة', 'الهدف', 'الموعد', 'الحالة'], ...tasks.map((t) => [t.name, G.get(t.goalId) || '', t.dueDate || '', S[bucket(t, now)] || 'لسه'])].map((r) => r.map(q).join(',')).join('\r\n'); }
/** يوم الشهر اللي التكرار ماشي عليه: المحفوظ طول ما الموعد متفق معاه (28 فبراير لتكرار يوم 31)، ولو الموعد اتنقل يبقى اليوم الجديد */
function monthDay(rec, iso) {
  const [y, m, d] = iso.split('-').map(Number), last = new Date(y, m, 0).getDate();
  return rec.day && Math.min(Number(rec.day), last) === d ? Number(rec.day) : d;
}
/** تاريخ التكرار التالي. notBefore (اختياري): يتخطّى المواعيد اللي فاتت لحد أول موعد في اليوم ده أو بعده */
function nextOccurrence(rec, fromIso, notBefore = null) {
  if (rec && rec.freq === 'monthly' && fromIso) rec = { ...rec, day: monthDay(rec, fromIso) }; // قبل أول خطوة، وإلا تخطّي الشهور الفايتة ينزلق من 31 لـ 28
  let iso = stepOccurrence(rec, fromIso);
  for (let i = 0; iso && notBefore && iso < notBefore && i < 2000; i++) iso = stepOccurrence(rec, iso);
  return iso;
}
function stepOccurrence(rec, fromIso) {
  if (!rec || !rec.freq) return null;
  const base = fromIso ? new Date(fromIso + 'T00:00:00') : new Date();
  const d = new Date(base);
  const n = Math.max(1, Number(rec.interval) || 1);
  if (rec.freq === 'daily') d.setDate(d.getDate() + n);
  else if (rec.freq === 'weekly' && rec.days && rec.days.length) { // أيام محددة في الأسبوع (0 = الأحد)، والأسبوع يبدأ السبت
    const off = (x) => (x.getDay() + 1) % 7, start = off(d);
    for (let i = 1; i <= 7 * n + 7; i++) { const x = new Date(d); x.setDate(x.getDate() + i); const wk = Math.floor((start + i) / 7); if (rec.days.includes(x.getDay()) && wk % n === 0) { d.setTime(x.getTime()); break; } }
  } else if (rec.freq === 'weekly') d.setDate(d.getDate() + 7 * n);
  else if (rec.freq === 'biweekly') d.setDate(d.getDate() + 14 * n);
  else if (rec.freq === 'monthly') { const day = Number(rec.day) || d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } // لا يتجاوز نهاية الشهر (31 يناير → 28 فبراير)
  const iso = isoDate(d);
  if (rec.until && iso > rec.until) return null;
  return iso;
}

const DAYS = [['الأحد', 'الاحد', 'أحد', 'احد', 'sunday'], ['الاثنين', 'الإثنين', 'الاتنين', 'الأتنين', 'الإتنين', 'اتنين', 'الأثنين', 'اثنين', 'monday'], ['الثلاثاء', 'التلات', 'التلاتاء', 'التلاتا', 'الثلاث', 'تلات', 'ثلاثاء', 'tuesday'], ['الأربعاء', 'الاربعاء', 'الأربع', 'الاربع', 'الأربعا', 'الاربعا', 'أربع', 'اربع', 'أربعاء', 'wednesday'], ['الخميس', 'خميس', 'thursday'], ['الجمعة', 'الجمعه', 'جمعة', 'friday'], ['السبت', 'سبت', 'saturday']];
const dayOf = (w) => DAYS.findIndex(l => l.includes(w.toLowerCase()));
const latin = (s) => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const DAY_RE = DAYS.flat().sort((a, b) => b.length - a.length).join('|');

/** «سورة الجمعة»، «صلاة الجمعة»، «موعد مع خميس»: اليوم هنا جزء من الاسم */
const inTitle = (m) => /(?:^| )(?:سور[ةه]|صلا[ةه]|خطب[ةه]|غسل|مع|شارع|مدين[ةه]|كتاب|فيلم|قص[ةه])$/.test(m.input.slice(0, m.index));
/** كل قاعدة: تعبير يطابق الكلام نفسه، ودالة ترجع القيم أو null لو مش صالحة */
function rules(now) {
  const plus = (n) => isoDate(addDays(now, n));
  const nextDay = (wd, same = false) => { const d = (wd - now.getDay() + 7) % 7; return plus(d || (same ? 0 : 7)); };
  /* من غير ص/م ومن غير صفر في الأول («الساعة 5») الوقت محتمل صبح أو مسا: amb، ويتحسم في الآخر حسب الموعد */
  const time = (h, m, half = '') => {
    const amb = !half && !/^0/.test(h) && h >= 1 && h <= 12; h = Number(h); m = Number(m || 0); if (h > 23 || m > 59) return null;
    if (/^(?:ص|الصبح|am)/i.test(half)) h %= 12; else if (/بالليل/.test(half)) h = h % 12 + (h % 12 >= 6 ? 12 : 0); else if (half && h < 12) h += 12;
    return { remindAt: `${pad2(h)}:${pad2(m)}`, amb };
  };
  const date = (d, m, y) => { const yr = y ? Number(y) : now.getFullYear(); let x = new Date(yr, m - 1, d); if (x.getMonth() !== m - 1 || x.getDate() !== Number(d)) return null; if (!y && isoDate(x) < isoDate(now)) x = new Date(yr + 1, m - 1, d); return { dueDate: isoDate(x) }; };
  return [
    ['(?:بعد غد|بعد غدًا|بعد بكرة|بعد بكره)', () => ({ dueDate: plus(2) })],
    ['(?:النهارده|النهاردة|today)', () => ({ dueDate: plus(0) })],
    ['اليوم', () => ({ dueDate: plus(0), keep: true })],
    ['(?:غداً|غدًا|غدا|غد|بكرة|بكره|tomorrow)', () => ({ dueDate: plus(1) })],
    ['(?:الأسبوع الجاي|الاسبوع الجاي|الأسبوع القادم|next week)', () => ({ dueDate: plus(7) })],
    ['بعد (\\d{1,3}) (?:يوم|أيام|ايام)', (m) => ({ dueDate: plus(Number(m[1])) })],
    ['بعد أسبوع', () => ({ dueDate: plus(7) })],
    ['(?:كل يوم|يومياً|يوميا|daily)', () => ({ recurrence: { freq: 'daily', interval: 1, until: null }, soft: plus(0) })],
    ['(?:كل أسبوع|كل اسبوع|أسبوعياً|weekly)', () => ({ recurrence: { freq: 'weekly', interval: 1, until: null }, soft: plus(0) })],
    ['(?:كل شهر|شهرياً|شهريا|monthly)', () => ({ recurrence: { freq: 'monthly', interval: 1, until: null }, soft: plus(0) })],
    [`كل (?:يوم )?(${DAY_RE})`, (m) => ({ recurrence: { freq: 'weekly', interval: 1, days: [dayOf(m[1])], until: null }, soft: nextDay(dayOf(m[1]), true) })],
    [`يوم (${DAY_RE})`, (m) => ({ dueDate: nextDay(dayOf(m[1])) })],
    [`(?:يوم )?(${DAY_RE}) (?:الجاي|الجاية|الجايه|القادم|القادمة)`, (m) => ({ dueDate: nextDay(dayOf(m[1])) })],
    // اسم اليوم لوحده ممكن يكون جزء من الاسم: ناخد منه الموعد ونسيبه مكتوب. من غير «ال» (خميس) مايتحسبش موعد
    [`(${DAY_RE})`, (m) => (inTitle(m) || !/^(ال|[a-z])/i.test(m[1]) ? null : { dueDate: nextDay(dayOf(m[1])), keep: true })],
    ['(\\d{4})-(\\d{1,2})-(\\d{1,2})', (m) => date(m[3], m[2], m[1])],
    ['(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?', (m) => date(m[1], m[2], m[3])],
    ['(?:الساعة |الساعه )?(\\d{1,2}):(\\d{2})(?: ?(صباحاً|صباحًا|صباحا|الصبح|ص|مساءً|مساءا|مساء|العصر|المغرب|بالليل|الضهر|الظهر|م|am|pm))?', (m) => time(m[1], m[2], m[3])],
    ['(?:الساعة|الساعه) (\\d{1,2})(?: ?(صباحاً|صباحًا|صباحا|الصبح|ص|مساءً|مساءا|مساء|العصر|المغرب|بالليل|الضهر|الظهر|م|am|pm))?', (m) => time(m[1], 0, m[2])],
  ];
}

/** يرجّع { name, dueDate, priority } + اختيارياً remindAt و recurrence */
function parseQuick(raw, now = new Date()) {
  const out = { name: '', dueDate: null, priority: 'medium' };
  let s = String(raw || '').replace(/\s+/g, ' ').trim(), soft = null, head = '', tail = '';
  s = s.replace(/(^| )!(عالية|عالي|مهم|high|متوسطة|متوسط|medium|منخفضة|منخفض|low)(?= |$)/i, (_, a, v) => { out.priority = /^(عالي|مهم|high)/i.test(v) ? 'high' : /^(منخفض|low)/i.test(v) ? 'low' : 'medium'; return ''; }).trim();
  const list = rules(now);
  for (let again = true; again;) {
    again = false;
    const probe = latin(s);
    for (const [re, fn] of list) {
      const m = probe.match(new RegExp(`(?:^| )${re}$`, 'i')) || probe.match(new RegExp(`^${re} `, 'i'));
      if (!m || m[0].trim() === probe) continue; // لازم يفضل اسم للمهمة
      const v = fn(m); if (!v) continue;
      if ((v.dueDate && out.dueDate) || (v.remindAt && out.remindAt) || (v.recurrence && out.recurrence)) continue;
      if (v.soft) { soft = v.soft; delete v.soft; }
      const keep = v.keep; delete v.keep; Object.assign(out, v); again = true;
      if (keep) { if (m.index) tail = ' ' + m[0].trim(); else head = m[0].trim() + ' '; } // اليوم اللي بيفضل في الاسم يتركن على جنب، عشان «الساعة 5 م» اللي جنبه تتقري
      s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim(); break;
    }
  }
  const today = isoDate(now), hm = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`, given = !!out.dueDate; if (!given && soft) out.dueDate = soft;
  if (out.remindAt) {
    if (out.amb) { const [h, m] = out.remindAt.split(':').map(Number), at = (x) => `${pad2(x)}:${pad2(m)}`, both = [at(h % 12), at(h % 12 + 12)]; out.remindAt = (!out.dueDate || out.dueDate === today) && both.find((x) => x > hm) || (h <= 6 || h === 12 ? both[1] : both[0]); }
    if (!out.dueDate) out.dueDate = today;
    if (!given && out.dueDate === today && out.remindAt <= hm && (!out.recurrence || out.recurrence.freq === 'daily')) out.dueDate = isoDate(addDays(now, 1)); // الوقت عدّى النهارده
  }
  delete out.amb;
  out.name = head + s + tail;
  return out;
}
const api = { isoDate, addDays, validDate, diffDays, esc, okId, cleanGoal, cleanTask, clean, bucket, dueText, progressOf, csv, nextOccurrence, monthDay, parseQuick };
if (typeof module === 'object' && module.exports) module.exports = api; else root.TodoCore = api;
})(typeof self !== 'undefined' ? self : this);
