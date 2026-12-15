import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { auth } from '../auth';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { NOTO_ARMENIAN_BASE64 } from '../utils/fonts';
import { formatDate, formatDateTime, formatTime } from '../utils/date';
import { useFeedback } from '../components/FeedbackProvider';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
const getPageSizeKey = () => `eduexam.results.pageSize.${auth.getUser()?.username || 'teacher'}`;
const getInitialPageSize = () => {
  try {
    const savedSize = Number(localStorage.getItem(getPageSizeKey()));
    return PAGE_SIZE_OPTIONS.includes(savedSize) ? savedSize : 20;
  } catch {
    return 20;
  }
};

function DateFilterInput({ label, value, onChange }) {
  const dateInputRef = useRef(null);
  const openDatePicker = () => {
    const dateInput = dateInputRef.current;
    if (!dateInput) return;
    if (typeof dateInput.showPicker === 'function') dateInput.showPicker();
    else dateInput.click();
  };

  return (
    <label className="block text-[10px] text-gray-500 uppercase font-bold">
      <span className="block mb-1">{label}</span>
      <span className="relative block">
        <input
          type="text"
          readOnly
          value={value ? formatDate(value) : ''}
          placeholder="ՕՕ/ԱԱ/ՏՏՏՏ"
          onClick={openDatePicker}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openDatePicker();
            }
          }}
          aria-label={`${label}՝ օր/ամիս/տարի`}
          className="w-[145px] bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg pl-3 pr-9 py-1.5 text-xs text-gray-800 dark:text-gray-200 cursor-pointer"
        />
        <button
          type="button"
          onClick={openDatePicker}
          aria-label={`Ընտրել ${label.toLowerCase()}`}
          className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md text-gray-500 hover:bg-gray-200 dark:hover:bg-dark-card"
        >
          <i className="fa-regular fa-calendar"></i>
        </button>
        <input
          ref={dateInputRef}
          type="date"
          lang="en-GB"
          value={value}
          onChange={onChange}
          tabIndex={-1}
          aria-hidden="true"
          className="absolute right-0 top-0 w-8 h-full opacity-0 cursor-pointer"
        />
      </span>
    </label>
  );
}

