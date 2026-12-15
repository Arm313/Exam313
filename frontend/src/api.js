import { auth } from './auth';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const queryString = (params) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  });
  return search.toString();
};

async function request(path, { method = 'GET', body, needAuth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  
  if (needAuth) {
    const token = auth.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && needAuth) {
    auth.clear();
    window.location.assign('/admin/login');
    throw new Error('Սեսիան ավարտվել է, խնդրում ենք նորից մուտք գործել');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Սերվերի սխալ տեղի ունեցավ');
  
  return data;
}

export const api = {
  // Հաշիվ
  adminLogin: (username, password) => request('/auth/login', { method: 'POST', body: { username, password }, needAuth: false }),
  register: (data) => request('/auth/register', { method: 'POST', body: data, needAuth: false }),
  me: () => request('/auth/me'),
  updateProfile: (fullName) => request('/auth/profile', { method: 'PUT', body: { fullName } }),
  changePassword: (current, password) => request('/auth/password', { method: 'PUT', body: { current, password } }),

  getAdmins: () => request('/admins'),
  getAdminOverview: () => request('/admins/overview'),
  getAdminStudents: () => request('/admins/students'),
  addAdmin: (data) => request('/admins', { method: 'POST', body: data }),
  approveAdmin: (id) => request(`/admins/${id}/approve`, { method: 'PUT' }),
  updateAdminPassword: (id, password) => request(`/admins/${id}/password`, { method: 'PUT', body: { password } }),
  deleteAdmin: (id) => request(`/admins/${id}`, { method: 'DELETE' }),

  // Առարկաներ և թեստեր
  getCourses: () => request('/courses'),
  addCourse: (data) => request('/courses', { method: 'POST', body: data }),
  updateCourse: (id, data) => request(`/courses/${id}`, { method: 'PUT', body: data }),
  deleteCourse: (id) => request(`/courses/${id}`, { method: 'DELETE' }),
  getSubjects: () => request('/subjects'),
  addSubject: (data) => request('/subjects', { method: 'POST', body: data }),
  updateSubject: (id, data) => request(`/subjects/${id}`, { method: 'PUT', body: data }),
  newSubjectLink: (id) => request(`/subjects/${id}/new-link`, { method: 'POST' }),
  deleteSubject: (id) => request(`/subjects/${id}`, { method: 'DELETE' }),

  // Խմբեր
  getGroups: () => request('/groups'),
  addGroup: (name) => request('/groups', { method: 'POST', body: { name } }),
  updateGroup: (id, name) => request(`/groups/${id}`, { method: 'PUT', body: { name } }),
  deleteGroup: (id) => request(`/groups/${id}`, { method: 'DELETE' }),

  // Հարցեր
  getQuestions: (subjectId) => request(`/questions${subjectId ? '?subjectId=' + subjectId : ''}`),
  addQuestion: (data) => request('/questions', { method: 'POST', body: data }),
  copyQuestions: (subjectId, questionIds) => request('/questions/copy', { method: 'POST', body: { subjectId, questionIds } }),
  updateQuestion: (id, data) => request(`/questions/${id}`, { method: 'PUT', body: data }),
  deleteQuestion: (id) => request(`/questions/${id}`, { method: 'DELETE' }),
  archiveQuestion: (id) => request(`/questions/${id}/archive`, { method: 'PUT' }),
  restoreQuestion: (id) => request(`/questions/${id}/restore`, { method: 'PUT' }),
  bulkImportQuestions: (subjectId, questions) => request('/questions/bulk', { method: 'POST', body: { subjectId, questions } }),

  // Արդյունքներ
  getResults: () => request('/results'),
  getResultsPage: (params) => request(`/results/page?${queryString(params)}`),
  getResultsExport: (params) => request(`/results/export?${queryString(params)}`),
  getUnreadResults: () => request('/results/unread-count'),
  markResultsViewed: (resultIds) => request('/results/mark-viewed', { method: 'POST', body: { resultIds } }),
  gradeResult: (id, questionId, earnedPoints) => request(`/results/${id}/grade`, { method: 'PUT', body: { questionId, earnedPoints } }),
  archiveResult: (id, isArchived) => request(`/results/${id}/archive`, { method: 'PUT', body: { isArchived } }),
  deleteResult: (id) => request(`/results/${id}`, { method: 'DELETE' }),

  // Ուսանողի քննություն (հղումով, առանց հաշվի)
  getExam: (code) => request(`/exam/${encodeURIComponent(code)}`, { needAuth: false }),
  startExam: (code, data) => request(`/exam/${encodeURIComponent(code)}/start`, { method: 'POST', body: data, needAuth: false }),
  getAttempt: (id) => request(`/exam/attempt/${id}`, { needAuth: false }),
  saveAttempt: (id, data) => request(`/exam/attempt/${id}`, { method: 'PUT', body: data, needAuth: false }),
  submitAttempt: (id, data) => request(`/exam/attempt/${id}/submit`, { method: 'POST', body: data, needAuth: false }),

  // Կարգավորումներ
  getSettings: () => request('/settings', { needAuth: false }),
  saveSettings: (data) => request('/settings', { method: 'PUT', body: data }),
  getTeacherExamSettings: () => request('/settings/teacher-exam'),
  saveTeacherExamSettings: (data) => request('/settings/teacher-exam', { method: 'PUT', body: data }),
};
