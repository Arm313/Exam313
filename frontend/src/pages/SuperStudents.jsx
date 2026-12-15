import { useEffect, useState } from 'react';
import { api } from '../api';
import { formatDateTime } from '../utils/date';

export default function SuperStudents() {
  const [results, setResults] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [testSearch, setTestSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setResults(await api.getAdminStudents());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const studentQuery = studentSearch.trim().toLocaleLowerCase();
  const teacherQuery = teacherSearch.trim().toLocaleLowerCase();
  const testQuery = testSearch.trim().toLocaleLowerCase();
  const studentOptions = Array.from(new Set(results.map((result) => result.studentName))).sort((a, b) => a.localeCompare(b, 'hy'));
  const teacherOptions = Array.from(new Set(results.map((result) => result.teacherName))).sort((a, b) => a.localeCompare(b, 'hy'));
  const testOptions = Array.from(new Set(results.map((result) => result.subjectName))).sort((a, b) => a.localeCompare(b, 'hy'));
  const hasFilters = Boolean(studentSearch || teacherSearch || testSearch);
  const filteredResults = results.filter((result) => (
    (!studentQuery || result.studentName.toLocaleLowerCase().includes(studentQuery))
    && (!teacherQuery || result.teacherName.toLocaleLowerCase().includes(teacherQuery))
    && (!testQuery || result.subjectName.toLocaleLowerCase().includes(testQuery))
  ));

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-500 p-4 rounded-xl flex items-center justify-between gap-3">
          <span>{error}</span>
          <button onClick={load} className="shrink-0 font-semibold underline">Կրկին փորձել</button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-12"><i className="fa-solid fa-spinner fa-spin text-3xl text-brand-500"></i></div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Ուսանողների արդյունքներ</h2>
              <p className="text-xs text-gray-500 mt-1">Ուսանողի անունը, թեստը, դասախոսը, հավաքած միավորը և քննության ամսաթիվը։</p>
            </div>
            <span className="text-xs text-gray-500">{filteredResults.length} արդյունք</span>
          </div>

          <div className="rounded-2xl border border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-bg/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold"><i className="fa-solid fa-filter text-brand-500 mr-2"></i>Ֆիլտրեր</h3>
              <button
                type="button"
                disabled={!hasFilters}
                onClick={() => { setStudentSearch(''); setTestSearch(''); setTeacherSearch(''); }}
                className="text-xs font-semibold text-brand-600 dark:text-brand-400 disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                Մաքրել ֆիլտրերը
              </button>
            </div>
            <div className="grid md:grid-cols-3 gap-3">
              <label className="text-xs font-semibold text-gray-500 space-y-1">
                Ուսանող
                <input
                  type="search"
                  list="admin-student-options"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Գրեք կամ ընտրեք անունը"
                  className="w-full bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm font-normal text-gray-800 dark:text-gray-100"
                />
                <datalist id="admin-student-options">
                  {studentOptions.map((name) => <option key={name} value={name} />)}
                </datalist>
              </label>
              <label className="text-xs font-semibold text-gray-500 space-y-1">
                Թեստ
                <input
                  type="search"
                  list="admin-test-options"
                  value={testSearch}
                  onChange={(e) => setTestSearch(e.target.value)}
                  placeholder="Գրեք կամ ընտրեք թեստը"
                  className="w-full bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm font-normal text-gray-800 dark:text-gray-100"
                />
                <datalist id="admin-test-options">
                  {testOptions.map((name) => <option key={name} value={name} />)}
                </datalist>
              </label>
              <label className="text-xs font-semibold text-gray-500 space-y-1">
                Դասախոս
                <input
                  type="search"
                  list="admin-teacher-options"
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  placeholder="Գրեք կամ ընտրեք դասախոսին"
                  className="w-full bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm font-normal text-gray-800 dark:text-gray-100"
                />
                <datalist id="admin-teacher-options">
                  {teacherOptions.map((name) => <option key={name} value={name} />)}
                </datalist>
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card overflow-hidden">
            {filteredResults.length === 0 ? (
              <p className="p-8 text-center text-sm text-gray-500">
                {results.length ? 'Այս ֆիլտրերով արդյունք չի գտնվել։' : 'Արդյունքներ դեռ չկան։'}
              </p>
            ) : (
              <>
                <div className="space-y-3 p-3 md:hidden">
                  {filteredResults.map((result) => (
                    <article key={result.id} className="rounded-xl border border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-bg/50 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-bold break-words">{result.studentName}</h3>
                          <p className="mt-1 text-xs text-gray-500 break-words">{result.subjectName}</p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-brand-500/10 px-2.5 py-1 text-xs font-bold text-brand-600 dark:text-brand-400">
                          {result.score}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 dark:border-dark-border pt-3 text-xs">
                        <span className="min-w-0 break-words text-gray-600 dark:text-gray-300">{result.teacherName}</span>
                        <span className="text-gray-500">{formatDateTime(result.date)}</span>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-gray-500 bg-gray-50 dark:bg-dark-bg/50">
                    <tr>
                      <th className="p-3">Ուսանող</th>
                      <th className="p-3">Թեստ</th>
                      <th className="p-3">Դասախոս</th>
                      <th className="p-3">Հավաքած միավոր</th>
                      <th className="p-3">Ամսաթիվ և ժամ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-dark-border">
                    {filteredResults.map((result) => (
                      <tr key={result.id}>
                        <td className="p-3 font-medium whitespace-nowrap">{result.studentName}</td>
                        <td className="p-3">{result.subjectName}</td>
                        <td className="p-3">{result.teacherName}</td>
                        <td className="p-3 font-semibold whitespace-nowrap">{result.score}</td>
                        <td className="p-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(result.date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
