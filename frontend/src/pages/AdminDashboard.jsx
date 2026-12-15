import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import * as XLSX from "xlsx";
import SharePanel from "../components/SharePanel";
import { formatDate } from "../utils/date";
import { useFeedback } from "../components/FeedbackProvider";

const emptyForm = {
  type: "multiple_choice",
  text: "",
  options: ["", "", "", ""],
  correct: 0,
  points: 1,
};
const optLetters = ["A", "B", "C", "D"];

const toLocalDateTimeValue = (value) => {
  if (!value) return "";
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

const fromLocalDateTimeValue = (value) => value ? new Date(value).toISOString() : null;

function ExamPreview({ subject, questions, onClose }) {
  const [answers, setAnswers] = useState({});
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Թեստի նախադիտում">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-gray-50 dark:bg-dark-bg shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card p-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-500">ՆԱԽԱԴԻՏՈՒՄ՝ ՈՒՍԱՆՈՂԻ ՏԵՍՔՈՎ</p>
            <h2 className="truncate text-lg font-bold">{subject.name}</h2>
            <p className="text-xs text-gray-500">{subject.timerMinutes} րոպե · անցողիկ շեմ՝ {subject.passMarkPercent}% · {questions.length} հարց</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-dark-bg" aria-label="Փակել նախադիտումը">
            <i className="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>
        <div className="max-h-[calc(90vh-130px)] space-y-3 overflow-y-auto p-4">
          <div className="rounded-xl border border-brand-500/20 bg-brand-500/5 p-3 text-xs text-gray-600 dark:text-gray-300">
            Սա միայն նախադիտում է․ պատասխանները չեն ուղարկվի և արդյունք չի պահպանվի։
          </div>
          {!questions.length ? (
            <div className="rounded-xl bg-white dark:bg-dark-card p-8 text-center text-sm text-gray-500">Թեստում ակտիվ հարցեր դեռ չկան։</div>
          ) : questions.map((question, index) => (
            <section key={question.id} className="rounded-xl border border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card p-4">
              <p className="mb-3 text-sm font-semibold"><span className="mr-2 text-brand-500">{index + 1}.</span>{question.text}</p>
              {question.type === "text" ? (
                <textarea rows={3} value={answers[question.id] || ""} onChange={(e) => setAnswers((current) => ({ ...current, [question.id]: e.target.value }))} placeholder="Գրեք ձեր պատասխանը..." className="w-full rounded-lg border border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-bg p-3 text-sm" />
              ) : (
                <div className="space-y-2">
                  {(question.options || []).map((option, optionIndex) => (
                    <label key={optionIndex} className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 dark:border-dark-border p-2.5 text-sm hover:border-brand-400">
                      <input type="radio" name={`preview-${question.id}`} checked={answers[question.id] === optionIndex} onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))} className="accent-brand-500" />
                      <span className="font-bold text-gray-400">{optLetters[optionIndex]}.</span>{option}
                    </label>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
        <div className="flex justify-end border-t border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card p-3">
          <button onClick={onClose} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">Փակել նախադիտումը</button>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboard({ user }) {
  const { notify, confirm, prompt: askForValue } = useFeedback();
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [allQuestions, setAllQuestions] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [stats, setStats] = useState({
    courses: 0,
    tests: 0,
    questions: 0,
    students: 0,
  });

  const [loading, setLoading] = useState(true);
  const [qLoading, setQLoading] = useState(false);
  const [savingSubject, setSavingSubject] = useState(false);
  const [savingGroups, setSavingGroups] = useState(false);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [addingCourse, setAddingCourse] = useState(false);
  const [addingTest, setAddingTest] = useState(false);
  const [copyingQuestions, setCopyingQuestions] = useState(false);

  const [newCourseName, setNewCourseName] = useState("");
  const [newTestName, setNewTestName] = useState("");
  const [newTestCourseId, setNewTestCourseId] = useState("");
  const [expandedCourseId, setExpandedCourseId] = useState("");
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showTestForm, setShowTestForm] = useState(false);
  const [subjectForm, setSubjectForm] = useState(null);
  const [editingSubject, setEditingSubject] = useState(false);
  const [qForm, setQForm] = useState(emptyForm);
  const [editingQId, setEditingQId] = useState(null);

  const [showArchived, setShowArchived] = useState(false);
  const [selectedQIds, setSelectedQIds] = useState([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);

  const [subjectSearch, setSubjectSearch] = useState("");
  const [showQuestionCopy, setShowQuestionCopy] = useState(false);
  const [copySourceTestId, setCopySourceTestId] = useState("");
  const [selectedCopyQuestionIds, setSelectedCopyQuestionIds] = useState([]);
  const [previewOpen, setPreviewOpen] = useState(false);

  // ✅ Փակ/Բաց վիճակներ հարցերի և ֆորմի համար
  const [showQuestionForm, setShowQuestionForm] = useState(false);
  const [showQuestionsList, setShowQuestionsList] = useState(false);

  const editFormRef = useRef(null);
  const questionsSectionRef = useRef(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [courseRows, subs, grps, qs, rs] = await Promise.all([
        api.getCourses(),
        api.getSubjects(),
        api.getGroups(),
        api.getQuestions(),
        api.getResults(),
      ]);
      setCourses(courseRows);
      setSubjects(subs);
      setGroups(grps);
      setAllQuestions(qs);
      // if (subs.length > 0 && !selectedId) setSelectedId(subs[0].id);

      const uniqueStudents = new Set(rs.map((r) => r.studentName)).size;
      setStats({
        courses: courseRows.length,
        tests: subs.length,
        questions: qs.length,
        students: uniqueStudents,
      });
      setNewTestCourseId((current) => current || courseRows[0]?.id || "");
      setExpandedCourseId((current) => current || courseRows[0]?.id || "");
    } catch (e) {
      notify(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setShowQuestionCopy(false);
    setCopySourceTestId("");
    setSelectedCopyQuestionIds([]);
    setQLoading(true);
    api.getQuestions(selectedId).then((qs) => {
      setQuestions(qs);
      setAllQuestions((prev) => {
        const others = prev.filter((q) => q.subjectId !== selectedId);
        return [...others, ...qs];
      });
      setQLoading(false);
    });
    const s = subjects.find((x) => x.id === selectedId);
    if (s) {
      let parsedGroups = [];
      try {
        parsedGroups =
          typeof s.allowedGroups === "string"
            ? JSON.parse(s.allowedGroups)
            : s.allowedGroups || [];
      } catch (e) {}
      setSubjectForm({ ...s, allowedGroups: parsedGroups });
    }
    setEditingQId(null);
    setQForm(emptyForm);
    setSelectedQIds([]);
  }, [selectedId, subjects]);

  const getSubjectCounts = (subjectId) => {
    const subjQs = allQuestions.filter((q) => q.subjectId === subjectId);
    return {
      active: subjQs.filter((q) => q.isArchived !== 1).length,
      archived: subjQs.filter((q) => q.isArchived === 1).length,
      total: subjQs.length,
    };
  };

  const filteredSubjects = subjects
    .filter((s) => {
      const courseName = courses.find((course) => course.id === s.courseId)?.name || "";
      return `${courseName} ${s.name}`.toLowerCase().includes(subjectSearch.toLowerCase());
    })
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "hy"));

  const filteredCourses = courses
    .map((course) => ({
      ...course,
      tests: filteredSubjects.filter((test) => test.courseId === course.id),
    }))
    .filter((course) => course.tests.length > 0 || course.name.toLowerCase().includes(subjectSearch.toLowerCase()));
  const currentTest = subjects.find((subject) => subject.id === selectedId);
  const siblingTests = currentTest
    ? subjects.filter((subject) => subject.courseId === currentTest.courseId && subject.id !== currentTest.id)
    : [];
  const copySourceQuestions = allQuestions.filter((question) =>
    question.subjectId === copySourceTestId && question.isArchived !== 1);

  const displayedQuestions = questions.filter((q) =>
    showArchived ? q.isArchived === 1 : q.isArchived !== 1,
  );

  const toggleSelectAll = () => {
    if (selectedQIds.length === displayedQuestions.length) setSelectedQIds([]);
    else setSelectedQIds(displayedQuestions.map((q) => q.id));
  };

  const toggleSelectOne = (id) => {
    setSelectedQIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const bulkArchive = async () => {
    if (!await confirm(`Արխիվացնե՞լ ընտրված ${selectedQIds.length} հարցերը:`, { confirmLabel: 'Արխիվացնել', tone: 'primary' })) return;
    setBulkProcessing(true);
    try {
      await Promise.all(selectedQIds.map((id) => api.archiveQuestion(id)));
      const qs = await api.getQuestions(selectedId);
      setQuestions(qs);
      setAllQuestions((prev) => {
        const others = prev.filter((q) => q.subjectId !== selectedId);
        return [...others, ...qs];
      });
      setSelectedQIds([]);
    } catch (e) {
      notify(e.message);
    } finally {
      setBulkProcessing(false);
    }
  };

  const bulkRestore = async () => {
    if (!await confirm(`Վերականգնե՞լ ընտրված ${selectedQIds.length} հարցերը:`, { confirmLabel: 'Վերականգնել', tone: 'primary' }))
      return;
    setBulkProcessing(true);
    try {
      await Promise.all(selectedQIds.map((id) => api.restoreQuestion(id)));
      const qs = await api.getQuestions(selectedId);
      setQuestions(qs);
      setAllQuestions((prev) => {
        const others = prev.filter((q) => q.subjectId !== selectedId);
        return [...others, ...qs];
      });
      setSelectedQIds([]);
    } catch (e) {
      notify(e.message);
    } finally {
      setBulkProcessing(false);
    }
  };

  const bulkDelete = async () => {
    if (!await confirm(`Ջնջե՞լ ընտրված ${selectedQIds.length} հարցերը:`, { confirmLabel: 'Ջնջել' })) return;
    setBulkProcessing(true);
    try {
      await Promise.all(selectedQIds.map((id) => api.deleteQuestion(id)));
      const qs = await api.getQuestions(selectedId);
      setQuestions(qs);
      setAllQuestions((prev) => {
        const others = prev.filter((q) => q.subjectId !== selectedId);
        return [...others, ...qs];
      });
      setSelectedQIds([]);
    } catch (e) {
      notify(e.message);
    } finally {
      setBulkProcessing(false);
    }
  };

  const addCourse = async () => {
    if (!newCourseName.trim()) return;
    setAddingCourse(true);
    try {
      const course = await api.addCourse({ name: newCourseName });
      setNewCourseName("");
      setCourses((prev) => [...prev, course].sort((a, b) => a.name.localeCompare(b.name, "hy")));
      setNewTestCourseId(course.id);
      setExpandedCourseId(course.id);
      setStats((prev) => ({ ...prev, courses: prev.courses + 1 }));
      setShowCourseForm(false);
    } catch (e) {
      notify(e.message);
    } finally {
      setAddingCourse(false);
    }
  };

  const addTest = async () => {
    if (!newTestName.trim() || !newTestCourseId) return;
    setAddingTest(true);
    try {
      const test = await api.addSubject({ name: newTestName, courseId: newTestCourseId });
      setNewTestName("");
      setSubjects((prev) => [...prev, test].sort((a, b) => a.name.localeCompare(b.name, "hy")));
      setSelectedId(test.id);
      setExpandedCourseId(test.courseId);
      setStats((prev) => ({ ...prev, tests: prev.tests + 1 }));
      setShowQuestionForm(false);
      setShowQuestionsList(false);
      setShowTestForm(false);
    } catch (e) {
      notify(e.message);
    } finally {
      setAddingTest(false);
    }
  };

  const saveSubject = async () => {
    setSavingSubject(true);
    try {
      await api.updateSubject(selectedId, subjectForm);
      await loadData();
      setEditingSubject(false);
      notify("Պահպանվեց", 'success');
    } catch (e) {
      notify(e.message);
    } finally {
      setSavingSubject(false);
    }
  };

  const saveGroupsOnly = async () => {
    setSavingGroups(true);
    try {
      await api.updateSubject(selectedId, subjectForm);
      await loadData();
      notify("Խմբերը պահպանվեցին", 'success');
    } catch (e) {
      notify(e.message);
    } finally {
      setSavingGroups(false);
    }
  };

  const saveCourseName = async (courseId, name) => {
    try {
      const updated = await api.updateCourse(courseId, { name });
      setCourses((prev) => prev.map((course) => course.id === courseId ? { ...course, ...updated } : course));
    } catch (e) {
      notify(e.message);
    }
  };

  const copySelectedQuestions = async () => {
    if (!selectedCopyQuestionIds.length) return;
    setCopyingQuestions(true);
    try {
      const result = await api.copyQuestions(selectedId, selectedCopyQuestionIds);
      const qs = await api.getQuestions(selectedId);
      setQuestions(qs);
      setAllQuestions((prev) => [...prev.filter((q) => q.subjectId !== selectedId), ...qs]);
      setSelectedCopyQuestionIds([]);
      setShowQuestionCopy(false);
      notify(`Ավելացվեց ${result.added} հարց`, 'success');
    } catch (e) {
      notify(e.message);
    } finally {
      setCopyingQuestions(false);
    }
  };

  const toggleGroup = (groupName) => {
    setSubjectForm((prev) => {
      let currentGroups = prev.allowedGroups;
      if (!Array.isArray(currentGroups)) currentGroups = [];
      const newGroups = currentGroups.includes(groupName)
        ? currentGroups.filter((g) => g !== groupName)
        : [...currentGroups, groupName];
      return { ...prev, allowedGroups: newGroups };
    });
  };

  const deleteSubject = async () => {
    if (!await confirm("Ջնջե՞լ այս առարկան իր բոլոր հարցերով:", { confirmLabel: 'Ջնջել առարկան' })) return;
    try {
      await api.deleteSubject(selectedId);
      setSelectedId("");
      setQuestions([]);
      await loadData();
    } catch (e) {
      notify(e.message);
    }
  };

  const submitQuestion = async (e) => {
    e.preventDefault();
    if (!qForm.text.trim()) return notify("Լրացրեք հարցի տեքստը", 'warning');
    if (
      qForm.type === "multiple_choice" &&
      !qForm.options.every((o) => o.trim())
    )
      return notify("Լրացրեք բոլոր 4 տարբերակները", 'warning');

    setSavingQuestion(true);
    try {
      if (editingQId) {
        await api.updateQuestion(editingQId, qForm);
        setEditingQId(null);
      } else {
        await api.addQuestion({ ...qForm, subjectId: selectedId });
      }
      setQForm(emptyForm);
      const qs = await api.getQuestions(selectedId);
      setQuestions(qs);
      setAllQuestions((prev) => {
        const others = prev.filter((q) => q.subjectId !== selectedId);
        return [...others, ...qs];
      });
    } catch (e) {
      notify(e.message);
    } finally {
      setSavingQuestion(false);
    }
  };

  // ✅ Խմբագրելիս ֆորմը բացվում է, էջը չի բարձրանում
  const startEditQuestion = (q) => {
    setShowQuestionForm(true);
    setEditingQId(q.id);
    setQForm({
      type: q.type || "multiple_choice",
      text: q.text,
      options:
        q.options && q.options.length ? [...q.options] : ["", "", "", ""],
      correct: q.correct !== null ? q.correct : 0,
      points: q.points,
    });
    setTimeout(() => {
      editFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 100);
  };

  const deleteQuestion = async (id) => {
    if (!await confirm("Ջնջե՞լ այս հարցը:", { confirmLabel: 'Ջնջել հարցը' })) return;
    await api.deleteQuestion(id);
    const qs = await api.getQuestions(selectedId);
    setQuestions(qs);
    setAllQuestions((prev) => {
      const others = prev.filter((q) => q.subjectId !== selectedId);
      return [...others, ...qs];
    });
    setSelectedQIds((prev) => prev.filter((i) => i !== id));
  };

  const archiveQuestion = async (id) => {
    if (!await confirm("Արխիվացնե՞լ այս հարցը: Այն չի ցուցադրվի քննության ժամանակ:", { confirmLabel: 'Արխիվացնել', tone: 'primary' }))
      return;
    try {
      await api.archiveQuestion(id);
      const qs = await api.getQuestions(selectedId);
      setQuestions(qs);
      setAllQuestions((prev) => {
        const others = prev.filter((q) => q.subjectId !== selectedId);
        return [...others, ...qs];
      });
      setSelectedQIds((prev) => prev.filter((i) => i !== id));
    } catch (e) {
      notify(e.message);
    }
  };

  const restoreQuestion = async (id) => {
    try {
      await api.restoreQuestion(id);
      const qs = await api.getQuestions(selectedId);
      setQuestions(qs);
      setAllQuestions((prev) => {
        const others = prev.filter((q) => q.subjectId !== selectedId);
        return [...others, ...qs];
      });
      setSelectedQIds((prev) => prev.filter((i) => i !== id));
    } catch (e) {
      notify(e.message);
    }
  };

  const handleBulkImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: "binary" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws);

        const formatted = data.map((row) => {
          const isText = row["Տեսակ"] === "Տեքստ";
          return {
            type: isText ? "text" : "multiple_choice",
            text: row["Հարց"] || "Անանուն հարց",
            options: isText
              ? []
              : [
                  row["A"] || "",
                  row["B"] || "",
                  row["C"] || "",
                  row["D"] || "",
                ],
            correct: isText
              ? null
              : ["A", "B", "C", "D"].indexOf(row["Ճիշտ"] || "A"),
            points: Number(row["Միավոր"]) || 1,
          };
        });

        const res = await api.bulkImportQuestions(selectedId, formatted);
        notify(`Հաջողությամբ ավելացվեց ${res.added} հարց`, 'success');
        const qs = await api.getQuestions(selectedId);
        setQuestions(qs);
        setAllQuestions((prev) => {
          const others = prev.filter((q) => q.subjectId !== selectedId);
          return [...others, ...qs];
        });
      } catch (err) {
        notify(err.message);
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = null;
  };

  const exportQuestionsToExcel = () => {
    if (!selectedId) return notify("Ընտրեք առարկա", 'warning');
    const subject = subjects.find((s) => s.id === selectedId);
    if (!displayedQuestions.length)
      return notify("Արտահանելու հարցեր չկան", 'warning');

    const data = displayedQuestions.map((q) => ({
      "Տեսակ": q.type === "text" ? "Տեքստ" : "Ընտրովի",
      "Հարց": q.text,
      "A": q.type === "text" ? "" : q.options?.[0] || "",
      "B": q.type === "text" ? "" : q.options?.[1] || "",
      "C": q.type === "text" ? "" : q.options?.[2] || "",
      "D": q.type === "text" ? "" : q.options?.[3] || "",
      "Ճիշտ": q.type === "text" ? "" : ["A", "B", "C", "D"][q.correct] || "",
      "Միավոր": q.points || 1,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    const sheetName =
      (subject?.name || "Հարցեր").substring(0, 28).replace(/[*?:\\/\[\]]/g, "") || "Հարցեր";
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(
      wb,
      `${subject?.name || "Թեստ"}_հարցեր_${formatDate(new Date()).replace(/\//g, "-")}.xlsx`,
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-dark-bg">
        <i className="fa-solid fa-spinner fa-spin text-4xl text-brand-500"></i>
      </div>
    );
  }

  const currentCounts = selectedId
    ? getSubjectCounts(selectedId)
    : { active: 0, archived: 0, total: 0 };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
      {/* Վիճակագրություն */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: "Առարկաներ",
            val: stats.courses,
            icon: "fa-book",
            color: "blue",
          },
          {
            label: "Թեստեր",
            val: stats.tests,
            icon: "fa-file-circle-check",
            color: "purple",
          },
          {
            label: "Հարցեր",
            val: stats.questions,
            icon: "fa-clipboard-question",
            color: "emerald",
          },
          {
            label: "Ուսանողներ",
            val: stats.students,
            icon: "fa-users",
            color: "purple",
          },
        ].map((s, i) => (
          <div
            key={i}
            className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border p-4 rounded-2xl flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase">
                {s.label}
              </p>
              <h3 className="text-xl sm:text-2xl font-bold mt-1">{s.val}</h3>
            </div>
            <div
              className={`p-2.5 sm:p-3 bg-${s.color}-500/10 text-${s.color}-500 rounded-xl`}
            >
              <i className={`fa-solid ${s.icon} text-lg sm:text-2xl`}></i>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Ձախ — ԱՌԱՐԿԱՆԵՐ */}
        <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">
              <i className="fa-solid fa-folder-plus text-brand-500 mr-2"></i>
              Առարկաներ և թեստեր
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => { setShowCourseForm((open) => !open); setShowTestForm(false); }}
                className="rounded-lg border border-gray-200 dark:border-dark-border px-2.5 py-1.5 text-xs font-semibold hover:border-brand-400"
              >
                <i className="fa-solid fa-book-medical mr-1 text-brand-500"></i>Առարկա
              </button>
              <button
                onClick={() => { setShowTestForm((open) => !open); setShowCourseForm(false); }}
                disabled={!courses.length}
                className="rounded-lg bg-brand-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-40"
              >
                <i className="fa-solid fa-plus mr-1"></i>Թեստ
              </button>
              <label
                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer hover:bg-emerald-700"
                title="Ներմուծել Excel-ից ընտրված թեստ"
              >
                <i className="fa-solid fa-file-excel mr-1"></i>Import
                <input type="file" accept=".xlsx,.csv" onChange={handleBulkImport} className="hidden" disabled={!selectedId} />
              </label>
            </div>
          </div>

          <div className="relative">
            <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
            <input
              value={subjectSearch}
              onChange={(e) => setSubjectSearch(e.target.value)}
              placeholder="Փնտրել առարկա կամ թեստ..."
              className="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-brand-500"
            />
          </div>

          <details className="group rounded-xl border border-emerald-500/20 bg-emerald-500/5">
            <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <i className="fa-solid fa-circle-info mr-2"></i>
              Excel/CSV-ի ձևաչափի հուշում
              <i className="fa-solid fa-chevron-down float-right mt-0.5 text-[10px] transition-transform group-open:rotate-180"></i>
            </summary>
            <div className="space-y-2 border-t border-emerald-500/10 px-3 py-3 text-xs text-gray-600 dark:text-gray-300">
              <p>Առաջին տողում գրեք այս սյունակների անունները՝ ճիշտ նույնությամբ.</p>
              <p>Excel-ից ներբեռնված հարցերի ֆայլը կարող եք ներմուծել նույն կամ մեկ այլ թեստ՝ առանց սյունակները փոխելու։</p>
              <code className="block overflow-x-auto rounded-lg bg-white dark:bg-dark-bg px-2.5 py-2 font-mono text-[11px] text-brand-600 dark:text-brand-400">
                Տեսակ | Հարց | A | B | C | D | Ճիշտ | Միավոր
              </code>
              <ul className="list-disc space-y-1 pl-4">
                <li><b>Ընտրովի</b> հարցի համար «Տեսակ»-ում գրեք <b>Ընտրովի</b>, լրացրեք A–D տարբերակները, իսկ «Ճիշտ»-ում նշեք ճիշտ տառը՝ A, B, C կամ D։</li>
                <li>Բաց հարցի համար «Տեսակ»-ում գրեք <b>Տեքստ</b>․ տարբերակների սյունակները թողեք դատարկ։</li>
                <li>«Միավոր»-ը պարտադիր չէ․ դատարկ լինելու դեպքում կսահմանվի 1 միավոր։ Ներմուծվում է ֆայլի առաջին թերթիկը։</li>
              </ul>
              <div className="overflow-x-auto">
                <table className="min-w-[620px] border-collapse text-[10px]">
                  <thead><tr className="text-left text-gray-500">
                    {["Տեսակ", "Հարց", "A", "B", "C", "D", "Ճիշտ", "Միավոր"].map((heading) => (
                      <th key={heading} className="border border-gray-200 dark:border-dark-border px-2 py-1">{heading}</th>
                    ))}
                  </tr></thead>
                  <tbody>
                    <tr>{["Ընտրովի", "2 + 2 = ?", "3", "4", "5", "6", "B", "1"].map((value, i) => <td key={i} className="border border-gray-200 dark:border-dark-border px-2 py-1">{value}</td>)}</tr>
                    <tr>{["Տեքստ", "Բացատրեք պատասխանը", "", "", "", "", "", "2"].map((value, i) => <td key={i} className="border border-gray-200 dark:border-dark-border px-2 py-1">{value || "—"}</td>)}</tr>
                  </tbody>
                </table>
              </div>
            </div>
          </details>

          {showCourseForm && (
            <form
              onSubmit={(e) => { e.preventDefault(); addCourse(); }}
              className="rounded-xl border border-brand-500/30 bg-brand-500/5 p-3 space-y-2"
            >
              <p className="text-xs font-bold text-brand-600 dark:text-brand-400">Ստեղծել նոր առարկա</p>
              <div className="flex gap-2">
                <input
                  autoFocus
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  placeholder="Օրինակ՝ Մաթեմատիկա"
                  className="min-w-0 flex-1 bg-white dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-2 text-sm"
                />
                <button disabled={addingCourse || !newCourseName.trim()} className="rounded-lg bg-brand-600 px-3 text-sm font-bold text-white disabled:opacity-40">
                  {addingCourse ? <i className="fa-solid fa-spinner fa-spin"></i> : "Ստեղծել"}
                </button>
              </div>
            </form>
          )}

          {showTestForm && (
            <form
              onSubmit={(e) => { e.preventDefault(); addTest(); }}
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2"
            >
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">Ավելացնել թեստ առարկայի մեջ</p>
              <div className="grid sm:grid-cols-[1fr_1.2fr_auto] gap-2">
                <select
                  value={newTestCourseId}
                  onChange={(e) => setNewTestCourseId(e.target.value)}
                  className="min-w-0 bg-white dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Ընտրեք առարկան</option>
                  {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
                </select>
                <input
                  autoFocus
                  value={newTestName}
                  onChange={(e) => setNewTestName(e.target.value)}
                  placeholder="Թեստի անունը"
                  className="min-w-0 bg-white dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg px-3 py-2 text-sm"
                />
                <button
                  disabled={addingTest || !newTestName.trim() || !newTestCourseId}
                  className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-40"
                >
                  {addingTest ? <i className="fa-solid fa-spinner fa-spin"></i> : "Ավելացնել"}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {filteredCourses.length === 0 ? (
              <p className="text-xs text-center text-gray-400 py-4">
                {subjectSearch ? "Ոչինչ չգտնվեց" : "Դեռ առարկաներ չկան"}
              </p>
            ) : (
              filteredCourses.map((course) => (
                <section key={course.id} className={`rounded-xl border overflow-hidden transition-colors ${expandedCourseId === course.id ? "border-brand-300 dark:border-brand-500/50" : "border-gray-200 dark:border-dark-border"}`}>
                  <div className="flex items-center gap-1.5 p-2 bg-gray-50 dark:bg-dark-bg">
                    <button
                      onClick={() => setExpandedCourseId((current) => current === course.id ? "" : course.id)}
                      aria-expanded={expandedCourseId === course.id || Boolean(subjectSearch)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <i className={`fa-solid fa-chevron-right text-[10px] text-gray-400 transition-transform ${expandedCourseId === course.id || subjectSearch ? "rotate-90" : ""}`}></i>
                      <i className="fa-solid fa-book-open text-brand-500"></i>
                      <span className="truncate text-sm font-bold text-gray-700 dark:text-gray-200">{course.name}</span>
                      <span className="ml-auto shrink-0 rounded-full bg-white dark:bg-dark-card px-2 py-0.5 text-[10px] text-gray-500">{course.tests.length} թեստ</span>
                    </button>
                    <button
                      onClick={() => {
                        setNewTestCourseId(course.id);
                        setShowTestForm(true);
                        setShowCourseForm(false);
                      }}
                      className="rounded-lg p-1.5 text-brand-500 hover:bg-brand-500/10"
                      title="Ավելացնել թեստ այս առարկայում"
                    >
                      <i className="fa-solid fa-plus text-xs"></i>
                    </button>
                    <button
                      onClick={async () => {
                        const name = await askForValue("Մուտքագրեք առարկայի նոր անունը:", course.name, {
                          title: "Փոխել առարկայի անունը",
                          inputLabel: "Առարկայի անուն",
                        });
                        if (name && name.trim() && name.trim() !== course.name) {
                          await saveCourseName(course.id, name.trim());
                        }
                      }}
                      className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-200 dark:hover:bg-dark-card hover:text-brand-500"
                      title="Փոխել առարկայի անունը"
                    >
                      <i className="fa-solid fa-pen text-[10px]"></i>
                    </button>
                  </div>
                  {(expandedCourseId === course.id || subjectSearch) && (
                    course.tests.length === 0 ? (
                      <div className="p-3 text-center">
                        <p className="mb-2 text-xs text-gray-400">Այս առարկայում դեռ թեստեր չկան</p>
                        <button
                          onClick={() => { setNewTestCourseId(course.id); setShowTestForm(true); setShowCourseForm(false); }}
                          className="text-xs font-bold text-brand-500 hover:text-brand-600"
                        >
                          <i className="fa-solid fa-plus mr-1"></i>Ստեղծել առաջին թեստը
                        </button>
                      </div>
                    ) : (
                    <div className="space-y-1 p-2">
                      {course.tests.map((s) => {
                        const isSelected = selectedId === s.id;
                        const counts = getSubjectCounts(s.id);
                        const createdDate = s.createdAt && !Number.isNaN(Date.parse(s.createdAt))
                          ? formatDate(s.createdAt)
                          : "Ամսաթիվը պահպանված չէ";
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSelectedId(s.id);
                              setNewTestCourseId(s.courseId);
                              setExpandedCourseId(course.id);
                            }}
                            className={`w-full rounded-lg border px-3 py-2.5 text-left transition-all ${
                              isSelected
                                ? "border-brand-500 bg-brand-500/5"
                                : "border-transparent bg-white dark:bg-dark-card hover:border-gray-200 dark:hover:border-dark-border"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`min-w-0 truncate text-sm font-semibold ${isSelected ? "text-brand-500" : "text-gray-800 dark:text-gray-200"}`}>
                                <i className="fa-regular fa-file-lines mr-2 text-gray-400"></i>
                                {s.name}
                              </span>
                              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${s.isActive === 1 ? "bg-emerald-500/10 text-emerald-600" : "bg-gray-100 text-gray-500 dark:bg-dark-bg"}`}>
                                {s.isActive === 1 ? "Ակտիվ" : "Փակ"}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-gray-500">
                              <span><i className="fa-solid fa-list-check mr-1"></i>{counts.active} ակտիվ հարց</span>
                              <span><i className="fa-regular fa-clock mr-1"></i>{s.timerMinutes}ր</span>
                              <span title="Թեստի ստեղծման ամսաթիվ"><i className="fa-regular fa-calendar mr-1"></i>{createdDate}</span>
                              {counts.archived > 0 && (
                                <span className="text-amber-600 dark:text-amber-400">
                                  <i className="fa-solid fa-box-archive mr-1"></i>{counts.archived} արխիվ
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    )
                  )}
                </section>
              ))
            )}
          </div>
        </div>

        {/* Աջ — ԿԱՐԳԱՎՈՐՈՒՄՆԵՐ */}
        <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 space-y-3">
          {selectedId && subjectForm ? (
            <>
              <div className="flex items-center justify-between border-b border-gray-200 dark:border-dark-border pb-2.5">
                <h3 className="text-base font-bold truncate">
                  <i className="fa-solid fa-gear text-brand-500 mr-2"></i>
                  {subjectForm.name}
                  <span className="block text-xs font-normal text-gray-500 ml-7">
                    {courses.find((course) => course.id === subjectForm.courseId)?.name}
                  </span>
                </h3>
                <button
                  onClick={() => setEditingSubject((v) => !v)}
                  className="text-brand-500 text-sm shrink-0 ml-2"
                >
                  <i
                    className={`fa-solid ${editingSubject ? "fa-xmark" : "fa-pen"}`}
                  ></i>
                </button>
              </div>

              {editingSubject ? (
                <div className="space-y-2.5">
                  <select
                    value={subjectForm.courseId || ""}
                    onChange={(e) => setSubjectForm({ ...subjectForm, courseId: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2.5 text-sm"
                  >
                    {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
                  </select>
                  <input
                    value={subjectForm.name}
                    onChange={(e) =>
                      setSubjectForm({ ...subjectForm, name: e.target.value })
                    }
                    className="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2.5 text-sm"
                    placeholder="Անվանում"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="text-[11px] font-semibold text-gray-500">
                      Տևողություն (րոպե)
                      <input type="number" min="1" max="600" value={subjectForm.timerMinutes}
                        onChange={(e) => setSubjectForm({ ...subjectForm, timerMinutes: +e.target.value })}
                        className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2.5 text-sm text-gray-900 dark:text-white" />
                    </label>
                    <label className="text-[11px] font-semibold text-gray-500">
                      Անցողիկ շեմ (%)
                      <input type="number" min="0" max="100" value={subjectForm.passMarkPercent}
                        onChange={(e) => setSubjectForm({ ...subjectForm, passMarkPercent: +e.target.value })}
                        className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2.5 text-sm text-gray-900 dark:text-white" />
                    </label>
                    <label className="text-[11px] font-semibold text-gray-500">
                      Հարցերի քանակ
                      <input type="number" min="0" max="1000" value={subjectForm.questionsCount || 0}
                        onChange={(e) => setSubjectForm({ ...subjectForm, questionsCount: +e.target.value })}
                        className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2.5 text-sm text-gray-900 dark:text-white" />
                    </label>
                  </div>
                  <p className="-mt-1 text-[10px] text-gray-400">Հարցերի քանակը 0 լինելու դեպքում օգտագործվում են բոլոր ակտիվ հարցերը։</p>
                  <details className="rounded-lg border border-gray-200 dark:border-dark-border px-3">
                    <summary className="cursor-pointer py-2.5 text-xs font-semibold">Ժամանակացույց և լրացուցիչ կարգավորումներ</summary>
                    <div className="space-y-3 pb-3">
                      <label className="block text-[11px] font-semibold text-gray-500">
                        Սկսվելու ամսաթիվ և ժամ
                        <input type="datetime-local" lang="en-GB" value={toLocalDateTimeValue(subjectForm.startTime)}
                          onChange={(e) => setSubjectForm({ ...subjectForm, startTime: fromLocalDateTimeValue(e.target.value) })}
                          className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2.5 text-sm text-gray-900 dark:text-white" />
                      </label>
                      <label className="block text-[11px] font-semibold text-gray-500">
                        Ավարտվելու ամսաթիվ և ժամ
                        <input type="datetime-local" lang="en-GB" value={toLocalDateTimeValue(subjectForm.endTime)}
                          onChange={(e) => setSubjectForm({ ...subjectForm, endTime: fromLocalDateTimeValue(e.target.value) })}
                          className="mt-1 w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2.5 text-sm text-gray-900 dark:text-white" />
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={Boolean(Number(subjectForm.allowRetake))}
                          onChange={(e) => setSubjectForm({ ...subjectForm, allowRetake: e.target.checked ? 1 : 0 })}
                          className="accent-brand-500" />
                        Թույլատրել ուսանողին կրկին հանձնել
                      </label>
                    </div>
                  </details>
                  <button
                    onClick={saveSubject}
                    disabled={savingSubject}
                    className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-lg flex items-center justify-center gap-2"
                  >
                    {savingSubject ? (
                      <>
                        <i className="fa-solid fa-spinner fa-spin"></i>{" "}
                        Պահպանվում...
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-floppy-disk"></i> Պահպանել թեստի կարգավորումները
                      </>
                    )}
                  </button>
                  <button
                    onClick={deleteSubject}
                    className="w-full bg-red-500/10 text-red-500 border border-red-500/20 text-sm font-semibold py-2 rounded-lg"
                  >
                    <i className="fa-solid fa-trash-can mr-1"></i>Ջնջել
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-gray-50 dark:bg-dark-bg p-3 rounded-lg text-center">
                    <p className="text-[10px] text-gray-500 uppercase font-bold">
                      Տևող.
                    </p>
                    <p className="text-xl font-bold text-brand-500">
                      {subjectForm.timerMinutes}
                      <span className="text-xs">ր</span>
                    </p>
                  </div>
                  <div className="bg-gray-50 dark:bg-dark-bg p-3 rounded-lg text-center">
                    <p className="text-[10px] text-gray-500 uppercase font-bold">
                      Շեմ
                    </p>
                    <p className="text-xl font-bold text-blue-500">
                      {subjectForm.passMarkPercent}
                      <span className="text-xs">%</span>
                    </p>
                  </div>
                  <div className="bg-gray-50 dark:bg-dark-bg p-3 rounded-lg text-center">
                    <p className="text-[10px] text-gray-500 uppercase font-bold">
                      Հարցեր
                    </p>
                    <p className="text-xl font-bold text-emerald-500">
                      {currentCounts.active}
                    </p>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-gray-200 dark:border-dark-border">
                <div className="flex justify-between items-center mb-2">
                  <label className="block text-xs font-bold text-gray-500 uppercase">
                    Խմբեր
                  </label>
                  <button
                    onClick={() => {
                      const current = subjectForm.allowedGroups || [];
                      const allSelected = current.length === groups.length;
                      setSubjectForm({
                        ...subjectForm,
                        allowedGroups: allSelected
                          ? []
                          : groups.map((g) => g.name),
                      });
                    }}
                    className="text-[10px] text-brand-500 hover:text-brand-600 font-bold"
                  >
                    {subjectForm.allowedGroups?.length === groups.length
                      ? "Մաքրել"
                      : "Բոլորը"}
                  </button>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {groups.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-2">
                      Խմբեր չկան
                    </p>
                  ) : (
                    groups.map((g) => (
                      <label
                        key={g.id}
                        className="flex items-center gap-2 cursor-pointer text-sm bg-gray-50 dark:bg-dark-bg p-2 rounded border border-gray-100 dark:border-dark-border hover:border-brand-500 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={(subjectForm.allowedGroups || []).includes(
                            g.name,
                          )}
                          onChange={() => toggleGroup(g.name)}
                          className="accent-brand-500"
                        />
                        {g.name}
                      </label>
                    ))
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mt-2">
                  Եթե ոչ մի խումբ նշված չէ, հղումն ունեցող բոլորը կարող են հանձնել։
                </p>
                <button
                  onClick={saveGroupsOnly}
                  disabled={savingGroups}
                  className="w-full mt-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold py-2 rounded-lg flex items-center justify-center gap-2"
                >
                  {savingGroups ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i>{" "}
                      Պահպանվում...
                    </>
                  ) : (
                    "Պահպանել խմբերը"
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center h-full py-10 text-gray-400">
              <i className="fa-solid fa-hand-pointer text-4xl mb-3"></i>
              <p className="text-sm">Ընտրեք առարկա</p>
            </div>
          )}
        </div>
      </div>

      {selectedId && subjects.some((x) => x.id === selectedId) && (
        <SharePanel
          subject={subjects.find((x) => x.id === selectedId)}
          questionCount={getSubjectCounts(selectedId).active}
          onPreview={() => setPreviewOpen(true)}
          onChange={(updated) => setSubjects((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))}
        />
      )}
      {previewOpen && subjects.some((x) => x.id === selectedId) && (
        <ExamPreview
          subject={subjects.find((x) => x.id === selectedId)}
          questions={questions.filter((question) => question.isArchived !== 1)}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      {selectedId && (
        <div className={`grid grid-cols-1 ${siblingTests.length ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-3`}>
          <button
            onClick={() => {
              const next = !showQuestionForm;
              setShowQuestionForm(next);
              if (next) {
                setTimeout(() => {
                  editFormRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  });
                }, 100);
              }
            }}
            className={`flex items-center justify-between gap-2 p-4 rounded-2xl border-2 font-bold transition-all duration-200 ${
              showQuestionForm
                ? "border-brand-500 bg-brand-500/15 text-brand-500 shadow-lg shadow-brand-500/20 ring-2 ring-brand-500/30"
                : "border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card text-gray-700 dark:text-gray-200 hover:border-brand-300 hover:bg-brand-500/5"
            } active:scale-95`}
          >
            <div className="flex items-center gap-2">
              <i
                className={`fa-solid ${editingQId ? "fa-pen-to-square" : "fa-square-plus"} text-lg`}
              ></i>
              <span className="text-sm">
                {editingQId ? "Խմբագրել հարցը" : "Ավելացնել նոր հարց"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {showQuestionForm && (
                <span className="text-[10px] uppercase tracking-wider font-bold bg-brand-500 text-white px-2 py-0.5 rounded-full">
                  Բաց
                </span>
              )}
              <i
                className={`fa-solid fa-chevron-${showQuestionForm ? "up" : "down"} text-xs`}
              ></i>
            </div>
          </button>

          {siblingTests.length > 0 && (
            <button
              onClick={() => {
                setShowQuestionCopy((current) => !current);
                setSelectedCopyQuestionIds([]);
                if (!copySourceTestId || !siblingTests.some((test) => test.id === copySourceTestId)) {
                  setCopySourceTestId(siblingTests[0].id);
                }
              }}
              className={`flex items-center justify-between gap-2 p-4 rounded-2xl border-2 font-bold transition-all ${
                showQuestionCopy
                  ? "border-purple-500 bg-purple-500/15 text-purple-600 dark:text-purple-400"
                  : "border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card text-gray-700 dark:text-gray-200 hover:border-purple-300 hover:bg-purple-500/5"
              }`}
            >
              <span className="flex items-center gap-2 text-sm"><i className="fa-solid fa-copy"></i> Պատճենել հարցեր</span>
              <i className={`fa-solid fa-chevron-${showQuestionCopy ? "up" : "down"} text-xs`}></i>
            </button>
          )}

          <button
            onClick={() => {
              const next = !showQuestionsList;
              setShowQuestionsList(next);
              if (next) {
                setTimeout(() => {
                  questionsSectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  });
                }, 100);
              }
            }}
            className={`flex items-center justify-between gap-2 p-4 rounded-2xl border-2 font-bold transition-all duration-200 ${
              showQuestionsList
                ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shadow-lg shadow-emerald-500/20 ring-2 ring-emerald-500/30"
                : "border-gray-200 dark:border-dark-border bg-white dark:bg-dark-card text-gray-700 dark:text-gray-200 hover:border-emerald-300 hover:bg-emerald-500/5"
            } active:scale-95`}
          >
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-list-check text-lg"></i>
              <span className="text-sm">
                Հարցերի ցանկ ({currentCounts.active + currentCounts.archived})
              </span>
            </div>
            <div className="flex items-center gap-2">
              {showQuestionsList && (
                <span className="text-[10px] uppercase tracking-wider font-bold bg-emerald-500 text-white px-2 py-0.5 rounded-full">
                  Բաց
                </span>
              )}
              <i
                className={`fa-solid fa-chevron-${showQuestionsList ? "up" : "down"} text-xs`}
              ></i>
            </div>
          </button>
        </div>
      )}
      {selectedId && showQuestionCopy && siblingTests.length > 0 && (
        <div className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 space-y-3">
          <div>
            <h3 className="text-base font-bold"><i className="fa-solid fa-box-open text-purple-500 mr-2"></i>Առարկայի հարցերի բանկ</h3>
            <p className="text-xs text-gray-500 mt-1">Ընտրեք նույն առարկայի մեկ այլ թեստի ակտիվ հարցերը։ Դրանք կպատճենվեն՝ սկզբնական հարցերը չփոխելով։</p>
          </div>
          <select
            value={copySourceTestId}
            onChange={(e) => {
              setCopySourceTestId(e.target.value);
              setSelectedCopyQuestionIds([]);
            }}
            className="w-full sm:w-96 bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl px-3 py-2.5 text-sm"
          >
            {siblingTests.map((test) => <option key={test.id} value={test.id}>{test.name}</option>)}
          </select>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-gray-500">{selectedCopyQuestionIds.length} ընտրված / {copySourceQuestions.length}</span>
            <button
              onClick={() => setSelectedCopyQuestionIds(
                selectedCopyQuestionIds.length === copySourceQuestions.length
                  ? []
                  : copySourceQuestions.map((question) => question.id)
              )}
              disabled={!copySourceQuestions.length}
              className="text-xs font-semibold text-brand-500 disabled:opacity-40"
            >
              {selectedCopyQuestionIds.length === copySourceQuestions.length ? "Մաքրել ընտրությունը" : "Ընտրել բոլորը"}
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-gray-100 dark:divide-dark-border border border-gray-200 dark:border-dark-border rounded-xl">
            {copySourceQuestions.length ? copySourceQuestions.map((question, index) => (
              <label key={question.id} className="flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-gray-50 dark:hover:bg-dark-bg">
                <input
                  type="checkbox"
                  checked={selectedCopyQuestionIds.includes(question.id)}
                  onChange={() => setSelectedCopyQuestionIds((current) =>
                    current.includes(question.id) ? current.filter((id) => id !== question.id) : [...current, question.id]
                  )}
                  className="mt-1 accent-brand-500"
                />
                <span className="text-sm"><span className="text-xs text-gray-400 mr-2">{index + 1}.</span>{question.text}</span>
              </label>
            )) : <p className="text-sm text-gray-400 text-center py-6">Այս թեստում ակտիվ հարցեր չկան</p>}
          </div>
          <button
            onClick={copySelectedQuestions}
            disabled={!selectedCopyQuestionIds.length || copyingQuestions}
            className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
          >
            {copyingQuestions ? "Պատճենվում է..." : `Պատճենել ${selectedCopyQuestionIds.length} հարց`}
          </button>
        </div>
      )}
      {selectedId && showQuestionForm && (
        <div
          ref={editFormRef}
          className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between border-b border-gray-200 dark:border-dark-border pb-2.5">
            <h3 className="text-base font-bold">
              <i
                className={`fa-solid ${editingQId ? "fa-pen-to-square" : "fa-square-plus"} text-brand-500 mr-2`}
              ></i>
              {editingQId ? "Խմբագրել Հարցը" : "Նոր Հարց"}
            </h3>
            <button
              onClick={() => {
                setShowQuestionForm(false);
                setEditingQId(null);
                setQForm(emptyForm);
              }}
              className="text-gray-400 hover:text-gray-600"
            >
              <i className="fa-solid fa-xmark text-lg"></i>
            </button>
          </div>

          <form onSubmit={submitQuestion} className="space-y-3">
            <div className="flex bg-gray-100 dark:bg-dark-bg p-1 rounded-xl w-full sm:w-64">
              <button
                type="button"
                onClick={() => setQForm({ ...qForm, type: "multiple_choice" })}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg ${qForm.type !== "text" ? "bg-white dark:bg-dark-card text-brand-500 shadow-sm" : "text-gray-500"}`}
              >
                📝 Ընտրովի
              </button>
              <button
                type="button"
                onClick={() => setQForm({ ...qForm, type: "text" })}
                className={`flex-1 py-1.5 text-xs font-bold rounded-lg ${qForm.type === "text" ? "bg-white dark:bg-dark-card text-brand-500 shadow-sm" : "text-gray-500"}`}
              >
                ✍️ Տեքստ
              </button>
            </div>
            <textarea
              value={qForm.text}
              onChange={(e) => setQForm({ ...qForm, text: e.target.value })}
              rows={3}
              placeholder="Հարցի տեքստը..."
              required
              className="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl p-3 text-sm focus:outline-none focus:border-brand-500"
            />
            {qForm.type !== "text" && (
              <div className="grid grid-cols-2 gap-2">
                {qForm.options.map((opt, i) => (
                  <input
                    key={i}
                    value={opt}
                    onChange={(e) => {
                      const newOpts = [...qForm.options];
                      newOpts[i] = e.target.value;
                      setQForm({ ...qForm, options: newOpts });
                    }}
                    required
                    placeholder={`Տարբերակ ${optLetters[i]}`}
                    className="bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-xl p-2.5 text-sm focus:outline-none focus:border-brand-500"
                  />
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              {qForm.type !== "text" && (
                <div>
                  <label className="block text-[10px] font-semibold text-gray-500 mb-1 uppercase">
                    Ճիշտ
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {optLetters.map((l, i) => (
                      <label
                        key={i}
                        className={`flex items-center justify-center py-2 border rounded-lg cursor-pointer ${qForm.correct === i ? "border-brand-500 bg-brand-500/10" : "border-gray-200 dark:border-dark-border"}`}
                      >
                        <input
                          type="radio"
                          name="correct"
                          checked={qForm.correct === i}
                          onChange={() => setQForm({ ...qForm, correct: i })}
                          className="hidden"
                        />
                        <span className="text-xs font-bold">{l}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div className={qForm.type === "text" ? "col-span-2" : ""}>
                <label className="block text-[10px] font-semibold text-gray-500 mb-1 uppercase">
                  Միավոր
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="100"
                  value={qForm.points}
                  onChange={(e) =>
                    setQForm({ ...qForm, points: +e.target.value })
                  }
                  className="w-full bg-gray-50 dark:bg-dark-bg border border-gray-200 dark:border-dark-border rounded-lg p-2 text-sm focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingQuestion}
              className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
            >
              {savingQuestion ? (
                <>
                  <i className="fa-solid fa-spinner fa-spin"></i> Պահպանվում...
                </>
              ) : (
                <>
                  <i
                    className={`fa-solid ${editingQId ? "fa-floppy-disk" : "fa-plus-circle"}`}
                  ></i>{" "}
                  {editingQId ? "Թարմացնել" : "Պահպանել"}
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* ✅ ՀԱՐՑԵՐԻ ԱՂՅՈՒՍԱԿ — ՄԻԱՅՆ ԲԱՑԵԼՈՒՑ ՀԵՏՈ */}
      {selectedId && showQuestionsList && (
        <div
          ref={questionsSectionRef}
          className="bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-2xl p-5"
        >
          <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
            <h3 className="text-base font-bold">
              <i className="fa-solid fa-list-check text-brand-500 mr-2"></i>
              Հարցեր {showArchived ? "(Արխիվ)" : ""} (
              {displayedQuestions.length})
            </h3>

            <div className="flex flex-wrap gap-1.5">
              {selectedId && (
                <button
                  onClick={exportQuestionsToExcel}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
                  title="Ներբեռնել ներմուծման հետ համատեղելի Excel ձևաչափով"
                >
                  <i className="fa-solid fa-file-excel"></i> Ներբեռնել Excel
                </button>
              )}
              <button
                onClick={() => {
                  setShowArchived(!showArchived);
                  setSelectedQIds([]);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${showArchived ? "bg-amber-500 text-white" : "bg-gray-100 dark:bg-dark-bg text-gray-600 dark:text-gray-300"}`}
              >
                <i
                  className={`fa-solid ${showArchived ? "fa-list" : "fa-box-archive"} mr-1`}
                ></i>
                {showArchived ? "Ակտիվ" : "Արխիվ"}
              </button>
              <button
                onClick={() => setShowQuestionsList(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>
          </div>

          {selectedQIds.length > 0 && (
            <div className="bg-brand-500/10 border border-brand-500/30 rounded-lg p-2 mb-3 flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-xs font-bold text-brand-600 dark:text-brand-400">
                {selectedQIds.length} ընտրված
              </span>
              <div className="flex flex-wrap gap-1">
                {!showArchived ? (
                  <button
                    onClick={bulkArchive}
                    disabled={bulkProcessing}
                    className="bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-bold px-2 py-1 rounded flex items-center gap-1 disabled:opacity-50"
                  >
                    {bulkProcessing ? (
                      <i className="fa-solid fa-spinner fa-spin"></i>
                    ) : (
                      <i className="fa-solid fa-box-archive"></i>
                    )}{" "}
                    Արխիվ
                  </button>
                ) : (
                  <button
                    onClick={bulkRestore}
                    disabled={bulkProcessing}
                    className="bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-bold px-2 py-1 rounded flex items-center gap-1 disabled:opacity-50"
                  >
                    {bulkProcessing ? (
                      <i className="fa-solid fa-spinner fa-spin"></i>
                    ) : (
                      <i className="fa-solid fa-box-open"></i>
                    )}{" "}
                    Վերականգ.
                  </button>
                )}
                <button
                  onClick={bulkDelete}
                  disabled={bulkProcessing}
                  className="bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold px-2 py-1 rounded flex items-center gap-1 disabled:opacity-50"
                >
                  {bulkProcessing ? (
                    <i className="fa-solid fa-spinner fa-spin"></i>
                  ) : (
                    <i className="fa-solid fa-trash-can"></i>
                  )}{" "}
                  Ջնջել
                </button>
                <button
                  onClick={() => setSelectedQIds([])}
                  className="bg-gray-500 hover:bg-gray-600 text-white text-[10px] font-bold px-2 py-1 rounded"
                >
                  Չեղարկել
                </button>
              </div>
            </div>
          )}

          {qLoading ? (
            <div className="text-center py-6">
              <i className="fa-solid fa-spinner fa-spin text-2xl text-brand-500"></i>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-white dark:bg-dark-card z-10">
                  <tr className="border-b border-gray-200 dark:border-dark-border text-[10px] uppercase font-semibold text-gray-500">
                    <th className="py-2 px-2 w-8">
                      <input
                        type="checkbox"
                        checked={
                          displayedQuestions.length > 0 &&
                          selectedQIds.length === displayedQuestions.length
                        }
                        onChange={toggleSelectAll}
                        className="accent-brand-500 w-4 h-4 cursor-pointer"
                      />
                    </th>
                    <th className="py-2 px-2">#</th>
                    <th className="py-2 px-2">Տեսակ</th>
                    <th className="py-2 px-2">Տեքստ</th>
                    <th className="py-2 px-2">Մ.</th>
                    <th className="py-2 px-2 text-right">Գործ.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-dark-border text-xs">
                  {displayedQuestions.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="text-center py-5 text-gray-400 text-xs"
                      >
                        Հարցեր չկան
                      </td>
                    </tr>
                  )}

                  {displayedQuestions.map((q, idx) => (
                    <tr
                      key={q.id}
                      className={`${editingQId === q.id ? "bg-amber-500/5" : ""} ${selectedQIds.includes(q.id) ? "bg-brand-500/5" : ""}`}
                    >
                      <td className="py-2 px-2">
                        <input
                          type="checkbox"
                          checked={selectedQIds.includes(q.id)}
                          onChange={() => toggleSelectOne(q.id)}
                          className="accent-brand-500 w-4 h-4 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-2 font-bold text-gray-400">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2">
                        {q.type === "text" ? (
                          <span className="bg-purple-500/10 text-purple-500 px-1.5 py-0.5 rounded font-bold text-[10px]">
                            ✍️
                          </span>
                        ) : (
                          <span className="bg-blue-500/10 text-blue-500 px-1.5 py-0.5 rounded font-bold text-[10px]">
                            📝
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 max-w-[200px] truncate">
                        {q.text}
                      </td>
                      <td className="py-2 px-2">{q.points}</td>
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        {!showArchived ? (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditQuestion(q)}
                              className="text-blue-500 p-2 hover:bg-blue-500/10 rounded-lg"
                              title="Խմբագրել"
                            >
                              <i className="fa-solid fa-pen text-xs"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => archiveQuestion(q.id)}
                              className="text-amber-500 p-2 hover:bg-amber-500/10 rounded-lg"
                              title="Արխիվ"
                            >
                              <i className="fa-solid fa-box-archive text-xs"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteQuestion(q.id)}
                              className="text-red-500 p-2 hover:bg-red-500/10 rounded-lg"
                              title="Ջնջել"
                            >
                              <i className="fa-solid fa-trash-can text-xs"></i>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => restoreQuestion(q.id)}
                              className="text-emerald-500 p-2 hover:bg-emerald-500/10 rounded-lg"
                              title="Վերականգնել"
                            >
                              <i className="fa-solid fa-box-open text-xs"></i>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteQuestion(q.id)}
                              className="text-red-500 p-2 hover:bg-red-500/10 rounded-lg"
                              title="Ջնջել"
                            >
                              <i className="fa-solid fa-trash-can text-xs"></i>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
