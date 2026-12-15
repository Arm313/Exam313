import { useRef, useState } from 'react';
import { api } from '../api';
import { formatDateTime } from '../utils/date';
import { useFeedback } from './FeedbackProvider';

export default function SharePanel({ subject, questionCount, onChange, onPreview }) {
  const { notify, confirm } = useFeedback();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const linkInputRef = useRef(null);
  const link = `${window.location.origin}/exam/${subject.shareCode}`;
  const open = subject.isActive === 1;
  const ended = subject.endTime && Date.parse(subject.endTime) < Date.now();
  const notStarted = subject.startTime && Date.parse(subject.startTime) > Date.now();
  const statusLabel = !open ? 'Փակ է' : ended ? 'Ժամկետն ավարտվել է' : notStarted ? 'Դեռ չի սկսվել' : 'Բաց է';
  const statusDescription = !open
    ? 'Ուսանողները չեն կարող սկսել այս թեստը։'
    : ended
      ? 'Թեստի վերջնաժամկետն անցել է․ ուսանողները չեն կարող սկսել։'
      : notStarted
        ? `Թեստը կբացվի՝ ${formatDateTime(subject.startTime)}։`
        : 'Ուսանողները կարող են մուտք գործել թեստի հղումով։';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      linkInputRef.current?.focus();
      linkInputRef.current?.select();
      notify('Չհաջողվեց պատճենել հղումը։ Այն նշված է, կարող եք պատճենել ձեռքով։', 'warning');
    }
  };

  const run = async (action) => {
    setBusy(true);
    try { onChange(await action()); }
    catch (e) { notify(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="bg-white dark:bg-dark-card border-2 border-brand-500/40 rounded-2xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold"><i className="fa-solid fa-share-nodes text-brand-500 mr-2"></i>Ուղարկել ուսանողներին</h3>
        <button onClick={onPreview} className="rounded-lg border border-gray-200 dark:border-dark-border px-3 py-2 text-xs font-semibold hover:border-brand-400">
          <i className="fa-regular fa-eye mr-1.5 text-brand-500"></i>Նախադիտել որպես ուսանող
        </button>
      </div>
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-4 ${open && !ended && !notStarted ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${open && !ended && !notStarted ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>
            <i className={`fa-solid ${open && !ended && !notStarted ? 'fa-lock-open' : 'fa-lock'}`}></i>
          </span>
          <div>
            <p className="text-sm font-bold">{statusLabel}</p>
            <p className="mt-0.5 text-xs text-gray-500">{statusDescription}</p>
          </div>
        </div>
        <button disabled={busy} onClick={() => run(() => api.updateSubject(subject.id, { isActive: open ? 0 : 1 }))}
          className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 ${open ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
          {busy ? <i className="fa-solid fa-spinner fa-spin"></i> : open ? 'Փակել թեստը' : 'Բացել թեստը'}
        </button>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input ref={linkInputRef} readOnly value={link} onFocus={(e) => e.target.select()} className="flex-1 min-w-0 bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-4 py-2.5 text-sm" />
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
        <button disabled={busy} onClick={async () => {
          if (await confirm('Ստեղծե՞լ նոր հղում։ Հինը այլևս չի աշխատի։', { title: 'Փոխել թեստի հղումը', confirmLabel: 'Ստեղծել նոր հղում' })) {
            await run(() => api.newSubjectLink(subject.id));
          }
        }}
          className="px-3 py-2 rounded-lg border border-gray-200 dark:border-dark-border disabled:opacity-50">
          Նոր հղում
        </button>
      </div>
    </div>
  );
}
