import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const input = 'w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl p-3.5 text-sm focus:outline-none focus:border-brand-500';

export default function AdminRegister() {
  const [form, setForm] = useState({ fullName: '', username: '', password: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try { await api.register(form); setDone(true); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-3xl p-8 space-y-5 shadow-xl">
        <h1 className="text-2xl font-bold text-center">Դասախոսի գրանցում</h1>
        {done ? (
          <p className="text-sm text-center text-emerald-500">Հայտն ուղարկված է։ Մուտք կարող եք գործել, երբ ադմինը հաստատի ձեր հաշիվը։</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <input required value={form.fullName} onChange={set('fullName')} placeholder="Անուն Ազգանուն" autoComplete="name" className={input} />
            <input required value={form.username} onChange={set('username')} placeholder="Մուտքանուն (լատինատառ)" autoComplete="username" pattern="[A-Za-z0-9._\-]{3,40}" className={input} />
            <input required type="password" minLength={8} value={form.password} onChange={set('password')} placeholder="Գաղտնաբառ (առնվազն 8 նիշ)" autoComplete="new-password" className={input} />
            {error && <p className="text-xs text-red-500">{error}</p>}
            <button disabled={loading} className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl text-sm">Գրանցվել</button>
          </form>
        )}
        <div className="text-center"><Link to="/admin/login" className="text-xs text-gray-500 hover:text-brand-500">Վերադառնալ մուտքի էջ</Link></div>
      </div>
    </div>
  );
}
