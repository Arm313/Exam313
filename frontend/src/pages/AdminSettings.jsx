import { useEffect, useState } from 'react';
import { api } from '../api';
import { useFeedback } from '../components/FeedbackProvider';

function Toggle({ label, value, onChange, desc }) {
  const isOn = String(value) === '1';
  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-200 dark:border-dark-border last:border-0 gap-3">
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold">{label}</div>
        {desc && <div className="text-xs text-gray-500 mt-0.5">{desc}</div>}
      </div>
      <button type="button" onClick={() => onChange(isOn ? '0' : '1')} role="switch" aria-checked={isOn}
        className={`relative inline-flex shrink-0 w-12 h-6 rounded-full transition-colors duration-200 focus:outline-none ${isOn ? 'bg-brand-600' : 'bg-gray-300 dark:bg-gray-700'}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-transform duration-200 ${isOn ? 'translate-x-6' : 'translate-x-0'}`} />
      </button>
    </div>
  );
}

function Field({ label, desc, children }) {
  return (
    <div className="py-3 border-b border-gray-200 dark:border-dark-border last:border-0">
      <label className="block text-sm font-semibold mb-1">{label}</label>
      {desc && <p className="text-xs text-gray-500 mb-2">{desc}</p>}
      {children}
    </div>
  );
}

const inputClass = 'w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl p-3 text-sm focus:outline-none focus:border-brand-500';

function PasswordForm() {
  const { notify } = useFeedback();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.changePassword(current, password);
      setCurrent(''); setPassword('');
      notify('Գաղտնաբառը փոխվեց', 'success');
    } catch (err) { notify(err.message); }
  };
  return (
    <form onSubmit={submit} className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 space-y-3">
      <h3 className="text-base font-bold"><i className="fa-solid fa-key text-brand-500 mr-2"></i>Փոխել գաղտնաբառը</h3>
      <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Ընթացիկ գաղտնաբառ" className={inputClass} />
      <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Նոր գաղտնաբառ (առնվազն 8 նիշ)" className={inputClass} />
      <button className="w-full bg-brand-600 hover:bg-brand-700 text-white font-semibold py-3 rounded-xl text-sm">Պահպանել</button>
    </form>
  );
}

function ProfileForm({ user, onProfileChange }) {
  const { notify } = useFeedback();
  const [fullName, setFullName] = useState(user?.name || '');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateProfile(fullName.trim());
      onProfileChange?.(updated);
      setFullName(updated.name);
      notify('Անունը պահպանվեց', 'success');
    } catch (err) {
      notify(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 space-y-3">
      <h3 className="text-base font-bold"><i className="fa-solid fa-user-pen text-brand-500 mr-2"></i>Անձնական տվյալներ</h3>
      <Field label="Անուն, ազգանուն" desc="Սա ցուցադրվող անունն է․ մուտքանունը չի փոխվում։">
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={100} className={inputClass} />
      </Field>
      <button disabled={saving} className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-sm">
        {saving ? 'Պահպանվում...' : 'Պահպանել անունը'}
      </button>
    </form>
  );
}

