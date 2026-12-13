const db = require('./src/config/db');
(async () => {
  await db.run('PRAGMA foreign_keys = OFF');
  const patterns = ["'FK Bad %'", "'Valid Student %'", "'Test %'", "'Bad %'", "'Dup %'", "'P2%'", "'Tch %'", "'New Student Test'"];
  const where = patterns.map(p => `name LIKE ${p}`).join(' OR ');
  await db.run(`DELETE FROM grades WHERE student_id IN (SELECT id FROM users WHERE ${where}) OR teacher_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM doubts WHERE student_id IN (SELECT id FROM users WHERE ${where}) OR assigned_teacher_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM student_homework WHERE student_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM learning_progress WHERE student_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM homework WHERE teacher_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM topics WHERE teacher_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM student_profiles WHERE user_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM teacher_profiles WHERE user_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM parent_profiles WHERE user_id IN (SELECT id FROM users WHERE ${where})`);
  await db.run(`DELETE FROM users WHERE ${where}`);
  await db.run('PRAGMA foreign_keys = ON');
  console.log('Cleaned up test users.');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
