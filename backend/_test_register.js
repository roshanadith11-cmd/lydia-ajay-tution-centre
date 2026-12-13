const db = require('./src/config/db');
const bcrypt = require('bcryptjs');

async function test() {
  try {
    console.log('DB connected.');

    // Simulate what register() does for a STUDENT
    const name = 'Test Student';
    const email = 'teststudent@example.com';
    const phone = null;
    const role = 'student';
    const password = undefined;
    const serial_code = undefined;
    const dob = '2010-03-15';

    let effectiveDob = dob;
    const userPassword = password || effectiveDob;
    const passwordHash = bcrypt.hashSync(userPassword, 10);

    console.log('Inserting user...');
    const result = await db.run(
      'INSERT INTO users (name, email, phone, role, password_hash, serial_code, dob) VALUES (?,?,?,?,?,?,?)',
      [name, email || null, phone || null, role, passwordHash, serial_code || null, dob]
    );
    console.log('INSERT result keys:', Object.keys(result));
    console.log('lastID:', result.lastID, 'changes:', result.changes);

    const userId = result.lastID;

    console.log('Inserting student profile...');
    await db.run(
      'INSERT INTO student_profiles (user_id, board_id, class_id, admission_date) VALUES (?,?,?,?)',
      [userId, 1, 1, '2024-01-01']
    );
    console.log('Student profile inserted OK.');

    // Cleanup
    await db.run('DELETE FROM student_profiles WHERE user_id = ?', [userId]);
    await db.run('DELETE FROM users WHERE id = ?', [userId]);
    console.log('Cleanup done. TEST PASSED for student.');

    // Now test TEACHER
    console.log('\n--- Testing TEACHER ---');
    const tResult = await db.run(
      'INSERT INTO users (name, email, phone, role, password_hash, serial_code, dob) VALUES (?,?,?,?,?,?,?)',
      ['Test Teacher', 'testteacher@example.com', null, 'teacher', bcrypt.hashSync('1985-05-15', 10), null, '1985-05-15']
    );
    const tId = tResult.lastID;
    await db.run('INSERT INTO teacher_profiles (user_id, assigned_classes) VALUES (?,?)', [tId, JSON.stringify([1])]);
    await db.run('DELETE FROM teacher_profiles WHERE user_id = ?', [tId]);
    await db.run('DELETE FROM users WHERE id = ?', [tId]);
    console.log('Teacher TEST PASSED.');

    // Now test PARENT
    console.log('\n--- Testing PARENT ---');
    const pResult = await db.run(
      'INSERT INTO users (name, email, phone, role, password_hash, serial_code, dob) VALUES (?,?,?,?,?,?,?)',
      ['Test Parent', 'testparent@example.com', null, 'parent', bcrypt.hashSync('1982-11-10', 10), null, '1982-11-10']
    );
    const pId = pResult.lastID;
    // Find an existing student
    const student = await db.get("SELECT id FROM users WHERE role = 'student' LIMIT 1");
    console.log('Found student:', student);
    if (student) {
      await db.run('INSERT INTO parent_profiles (user_id, child_name, child_dob) VALUES (?,?,?)', [pId, 'Child', '2010-03-15']);
      await db.run('UPDATE student_profiles SET parent_id = (SELECT id FROM parent_profiles WHERE user_id = ?) WHERE user_id = ?', [pId, student.id]);
    }
    await db.run('DELETE FROM parent_profiles WHERE user_id = ?', [pId]);
    await db.run('DELETE FROM users WHERE id = ?', [pId]);
    console.log('Parent TEST PASSED.');

    process.exit(0);
  } catch (err) {
    console.error('TEST FAILED:', err.message);
    console.error(err);
    process.exit(1);
  }
}

test();
