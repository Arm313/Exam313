require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL-ը սահմանված չէ');

const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

const newShareCode = () => crypto.randomBytes(9).toString('base64url');

async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

// Ստեղծում է աղյուսակները և թարմացնում հին բազան՝ առանց տվյալները ջնջելու
async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admins (
      id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, "passwordHash" TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'teacher', "createdAt" TEXT NOT NULL, "createdBy" TEXT
    );
    CREATE TABLE IF NOT EXISTS courses (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, "teacherId" TEXT NOT NULL, "createdAt" TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS teacher_exam_settings (
      "teacherId" TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY ("teacherId", key)
    );
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, "teacherId" TEXT
    );
    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, "timerMinutes" INTEGER DEFAULT 15, "passMarkPercent" INTEGER DEFAULT 60,
      "shuffleQuestions" INTEGER DEFAULT 0, "showAnswersAfter" INTEGER DEFAULT 1, "allowRetake" INTEGER DEFAULT 1,
      "maxAttempts" INTEGER DEFAULT 0, "startTime" TEXT, "endTime" TEXT, "questionsCount" INTEGER DEFAULT 0, "isActive" INTEGER DEFAULT 0,
      "allowedGroups" TEXT DEFAULT '[]', "teacherId" TEXT, "createdAt" TEXT
    );
    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY, "subjectId" TEXT NOT NULL, type TEXT DEFAULT 'multiple_choice', text TEXT NOT NULL,
      options TEXT, correct INTEGER, points INTEGER DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS results (
      id TEXT PRIMARY KEY, "studentName" TEXT NOT NULL, "studentGroup" TEXT NOT NULL, "subjectId" TEXT, "subjectName" TEXT NOT NULL,
      score TEXT NOT NULL, percentage INTEGER NOT NULL, passed INTEGER NOT NULL, violations INTEGER DEFAULT 0,
      "submissionReason" TEXT, answers TEXT, "questionIds" TEXT, date TEXT NOT NULL, "needsGrading" INTEGER DEFAULT 0,
      "isArchived" INTEGER DEFAULT 0, "studentEmail" TEXT, "isNew" INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS global_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY, "subjectId" TEXT NOT NULL, "studentName" TEXT NOT NULL, "studentGroup" TEXT NOT NULL,
      "studentEmail" TEXT, "questionIds" TEXT NOT NULL, answers TEXT NOT NULL DEFAULT '{}', violations INTEGER NOT NULL DEFAULT 0,
      "startedAt" TEXT NOT NULL, deadline TEXT NOT NULL, "resultId" TEXT, "submittedAt" TEXT
    );

    ALTER TABLE questions ADD COLUMN IF NOT EXISTS "isArchived" INTEGER DEFAULT 0;
    ALTER TABLE groups ADD COLUMN IF NOT EXISTS "teacherId" TEXT;
    ALTER TABLE subjects ADD COLUMN IF NOT EXISTS "teacherId" TEXT;
    ALTER TABLE subjects ADD COLUMN IF NOT EXISTS "shareCode" TEXT;
    ALTER TABLE subjects ADD COLUMN IF NOT EXISTS "courseId" TEXT;
    ALTER TABLE subjects ADD COLUMN IF NOT EXISTS "createdAt" TEXT;
    ALTER TABLE results ADD COLUMN IF NOT EXISTS "teacherId" TEXT;
    ALTER TABLE results ADD COLUMN IF NOT EXISTS "isNew" INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE admins ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
    ALTER TABLE admins ADD COLUMN IF NOT EXISTS "fullName" TEXT;

    -- Խմբի անունը պետք է եզակի լինի միայն նույն դասախոսի մոտ
    ALTER TABLE groups DROP CONSTRAINT IF EXISTS groups_name_key;
    CREATE UNIQUE INDEX IF NOT EXISTS groups_teacher_name ON groups ("teacherId", name);
    CREATE UNIQUE INDEX IF NOT EXISTS subjects_share_code ON subjects ("shareCode");
    CREATE INDEX IF NOT EXISTS results_teacher_date ON results ("teacherId", date DESC, id DESC);
    CREATE INDEX IF NOT EXISTS results_teacher_archive_date ON results ("teacherId", "isArchived", date DESC, id DESC);
  `);

  let superRes = await pool.query(`SELECT id FROM admins WHERE role = 'super' ORDER BY "createdAt" LIMIT 1`);
  if (superRes.rows.length === 0) {
    const password = process.env.ADMIN_PASSWORD;
    if (!password || password.length < 8) throw new Error('Առաջին գործարկման համար սահմանեք ADMIN_PASSWORD (առնվազն 8 նիշ)');
    await pool.query(
      `INSERT INTO admins (id, username, "passwordHash", role, "createdAt", "createdBy") VALUES ($1, 'admin', $2, 'super', $3, 'system')`,
      ['admin-super-1', bcrypt.hashSync(password, 10), new Date().toISOString()]
    );
    console.log('✅ Ստեղծվեց գլխավոր ադմին՝ "admin"');
    superRes = { rows: [{ id: 'admin-super-1' }] };
  }
  const superId = superRes.rows[0].id;

  // Անտեր հին տվյալները անցնում են գլխավոր ադմինին
  for (const table of ['subjects', 'groups']) {
    await pool.query(`UPDATE ${table} SET "teacherId" = $1 WHERE "teacherId" IS NULL OR "teacherId" NOT IN (SELECT id FROM admins)`, [superId]);
  }
  await pool.query(
    `INSERT INTO courses (id, name, "teacherId", "createdAt")
     SELECT DISTINCT 'legacy-course-' || s."teacherId", 'Նախկին թեստեր', s."teacherId", $1
     FROM subjects s
     WHERE s."courseId" IS NULL
     ON CONFLICT (id) DO NOTHING`,
    [new Date().toISOString()]
  );
  await pool.query(
    `UPDATE subjects SET "courseId" = 'legacy-course-' || "teacherId" WHERE "courseId" IS NULL`
  );
  await pool.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subjects_course_id_fkey') THEN
        ALTER TABLE subjects ADD CONSTRAINT subjects_course_id_fkey
          FOREIGN KEY ("courseId") REFERENCES courses(id) ON DELETE RESTRICT;
      END IF;
    END $$;
    CREATE INDEX IF NOT EXISTS subjects_course_id ON subjects ("courseId");
    CREATE INDEX IF NOT EXISTS courses_teacher_id ON courses ("teacherId");
  `);
  await pool.query(`UPDATE results r SET "teacherId" = s."teacherId" FROM subjects s WHERE r."subjectId" = s.id AND r."teacherId" IS NULL`);
  await pool.query(`UPDATE results SET "teacherId" = $1 WHERE "teacherId" IS NULL`, [superId]);

  const noCode = await pool.query('SELECT id FROM subjects WHERE "shareCode" IS NULL');
  for (const { id } of noCode.rows) {
    await pool.query('UPDATE subjects SET "shareCode" = $1, "isActive" = 1 WHERE id = $2', [newShareCode(), id]);
  }

  const defaults = { violationLimit: '3', fullscreenRequired: '1', allowCopy: '0', warningMinutes: '5', blockTabSwitch: '1', siteName: 'SmartExam', allowExports: '1' };
  for (const [key, value] of Object.entries(defaults)) {
    await pool.query('INSERT INTO global_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING', [key, value]);
  }
  await pool.query(`UPDATE global_settings SET value = 'SmartExam' WHERE key = 'siteName' AND lower(trim(value)) IN ('eduexam', 'eduexam pro')`);
}

module.exports = { query: (...args) => pool.query(...args), transaction, init, newShareCode, pool };
