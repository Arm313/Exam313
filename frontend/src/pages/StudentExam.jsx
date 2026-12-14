import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';

const box = 'bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-3xl';
const input = 'w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl p-3.5 text-sm focus:outline-none focus:border-brand-500';
const primary = 'w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl text-sm';

// Բրաուզերի պահեստը կարող է անհասանելի լինել
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* առանց պահպանման */ } },
  remove: (k) => { try { localStorage.removeItem(k); } catch { /* առանց պահպանման */ } },
};

const enterFullscreen = () => {
  document.documentElement.requestFullscreen?.()?.then(() => navigator.keyboard?.lock?.()).catch(() => {});
};
const leaveFullscreen = () => {
  navigator.keyboard?.unlock?.();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
};

const formatDate = (iso) => new Date(iso).toLocaleString('hy-AM', { dateStyle: 'medium', timeStyle: 'short' });

function Modal({ children }) {
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4" style={{ zIndex: 9999 }}>
      <div className={`${box} p-7 max-w-md w-full text-center space-y-5`}>{children}</div>
    </div>
  );
}

export default function StudentExam() {
  const { code } = useParams();
  const storageKey = `exam_attempt_${code}`;

  const [step, setStep] = useState('loading');
  const [error, setError] = useState('');
  const [info, setInfo] = useState(null);
  const [settings, setSettings] = useState({});
  const [form, setForm] = useState({ name: '', group: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null); // ընդհատված փորձ

  const [attempt, setAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(0);
  const [violations, setViolations] = useState(0);
  const [warning, setWarning] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const [result, setResult] = useState(null);

  const answersRef = useRef({});
  const violationsRef = useRef(0);
  const submittingRef = useRef(false);
  const reasonRef = useRef('Ուղարկված է');
  const deadlineRef = useRef(0);

  const limit = parseInt(settings.violationLimit || '3', 10);
  const fullscreen = settings.fullscreenRequired !== '0';
  const blockSwitch = settings.blockTabSwitch !== '0';
  const allowCopy = settings.allowCopy === '1';
  const warnSeconds = (parseInt(settings.warningMinutes || '5', 10) || 5) * 60;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [data, st] = await Promise.all([api.getExam(code), api.getSettings().catch(() => ({}))]);
        const id = store.get(storageKey);
        let open = null;
        if (id) {
          open = await api.getAttempt(id).catch(() => null);
          if (!open || open.finished) { store.remove(storageKey); open = null; }
        }
        if (cancelled) return;
        setInfo(data); setSettings(st); setSaved(open); setStep('intro');
      } catch (e) {
        if (!cancelled) { setError(e.message); setStep('error'); }
      }
    })();
    return () => { cancelled = true; };
  }, [code, storageKey]);

  const begin = (data) => {
    store.set(storageKey, data.attemptId);
    answersRef.current = data.answers || {};
    violationsRef.current = data.violations || 0;
    submittingRef.current = false;
    deadlineRef.current = Date.now() + data.remainingSeconds * 1000;
    setAttempt(data); setAnswers(answersRef.current); setViolations(violationsRef.current);
    setLeft(data.remainingSeconds); setIndex(0); setStep('exam');
  };

  const start = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    if (fullscreen) enterFullscreen(); // պետք է կանչվի սեղմման պահին
    try { begin(await api.startExam(code, form)); }
    catch (err) { leaveFullscreen(); setError(err.message); }
    finally { setBusy(false); }
  };

  const submit = useCallback(async (reason) => {
    if (submittingRef.current || !attempt) return;
    submittingRef.current = true;
    reasonRef.current = reason;
    setBusy(true); setSubmitError(''); setConfirming(false); setWarning('');
    try {
      const res = await api.submitAttempt(attempt.attemptId, { answers: answersRef.current, violations: violationsRef.current, reason });
      store.remove(storageKey);
      leaveFullscreen();
      setResult(res); setStep('done');
    } catch (e) {
      // Պատասխանները մնում են էջում, կարելի է նորից ուղարկել
      setSubmitError(e.message);
      submittingRef.current = false;
    } finally {
      setBusy(false);
    }
  }, [attempt, storageKey]);

  // Ժամաչափը հաշվում է վերջնաժամկետից, որ ֆոնային ռեժիմում չհետաձգվի
  useEffect(() => {
    if (step !== 'exam') return undefined;
    let expired = false;
    const tick = () => {
      const seconds = Math.max(0, Math.round((deadlineRef.current - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0 && !expired) { expired = true; submit('Ժամանակն ավարտվեց'); }
    };
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [step, submit]);

  // Պատասխանները պարբերաբար պահվում են սերվերում
  useEffect(() => {
    if (step !== 'exam' || !attempt) return undefined;
    const timer = setTimeout(() => {
      api.saveAttempt(attempt.attemptId, { answers, violations })
        .then(() => setSaveFailed(false))
        .catch(() => setSaveFailed(true));
    }, 800);
    return () => clearTimeout(timer);
  }, [step, attempt, answers, violations]);

  useEffect(() => {
    if (step !== 'exam') return undefined;
    let awaySince = null;
    let lastViolation = 0;

    const violate = (message) => {
      // Մեկ գործողությունը կարող է մի քանի իրադարձություն առաջացնել
      if (submittingRef.current || Date.now() - lastViolation < 1500) return;
      lastViolation = Date.now();
      violationsRef.current += 1;
      setViolations(violationsRef.current);
      if (violationsRef.current >= limit) submit('Դադարեցվել է խախտումների պատճառով');
      else setWarning(message);
    };
    const away = () => { if (blockSwitch && awaySince === null) awaySince = Date.now(); };
    const back = () => {
      if (awaySince === null || document.hidden) return;
      const seconds = Math.round((Date.now() - awaySince) / 1000);
      awaySince = null;
      if (seconds >= 1) violate(`Դուք լքել եք թեստի էջը ${seconds} վրկ-ով։`);
    };
    const visibility = () => (document.hidden ? away() : back());
    const fsChange = () => { if (fullscreen && !document.fullscreenElement) violate('Դուրս եք եկել ամբողջ էկրանից։'); };
    const copy = (e) => { if (!allowCopy) { e.preventDefault(); violate('Պատճենելն արգելված է։'); } };
    const menu = (e) => { if (!allowCopy) e.preventDefault(); };
    const unload = (e) => { e.preventDefault(); e.returnValue = ''; };

    const listeners = [
      [window, 'blur', away], [window, 'focus', back], [window, 'beforeunload', unload],
      [document, 'visibilitychange', visibility], [document, 'fullscreenchange', fsChange],
      [document, 'copy', copy], [document, 'cut', copy], [document, 'paste', copy], [document, 'contextmenu', menu],
    ];
    listeners.forEach(([target, name, fn]) => target.addEventListener(name, fn));
    return () => listeners.forEach(([target, name, fn]) => target.removeEventListener(name, fn));
  }, [step, limit, fullscreen, blockSwitch, allowCopy, submit]);

  const answer = (questionId, value) => {
    answersRef.current = { ...answersRef.current, [questionId]: value };
    setAnswers(answersRef.current);
  };

  if (step === 'loading') return <div className="min-h-[60vh] flex items-center justify-center"><i className="fa-solid fa-spinner fa-spin text-3xl text-brand-500"></i></div>;

  if (step === 'error') return (
    <div className="max-w-md mx-auto p-4 mt-16 text-center space-y-3">
      <i className="fa-solid fa-link-slash text-5xl text-red-500"></i>
      <h2 className="text-xl font-bold">Չհաջողվեց բացել թեստը</h2>
      <p className="text-sm text-gray-500">{error}</p>
    </div>
  );

  if (step === 'intro') {
    const closed = { closed: 'Թեստը փակ է։', ended: 'Թեստի ժամկետը լրացել է։', not_started: info.startTime && `Թեստը կսկսվի ${formatDate(info.startTime)}։` }[info.status];
    return (
      <div className="max-w-md mx-auto p-4 py-10">
        <div className={`${box} p-7 space-y-5 shadow-xl`}>
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-bold">{info.subjectName}</h1>
            {info.teacherName && <p className="text-sm text-gray-500">{info.teacherName}</p>}
            <div className="flex flex-wrap justify-center gap-3 text-xs text-gray-500">
              <span><i className="fa-regular fa-clock mr-1"></i>{info.timerMinutes} րոպե</span>
              <span><i className="fa-solid fa-list-ol mr-1"></i>{info.questionsCount} հարց</span>
              <span><i className="fa-solid fa-bullseye mr-1"></i>Շեմ՝ {info.passMarkPercent}%</span>
            </div>
            {info.endTime && info.status === 'open' && <p className="text-xs text-amber-500">Հասանելի է մինչև {formatDate(info.endTime)}</p>}
          </div>

          {saved ? (
            <div className="space-y-3 text-center">
              <p className="text-sm">{saved.studentName} ({saved.studentGroup}), դուք ունեք չավարտված թեստ։</p>
              <button className={primary} onClick={() => { if (fullscreen) enterFullscreen(); begin(saved); }}>Շարունակել</button>
              <button className="text-xs text-gray-500 underline" onClick={() => { store.remove(storageKey); setSaved(null); }}>Ես այլ ուսանող եմ</button>
            </div>
          ) : closed ? (
            <p className="text-center text-sm font-semibold text-red-500">{closed}</p>
          ) : (
            <form onSubmit={start} className="space-y-3">
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Անուն Ազգանուն" className={input} />
              {info.groups.length ? (
                <select required value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })} className={input}>
                  <option value="">Ընտրեք խումբը</option>
                  {info.groups.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              ) : (
                <input required value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })} placeholder="Խումբ / Դասարան" className={input} />
              )}
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email (ոչ պարտադիր)" className={input} />
              <p className="text-xs text-gray-500">Թեստի ընթացքում էջից դուրս գալը գրանցվում է որպես խախտում ({limit} խախտումից թեստը դադարեցվում է)։</p>
              {error && <p className="text-xs text-red-500">{error}</p>}
              <button disabled={busy} className={primary}>{busy ? 'Պատրաստվում է...' : 'Սկսել թեստը'}</button>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (step === 'done') return (
    <div className="max-w-md mx-auto p-4 py-12">
      <div className={`${box} p-8 text-center space-y-5`}>
        {result ? (
          <>
            <i className={`fa-solid text-5xl ${result.needsGrading ? 'fa-clock text-amber-500' : result.passed ? 'fa-award text-emerald-500' : 'fa-circle-xmark text-red-500'}`}></i>
            <h2 className="text-2xl font-bold">{result.needsGrading ? 'Սպասում է գնահատման' : result.passed ? 'Անցած է' : 'Չանցած է'}</h2>
            <p className="text-3xl font-bold text-brand-500">{result.score} <span className="text-lg text-gray-500">({result.percentage}%)</span></p>
          </>
        ) : <h2 className="text-xl font-bold">Թեստն ավարտված է</h2>}
        <p className="text-sm text-gray-500">Արդյունքը պահպանված է։ Կարող եք փակել էջը։</p>
      </div>
    </div>
  );

  const q = attempt.questions[index];
  const time = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  const answered = (id) => answers[id] !== undefined && answers[id] !== '';
  const unanswered = attempt.questions.filter((item) => !answered(item.id)).length;

  return (
    <div className={`max-w-6xl mx-auto p-3 sm:p-4 space-y-4 ${allowCopy ? '' : 'select-none'}`}>
      {left <= warnSeconds && left > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-500 p-3 rounded-2xl text-sm font-semibold">Ժամանակը շուտով կավարտվի։</div>
      )}
      <div className={`${box} p-4 flex flex-wrap gap-3 justify-between items-center`}>
        <div>
          <h3 className="font-bold">{attempt.studentName}</h3>
          <p className="text-xs text-gray-500">{attempt.subjectName}</p>
        </div>
        <span className={`px-3 py-1 rounded-lg text-xs font-bold ${violations ? 'bg-red-500/20 text-red-500' : 'bg-emerald-500/10 text-emerald-500'}`}>Խախտում՝ {violations}/{limit}</span>
        <span className={`font-mono text-lg font-bold ${left <= warnSeconds ? 'text-red-500' : 'text-brand-500'}`}><i className="fa-solid fa-stopwatch mr-2"></i>{time}</span>
      </div>
      {saveFailed && <p className="text-xs text-amber-500">Կապի խնդիր կա․ պատասխանները դեռ չեն պահպանվել սերվերում։</p>}

      <div className="grid lg:grid-cols-4 gap-4">
        <div className={`lg:col-span-3 ${box} p-5 sm:p-6 space-y-5`}>
          <div className="flex justify-between text-xs font-semibold border-b border-gray-200 dark:border-dark-border pb-3">
            <span>Հարց {index + 1} / {attempt.questions.length}</span>
            <span className="text-brand-500">{q.points} միավոր</span>
          </div>
          <h2 className="text-lg sm:text-xl font-semibold whitespace-pre-wrap">{q.text}</h2>
          {q.type === 'text' ? (
            <textarea value={answers[q.id] || ''} onChange={(e) => answer(q.id, e.target.value)} className={`${input} min-h-[150px]`} placeholder="Ձեր պատասխանը..." />
          ) : (
            <div className="space-y-3">
              {q.options.map((option, i) => (
                <button key={i} onClick={() => answer(q.id, i)}
                  className={`w-full text-left p-4 rounded-xl border flex gap-3 ${answers[q.id] === i ? 'bg-brand-500/20 border-brand-500' : 'border-gray-200 dark:border-dark-border'}`}>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-bold text-xs ${answers[q.id] === i ? 'bg-brand-600 text-white' : 'bg-gray-100 dark:bg-dark-bg'}`}>{String.fromCharCode(65 + i)}</span>
                  <span>{option}</span>
                </button>
              ))}
            </div>
          )}
          <div className="flex justify-between border-t border-gray-200 dark:border-dark-border pt-4">
            <button onClick={() => setIndex(index - 1)} disabled={index === 0} className="px-4 py-2 border border-gray-200 dark:border-dark-border rounded-xl disabled:opacity-40">Նախորդ</button>
            <button onClick={() => setIndex(index + 1)} disabled={index === attempt.questions.length - 1} className="px-6 py-2 bg-brand-600 text-white rounded-xl disabled:opacity-40">Հաջորդ</button>
          </div>
        </div>

        <div className={`${box} p-4 space-y-4 self-start`}>
          <h4 className="text-xs font-bold uppercase text-gray-500">Հարցեր</h4>
          <div className="grid grid-cols-5 gap-1.5">
            {attempt.questions.map((item, i) => (
              <button key={item.id} onClick={() => setIndex(i)}
                className={`h-9 rounded-lg text-xs font-bold border border-gray-200 dark:border-dark-border ${index === i ? 'bg-brand-600 text-white' : answered(item.id) ? 'bg-brand-500/20 text-brand-500' : ''}`}>{i + 1}</button>
            ))}
          </div>
          <button onClick={() => setConfirming(true)} disabled={busy} className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl text-sm">
            {busy ? 'Ուղարկվում է...' : 'Ավարտել'}
          </button>
        </div>
      </div>

      {submitError ? (
        <Modal>
          <h3 className="text-xl font-bold">Չհաջողվեց ուղարկել</h3>
          <p className="text-sm text-gray-500">{submitError}։ Ձեր պատասխանները չեն կորել, ստուգեք ինտերնետը և փորձեք կրկին։</p>
          <button className={primary} disabled={busy} onClick={() => submit(reasonRef.current)}>Ուղարկել կրկին</button>
        </Modal>
      ) : warning ? (
        <Modal>
          <h3 className="text-xl font-bold text-red-500">Զգուշացում</h3>
          <p className="text-sm">{warning}</p>
          <p className="text-sm font-bold text-red-500">Խախտումներ՝ {violations} / {limit}</p>
          <button className={primary} onClick={() => { setWarning(''); if (fullscreen) enterFullscreen(); }}>Շարունակել</button>
        </Modal>
      ) : confirming && (
        <Modal>
          <h3 className="text-xl font-bold">Ավարտե՞լ թեստը</h3>
          {unanswered > 0 && <p className="text-sm text-amber-500">Դեռ {unanswered} հարց անպատասխան է։</p>}
          <button className={primary} onClick={() => submit('Ուղարկված է')}>Այո, ուղարկել</button>
          <button className="w-full py-2 text-sm text-gray-500" onClick={() => setConfirming(false)}>Վերադառնալ</button>
        </Modal>
      )}
    </div>
  );
}
