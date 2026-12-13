const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'lydia_tuition_super_secret_key_change_in_production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

function generateToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role, serial_code: user.serial_code },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

/**
 * Register a new user (Admin only)
 */
exports.register = async (req, res) => {
  try {
    const { name, email, phone, role, password, serial_code, dob } = req.body;

    if (!name || !role || !dob) {
      return res.status(400).json({ success: false, message: 'Name, role, and DOB are required.' });
    }

    // DOB serves as the default password
    // For parents linked to a student, use the child's DOB as the password
    let effectiveDob = dob;
    if (role === 'parent' && req.body.child_student_id) {
      const student = await db.get('SELECT dob FROM users WHERE id = ? AND role = ?', [req.body.child_student_id, 'student']);
      if (student && student.dob) {
        effectiveDob = student.dob;
      }
    }
    const userPassword = password || effectiveDob;

    if (!['admin', 'teacher', 'student', 'parent'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role.' });
    }

    if (email) {
      const existing = await db.get('SELECT id FROM users WHERE email = ?', [email]);
      if (existing) {
        return res.status(409).json({ success: false, message: 'Email already registered.' });
      }
    }

    if (serial_code) {
      const existing = await db.get('SELECT id FROM users WHERE serial_code = ?', [serial_code]);
      if (existing) {
        return res.status(409).json({ success: false, message: 'Serial code already exists.' });
      }
    }

    const passwordHash = bcrypt.hashSync(userPassword, 10);
    const result = await db.run(
      'INSERT INTO users (name, email, phone, role, password_hash, serial_code, dob) VALUES (?,?,?,?,?,?,?)',
      [name, email || null, phone || null, role, passwordHash, serial_code || null, dob]
    );

    const userId = result.lastID;
    const user = await db.get(
      'SELECT id, name, email, phone, role, serial_code, dob, is_active, created_at FROM users WHERE id = ?',
      [userId]
    );

    // Create profile based on role
    if (role === 'student') {
      await db.run(
        'INSERT INTO student_profiles (user_id, board_id, class_id, admission_date) VALUES (?,?,?,?)',
        [userId, req.body.board_id || null, req.body.class_id || null, req.body.date_of_joining || null]
      );
    } else if (role === 'teacher') {
      // assigned_classes is stored as a JSON array of class ids
      let assignedClassesJson = '[]';
      if (req.body.assigned_classes) {
        const arr = Array.isArray(req.body.assigned_classes)
          ? req.body.assigned_classes
          : (typeof req.body.assigned_classes === 'string'
              ? JSON.parse(req.body.assigned_classes || '[]')
              : []);
        assignedClassesJson = JSON.stringify(arr);
      }
      await db.run('INSERT INTO teacher_profiles (user_id, assigned_classes) VALUES (?,?)', [userId, assignedClassesJson]);
    } else if (role === 'parent') {
      // Link parent to an existing student if child_student_id is provided
      let childName = req.body.child_name || name;
      let childDob = req.body.child_dob || null;
      let childStudentId = req.body.child_student_id || null;

      if (childStudentId) {
        const student = await db.get('SELECT name, dob FROM users WHERE id = ? AND role = ?', [childStudentId, 'student']);
        if (student) {
          childName = student.name;
          childDob = student.dob;
        }
      }

      await db.run('INSERT INTO parent_profiles (user_id, child_name, child_dob) VALUES (?,?,?)', [userId, childName, childDob]);

      // Link the student to this parent via student_profiles.parent_id
      if (childStudentId) {
        await db.run('UPDATE student_profiles SET parent_id = (SELECT id FROM parent_profiles WHERE user_id = ?) WHERE user_id = ?', [userId, childStudentId]);
      }
    }

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: 'User registered successfully.',
      token,
      user: { ...user, password_hash: undefined }
    });
  } catch (err) {
    console.error('Register error:', err);

    // SQLite constraint violations (e.g. FK board/class, duplicate email/serial_code)
    if (err.code === 'SQLITE_CONSTRAINT') {
      const msg = err.message || '';
      if (msg.includes('FOREIGN KEY constraint failed')) {
        return res.status(400).json({ success: false, message: 'Invalid board or class selected. Please pick valid options from the dropdowns.' });
      }
      if (msg.includes('UNIQUE constraint failed')) {
        return res.status(409).json({ success: false, message: 'A user with this email or serial code already exists.' });
      }
      return res.status(400).json({ success: false, message: 'Database constraint failed: ' + msg });
    }

    res.status(500).json({ success: false, message: 'Server error during registration: ' + (err.message || 'unknown error') });
  }
};

