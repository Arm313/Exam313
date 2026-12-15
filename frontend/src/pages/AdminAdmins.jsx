import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { formatDate } from '../utils/date';
import { useFeedback } from '../components/FeedbackProvider';

export default function AdminAdmins({ user }) {
  const { notify, confirm } = useFeedback();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('teacher');
  const [error, setError] = useState('');
  const [changePwdId, setChangePwdId] = useState(null);
  const [changePwdValue, setChangePwdValue] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDirection, setSortDirection] = useState('desc');

  const isSuper = user?.role === 'super';
  const visibleAdmins = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    return admins
      .filter((admin) => {
        const roleLabel = admin.role === 'super' ? 'գլխավոր' : 'դասախոս';
        const searchableText = `${admin.fullName || ''} ${admin.username || ''} ${roleLabel}`.toLocaleLowerCase();
        return (roleFilter === 'all' || admin.role === roleFilter) && (!query || searchableText.includes(query));
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'name') {
          comparison = (a.fullName || a.username).localeCompare(b.fullName || b.username, 'hy');
        } else if (sortBy === 'role') {
          const roleA = a.role === 'super' ? 'Գլխավոր' : 'Դասախոս';
          const roleB = b.role === 'super' ? 'Գլխավոր' : 'Դասախոս';
          comparison = roleA.localeCompare(roleB, 'hy');
        } else {
          comparison = (Date.parse(a.createdAt || '') || 0) - (Date.parse(b.createdAt || '') || 0);
        }
        return sortDirection === 'asc' ? comparison : -comparison;
      });
  }, [admins, roleFilter, searchTerm, sortBy, sortDirection]);

  const load = async () => {
    setLoading(true);
    try { setAdmins(await api.getAdmins()); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (isSuper) load(); }, [isSuper]);

  if (!isSuper) {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-6 text-center">
          <i className="fa-solid fa-lock text-red-500 text-3xl mb-3"></i>
          <p className="text-red-500 font-semibold">Միայն գլխավոր ադմինի համար</p>
        </div>
      </div>
    );
  }

  const add = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.addAdmin({ username: newUsername, password: newPassword, role: newRole });
      setNewUsername(''); setNewPassword(''); setNewRole('teacher');
      load();
    } catch (err) { setError(err.message); }
  };

  const del = async (id, username) => {
    if (!await confirm(`Ջնջե՞լ "${username}"-ին:`, { confirmLabel: 'Ջնջել' })) return;
    try { await api.deleteAdmin(id); load(); }
    catch (err) { notify(err.message); }
  };

  const approve = async (id) => {
    try { await api.approveAdmin(id); load(); }
    catch (err) { notify(err.message); }
  };

  const reject = async (id, name) => {
    if (!await confirm(`Մերժե՞լ "${name}"-ի գրանցման հայտը:`, { confirmLabel: 'Մերժել' })) return;
    try { await api.deleteAdmin(id); load(); }
    catch (err) { notify(err.message); }
  };

  const savePassword = async (id) => {
    if (changePwdValue.length < 8) return notify('Գաղտնաբառը առնվազն 8 նիշ', 'warning');
    try {
      await api.updateAdminPassword(id, changePwdValue);
      setChangePwdId(null); setChangePwdValue('');
      notify('Գաղտնաբառը փոխվեց', 'success');
    } catch (err) { notify(err.message); }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold"><i className="fa-solid fa-user-plus text-purple-500 mr-2"></i>Նոր դասախոս</h3>
        <form onSubmit={add} className="grid md:grid-cols-4 gap-3">
          <input value={newUsername} onChange={(e) => setNewUsername(e.target.value)} placeholder="Մուտքանուն" required
            className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-4 py-2.5 text-sm" />
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Գաղտնաբառ" required
            className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-4 py-2.5 text-sm" />
          <select value={newRole} onChange={(e) => setNewRole(e.target.value)}
            className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-4 py-2.5 text-sm">
            <option value="teacher">Դասախոս</option>
            <option value="super">Գլխավոր</option>
          </select>
          <button type="submit" className="bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl">
            <i className="fa-solid fa-plus mr-1"></i>Ավելացնել
          </button>
        </form>
        {error && <div className="bg-red-500/10 border border-red-500/30 text-red-500 p-3 rounded-xl text-xs">{error}</div>}
      </div>

      <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5">
        <h3 className="text-base font-bold mb-4"><i className="fa-solid fa-users text-brand-500 mr-2"></i>Հաշիվներ ({visibleAdmins.length}{visibleAdmins.length !== admins.length ? `/${admins.length}` : ''})</h3>
        {loading ? <div className="text-center py-6"><i className="fa-solid fa-spinner fa-spin text-2xl text-brand-500"></i></div> : (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <label className="text-xs font-semibold text-gray-500">
              Որոնել անունով
              <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Անուն կամ մուտքանուն"
                className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm font-normal text-gray-900 dark:text-white" />
            </label>
            <label className="text-xs font-semibold text-gray-500">
              Դեր
              <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}
                className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm font-normal text-gray-900 dark:text-white">
                <option value="all">Բոլոր դերերը</option>
                <option value="teacher">Դասախոս</option>
                <option value="super">Գլխավոր ադմին</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-gray-500">
              Կարգավորել ըստ
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm font-normal text-gray-900 dark:text-white">
                <option value="name">Անվան</option>
                <option value="role">Դերի</option>
                <option value="createdAt">Ամսաթվի</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-gray-500">
              Ուղղություն
              <select value={sortDirection} onChange={(e) => setSortDirection(e.target.value)}
                className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm font-normal text-gray-900 dark:text-white">
                <option value="asc">Աճման կարգով</option>
                <option value="desc">Նվազման կարգով</option>
              </select>
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-200 dark:border-dark-border text-xs uppercase text-gray-500">
                  <th className="py-3 px-3">Մուտքանուն</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Ստեղծված</th>
                  <th className="py-3 px-3 text-right">Գործողություն</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-dark-border text-sm">
                {visibleAdmins.length === 0 ? (
                  <tr><td colSpan="4" className="py-8 text-center text-sm text-gray-500">Համապատասխան հաշիվ չի գտնվել</td></tr>
                ) : visibleAdmins.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-3 font-bold">
                      {a.fullName || a.username}
                      {a.fullName && a.username !== a.fullName && <div className="text-xs font-normal text-gray-500">@{a.username}</div>}
                      {a.status === 'pending' && (
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                            <i className="fa-regular fa-clock"></i>
                            Սպասում է հաստատման
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-bold ${a.role === 'super' ? 'bg-purple-500/20 text-purple-500' : 'bg-blue-500/20 text-blue-500'}`}>
                        {a.role === 'super' ? '👑 Գլխավոր' : 'Դասախոս'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-gray-500">{formatDate(a.createdAt)}</td>
                    <td className="py-3 px-3 text-right space-x-1">
                      {changePwdId === a.id ? (
                        <div className="flex items-center gap-1 justify-end">
                          <input type="password" value={changePwdValue} onChange={(e) => setChangePwdValue(e.target.value)}
                            placeholder="Նոր" className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-2 py-1 text-xs w-24" />
                          <button onClick={() => savePassword(a.id)} className="text-emerald-500 p-1"><i className="fa-solid fa-check"></i></button>
                          <button onClick={() => { setChangePwdId(null); setChangePwdValue(''); }} className="text-gray-500 p-1"><i className="fa-solid fa-xmark"></i></button>
                        </div>
                      ) : (
                        <>
                          {a.status === 'pending' && (
                            <>
                              <button onClick={() => approve(a.id)} className="bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg">Հաստատել</button>
                              <button onClick={() => reject(a.id, a.fullName || a.username)} className="bg-red-500/10 text-red-600 text-xs font-bold px-3 py-1.5 rounded-lg">Մերժել</button>
                            </>
                          )}
                          <button onClick={() => { setChangePwdId(a.id); setChangePwdValue(''); }} className="text-amber-500 p-2"><i className="fa-solid fa-key"></i></button>
                          <button onClick={() => del(a.id, a.username)} className="text-red-500 p-2"><i className="fa-solid fa-trash-can"></i></button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}