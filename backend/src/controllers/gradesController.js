const db = require('../config/db');

// ============================================
// TEACHER: Add/Edit Grades for a student
// ============================================
exports.addGrade = async (req, res) => {
  try {
    const { student_id, subject, exam_type, marks_obtained, max_marks, grade, remarks, date } = req.body;

    if (!student_id || !subject || !exam_type || marks_obtained === undefined || !max_marks || !date) {
      return res.status(400).json({ success: false, message: 'Student, subject, exam type, marks, max marks, and date are required.' });
    }

    // Verify student exists
    const student = await db.get('SELECT id, name FROM users WHERE id = ? AND role = ?', [student_id, 'student']);
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    // Calculate grade if not provided
    let calculatedGrade = grade;
    if (!calculatedGrade) {
      const percentage = (marks_obtained / max_marks) * 100;
      if (percentage >= 90) calculatedGrade = 'A+';
      else if (percentage >= 80) calculatedGrade = 'A';
      else if (percentage >= 70) calculatedGrade = 'B+';
      else if (percentage >= 60) calculatedGrade = 'B';
      else if (percentage >= 50) calculatedGrade = 'C';
      else if (percentage >= 40) calculatedGrade = 'D';
      else calculatedGrade = 'F';
    }

    const result = await db.run(
      'INSERT INTO grades (student_id, teacher_id, subject, exam_type, marks_obtained, max_marks, grade, remarks, date) VALUES (?,?,?,?,?,?,?,?,?)',
      [student_id, req.user.id, subject, exam_type, marks_obtained, max_marks, calculatedGrade, remarks || null, date]
    );

    const gradeId = result.lastID;

    // Notify the student
    await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, 'New Grade Published', `Your teacher has published a grade for ${subject} (${exam_type}). Marks: ${marks_obtained}/${max_marks} (${calculatedGrade})`, 'individual', student_id.toString()]
    );
    const notifResult = await db.get('SELECT last_insert_rowid() as id');
    await db.run(
      'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
      [notifResult.id, student_id]
    );

    // Notify the parent (if linked)
    const parentProfile = await db.get('SELECT * FROM parent_profiles WHERE child_name = ?', [student.name]);
    if (parentProfile) {
      const parentUser = await db.get('SELECT id FROM users WHERE id = ?', [parentProfile.user_id]);
      if (parentUser) {
        await db.run(
          'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
          [req.user.id, 'Child Grade Published', `A grade has been published for your child ${student.name} in ${subject} (${exam_type}). Marks: ${marks_obtained}/${max_marks} (${calculatedGrade})`, 'individual', parentUser.id.toString()]
        );
        const notifResult2 = await db.get('SELECT last_insert_rowid() as id');
        await db.run(
          'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
          [notifResult2.id, parentUser.id]
        );
      }
    }

    res.status(201).json({
      success: true,
      message: 'Grade added successfully and notifications sent.',
      gradeId
    });
  } catch (err) {
    console.error('Add grade error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// TEACHER: Edit Grade
// ============================================
exports.editGrade = async (req, res) => {
  try {
    const { id } = req.params;
    const { subject, exam_type, marks_obtained, max_marks, grade, remarks, date } = req.body;

    const existing = await db.get('SELECT * FROM grades WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Grade not found.' });
    }

    // Only the teacher who created it can edit (or admin)
    if (req.user.role !== 'admin' && existing.teacher_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only edit grades you created.' });
    }

    // Calculate grade if not provided
    let calculatedGrade = grade;
    if (!calculatedGrade && marks_obtained !== undefined && max_marks) {
      const percentage = (marks_obtained / max_marks) * 100;
      if (percentage >= 90) calculatedGrade = 'A+';
      else if (percentage >= 80) calculatedGrade = 'A';
      else if (percentage >= 70) calculatedGrade = 'B+';
      else if (percentage >= 60) calculatedGrade = 'B';
      else if (percentage >= 50) calculatedGrade = 'C';
      else if (percentage >= 40) calculatedGrade = 'D';
      else calculatedGrade = 'F';
    }

    await db.run(
      'UPDATE grades SET subject = ?, exam_type = ?, marks_obtained = ?, max_marks = ?, grade = ?, remarks = ?, date = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [subject || existing.subject, exam_type || existing.exam_type, marks_obtained !== undefined ? marks_obtained : existing.marks_obtained,
       max_marks || existing.max_marks, calculatedGrade || existing.grade, remarks !== undefined ? remarks : existing.remarks, date || existing.date, id]
    );

    // Notify student about grade update
    await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, 'Grade Updated', `Your grade for ${existing.subject} has been updated by your teacher.`, 'individual', existing.student_id.toString()]
    );
    const notifResult = await db.get('SELECT last_insert_rowid() as id');
    await db.run(
      'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
      [notifResult.id, existing.student_id]
    );

    // Notify parent
    const student = await db.get('SELECT name FROM users WHERE id = ?', [existing.student_id]);
    if (student) {
      const parentProfile = await db.get('SELECT * FROM parent_profiles WHERE child_name = ?', [student.name]);
      if (parentProfile) {
        const parentUser = await db.get('SELECT id FROM users WHERE id = ?', [parentProfile.user_id]);
        if (parentUser) {
          await db.run(
            'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
            [req.user.id, 'Child Grade Updated', `A grade has been updated for your child ${student.name} in ${existing.subject}.`, 'individual', parentUser.id.toString()]
          );
          const notifResult2 = await db.get('SELECT last_insert_rowid() as id');
          await db.run(
            'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
            [notifResult2.id, parentUser.id]
          );
        }
      }
    }

    res.json({ success: true, message: 'Grade updated successfully and notifications sent.' });
  } catch (err) {
    console.error('Edit grade error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// TEACHER: Delete Grade
// ============================================
exports.deleteGrade = async (req, res) => {
  try {
    const { id } = req.params;

    const existing = await db.get('SELECT * FROM grades WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Grade not found.' });
    }

    if (req.user.role !== 'admin' && existing.teacher_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only delete grades you created.' });
    }

    await db.run('DELETE FROM grades WHERE id = ?', [id]);

    // Notify student
    await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, 'Grade Removed', `A grade for ${existing.subject} has been removed.`, 'individual', existing.student_id.toString()]
    );
    const notifResult = await db.get('SELECT last_insert_rowid() as id');
    await db.run(
      'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
      [notifResult.id, existing.student_id]
    );

    res.json({ success: true, message: 'Grade deleted successfully.' });
  } catch (err) {
    console.error('Delete grade error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// TEACHER: View all grades they assigned
// ============================================
exports.getTeacherGrades = async (req, res) => {
  try {
    const { student_id, subject } = req.query;

    let sql = `
      SELECT g.id, g.student_id, g.subject, g.exam_type, g.marks_obtained, g.max_marks,
             g.grade, g.remarks, g.date, g.created_at, g.updated_at,
             u.name as student_name, u.name as teacher_name
      FROM grades g
      JOIN users u ON g.student_id = u.id
      WHERE g.teacher_id = ?
    `;
    const params = [req.user.id];

    if (student_id) { sql += ' AND g.student_id = ?'; params.push(student_id); }
    if (subject) { sql += ' AND g.subject = ?'; params.push(subject); }

    sql += ' ORDER BY g.date DESC, g.created_at DESC';
    const grades = await db.all(sql, params);

    res.json({ success: true, grades });
  } catch (err) {
    console.error('Get teacher grades error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// STUDENT: View their own grades
// ============================================
exports.getMyGrades = async (req, res) => {
  try {
    const sql = `
      SELECT g.id, g.subject, g.exam_type, g.marks_obtained, g.max_marks,
             g.grade, g.remarks, g.date, g.created_at, g.updated_at,
             u.name as teacher_name
      FROM grades g
      JOIN users u ON g.teacher_id = u.id
      WHERE g.student_id = ?
      ORDER BY g.date DESC, g.created_at DESC
    `;
    const grades = await db.all(sql, [req.user.id]);

    res.json({ success: true, grades });
  } catch (err) {
    console.error('Get my grades error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// PARENT: View child's grades
// ============================================
exports.getChildGrades = async (req, res) => {
  try {
    const profile = await db.get('SELECT * FROM parent_profiles WHERE user_id = ?', [req.user.id]);
    if (!profile) {
      return res.status(403).json({ success: false, message: 'Parent profile not found.' });
    }

    const child = await db.get('SELECT id, name FROM users WHERE LOWER(name) = LOWER(?) AND role = ?', [profile.child_name, 'student']);
    if (!child) {
      return res.status(404).json({ success: false, message: 'Child student not found.' });
    }

    const sql = `
      SELECT g.id, g.subject, g.exam_type, g.marks_obtained, g.max_marks,
             g.grade, g.remarks, g.date, g.created_at, g.updated_at,
             u.name as teacher_name
      FROM grades g
      JOIN users u ON g.teacher_id = u.id
      WHERE g.student_id = ?
      ORDER BY g.date DESC, g.created_at DESC
    `;
    const grades = await db.all(sql, [child.id]);

    res.json({ success: true, grades, child_name: child.name, child_id: child.id });
  } catch (err) {
    console.error('Get child grades error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// ADMIN: View all grades
// ============================================
exports.getAllGrades = async (req, res) => {
  try {
    const { student_id, teacher_id, subject } = req.query;

    let sql = `
      SELECT g.id, g.student_id, g.teacher_id, g.subject, g.exam_type, g.marks_obtained,
             g.max_marks, g.grade, g.remarks, g.date, g.created_at,
             s.name as student_name, t.name as teacher_name
      FROM grades g
      JOIN users s ON g.student_id = s.id
      JOIN users t ON g.teacher_id = t.id
      WHERE 1=1
    `;
    const params = [];

    if (student_id) { sql += ' AND g.student_id = ?'; params.push(student_id); }
    if (teacher_id) { sql += ' AND g.teacher_id = ?'; params.push(teacher_id); }
    if (subject) { sql += ' AND g.subject = ?'; params.push(subject); }

    sql += ' ORDER BY g.date DESC, g.created_at DESC';
    const grades = await db.all(sql, params);

    res.json({ success: true, grades });
  } catch (err) {
    console.error('Get all grades error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// Get grade by ID
// ============================================
exports.getGradeById = async (req, res) => {
  try {
    const { id } = req.params;
    const grade = await db.get(`
      SELECT g.*, s.name as student_name, t.name as teacher_name
      FROM grades g
      JOIN users s ON g.student_id = s.id
      JOIN users t ON g.teacher_id = t.id
      WHERE g.id = ?
    `, [id]);

    if (!grade) {
      return res.status(404).json({ success: false, message: 'Grade not found.' });
    }

    // Check access: admin, the teacher who created it, the student, or the student's parent
    if (req.user.role === 'admin') {
      return res.json({ success: true, grade });
    }

    if (req.user.role === 'teacher' && grade.teacher_id === req.user.id) {
      return res.json({ success: true, grade });
    }

    if (req.user.role === 'student' && grade.student_id === req.user.id) {
      return res.json({ success: true, grade });
    }

    if (req.user.role === 'parent') {
      const profile = await db.get('SELECT * FROM parent_profiles WHERE user_id = ?', [req.user.id]);
      if (profile && profile.child_name) {
        const child = await db.get('SELECT id FROM users WHERE LOWER(name) = LOWER(?) AND role = ?', [profile.child_name, 'student']);
        if (child && child.id === grade.student_id) {
          return res.json({ success: true, grade });
        }
      }
    }

    return res.status(403).json({ success: false, message: 'Access denied to this grade.' });
  } catch (err) {
    console.error('Get grade by ID error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};