/**
 * Login - supports multiple login methods based on role
 */
exports.login = async (req, res) => {
  try {
    const { role, identifier, password, dob } = req.body;

    if (!role || !identifier || !dob) {
      return res.status(400).json({ success: false, message: 'Role, identifier (name/email), and DOB are required.' });
    }

    // DOB serves as the password for all login types
    let loginPassword = dob;

    let user = null;

    if (role === 'student') {
      user = await db.get(
        'SELECT * FROM users WHERE role = ? AND LOWER(name) = LOWER(?) AND dob = ? AND is_active = 1',
        [role, identifier, dob]
      );
    } else if (role === 'parent') {
      // Find parent by name (parent's own DOB is not used for login lookup)
      user = await db.get(
        'SELECT * FROM users WHERE role = ? AND LOWER(name) = LOWER(?) AND is_active = 1',
        [role, identifier]
      );
      if (user) {
        const profile = await db.get('SELECT * FROM parent_profiles WHERE user_id = ?', [user.id]);
        if (!profile) {
          return res.status(401).json({ success: false, message: 'Parent profile not found.' });
        }
        // The parent's password is the child's DOB (set during registration)
        // Verify the DOB entered matches the linked child's DOB
        if (profile.child_dob && dob !== profile.child_dob) {
          return res.status(401).json({ success: false, message: 'Invalid credentials. Please check your details.' });
        }
        // Fallback: check linked student's DOB
        if (!profile.child_dob) {
          const student = await db.get(`
            SELECT u.dob FROM users u
            JOIN student_profiles sp ON sp.user_id = u.id
            WHERE sp.parent_id = ?
          `, [profile.id]);
          if (student && student.dob && dob !== student.dob) {
            return res.status(401).json({ success: false, message: 'Invalid credentials. Please check your details.' });
          }
        }
      }
    } else if (role === 'teacher') {
      user = await db.get(
        'SELECT * FROM users WHERE role = ? AND LOWER(name) = LOWER(?) AND dob = ? AND is_active = 1',
        [role, identifier, dob]
      );
    } else if (role === 'admin') {
      user = await db.get(
        'SELECT * FROM users WHERE role = ? AND (LOWER(email) = LOWER(?) OR LOWER(name) = LOWER(?)) AND dob = ? AND is_active = 1',
        [role, identifier, identifier, dob]
      );
    } else {
      return res.status(400).json({ success: false, message: 'Invalid role.' });
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials. Please check your details.' });
    }

    const validPassword = bcrypt.compareSync(loginPassword, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const token = generateToken(user);

    // Fetch profile data
    let profile = null;
    if (user.role === 'student') {
      profile = await db.get(`
        SELECT sp.*, b.name as board_name, s.name as school_name, c.name as class_name
        FROM student_profiles sp
        LEFT JOIN boards b ON sp.board_id = b.id
        LEFT JOIN schools s ON sp.school_id = s.id
        LEFT JOIN classes c ON sp.class_id = c.id
        WHERE sp.user_id = ?
      `, [user.id]);
    } else if (user.role === 'teacher') {
      profile = await db.get('SELECT * FROM teacher_profiles WHERE user_id = ?', [user.id]);
    } else if (user.role === 'parent') {
      profile = await db.get('SELECT * FROM parent_profiles WHERE user_id = ?', [user.id]);
      if (profile) {
        const student = await db.get(`
          SELECT u.id, u.name, u.dob, sp.roll_no, b.name as board_name, s.name as school_name, c.name as class_name
          FROM users u
          JOIN student_profiles sp ON sp.user_id = u.id
          LEFT JOIN boards b ON sp.board_id = b.id
          LEFT JOIN schools s ON sp.school_id = s.id
          LEFT JOIN classes c ON sp.class_id = c.id
          WHERE sp.parent_id = ?
        `, [profile.id]);
        profile.child_student = student;
      }
    }

    res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        serial_code: user.serial_code,
        dob: user.dob,
        is_active: user.is_active
      },
      profile
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Server error during login.' });
  }
};

/**
 * Get current user profile
 */
exports.me = async (req, res) => {
  try {
    const user = await db.get(
      'SELECT id, name, email, phone, role, serial_code, dob, is_active, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    res.json({ success: true, user });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};

/**
 * Change password
 */
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);

    if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    const hash = bcrypt.hashSync(newPassword, 10);
    await db.run(
      'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [hash, user.id]
    );

    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ success: false, message: 'Server error.' });
  }
};
