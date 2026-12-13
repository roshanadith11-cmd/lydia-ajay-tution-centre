const db = require('../config/db');
const bcrypt = require('bcryptjs');

exports.getAllUsers = async (req, res) => {
  try {
    const { role, active } = req.query;
    let sql = `
      SELECT u.id, u.name, u.email, u.phone, u.role, u.serial_code, u.dob, u.is_active, u.created_at
      FROM users u WHERE 1=1
    `;
    const params = [];

    if (role) { sql += ' AND u.role = ?'; params.push(role); }
    if (active !== undefined) { sql += ' AND u.is_active = ?'; params.push(active === 'true' ? 1 : 0); }
    sql += ' ORDER BY u.created_at DESC';

    const users = await db.all(sql, params);
    res.json({ success: true, users });
  } catch (err) {
    console.error('Get users error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

exports.getUserById = async (req, res) => {
  try {
    const user = await db.get(
      'SELECT id, name, email, phone, role, serial_code, dob, is_active, created_at FROM users WHERE id = ?',
      [req.params.id]
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    let profile = null;
    let grades = null;
    if (user.role === 'student') {
      profile = await db.get(`
        SELECT sp.*, b.name as board_name, s.name as school_name, c.name as class_name
        FROM student_profiles sp
        LEFT JOIN boards b ON sp.board_id = b.id
        LEFT JOIN schools s ON sp.school_id = s.id
        LEFT JOIN classes c ON sp.class_id = c.id
        WHERE sp.user_id = ?
      `, [user.id]);

      // Admin can view grade details in student details
      if (req.user && req.user.role === 'admin') {
        grades = await db.all(`
          SELECT g.id, g.subject, g.exam_type, g.marks_obtained, g.max_marks,
                 g.grade, g.remarks, g.date, g.created_at,
                 u.name as teacher_name
          FROM grades g
          LEFT JOIN users u ON g.teacher_id = u.id
          WHERE g.student_id = ?
          ORDER BY g.date DESC, g.created_at DESC
        `, [user.id]);
      }
    } else if (user.role === 'teacher') {
      profile = await db.get('SELECT * FROM teacher_profiles WHERE user_id = ?', [user.id]);
    } else if (user.role === 'parent') {
      profile = await db.get('SELECT * FROM parent_profiles WHERE user_id = ?', [user.id]);
    }

    res.json({ success: true, user, profile, grades });
  } catch (err) {
    console.error('Get user error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, role, serial_code, dob, is_active, password } = req.body;

    const user = await db.get('SELECT * FROM users WHERE id = ?', [id]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admin can modify these fields.' });
    }

    const updates = [];
    const params = [];

    if (name !== undefined) { updates.push('name = ?'); params.push(name); }
    if (email !== undefined) { updates.push('email = ?'); params.push(email); }
    if (phone !== undefined) { updates.push('phone = ?'); params.push(phone); }
    if (role !== undefined) { updates.push('role = ?'); params.push(role); }
    if (serial_code !== undefined) { updates.push('serial_code = ?'); params.push(serial_code); }
    if (dob !== undefined) { updates.push('dob = ?'); params.push(dob); }
    if (is_active !== undefined) { updates.push('is_active = ?'); params.push(is_active ? 1 : 0); }
    if (password !== undefined) {
      updates.push('password_hash = ?');
      params.push(bcrypt.hashSync(password, 10));
    } else if (dob !== undefined) {
      // When DOB changes and no explicit password given, set password = new DOB
      updates.push('password_hash = ?');
      params.push(bcrypt.hashSync(dob, 10));
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'No fields to update.' });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);

    await db.run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    res.json({ success: true, message: 'User updated successfully.' });
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { hard = false } = req.query;

    const user = await db.get('SELECT * FROM users WHERE id = ?', [id]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (user.role === 'admin') {
      return res.status(403).json({ success: false, message: 'Cannot delete admin user.' });
    }

    if (hard === 'true') {
      // Delete all related records first to avoid foreign key constraints
      await db.run('DELETE FROM notification_recipients WHERE user_id = ?', [id]);
      await db.run('DELETE FROM notifications WHERE sender_id = ?', [id]);
      await db.run('DELETE FROM grades WHERE student_id = ? OR teacher_id = ?', [id, id]);
      await db.run('DELETE FROM doubts WHERE student_id = ? OR assigned_teacher_id = ?', [id, id]);
      await db.run('DELETE FROM parent_requirements WHERE parent_id = ? OR student_id = ?', [id, id]);
      await db.run('DELETE FROM learning_progress WHERE student_id = ?', [id]);
      await db.run('DELETE FROM student_homework WHERE student_id = ?', [id]);
      await db.run('DELETE FROM homework WHERE teacher_id = ?', [id]);
      await db.run('DELETE FROM topics WHERE teacher_id = ?', [id]);
      await db.run('DELETE FROM student_profiles WHERE user_id = ?', [id]);
      await db.run('DELETE FROM teacher_profiles WHERE user_id = ?', [id]);

      // If deleting a parent, unlink any student_profiles that reference this parent's profile
      if (user.role === 'parent') {
        const parentProfile = await db.get('SELECT id FROM parent_profiles WHERE user_id = ?', [id]);
        if (parentProfile) {
          await db.run('UPDATE student_profiles SET parent_id = NULL WHERE parent_id = ?', [parentProfile.id]);
        }
      }

      await db.run('DELETE FROM parent_profiles WHERE user_id = ?', [id]);
      
      // Finally delete the user
      await db.run('DELETE FROM users WHERE id = ?', [id]);
      res.json({ success: true, message: 'User deleted permanently.' });
    } else {
      await db.run('UPDATE users SET is_active = 0 WHERE id = ?', [id]);
      res.json({ success: true, message: 'User deactivated (access revoked).' });
    }
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getStats = async (req, res) => {
  try {
    const totalStudents = (await db.get("SELECT COUNT(*) as c FROM users WHERE role = 'student' AND is_active = 1")).c;
    const totalTeachers = (await db.get("SELECT COUNT(*) as c FROM users WHERE role = 'teacher' AND is_active = 1")).c;
    const totalParents = (await db.get("SELECT COUNT(*) as c FROM users WHERE role = 'parent' AND is_active = 1")).c;
    const totalAdmins = (await db.get("SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND is_active = 1")).c;
    const totalInactive = (await db.get('SELECT COUNT(*) as c FROM users WHERE is_active = 0')).c;

    const boards = await db.all('SELECT id, name FROM boards');
    const schools = await db.all('SELECT id, name FROM schools');
    const classes = await db.all('SELECT id, name FROM classes');

    res.json({
      success: true,
      stats: { totalStudents, totalTeachers, totalParents, totalAdmins, totalInactive, boards, schools, classes }
    });
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};
