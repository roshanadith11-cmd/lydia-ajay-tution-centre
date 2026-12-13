const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = process.env.DB_PATH || path.join(__dirname, '../../database.sqlite');
const db = new sqlite3.Database(dbPath);

// Enable WAL mode and foreign keys
db.run('PRAGMA journal_mode = WAL');
db.run('PRAGMA foreign_keys = ON');

// Helper: run query and return Promise
const run = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
};

// Helper: get single row
const get = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

// Helper: get all rows
const all = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows || []);
    });
  });
};

async function initDB() {
  // ============================================
  // MASTER TABLES
  // ============================================

  await run(`
    CREATE TABLE IF NOT EXISTS boards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      board_id INTEGER,
      address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE SET NULL
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      board_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE SET NULL,
      UNIQUE(name, board_id)
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      board_id INTEGER,
      class_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (board_id) REFERENCES boards(id) ON DELETE SET NULL,
      FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL
    );
  `);

  // ============================================
  // USERS & PROFILES
  // ============================================

  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT,
      role TEXT NOT NULL CHECK(role IN ('admin','teacher','student','parent')),
      password_hash TEXT NOT NULL,
      serial_code TEXT UNIQUE,
      dob TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS student_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      roll_no TEXT,
      board_id INTEGER,
      school_id INTEGER,
      class_id INTEGER,
      section TEXT,
      parent_id INTEGER,
      admission_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (board_id) REFERENCES boards(id),
      FOREIGN KEY (school_id) REFERENCES schools(id),
      FOREIGN KEY (class_id) REFERENCES classes(id),
      FOREIGN KEY (parent_id) REFERENCES parent_profiles(id)
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS teacher_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      employee_id TEXT UNIQUE,
      subjects TEXT,
      qualification TEXT,
      assigned_boards TEXT,
      assigned_schools TEXT,
      assigned_classes TEXT,
      join_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS parent_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      child_name TEXT NOT NULL,
      child_dob TEXT,
      occupation TEXT,
      address TEXT,
      relationship TEXT DEFAULT 'Parent',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Add child_dob column to existing parent_profiles table
  await run(`ALTER TABLE parent_profiles ADD COLUMN child_dob TEXT`).catch(() => {});

  // ============================================
  // GRADES / MARKS SYSTEM
  // ============================================

  await run(`
    CREATE TABLE IF NOT EXISTS grades (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      teacher_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      exam_type TEXT NOT NULL,
      marks_obtained INTEGER NOT NULL,
      max_marks INTEGER NOT NULL,
      grade TEXT,
      remarks TEXT,
      date TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (teacher_id) REFERENCES users(id)
    );
  `);

  // Index for faster grade lookups
  await run(`
    CREATE INDEX IF NOT EXISTS idx_grades_student ON grades(student_id);
  `);
  await run(`
    CREATE INDEX IF NOT EXISTS idx_grades_subject ON grades(subject);
  `);

  // ============================================
  // ACADEMIC CONTENT
  // ============================================

  await run(`
    CREATE TABLE IF NOT EXISTS topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL,
      class_id INTEGER,
      subject_id INTEGER,
      board_id INTEGER,
      topic_name TEXT NOT NULL,
      description TEXT,
      pg_no TEXT,
      date TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (teacher_id) REFERENCES users(id),
      FOREIGN KEY (class_id) REFERENCES classes(id),
      FOREIGN KEY (subject_id) REFERENCES subjects(id),
      FOREIGN KEY (board_id) REFERENCES boards(id)
    );
  `);

  // Add pg_no column to existing topics table
  await run(`ALTER TABLE topics ADD COLUMN pg_no TEXT`).catch(() => {});

  await run(`
    CREATE TABLE IF NOT EXISTS homework (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL,
      class_id INTEGER,
      subject_id INTEGER,
      board_id INTEGER,
      title TEXT NOT NULL,
      description TEXT,
      pg_no TEXT,
      due_date TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (teacher_id) REFERENCES users(id),
      FOREIGN KEY (class_id) REFERENCES classes(id),
      FOREIGN KEY (subject_id) REFERENCES subjects(id),
      FOREIGN KEY (board_id) REFERENCES boards(id)
    );
  `);

  // Add pg_no column to existing homework table
  await run(`ALTER TABLE homework ADD COLUMN pg_no TEXT`).catch(() => {});

  await run(`
    CREATE TABLE IF NOT EXISTS student_homework (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      homework_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','submitted','completed')),
      submitted_at DATETIME,
      remarks TEXT,
      FOREIGN KEY (homework_id) REFERENCES homework(id) ON DELETE CASCADE,
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // ============================================
  // DOUBTS & PARENT REQUIREMENTS
  // ============================================

  await run(`
    CREATE TABLE IF NOT EXISTS doubts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      question TEXT NOT NULL,
      status TEXT DEFAULT 'pending' CHECK(status IN ('pending','resolved')),
      assigned_teacher_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      resolved_at DATETIME,
      FOREIGN KEY (student_id) REFERENCES users(id),
      FOREIGN KEY (assigned_teacher_id) REFERENCES users(id)
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS parent_requirements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER NOT NULL,
      student_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      topic TEXT NOT NULL,
      focus_area TEXT NOT NULL,
      status TEXT DEFAULT 'active' CHECK(status IN ('active','completed')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (parent_id) REFERENCES users(id),
      FOREIGN KEY (student_id) REFERENCES users(id)
    );
  `);

  // ============================================
  // LEARNING PROGRESS & NOTIFICATIONS
  // ============================================

  await run(`
    CREATE TABLE IF NOT EXISTS learning_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL,
      topic_id INTEGER,
      score INTEGER,
      remarks TEXT,
      date DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES topics(id)
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      target_type TEXT NOT NULL CHECK(target_type IN ('all','board','school','class','grade','individual','custom')),
      target_value TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sender_id) REFERENCES users(id)
    );
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS notification_recipients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notification_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      is_read INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(notification_id, user_id)
    );
  `);

  // ============================================
  // SEED DATA
  // ============================================

  const boardCount = await get('SELECT COUNT(*) as c FROM boards');
  if (boardCount.c > 0) {
    console.log('Database already seeded.');
    return;
  }

  const insertBoard = (name) => run('INSERT INTO boards (name) VALUES (?)', [name]);
  const insertSchool = (name, boardId, address) => run('INSERT INTO schools (name, board_id, address) VALUES (?,?,?)', [name, boardId, address]);
  const insertClass = (name, boardId) => run('INSERT INTO classes (name, board_id) VALUES (?,?)', [name, boardId]);
  const insertSubject = (name, boardId, classId) => run('INSERT INTO subjects (name, board_id, class_id) VALUES (?,?,?)', [name, boardId, classId]);
  const insertUser = (name, email, phone, role, passwordHash, serialCode, dob, isActive) =>
    run('INSERT INTO users (name, email, phone, role, password_hash, serial_code, dob, is_active) VALUES (?,?,?,?,?,?,?,?)',
      [name, email, phone, role, passwordHash, serialCode, dob, isActive]);
  const insertStudentProfile = (userId, rollNo, boardId, schoolId, classId, section, parentId) =>
    run('INSERT INTO student_profiles (user_id, roll_no, board_id, school_id, class_id, section, parent_id) VALUES (?,?,?,?,?,?,?)',
      [userId, rollNo, boardId, schoolId, classId, section, parentId]);
  const insertTeacherProfile = (userId, employeeId, subjects, qualification, assignedBoards, assignedSchools, assignedClasses) =>
    run('INSERT INTO teacher_profiles (user_id, employee_id, subjects, qualification, assigned_boards, assigned_schools, assigned_classes) VALUES (?,?,?,?,?,?,?)',
      [userId, employeeId, subjects, qualification, assignedBoards, assignedSchools, assignedClasses]);
  const insertParentProfile = (userId, childName, childDob, occupation, address, relationship) =>
    run('INSERT INTO parent_profiles (user_id, child_name, child_dob, occupation, address, relationship) VALUES (?,?,?,?,?,?)',
      [userId, childName, childDob, occupation, address, relationship]);

  const hash = (pw) => bcrypt.hashSync(pw, 10);

  // Boards
  const cbseRes = await insertBoard('CBSE');
  const icseRes = await insertBoard('ICSE');
  const stateRes = await insertBoard('State Board');
  const cbse = cbseRes.lastID;
  const icse = icseRes.lastID;
  const state = stateRes.lastID;

  // Schools
  const school1Res = await insertSchool('St. Mary High School', cbse, 'Delhi');
  const school2Res = await insertSchool('Delhi Public School', icse, 'Delhi');
  const school3Res = await insertSchool('Kendriya Vidyalaya', state, 'Delhi');
  const school1 = school1Res.lastID;
  const school2 = school2Res.lastID;
  const school3 = school3Res.lastID;

  // Classes
  const class8_cbseRes = await insertClass('8', cbse);
  const class9_cbseRes = await insertClass('9', cbse);
  const class8_icseRes = await insertClass('8', icse);
  const class9_stateRes = await insertClass('9', state);
  const class8_cbse = class8_cbseRes.lastID;
  const class9_cbse = class9_cbseRes.lastID;
  const class8_icse = class8_icseRes.lastID;
  const class9_state = class9_stateRes.lastID;

  // Subjects
  await insertSubject('Mathematics', cbse, class8_cbse);
  await insertSubject('Science', cbse, class8_cbse);
  await insertSubject('Physics', cbse, class8_cbse);
  await insertSubject('Chemistry', cbse, class8_cbse);
  await insertSubject('English', cbse, class8_cbse);
  await insertSubject('Mathematics', cbse, class9_cbse);
  await insertSubject('Science', cbse, class9_cbse);
  await insertSubject('Physics', cbse, class9_cbse);
  await insertSubject('Chemistry', cbse, class9_cbse);
  await insertSubject('English', cbse, class9_cbse);

  // Admin user
  const adminRes = await insertUser(
    'Lydia', 'admin@lydiatuition.com', '+919999999999', 'admin',
    hash('2000-01-01'), 'ADM001', '2000-01-01', 1
  );
  const adminId = adminRes.lastID;

  // Teacher user
  const teacherRes = await insertUser(
    'Roshan Teacher', 'roshan@lydiatuition.com', '+918888888888', 'teacher',
    hash('1985-05-15'), 'TCH001', '1985-05-15', 1
  );
  const teacherId = teacherRes.lastID;
  await insertTeacherProfile(
    teacherId, 'EMP001', 'Mathematics,Science', 'M.Sc, B.Ed',
    JSON.stringify([cbse, icse]), JSON.stringify([school1, school2]), JSON.stringify([class8_cbse, class9_cbse])
  );

  // Student 1
  const student1Res = await insertUser(
    'Arjun Kumar', null, '+917777777777', 'student',
    hash('2010-03-15'), null, '2010-03-15', 1
  );
  const student1Id = student1Res.lastID;
  await insertStudentProfile(student1Id, 'STU001', cbse, school1, class8_cbse, 'A', null);

  // Student 2
  const student2Res = await insertUser(
    'Priya Sharma', null, '+917666666666', 'student',
    hash('2011-07-22'), null, '2011-07-22', 1
  );
  const student2Id = student2Res.lastID;
  await insertStudentProfile(student2Id, 'STU002', icse, school2, class8_icse, 'B', null);

  // Parent 1 (parent of Arjun)
  const parent1Res = await insertUser(
    'Rajesh Kumar', 'rajesh@email.com', '+917555555555', 'parent',
    hash('1982-11-10'), null, '1982-11-10', 1
  );
  const parent1Id = parent1Res.lastID;
  const parent1ProfileRes = await insertParentProfile(parent1Id, 'Arjun Kumar', '2010-03-15', 'Engineer', 'Delhi', 'Father');
  const parent1ProfileId = parent1ProfileRes.lastID;
  await run('UPDATE student_profiles SET parent_id = ? WHERE user_id = ?', [parent1ProfileId, student1Id]);

  // Parent 2 (parent of Priya)
  const parent2Res = await insertUser(
    'Sunita Sharma', 'sunita@email.com', '+917444444444', 'parent',
    hash('1984-04-18'), null, '1984-04-18', 1
  );
  const parent2Id = parent2Res.lastID;
  const parent2ProfileRes = await insertParentProfile(parent2Id, 'Priya Sharma', '2011-07-22', 'Teacher', 'Delhi', 'Mother');
  const parent2ProfileId = parent2ProfileRes.lastID;
  await run('UPDATE student_profiles SET parent_id = ? WHERE user_id = ?', [parent2ProfileId, student2Id]);

  console.log('Database initialized and seeded successfully!');
  console.log('Admin: admin@lydiatuition.com / Password: 2000-01-01 (DOB)');
  console.log('Teacher: Roshan Teacher / Password: 1985-05-15 (DOB) | Serial: TCH001');
  console.log('Student: Arjun Kumar / Password: 2010-03-15 (DOB)');
  console.log('Parent: Rajesh Kumar / Password: 1982-11-10 (DOB) | Child: Arjun Kumar');
}

module.exports = { db, run, get, all, initDB };
