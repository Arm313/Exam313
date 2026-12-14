import { useState } from 'react';
import { api } from '../api';

export default function SharePanel({ subject, questionCount, onChange }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = `${window.location.origin}/exam/${subject.shareCode}`;
  const open = subject.isActive === 1;
  const ended = subject.endTime && Date.parse(subject.endTime) < Date.now();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Պատճենեք հղումը', link);
    }
  };

  const run = async (action) => {
    setBusy(true);
    try { onChange(await action()); }
    catch (e) { alert(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="bg-white dark:bg-dark-card border-2 border-brand-500/40 rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold"><i className="fa-solid fa-share-nodes text-brand-500 mr-2"></i>Ուղարկել ուսանողներին</h3>
        <span className={`text-xs font-bold px-2 py-1 rounded-full ${open && !ended ? 'bg-emerald-500/15 text-emerald-500' : 'bg-red-500/15 text-red-500'}`}>
          {!open ? 'Փակ է' : ended ? 'Ժամկետն անցել է' : 'Բաց է'}
        </span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input readOnly value={link} onFocus={(e) => e.target.select()} className="flex-1 min-w-0 bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-4 py-2.5 text-sm" />
        <button onClick={copy} className="bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl">
          <i className={`fa-solid ${copied ? 'fa-check' : 'fa-copy'} mr-1.5`}></i>{copied ? 'Պատճենվեց' : 'Պատճենել'}
        </button>
      </div>
      {questionCount === 0 && <p className="text-xs text-amber-500">Թեստում դեռ հարցեր չկան։</p>}
      <p className="text-xs text-gray-500">
        {subject.allowedGroups?.length
          ? `Կարող են հանձնել միայն այս խմբերը՝ ${subject.allowedGroups.join(', ')}`
          : 'Խումբ ընտրված չէ, ուստի հղումն ունեցող ցանկացած ուսանող կարող է հանձնել։'}
      </p>
      <div className="flex flex-wrap gap-2 text-xs font-semibold">
        <button disabled={busy} onClick={() => run(() => api.updateSubject(subject.id, { isActive: open ? 0 : 1 }))}
          className="px-3 py-2 rounded-lg border border-gray-200 dark:border-dark-border disabled:opacity-50">
          {open ? 'Փակել թեստը' : 'Բացել թեստը'}
        </button>
        <button disabled={busy} onClick={() => confirm('Ստեղծե՞լ նոր հղում։ Հինը այլևս չի աշխատի։') && run(() => api.newSubjectLink(subject.id))}
          className="px-3 py-2 rounded-lg border border-gray-200 dark:border-dark-border disabled:opacity-50">
          Նոր հղում
        </button>
      </div>
    </div>
  );
}
