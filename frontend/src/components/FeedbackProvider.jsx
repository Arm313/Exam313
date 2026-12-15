import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const FeedbackContext = createContext(null);

const toastStyles = {
  success: {
    icon: 'fa-circle-check',
    color: 'text-emerald-600 dark:text-emerald-400',
    border: 'border-emerald-500/30',
  },
  error: {
    icon: 'fa-circle-exclamation',
    color: 'text-red-600 dark:text-red-400',
    border: 'border-red-500/30',
  },
  warning: {
    icon: 'fa-triangle-exclamation',
    color: 'text-amber-600 dark:text-amber-400',
    border: 'border-amber-500/30',
  },
  info: {
    icon: 'fa-circle-info',
    color: 'text-brand-600 dark:text-brand-400',
    border: 'border-brand-500/30',
  },
};

const toastTitles = {
  success: 'Հաջողվեց',
  error: 'Սխալ',
  warning: 'Ուշադրություն',
  info: 'Տեղեկացում',
};

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmation, setConfirmation] = useState(null);
  const toastTimers = useRef(new Map());
  const pendingConfirmation = useRef(null);
  const confirmButtonRef = useRef(null);
  const promptInputRef = useRef(null);

  const dismissToast = useCallback((id) => {
    const timer = toastTimers.current.get(id);
    if (timer) window.clearTimeout(timer);
    toastTimers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback((message, requestedType) => {
    const rawMessage = String(message ?? '');
    const symbol = rawMessage.match(/^(✅|❌|⚠️)\s*/u)?.[1];
    const type = requestedType || (symbol === '✅' ? 'success' : symbol === '⚠️' ? 'warning' : 'error');
    const toast = {
      id: `${Date.now()}-${Math.random()}`,
      message: rawMessage.replace(/^(✅|❌|⚠️)\s*/u, ''),
      type: toastStyles[type] ? type : 'info',
    };

    setToasts((current) => [...current.slice(-3), toast]);
    toastTimers.current.set(toast.id, window.setTimeout(() => dismissToast(toast.id), 5500));
  }, [dismissToast]);

  const confirm = useCallback((message, options = {}) => new Promise((resolve) => {
    if (pendingConfirmation.current) {
      pendingConfirmation.current.resolve(pendingConfirmation.current.type === 'prompt' ? null : false);
    }
    const next = {
      type: 'confirm',
      message,
      title: options.title || 'Հաստատե՞լ գործողությունը',
      confirmLabel: options.confirmLabel || 'Հաստատել',
      cancelLabel: options.cancelLabel || 'Չեղարկել',
      tone: options.tone || 'danger',
      resolve,
    };
    pendingConfirmation.current = next;
    setConfirmation(next);
  }), []);

  const prompt = useCallback((message, defaultValue = '', options = {}) => new Promise((resolve) => {
    if (pendingConfirmation.current) {
      pendingConfirmation.current.resolve(pendingConfirmation.current.type === 'prompt' ? null : false);
    }
    const next = {
      type: 'prompt',
      message,
      title: options.title || 'Մուտքագրել արժեք',
      inputLabel: options.inputLabel || 'Անուն',
      confirmLabel: options.confirmLabel || 'Պահպանել',
      cancelLabel: options.cancelLabel || 'Չեղարկել',
      tone: options.tone || 'primary',
      value: String(defaultValue ?? ''),
      resolve,
    };
    pendingConfirmation.current = next;
    setConfirmation(next);
  }), []);

  const updatePromptValue = useCallback((value) => {
    if (pendingConfirmation.current?.type !== 'prompt') return;
    pendingConfirmation.current.value = value;
    setConfirmation((current) => current ? { ...current, value } : current);
  }, []);

  const settleConfirmation = useCallback((accepted) => {
    const current = pendingConfirmation.current;
    if (!current) return;
    pendingConfirmation.current = null;
    setConfirmation(null);
    current.resolve(current.type === 'prompt' ? accepted ? current.value : null : accepted);
  }, []);

  useEffect(() => {
    if (!confirmation) return undefined;
    if (confirmation.type === 'prompt') promptInputRef.current?.focus();
    else confirmButtonRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') settleConfirmation(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmation, settleConfirmation]);

  useEffect(() => () => {
    toastTimers.current.forEach((timer) => window.clearTimeout(timer));
    toastTimers.current.clear();
    const pending = pendingConfirmation.current;
    if (pending) pending.resolve(pending.type === 'prompt' ? null : false);
  }, []);

  return (
    <FeedbackContext.Provider value={{ notify, confirm, prompt }}>
      {children}

      <div className="fixed top-20 left-4 right-4 z-[110] mx-auto max-w-sm space-y-3 sm:left-auto sm:right-5" aria-live="polite">
        {toasts.map((toast) => {
          const style = toastStyles[toast.type];
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-3 rounded-2xl border ${style.border} bg-white p-4 text-gray-800 shadow-xl dark:bg-dark-card dark:text-gray-100`}
            >
              <i className={`fa-solid ${style.icon} mt-0.5 ${style.color}`}></i>
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-bold ${style.color}`}>{toastTitles[toast.type]}</p>
                <p className="mt-1 break-words text-sm">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Փակել ծանուցումը"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-bg"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
          );
        })}
      </div>

      {confirmation && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) settleConfirmation(false);
          }}
        >
          <section
            role={confirmation.type === 'prompt' ? 'dialog' : 'alertdialog'}
            aria-modal="true"
            aria-labelledby="feedback-confirm-title"
            aria-describedby="feedback-confirm-message"
            className="w-full max-w-md rounded-t-3xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-dark-border dark:bg-dark-card sm:rounded-3xl sm:p-6"
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return;
              const focusable = event.currentTarget.querySelectorAll('button:not([disabled]), input:not([disabled])');
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
              }
            }}
          >
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <i className="fa-solid fa-shield-halved text-xl"></i>
            </div>
            <h2 id="feedback-confirm-title" className="text-lg font-bold text-gray-900 dark:text-white">{confirmation.title}</h2>
            <p id="feedback-confirm-message" className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-600 dark:text-gray-300">
              {confirmation.message}
            </p>
            {confirmation.type === 'prompt' && (
              <label className="mt-4 block text-xs font-semibold text-gray-500">
                {confirmation.inputLabel}
                <input
                  ref={promptInputRef}
                  value={confirmation.value}
                  onChange={(event) => updatePromptValue(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      settleConfirmation(true);
                    }
                  }}
                  className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-brand-500 dark:border-dark-border dark:bg-dark-bg dark:text-white"
                />
              </label>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => settleConfirmation(false)}
                className="min-h-11 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 dark:border-dark-border dark:text-gray-300 dark:hover:bg-dark-bg"
              >
                {confirmation.cancelLabel}
              </button>
              <button
                ref={confirmButtonRef}
                type="button"
                onClick={() => settleConfirmation(true)}
                className={`min-h-11 rounded-xl px-4 py-2.5 text-sm font-bold text-white ${
                  confirmation.tone === 'primary'
                    ? 'bg-brand-600 hover:bg-brand-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {confirmation.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const feedback = useContext(FeedbackContext);
  if (!feedback) throw new Error('useFeedback-ը պետք է օգտագործվի FeedbackProvider-ի ներսում');
  return feedback;
}
