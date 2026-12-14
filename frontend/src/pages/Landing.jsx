import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

const card = 'bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-3xl p-7 space-y-4 flex flex-col';

export default function Landing({ user }) {
  const [value, setValue] = useState('');
  const navigate = useNavigate();

  // Ընդունում է և՛ ամբողջ հղումը, և՛ միայն կոդը
  const open = (e) => {
    e.preventDefault();
    const code = value.trim().split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop();
    if (code) navigate(`/exam/${encodeURIComponent(code)}`);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 sm:py-20 space-y-10">
      <div className="text-center space-y-3">
        <h1 className="text-3xl sm:text-5xl font-bold leading-tight">Թեստեր ստեղծեք և ստուգեք <span className="text-brand-500">առցանց</span></h1>
        <p className="text-gray-500 dark:text-gray-400 max-w-xl mx-auto">Յուրաքանչյուր դասախոս ունի իր անձնական հաշիվը։ Ուսանողը թեստը բացում է հղումով, առանց գրանցման։</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className={card}>
          <i className="fa-solid fa-chalkboard-user text-3xl text-brand-500"></i>
          <h2 className="text-xl font-bold">Դասախոս</h2>
          <p className="text-sm text-gray-500 flex-grow">Կազմեք թեստ, ուղարկեք հղումը և տեսեք արդյունքները։</p>
          {user ? (
            <Link to="/admin/dashboard" className="bg-brand-600 hover:bg-brand-700 text-white text-center font-bold py-3 rounded-xl text-sm">Բացել իմ վահանակը</Link>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link to="/admin/login" className="bg-brand-600 hover:bg-brand-700 text-white text-center font-bold py-3 rounded-xl text-sm">Մուտք</Link>
              <Link to="/admin/register" className="border border-brand-500 text-brand-500 text-center font-bold py-3 rounded-xl text-sm">Գրանցվել</Link>
            </div>
          )}
        </div>

        <form onSubmit={open} className={card}>
          <i className="fa-solid fa-user-graduate text-3xl text-brand-500"></i>
          <h2 className="text-xl font-bold">Ուսանող</h2>
          <p className="text-sm text-gray-500 flex-grow">Բացեք դասախոսի ուղարկած հղումը կամ տեղադրեք այն այստեղ։</p>
          <input required value={value} onChange={(e) => setValue(e.target.value)} placeholder="Թեստի հղումը կամ կոդը" className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-brand-500" />
          <button className="bg-brand-600 hover:bg-brand-700 text-white font-bold py-3 rounded-xl text-sm">Բացել թեստը</button>
        </form>
      </div>
    </div>
  );
}