export default function AdminResults({ onResultsViewed }) {
  const { notify, confirm } = useFeedback();
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [uniqueGroups, setUniqueGroups] = useState([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(getInitialPageSize);
  const [totalResults, setTotalResults] = useState(0);
  const [pageCount, setPageCount] = useState(0);
  const [groupStats, setGroupStats] = useState({ total: 0, passed: 0, pending: 0, newCount: 0 });

  const [filterSubject, setFilterSubject] = useState('all');
  const [filterGroup, setFilterGroup] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterArchive, setFilterArchive] = useState('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [grading, setGrading] = useState(false);
  const loadRequestId = useRef(0);
  const groupsLoaded = useRef(false);

  const getResultFilters = () => {
    const filters = {
      search: searchQuery,
      subjectId: filterSubject,
      group: filterGroup,
      status: filterStatus,
      archive: filterArchive,
    };
    if (filterStartDate) filters.from = new Date(`${filterStartDate}T00:00:00`).toISOString();
    if (filterEndDate) {
      const endDate = new Date(`${filterEndDate}T00:00:00`);
      endDate.setDate(endDate.getDate() + 1);
      filters.before = endDate.toISOString();
    }
    return filters;
  };

  const load = async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    try { 
      const data = await api.getResultsPage({
        ...getResultFilters(),
        page,
        pageSize,
        includeGroups: !groupsLoaded.current,
      });
      if (requestId !== loadRequestId.current) return;
      setResults(data.results);
      if (data.groups) {
        setUniqueGroups(data.groups);
        groupsLoaded.current = true;
      }
      setTotalResults(data.total);
      setPageCount(data.pageCount);
      setGroupStats(data.stats);
      if (data.page !== page) {
        setSelectedIds([]);
        setPage(data.page);
      }
      const visibleNewIds = data.results
        .filter(r => r.isNew && (filterArchive === 'archived' ? r.isArchived : !r.isArchived))
        .map(r => r.id);
      if (visibleNewIds.length) {
        try {
          for (let index = 0; index < visibleNewIds.length; index += 1000) {
            await api.markResultsViewed(visibleNewIds.slice(index, index + 1000));
          }
          if (requestId === loadRequestId.current) onResultsViewed?.();
        } catch (e) {
          if (requestId === loadRequestId.current) notify(e.message);
        }
      }
    }
    catch (e) {
      if (requestId === loadRequestId.current) notify(e.message);
    }
    finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(load, searchQuery ? 250 : 0);
    return () => window.clearTimeout(timeoutId);
  }, [page, pageSize, filterSubject, filterGroup, filterStatus, filterArchive, filterStartDate, filterEndDate, searchQuery]);

  useEffect(() => {
    api.getSubjects().then(setSubjects).catch((error) => notify(error.message));
  }, []);

  useEffect(() => {
    if (!detail) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setDetail(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [detail]);

  const handleArchive = async (id, currentStatus) => {
    try { await api.archiveResult(id, !currentStatus); setSelectedIds([]); load(); }
    catch (e) { notify(e.message); }
  };

  const handleDelete = async (id, studentName) => {
    if (!await confirm(`Ջնջե՞լ ${studentName}-ի այս արդյունքը:`, { confirmLabel: 'Ջնջել' })) return;
    try { await api.deleteResult(id); setSelectedIds([]); load(); }
    catch (e) { notify(e.message); }
  };

  const toggleSelectAll = () => {
    const pageIds = results.map(r => r.id);
    const allSelected = pageIds.length > 0 && pageIds.every(id => selectedIds.includes(id));
    setSelectedIds((previous) => allSelected
      ? previous.filter(id => !pageIds.includes(id))
      : [...new Set([...previous, ...pageIds])]);
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const bulkDelete = async () => {
    if (!await confirm(`Ջնջե՞լ ընտրված ${selectedIds.length} արդյունքները:`, { confirmLabel: 'Ջնջել' })) return;
    setLoading(true);
    try {
      await Promise.all(selectedIds.map(id => api.deleteResult(id)));
      setSelectedIds([]); load();
    } catch (e) { notify(e.message); setLoading(false); }
  };

  const bulkArchive = async () => {
    setLoading(true);
    try {
      await Promise.all(selectedIds.map(id => {
        const res = results.find(r => r.id === id);
        return api.archiveResult(id, !res.isArchived);
      }));
      setSelectedIds([]); load();
    } catch (e) { notify(e.message); setLoading(false); }
  };

  // ✅ Excel ներբեռնում (յուրաքանչյուր տողի համար)
  const exportExcel = async () => {
    let dataToExport;
    try {
      dataToExport = selectedIds.length > 0
        ? results.filter(r => selectedIds.includes(r.id))
        : await api.getResultsExport(getResultFilters());
    } catch (e) {
      return notify(e.message);
    }
    if (!dataToExport.length) return notify('Արդյունքներ չկան', 'warning');
    
    const data = dataToExport.map((r, i) => ({
      '№': i + 1, 'Ուսանող': r.studentName, 'Խումբ': r.studentGroup, 'Առարկա': r.subjectName,
      'Միավոր': r.score, 'Տոկոս': `${r.percentage}%`, 
      'Կարգավիճակ': r.isArchived ? 'Արխիվ' : r.needsGrading ? 'Սպասում է' : r.passed ? 'Անցել է' : 'Չի անցել',
      'Խախտումներ': r.violations || 0,
      'Ամսաթիվ': formatDate(r.date),
      'Ժամ': formatTime(r.date),
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Արդյունքներ');
    XLSX.writeFile(wb, `SmartExam_Results_${formatDate(new Date()).replace(/\//g, '-')}.xlsx`);
  };

  // ✅ PDF ներբեռնում (ընդհանուր աղյուսակի)
  const exportPDF = async () => {
    let dataToExport;
    try {
      dataToExport = selectedIds.length > 0
        ? results.filter(r => selectedIds.includes(r.id))
        : await api.getResultsExport(getResultFilters());
    } catch (e) {
      return notify(e.message);
    }
    if (!dataToExport.length) return notify('Արդյունքներ չկան', 'warning');

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    doc.addFileToVFS('NotoSansArmenian.ttf', NOTO_ARMENIAN_BASE64);
    doc.addFont('NotoSansArmenian.ttf', 'NotoSansArmenian', 'normal');
    doc.setFont('NotoSansArmenian');
    doc.setFontSize(18);
    doc.text('SmartExam — Արդյունքներ', 14, 16);
    doc.setFontSize(10);
    doc.text(`Արտահանման ամսաթիվ: ${formatDateTime(new Date())}`, 14, 23);
    
    autoTable(doc, {
      startY: 30,
      head: [['№', 'Ուսանող', 'Խումբ', 'Առարկա', 'Միավոր', 'Տոկոս', 'Կարգավիճակ', 'Խախտ.', 'Ամսաթիվ', 'Ժամ']],
      body: dataToExport.map((r, i) => [i + 1, r.studentName, r.studentGroup, r.subjectName, r.score, `${r.percentage}%`, r.needsGrading ? 'Սպասում է' : r.passed ? 'Անցել է' : 'Չի անցել', r.violations || 0, formatDate(r.date), formatTime(r.date)]),
      styles: { font: 'NotoSansArmenian', fontSize: 8 },
      headStyles: { fillColor: [22, 163, 74], font: 'NotoSansArmenian' },
      bodyStyles: { font: 'NotoSansArmenian' },
    });
    doc.save(`SmartExam_Results_${formatDate(new Date()).replace(/\//g, '-')}.pdf`);
  };

  const handleGrade = async (resultId, questionId, earnedPoints, maxPoints) => {
    const safePoints = Math.min(Number(earnedPoints), maxPoints);
    setGrading(true);
    try {
      await api.gradeResult(resultId, questionId, safePoints);
      const updatedAnswers = detail.answers.map(a => 
        a.questionId === questionId ? { ...a, earnedPoints: safePoints, isCorrect: safePoints >= a.points } : a
      );
      const stillNeedsGrading = updatedAnswers.some(a => a.type === 'text' && (a.earnedPoints === undefined || a.earnedPoints === null));
      setDetail({ ...detail, answers: updatedAnswers, needsGrading: stillNeedsGrading });
      load(); 
    } catch (e) { notify(e.message); }
    finally { setGrading(false); }
  };

  const filteredResults = results;
  const newResultCount = groupStats.newCount;
  const detailAnswers = detail?.answers || [];
  const detailPendingCount = detailAnswers.filter(a => a.type === 'text' && a.earnedPoints == null).length;
  const detailCorrectCount = detailAnswers.filter(a => a.type === 'text'
    ? a.earnedPoints != null && a.earnedPoints >= a.points
    : a.isCorrect).length;
  const changeFilter = (setter) => (event) => {
    setter(event.target.value);
    setPage(1);
    setSelectedIds([]);
  };
  const changePageSize = (event) => {
    const nextSize = Number(event.target.value);
    if (!PAGE_SIZE_OPTIONS.includes(nextSize)) return;
    setPageSize(nextSize);
    setPage(1);
    setSelectedIds([]);
    try {
      localStorage.setItem(getPageSizeKey(), String(nextSize));
    } catch (error) {
      console.error('Չհաջողվեց պահպանել արդյունքների էջի չափը:', error);
    }
  };
  const changePage = (nextPage) => {
    setSelectedIds([]);
    setPage(nextPage);
  };

  const downloadStudentPDF = (studentDetail) => {
    const doc = new jsPDF();
    doc.addFileToVFS('NotoSansArmenian.ttf', NOTO_ARMENIAN_BASE64);
    doc.addFont('NotoSansArmenian.ttf', 'NotoSansArmenian', 'normal');
    doc.setFont('NotoSansArmenian');
    doc.setFontSize(18);
    doc.text('SmartExam — Արդյունքի Թերթիկ', 14, 16);
    doc.setFontSize(10);
    doc.text(`Ուսանող: ${studentDetail.studentName} (${studentDetail.studentGroup})`, 14, 25);
    doc.text(`Առարկա: ${studentDetail.subjectName}`, 14, 30);
    doc.text(`Ամսաթիվ: ${formatDateTime(studentDetail.date)}`, 14, 35);
    doc.text(`Միավոր: ${studentDetail.score} (${studentDetail.percentage}%)`, 14, 40);
    if (studentDetail.studentEmail) doc.text(`Email: ${studentDetail.studentEmail}`, 14, 45);
    
    if (studentDetail.answers && Array.isArray(studentDetail.answers)) {
      autoTable(doc, {
        startY: 55,
        head: [['#', 'Հարց', 'Ուսանողի պատասխանը', 'Ճիշտ պատասխանը', 'Միավոր']],
        body: studentDetail.answers.map((a, i) => [
          i + 1, a.text, 
          a.type === 'text' ? (a.selected || '—') : (a.selected !== null && a.options && a.options[a.selected] ? a.options[a.selected] : '—'),
          a.type === 'text' ? '—' : (a.options && a.options[a.correct] ? a.options[a.correct] : '—'),
          a.type === 'text' ? `${a.earnedPoints ?? 0}/${a.points}` : (a.isCorrect ? `✅ ${a.points}` : `❌ 0`)
        ]),
        styles: { font: 'NotoSansArmenian', fontSize: 8 },
        headStyles: { fillColor: [22, 163, 74], font: 'NotoSansArmenian' },
        bodyStyles: { font: 'NotoSansArmenian' },
      });
    }
    doc.save(`${studentDetail.studentName}_${studentDetail.subjectName}.pdf`);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-4">
      
      <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between shadow-sm">
        <div className="flex flex-wrap gap-3 items-center flex-1">
          <div>
            <label className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Որոնում</label>
            <input value={searchQuery} onChange={changeFilter(setSearchQuery)} placeholder="Ուսանողի անուն..." className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-1.5 text-xs text-gray-800 dark:text-gray-200 w-40" />
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Առարկա</label>
            <select value={filterSubject} onChange={changeFilter(setFilterSubject)} className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-1.5 text-xs">
              <option value="all">Բոլորը</option>
              {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Խումբ</label>
            <select value={filterGroup} onChange={changeFilter(setFilterGroup)} className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-1.5 text-xs">
              <option value="all">Բոլորը</option>
              {uniqueGroups.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Կարգավիճակ</label>
            <select value={filterStatus} onChange={changeFilter(setFilterStatus)} className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-1.5 text-xs">
              <option value="all">Բոլորը</option>
              <option value="passed">Անցած</option>
              <option value="failed">Չանցած</option>
              <option value="pending">Սպասում է</option>
            </select>
          </div>
          <DateFilterInput label="Ամսաթվից" value={filterStartDate} onChange={changeFilter(setFilterStartDate)} />
          <DateFilterInput label="Մինչև ամսաթիվ" value={filterEndDate} onChange={changeFilter(setFilterEndDate)} />
          {(filterStartDate || filterEndDate) && (
            <button
              onClick={() => { setFilterStartDate(''); setFilterEndDate(''); setPage(1); setSelectedIds([]); }}
              className="self-end px-2.5 py-1.5 rounded-lg text-xs font-semibold text-gray-500 hover:bg-gray-100 dark:hover:bg-dark-bg"
              title="Մաքրել ամսաթվի ֆիլտրը"
            >
              <i className="fa-solid fa-xmark mr-1"></i>Մաքրել
            </button>
          )}
          <div>
            <label className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Պահոց</label>
            <select value={filterArchive} onChange={changeFilter(setFilterArchive)} className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-1.5 text-xs">
              <option value="active">Ակտիվ</option>
              <option value="archived">Արխիվ</option>
            </select>
          </div>
        </div>
        
        {/* ✅ ԱՅՍՏԵՂ Է ՓՈՓՈԽՎԵԼԸ. Թարմացնելու փոխարեն Excel և PDF */}
        <div className="flex gap-2">
          <button onClick={exportExcel} className="bg-emerald-600 text-white text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-1">
            <i className="fa-solid fa-file-excel"></i> Excel
          </button>
          <button onClick={exportPDF} className="bg-red-600 text-white text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-1">
            <i className="fa-solid fa-file-pdf"></i> PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12"><i className="fa-solid fa-spinner fa-spin text-4xl text-brand-500"></i></div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 rounded-2xl p-4 text-center">
              <p className="text-xs text-blue-600 dark:text-blue-400 uppercase font-bold">Ընդհանուր</p>
              <h3 className="text-2xl font-bold text-blue-700 dark:text-blue-300">{groupStats.total}</h3>
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-2xl p-4 text-center">
              <p className="text-xs text-emerald-600 dark:text-emerald-400 uppercase font-bold">Անցածներ</p>
              <h3 className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{groupStats.passed}</h3>
            </div>
            <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-2xl p-4 text-center">
              <p className="text-xs text-amber-600 dark:text-amber-400 uppercase font-bold">Սպասում է</p>
              <h3 className="text-2xl font-bold text-amber-700 dark:text-amber-300">{groupStats.pending}</h3>
            </div>
            <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 rounded-2xl p-4 text-center">
              <p className="text-xs text-rose-600 dark:text-rose-400 uppercase font-bold">Նոր արդյունքներ</p>
              <h3 className="text-2xl font-bold text-rose-700 dark:text-rose-300">{newResultCount}</h3>
            </div>
          </div>

          {selectedIds.length > 0 && (
            <div className="bg-brand-500/10 border border-brand-500/30 rounded-xl p-3 flex items-center justify-between">
              <span className="text-sm font-bold text-brand-600 dark:text-brand-400">Ընտրված է {selectedIds.length} արդյունք</span>
              <div className="flex gap-2">
                <button onClick={bulkArchive} className="bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">Արխիվ</button>
                <button onClick={bulkDelete} className="bg-red-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg">Ջնջել</button>
              </div>
            </div>
          )}

          <div className="space-y-3 md:hidden">
            {filteredResults.length === 0 ? (
              <div className="rounded-2xl border border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card p-8 text-center text-sm text-gray-400">
                Այս ֆիլտրերով արդյունքներ չեն գտնվել։
              </div>
            ) : filteredResults.map((r) => (
              <article key={r.id} className={`rounded-2xl border border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card p-4 ${selectedIds.includes(r.id) ? 'ring-2 ring-brand-500/30' : ''}`}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(r.id)}
                    onChange={() => toggleSelect(r.id)}
                    aria-label={`Ընտրել ${r.studentName}-ի արդյունքը`}
                    className="mt-1 accent-brand-500 w-5 h-5 shrink-0 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-gray-900 dark:text-white break-words">{r.studentName}</h3>
                      {r.isNew && <span className="bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2 py-0.5 rounded-full text-[10px] font-bold">Նոր</span>}
                    </div>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 break-words">{r.subjectName}</p>
                  </div>
                  {r.needsGrading ? (
                    <span className="shrink-0 bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-1 rounded-lg text-[10px] font-bold">Ստուգում</span>
                  ) : (
                    <span className={`shrink-0 px-2 py-1 rounded-lg text-[10px] font-bold ${r.passed ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>
                      {r.passed ? 'Անցել' : 'Չի անցել'}
                    </span>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase font-bold text-gray-400">Խումբ</p>
                    <p className="mt-0.5 break-words text-gray-700 dark:text-gray-300">{r.studentGroup || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-gray-400">Միավոր</p>
                    <p className="mt-0.5 font-bold text-gray-800 dark:text-gray-200">{r.score} ({r.percentage}%)</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-gray-400">Ամսաթիվ / ժամ</p>
                    <p className="mt-0.5 text-gray-700 dark:text-gray-300">{formatDate(r.date)} · {formatTime(r.date)}</p>
                  </div>
                  {r.studentEmail && (
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase font-bold text-gray-400">Email</p>
                      <p className="mt-0.5 break-all text-gray-700 dark:text-gray-300">{r.studentEmail}</p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex justify-end gap-1 border-t border-gray-100 dark:border-dark-border pt-3">
                  <button onClick={() => setDetail(r)} aria-label="Դիտել արդյունքը" title="Դիտել" className="min-h-10 min-w-10 rounded-xl text-blue-500 hover:bg-blue-500/10"><i className="fa-solid fa-eye"></i></button>
                  <button onClick={() => downloadStudentPDF(r)} aria-label="Ներբեռնել PDF" title="Ներբեռնել PDF" className="min-h-10 min-w-10 rounded-xl text-red-500 hover:bg-red-500/10"><i className="fa-solid fa-file-pdf"></i></button>
                  <button onClick={() => handleArchive(r.id, r.isArchived)} aria-label={r.isArchived ? 'Վերականգնել արդյունքը' : 'Արխիվացնել արդյունքը'} title={r.isArchived ? 'Վերականգնել' : 'Արխիվացնել'} className={`min-h-10 min-w-10 rounded-xl hover:bg-gray-100 dark:hover:bg-dark-bg ${r.isArchived ? 'text-emerald-500' : 'text-amber-500'}`}><i className={`fa-solid ${r.isArchived ? 'fa-box-open' : 'fa-box-archive'}`}></i></button>
                  <button onClick={() => handleDelete(r.id, r.studentName)} aria-label="Ջնջել արդյունքը" title="Ջնջել" className="min-h-10 min-w-10 rounded-xl text-red-500 hover:bg-red-500/10"><i className="fa-solid fa-trash-can"></i></button>
                </div>
              </article>
            ))}
          </div>

          <div className="hidden md:block bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-200 dark:border-dark-border text-xs uppercase text-gray-500">
                  <th className="py-3 px-3 w-10">
                    <input type="checkbox" checked={results.length > 0 && results.every(r => selectedIds.includes(r.id))} onChange={toggleSelectAll} className="accent-brand-500 w-4 h-4 cursor-pointer" />
                  </th>
                  <th className="py-3 px-3">Ուսանող</th>
                  <th className="py-3 px-3">Խումբ</th>
                  <th className="py-3 px-3">Առարկա</th>
                  <th className="py-3 px-3 whitespace-nowrap">Ամսաթիվ / ժամ</th>
                  <th className="py-3 px-3">Միավոր</th>
                  <th className="py-3 px-3">Կարգավիճակ</th>
                  <th className="py-3 px-3">Email</th>
                  <th className="py-3 px-3 text-right">Գործողություն</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-dark-border text-sm">
                {filteredResults.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-sm text-gray-400">
                      Այս ֆիլտրերով արդյունքներ չեն գտնվել։
                    </td>
                  </tr>
                )}
                {filteredResults.map((r) => (
                  <tr key={r.id} className={`hover:bg-gray-50 dark:hover:bg-dark-bg/40 ${selectedIds.includes(r.id) ? 'bg-brand-50 dark:bg-brand-500/5' : ''}`}>
                    <td className="py-3 px-3">
                      <input type="checkbox" checked={selectedIds.includes(r.id)} onChange={() => toggleSelect(r.id)} className="accent-brand-500 w-4 h-4 cursor-pointer" />
                    </td>
                    <td className="py-3 px-3 font-bold text-gray-800 dark:text-gray-200">
                      {r.studentName}
                      {r.isNew && <span className="ml-2 bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2 py-0.5 rounded-full text-[10px] font-bold">Նոր</span>}
                    </td>
                    <td className="py-3 px-3 text-gray-600 dark:text-gray-400">{r.studentGroup}</td>
                    <td className="py-3 px-3 text-gray-600 dark:text-gray-400">{r.subjectName}</td>
                    <td className="py-3 px-3 text-gray-600 dark:text-gray-400 whitespace-nowrap">
                      <div>{formatDate(r.date)}</div>
                      <div className="text-[11px] text-gray-400">{formatTime(r.date)}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-gray-800 dark:text-gray-200">{r.score} <span className="text-xs text-blue-500 font-normal">({r.percentage}%)</span></td>
                    <td className="py-3 px-3">
                      {r.needsGrading ? <span className="bg-amber-500/10 text-amber-500 px-2 py-1 rounded-lg text-xs font-bold">Ստուգում</span> : <span className={`px-2 py-1 rounded-lg text-xs font-bold ${r.passed ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'}`}>{r.passed ? 'Անցել' : 'Չի անցել'}</span>}
                    </td>
                    <td className="py-3 px-3 text-gray-500 text-xs">{r.studentEmail || '—'}</td>
                    <td className="py-3 px-3 text-right space-x-1">
                      <button onClick={() => setDetail(r)} className="text-blue-500 p-2 hover:bg-blue-500/10 rounded-lg"><i className="fa-solid fa-eye"></i></button>
                      <button onClick={() => downloadStudentPDF(r)} className="text-red-500 p-2 hover:bg-red-500/10 rounded-lg"><i className="fa-solid fa-file-pdf"></i></button>
                      <button onClick={() => handleArchive(r.id, r.isArchived)} className={`p-2 rounded-lg ${r.isArchived ? 'text-emerald-500' : 'text-amber-500'}`}><i className={`fa-solid ${r.isArchived ? 'fa-box-open' : 'fa-box-archive'}`}></i></button>
                      <button onClick={() => handleDelete(r.id, r.studentName)} className="text-red-500 p-2 hover:bg-red-500/10 rounded-lg"><i className="fa-solid fa-trash-can"></i></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Ցուցադրվում է {totalResults ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, totalResults)}՝ {totalResults} արդյունքից
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-gray-500">
                Մեկ էջում
                <select
                  value={pageSize}
                  onChange={changePageSize}
                  className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-2 py-1.5 text-xs text-gray-800 dark:text-gray-200"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              <button
                onClick={() => changePage(page - 1)}
                disabled={page <= 1}
                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-dark-border text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-dark-bg disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <i className="fa-solid fa-chevron-left mr-1"></i>Նախորդ
              </button>
              <span className="text-xs text-gray-600 dark:text-gray-300 min-w-16 text-center">
                {page} / {Math.max(pageCount, 1)}
              </span>
              <button
                onClick={() => changePage(page + 1)}
                disabled={pageCount === 0 || page >= pageCount}
                className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-dark-border text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-dark-bg disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Հաջորդ<i className="fa-solid fa-chevron-right ml-1"></i>
              </button>
            </div>
          </div>
        </>
      )}

      {detail && (
        <div
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setDetail(null)}
          role="presentation"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="result-detail-title"
            className="bg-gray-50 dark:bg-dark-bg w-full max-w-5xl h-[96vh] sm:h-auto sm:max-h-[92vh] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-gray-200 dark:border-dark-border"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="shrink-0 bg-white dark:bg-dark-card border-b border-gray-200 dark:border-dark-border px-4 sm:px-6 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="hidden sm:flex w-11 h-11 shrink-0 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
                    <i className="fa-solid fa-clipboard-check text-lg"></i>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 id="result-detail-title" className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white truncate">
                        {detail.studentName}
                      </h2>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        detail.needsGrading
                          ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : detail.passed
                            ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                      }`}>
                        {detail.needsGrading ? 'Սպասում է ստուգման' : detail.passed ? 'Անցել է' : 'Չի անցել'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 truncate">
                      {detail.subjectName} · {detail.studentGroup || 'Խումբ նշված չէ'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => downloadStudentPDF(detail)}
                    className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 dark:border-dark-border text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-dark-bg text-xs font-semibold transition-colors"
                  >
                    <i className="fa-solid fa-file-pdf text-red-500"></i> Ներբեռնել PDF
                  </button>
                  <button
                    onClick={() => setDetail(null)}
                    aria-label="Փակել"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100 dark:hover:bg-dark-bg transition-colors"
                  >
                    <i className="fa-solid fa-xmark text-lg"></i>
                  </button>
                </div>
              </div>
            </header>

            <div className="overflow-y-auto p-4 sm:p-6 space-y-6">
              <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className={`md:col-span-1 rounded-2xl p-5 text-white shadow-sm ${
                  detail.needsGrading
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                    : detail.passed
                      ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
                      : 'bg-gradient-to-br from-rose-500 to-red-600'
                }`}>
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-xs font-semibold text-white/80 uppercase tracking-wide">Արդյունք</p>
                      <p className="text-4xl font-black mt-2">{detail.percentage}<span className="text-2xl">%</span></p>
                      <p className="text-sm text-white/90 mt-1">{detail.score} միավոր</p>
                    </div>
                    <i className={`fa-solid ${detail.needsGrading ? 'fa-hourglass-half' : detail.passed ? 'fa-circle-check' : 'fa-circle-xmark'} text-2xl text-white/80`}></i>
                  </div>
                  <div className="mt-4 h-2 rounded-full bg-black/15 overflow-hidden">
                    <div className="h-full rounded-full bg-white/90 transition-all" style={{ width: `${Math.min(100, Math.max(0, Number(detail.percentage) || 0))}%` }}></div>
                  </div>
                </div>

                <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-4">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center mb-3"><i className="fa-solid fa-users"></i></div>
                    <p className="text-[11px] text-gray-500 uppercase font-bold">Խումբ</p>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white mt-1 break-words">{detail.studentGroup || '—'}</p>
                  </div>
                  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-4">
                    <div className="w-8 h-8 rounded-xl bg-violet-500/10 text-violet-500 flex items-center justify-center mb-3"><i className="fa-solid fa-calendar-days"></i></div>
                    <p className="text-[11px] text-gray-500 uppercase font-bold">Ամսաթիվ</p>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white mt-1">{formatDate(detail.date)}</p>
                    <p className="text-[11px] text-gray-500">{formatTime(detail.date)}</p>
                  </div>
                  <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-4 col-span-2 sm:col-span-1">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-3"><i className="fa-solid fa-triangle-exclamation"></i></div>
                    <p className="text-[11px] text-gray-500 uppercase font-bold">Խախտումներ</p>
                    <p className="text-sm font-semibold text-gray-900 dark:text-white mt-1">{detail.violations || 0}</p>
                  </div>
                </div>
              </section>

              {detail.studentEmail && (
                <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 px-1">
                  <i className="fa-solid fa-envelope"></i>
                  <span>{detail.studentEmail}</span>
                </div>
              )}

              <section>
                <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-white">Պատասխանների վերլուծություն</h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {detailAnswers.length} հարց · {detailCorrectCount} ճիշտ{detailPendingCount > 0 ? ` · ${detailPendingCount} սպասում է ստուգման` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => downloadStudentPDF(detail)}
                    className="sm:hidden inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold"
                  >
                    <i className="fa-solid fa-file-pdf"></i> Ներբեռնել PDF
                  </button>
                </div>

                <div className="space-y-3">
                  {detailAnswers.length ? detailAnswers.map((a, i) => {
                    const awaitingGrade = a.type === 'text' && a.earnedPoints == null;
                    const isCorrect = a.type === 'text'
                      ? !awaitingGrade && a.earnedPoints >= a.points
                      : a.isCorrect;
                    const partialCredit = a.type === 'text' && !awaitingGrade && a.earnedPoints > 0 && a.earnedPoints < a.points;
                    const answerTone = awaitingGrade || partialCredit
                      ? 'border-amber-200 dark:border-amber-500/20'
                      : isCorrect
                        ? 'border-emerald-200 dark:border-emerald-500/20'
                        : 'border-red-200 dark:border-red-500/20';
                    const answerLabel = awaitingGrade
                      ? 'Սպասում է գնահատման'
                      : isCorrect
                        ? 'Ճիշտ պատասխան'
                        : a.type === 'text' && a.earnedPoints > 0
                          ? 'Մասնակի միավոր'
                          : 'Սխալ պատասխան';

                    return (
                      <article key={a.questionId || i} className={`bg-white dark:bg-dark-card border ${answerTone} rounded-2xl overflow-hidden`}>
                        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-4 border-b border-gray-100 dark:border-dark-border">
                          <div className="flex gap-3 min-w-0">
                            <span className="w-8 h-8 shrink-0 rounded-xl bg-gray-100 dark:bg-dark-bg flex items-center justify-center text-xs font-bold text-gray-600 dark:text-gray-300">{i + 1}</span>
                            <p className="text-sm font-semibold text-gray-900 dark:text-white leading-relaxed">{a.text}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              awaitingGrade || partialCredit
                                ? 'bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : isCorrect
                                  ? 'bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-100 dark:bg-red-500/15 text-red-700 dark:text-red-300'
                            }`}>
                              <i className={`fa-solid ${awaitingGrade ? 'fa-clock' : partialCredit ? 'fa-star-half-stroke' : isCorrect ? 'fa-check' : 'fa-xmark'}`}></i>
                              <span className="hidden sm:inline">{answerLabel}</span>
                              <span className="sm:hidden">{awaitingGrade ? 'Սպասում է' : partialCredit ? 'Մասնակի' : isCorrect ? 'Ճիշտ' : 'Սխալ'}</span>
                            </span>
                            <p className="text-[11px] text-gray-500 mt-1">
                              {a.earnedPoints != null ? a.earnedPoints : a.isCorrect ? a.points : 0} / {a.points} միավոր
                            </p>
                          </div>
                        </div>

                        <div className="p-4 sm:px-5">
                          {a.type === 'text' ? (
                            <div>
                              <p className="text-[10px] text-gray-500 uppercase font-bold mb-1.5">Ուսանողի պատասխանը</p>
                              <div className="bg-gray-50 dark:bg-dark-bg border border-gray-100 dark:border-dark-border rounded-xl p-3 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words">
                                {a.selected || <span className="text-gray-400 italic">Չի պատասխանել</span>}
                              </div>
                              {awaitingGrade ? (
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                  <label htmlFor={`grade-input-${a.questionId}`} className="text-xs font-semibold text-gray-600 dark:text-gray-300">Գնահատել՝ 0–{a.points}</label>
                                  <input
                                    type="number"
                                    min="0"
                                    max={a.points}
                                    step="0.5"
                                    id={`grade-input-${a.questionId}`}
                                    defaultValue={0}
                                    className="w-20 bg-white dark:bg-dark-bg border border-gray-200 dark:border-dark-border text-gray-900 dark:text-white rounded-lg px-2 py-1.5 text-sm text-center"
                                  />
                                  <button
                                    onClick={() => handleGrade(detail.id, a.questionId, document.getElementById(`grade-input-${a.questionId}`).value, a.points)}
                                    disabled={grading}
                                    className="px-3 py-1.5 text-xs font-bold bg-brand-600 hover:bg-brand-700 text-white rounded-lg disabled:opacity-50 transition-colors"
                                  >
                                    {grading ? <i className="fa-solid fa-spinner fa-spin"></i> : 'Պահպանել'}
                                  </button>
                                </div>
                              ) : (
                                <div className="mt-3 flex items-center gap-3">
                                  <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                                    Գնահատական՝ {a.earnedPoints} / {a.points}
                                  </span>
                                  <button
                                    onClick={() => {
                                      setDetail(prev => ({
                                        ...prev,
                                        needsGrading: true,
                                        answers: prev.answers.map(ans => ans.questionId === a.questionId ? { ...ans, earnedPoints: null } : ans)
                                      }));
                                    }}
                                    className="text-xs text-brand-600 dark:text-brand-400 hover:underline font-semibold"
                                  >
                                    <i className="fa-solid fa-pen mr-1"></i>Փոփոխել
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className={`rounded-xl p-3 border ${a.isCorrect ? 'bg-emerald-50 dark:bg-emerald-500/5 border-emerald-100 dark:border-emerald-500/15' : 'bg-red-50 dark:bg-red-500/5 border-red-100 dark:border-red-500/15'}`}>
                                <p className="text-[10px] text-gray-500 uppercase font-bold mb-1.5">Ուսանողի ընտրությունը</p>
                                <p className={`text-sm font-medium ${a.isCorrect ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                                  {typeof a.selected === 'number' && a.options?.[a.selected] ? a.options[a.selected] : 'Չի պատասխանել'}
                                </p>
                              </div>
                              <div className="rounded-xl p-3 border border-emerald-100 dark:border-emerald-500/15 bg-emerald-50 dark:bg-emerald-500/5">
                                <p className="text-[10px] text-gray-500 uppercase font-bold mb-1.5">Ճիշտ պատասխանը</p>
                                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                                  {a.options?.[a.correct] || '—'}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  }) : (
                    <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-8 text-center">
                      <i className="fa-regular fa-rectangle-list text-3xl text-gray-300 dark:text-gray-600"></i>
                      <p className="text-sm text-gray-500 mt-3">Այս արդյունքի համար պատասխաններ չկան։</p>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}