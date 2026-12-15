import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

function TestCard({ test, teacherName }) {
  return (
    <article className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="shrink-0 w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
          <i className="fa-solid fa-file-circle-question"></i>
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="font-bold truncate">{test.name}</h4>
          {teacherName && <p className="text-xs text-gray-500 truncate mt-0.5">{teacherName}</p>}
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <span className="px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-semibold">
              {test.questionCount} ակտիվ հարց
            </span>
            {test.archivedQuestionCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold">
                {test.archivedQuestionCount} արխիվացված հարց
              </span>
            )}
            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${test.isActive ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-gray-200 dark:bg-dark-card text-gray-500'}`}>
              {test.isActive ? 'Ակտիվ թեստ' : 'Ապաակտիվ թեստ'}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function SuperOverview() {
  const [teachers, setTeachers] = useState([]);
  const [studentCount, setStudentCount] = useState(0);
  const [selectedSection, setSelectedSection] = useState(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState(null);
  const [sortBy, setSortBy] = useState('name');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const overview = await api.getAdminOverview();
      setTeachers(overview.teachers);
      setStudentCount(overview.studentCount);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const testsCount = teachers.reduce((count, teacher) => count + teacher.tests.length, 0);
  const pendingTeacherCount = teachers.filter((teacher) => teacher.status === 'pending').length;
  const sortedTeachers = useMemo(() => [...teachers].sort((a, b) => {
    const nameA = a.fullName || a.username;
    const nameB = b.fullName || b.username;
    if (sortBy === 'tests') return b.tests.length - a.tests.length || nameA.localeCompare(nameB, 'hy');
    return nameA.localeCompare(nameB, 'hy');
  }), [teachers, sortBy]);

  const selectedTeacher = teachers.find((teacher) => teacher.id === selectedTeacherId);
  const allTests = teachers.flatMap((teacher) => teacher.tests.map((test) => ({
    ...test,
    teacherName: teacher.fullName || teacher.username,
  })));

  const selectSection = (section) => {
    setSelectedSection((current) => current === section ? null : section);
    setSelectedTeacherId(null);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
          <i className="fa-solid fa-chart-pie text-lg"></i>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Կառավարման վահանակ</p>
          <h2 className="text-xl sm:text-2xl font-bold">Գլխավոր</h2>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-500 p-4 rounded-xl flex items-center justify-between gap-3">
          <span>{error}</span>
          <button onClick={load} className="shrink-0 font-semibold underline">Կրկին փորձել</button>
        </div>
      )}

      {!loading && pendingTeacherCount > 0 && (
        <Link to="/admin/admins" className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-amber-700 dark:text-amber-400 hover:bg-amber-500/15">
          <span><i className="fa-solid fa-bell mr-2"></i>Հաստատման սպասող դասախոսներ՝ {pendingTeacherCount}</span>
          <span className="text-xs font-semibold whitespace-nowrap">Դիտել <i className="fa-solid fa-arrow-right ml-1"></i></span>
        </Link>
      )}

      {loading ? (
        <div className="text-center py-12"><i className="fa-solid fa-spinner fa-spin text-3xl text-brand-500"></i></div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              aria-pressed={selectedSection === 'teachers'}
              onClick={() => selectSection('teachers')}
              className={`text-left rounded-2xl p-5 border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${selectedSection === 'teachers' ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-gray-200 dark:border-dark-border'} bg-white dark:bg-dark-card`}
            >
              <div className="flex justify-between items-start">
                <span className="text-sm font-semibold text-gray-500">Դասախոսներ</span>
                <span className="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center"><i className="fa-solid fa-chalkboard-user"></i></span>
              </div>
              <p className="text-3xl font-bold mt-3">{teachers.length}</p>
              <p className="text-xs text-gray-500 mt-1">Սեղմեք՝ ցանկը բացելու համար</p>
            </button>

            <button
              type="button"
              aria-pressed={selectedSection === 'tests'}
              onClick={() => selectSection('tests')}
              className={`text-left rounded-2xl p-5 border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${selectedSection === 'tests' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-gray-200 dark:border-dark-border'} bg-white dark:bg-dark-card`}
            >
              <div className="flex justify-between items-start">
                <span className="text-sm font-semibold text-gray-500">Թեստեր</span>
                <span className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center"><i className="fa-solid fa-file-circle-question"></i></span>
              </div>
              <p className="text-3xl font-bold mt-3">{testsCount}</p>
              <p className="text-xs text-gray-500 mt-1">Սեղմեք՝ բոլոր թեստերը դիտելու համար</p>
            </button>

            <Link
              to="/admin/students"
              className="text-left rounded-2xl p-5 border border-gray-200 dark:border-dark-border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md bg-white dark:bg-dark-card"
            >
              <div className="flex justify-between items-start">
                <span className="text-sm font-semibold text-gray-500">Ուսանողներ</span>
                <span className="w-11 h-11 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center"><i className="fa-solid fa-user-graduate"></i></span>
              </div>
              <p className="text-3xl font-bold mt-3">{studentCount}</p>
              <p className="text-xs text-gray-500 mt-1">Սեղմեք՝ ուսանողների բաժին անցնելու համար</p>
            </Link>
          </div>

          {selectedSection === 'teachers' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">Բոլոր դասախոսները</h3>
                  <p className="text-xs text-gray-500">{teachers.length} դասախոս</p>
                </div>
                <label className="text-xs text-gray-500 flex items-center gap-2">
                  Դասակարգել՝
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg px-3 py-2 text-sm text-gray-800 dark:text-gray-100">
                    <option value="name">Անունով</option>
                    <option value="tests">Թեստերի քանակով</option>
                  </select>
                </label>
              </div>

              {teachers.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card p-8 text-center text-gray-500">Դասախոսներ դեռ չկան։</div>
              ) : (
                <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {sortedTeachers.map((teacher) => (
                    <button
                      type="button"
                      key={teacher.id}
                      aria-pressed={selectedTeacherId === teacher.id}
                      onClick={() => setSelectedTeacherId((current) => current === teacher.id ? null : teacher.id)}
                      className={`text-left rounded-2xl border p-4 bg-white dark:bg-dark-card shadow-sm hover:shadow-md transition-all ${selectedTeacherId === teacher.id ? 'border-brand-500 ring-2 ring-brand-500/20' : 'border-gray-200 dark:border-dark-border'}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold">
                          {(teacher.fullName || teacher.username).slice(0, 1).toLocaleUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold truncate">{teacher.fullName || teacher.username}</p>
                          {teacher.username !== teacher.fullName && <p className="text-xs text-gray-500 truncate">@{teacher.username}</p>}
                        </div>
                        <i className={`fa-solid ${selectedTeacherId === teacher.id ? 'fa-chevron-up' : 'fa-chevron-down'} text-xs text-gray-400`}></i>
                      </div>
                      <div className="mt-4 flex items-center justify-between text-xs">
                        <span className="text-gray-500">Թեստերի քանակը</span>
                        <span className="font-bold text-brand-600 dark:text-brand-400">{teacher.tests.length}</span>
                      </div>
                      {teacher.status === 'pending' && <span className="inline-block mt-3 text-[11px] text-amber-600">Սպասում է հաստատման</span>}
                    </button>
                  ))}
                </div>
              )}

              {selectedTeacher && (
                <div className="rounded-2xl bg-gray-50 dark:bg-dark-bg/50 border border-gray-200 dark:border-dark-border p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold">{selectedTeacher.fullName || selectedTeacher.username} — թեստեր</h4>
                      <p className="text-xs text-gray-500">Թեստերի քանակը՝ {selectedTeacher.tests.length}</p>
                    </div>
                    <button onClick={() => setSelectedTeacherId(null)} className="text-xs text-gray-500 hover:text-brand-500">
                      Փակել <i className="fa-solid fa-xmark ml-1"></i>
                    </button>
                  </div>
                  {selectedTeacher.tests.length === 0 ? (
                    <p className="text-sm text-gray-500">Այս դասախոսը դեռ թեստեր չունի։</p>
                  ) : (
                    <div className="grid md:grid-cols-2 gap-3">
                      {selectedTeacher.tests.map((test) => (
                        <TestCard
                          key={test.id}
                          test={test}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {selectedSection === 'tests' && (
            <section className="space-y-4">
              <div>
                <h3 className="text-lg font-bold">Բոլոր թեստերը</h3>
                <p className="text-xs text-gray-500">Յուրաքանչյուր քարտը ներկայացնում է մեկ թեստ։</p>
              </div>
              {allTests.length === 0 ? (
                <div className="rounded-2xl border border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card p-8 text-center text-gray-500">Թեստեր դեռ չկան։</div>
              ) : (
                <div className="grid md:grid-cols-2 gap-3">
                  {allTests.map((test) => (
                    <TestCard
                      key={test.id}
                      test={test}
                      teacherName={test.teacherName}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
