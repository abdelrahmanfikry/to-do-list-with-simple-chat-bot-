/* تخزين على الجهاز. نفس المفاتيح والشكل القديم: <موقع>:goals و <موقع>:tasks — الحقول الجديدة (recurrence, remindAt, completedAt) اختيارية. */
(function () {
  'use strict';
  const C = window.TodoCore, NS = window.TNS, S = { goals: [], tasks: [], admin: false, remote: false };
  const read = (k, fn) => { let raw = null; try { raw = localStorage.getItem(NS + k); const v = JSON.parse(raw || '[]'); return C.clean(v, fn); } catch { try { localStorage.setItem(NS + k + ':broken', raw); } catch { /* مليان */ } return []; } };
  let changed = () => {};
  const save = () => { try { S.goals.forEach((g) => { g.progress = C.progressOf(g, S.tasks); }); localStorage.setItem(NS + 'goals', JSON.stringify(S.goals)); localStorage.setItem(NS + 'tasks', JSON.stringify(S.tasks)); } catch { window.Kit.toast('مساحة المتصفح مليانة، آخر تغيير ماتحفظش', 'err'); } changed(); };
  let n = 0; const id = () => Date.now().toString() + String(n++ % 1000).padStart(3, '0');
  const pull = () => { S.goals = read('goals', C.cleanGoal); S.tasks = read('tasks', C.cleanTask); };
  Object.assign(S, {
    async init(cb) { changed = cb; pull(); window.addEventListener('storage', (e) => { if (e.key === NS + 'goals' || e.key === NS + 'tasks') { pull(); cb(); } }); cb(); },
    async addGoal(g) { const x = { id: id(), note: '', progress: 0, ...g }; S.goals.push(x); save(); return x.id; },
    async editGoal(gid, p) { Object.assign(S.goals.find((g) => g.id === gid) || {}, p); save(); },
    async removeGoal(gid) { const g = S.goals, t = S.tasks; S.goals = g.filter((x) => x.id !== gid); S.tasks = t.filter((x) => x.goalId !== gid); save(); return async () => { S.goals = g; S.tasks = t; save(); }; },
    async addTask(t) { const x = { id: id(), completed: false, ...t }; S.tasks.push(x); save(); return x.id; },
    async editTask(tid, p) { const t = S.tasks.find((x) => x.id === tid); if (t) { Object.assign(t, p); Object.keys(t).forEach((k) => { if (t[k] === undefined) delete t[k]; }); } save(); },
    async removeTask(tid) { const i = S.tasks.findIndex((x) => x.id === tid), t = S.tasks[i]; if (!t) return async () => {}; S.tasks.splice(i, 1); save(); return async () => { S.tasks.splice(i, 0, t); save(); }; },
    async order(ids) { const at = new Map(ids.map((x, i) => [x, i])), slots = S.tasks.map((t, i) => (at.has(t.id) ? i : -1)).filter((i) => i >= 0), sorted = S.tasks.filter((t) => at.has(t.id)).sort((a, b) => at.get(a.id) - at.get(b.id)); slots.forEach((s, i) => { S.tasks[s] = sorted[i]; }); save(); },
  });
  window.Store = S;
})();
