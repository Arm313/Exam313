const db = require('../db');

const EXAM_SETTING_KEYS = ['violationLimit', 'fullscreenRequired', 'allowCopy', 'blockTabSwitch'];

async function readTeacherExamSettings(teacherId) {
  const [globalRows, teacherRows] = await Promise.all([
    db.query('SELECT key, value FROM global_settings WHERE key = ANY($1)', [EXAM_SETTING_KEYS]),
    db.query('SELECT key, value FROM teacher_exam_settings WHERE "teacherId" = $1 AND key = ANY($2)', [teacherId, EXAM_SETTING_KEYS]),
  ]);
  return {
    ...Object.fromEntries(globalRows.rows.map(({ key, value }) => [key, value])),
    ...Object.fromEntries(teacherRows.rows.map(({ key, value }) => [key, value])),
  };
}

module.exports = { EXAM_SETTING_KEYS, readTeacherExamSettings };