export default function AdminSettings({ user, onSiteNameChange, onProfileChange }) {
  const { notify } = useFeedback();
  const isSuper = user?.role === 'super';
  const [settings, setSettings] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [savingGlobal, setSavingGlobal] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [activeTab, setActiveTab] = useState(isSuper ? 'general' : 'account');

  useEffect(() => {
    (isSuper ? api.getSettings() : api.getTeacherExamSettings())
      .then(setSettings)
      .catch((error) => setLoadError(error.message));
  }, [isSuper]);

  const updateSetting = (key, value) => setSettings((prev) => ({ ...prev, [key]: value }));

  const saveGlobal = async () => {
    setSavingGlobal(true);
    try {
      const updated = await api.saveSettings(settings);
      setSettings(updated);
      onSiteNameChange?.(updated.siteName || 'SmartExam');
      notify('Կարգավորումները պահպանվեցին', 'success');
    } catch (e) { notify(e.message); } finally { setSavingGlobal(false); }
  };

  const saveSecurity = async () => {
    setSavingSecurity(true);
    try {
      const updated = await api.saveTeacherExamSettings(settings);
      setSettings(updated);
      notify('Անվտանգության կարգավորումները պահպանվեցին', 'success');
    } catch (e) { notify(e.message); } finally { setSavingSecurity(false); }
  };

  if (!settings && loadError) {
    return <div className="max-w-3xl mx-auto p-6 text-center text-sm text-red-500">Չհաջողվեց բեռնել կարգավորումները․ {loadError}</div>;
  }
  if (!settings) return <div className="text-center p-8"><i className="fa-solid fa-spinner fa-spin text-2xl text-brand-500"></i></div>;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap gap-2 bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border p-1.5 rounded-xl w-fit">
        {(isSuper ? [
          { id: 'general', label: 'Ընդհանուր', icon: 'fa-cog' },
          { id: 'account', label: 'Հաշիվ', icon: 'fa-user' },
        ] : [
          { id: 'account', label: 'Հաշիվ', icon: 'fa-user' },
          { id: 'security', label: 'Անվտանգություն', icon: 'fa-shield-halved' },
        ]).map((t) => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${activeTab === t.id ? 'bg-brand-600 text-white' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-bg'}`}>
            <i className={`fa-solid ${t.icon} mr-1.5`}></i>{t.label}
          </button>
        ))}
      </div>

      {activeTab === 'general' && (
        <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5">
          <h3 className="text-base font-bold mb-2"><i className="fa-solid fa-cog text-brand-500 mr-2"></i>Ընդհանուր Կարգավորումներ</h3>
          <Field label="Համակարգի Անվանում" desc="Ցուցադրվում է header-ում">
            <input value={settings.siteName || ''} onChange={(e) => updateSetting('siteName', e.target.value)} placeholder="SmartExam" className={inputClass} />
          </Field>
          <button onClick={saveGlobal} disabled={savingGlobal} className="mt-4 w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2">
            {savingGlobal ? <><i className="fa-solid fa-spinner fa-spin"></i> Պահպանվում...</> : <><i className="fa-solid fa-floppy-disk"></i> Պահպանել</>}
          </button>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5">
            <h3 className="text-base font-bold mb-1"><i className="fa-solid fa-shield-halved text-brand-500 mr-2"></i>Քննության անվտանգության կարգավորումներ</h3>
            <p className="text-xs text-gray-500 mb-3">Այս կարգավորումները գործում են ձեր բոլոր թեստերի համար և չեն փոխում այլ դասախոսների կարգավորումները։</p>
            <Field label="Խախտումների առավելագույն քանակ" desc="Այսքան խախտումից հետո ուսանողի քննությունն ինքնաշխատ կավարտվի։">
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="10"
                value={settings.violationLimit || '3'}
                onChange={(e) => updateSetting('violationLimit', e.target.value)}
                className={inputClass}
              />
            </Field>
            <Toggle label="Պարտադրել ամբողջ էկրանով քննություն" desc="Ուսանողը պետք է քննությունը հանձնի ամբողջ էկրանով։" value={settings.fullscreenRequired ?? '1'} onChange={(v) => updateSetting('fullscreenRequired', v)} />
            <Toggle label="Հետևել էջից դուրս գալուն" desc="Մեկ այլ պատուհան կամ էջ բացելու դեպքում գրանցվում է խախտում։" value={settings.blockTabSwitch ?? '1'} onChange={(v) => updateSetting('blockTabSwitch', v)} />
            <Toggle label="Թույլատրել պատճենել և տեղադրել" desc="Անջատելու դեպքում պատճենելու գործողությունները գրանցվում են որպես խախտում։" value={settings.allowCopy ?? '0'} onChange={(v) => updateSetting('allowCopy', v)} />
            <button onClick={saveSecurity} disabled={savingSecurity} className="mt-4 w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2">
              {savingSecurity ? <><i className="fa-solid fa-spinner fa-spin"></i> Պահպանվում...</> : <><i className="fa-solid fa-floppy-disk"></i> Պահպանել անվտանգության կարգավորումները</>}
            </button>
          </div>
          <PasswordForm />
        </div>
      )}

      {activeTab === 'account' && (
        <div className="space-y-4">
          <ProfileForm user={user} onProfileChange={onProfileChange} />
          {isSuper && <PasswordForm />}
        </div>
      )}

    </div>
  );
}