const db = require('../config/db');

// ============================================
// TOPICS
// ============================================
exports.getTopics = async (req, res) => {
  try {
    const { class_id, subject_id, board_id, date } = req.query;

    let sql = `
      SELECT t.id, t.topic_name, t.description, t.date,
             u.name as teacher_name,
             sub.name as subject_name,
             b.name as board_name,
             c.name as class_name
      FROM topics t
      JOIN users u ON t.teacher_id = u.id
      LEFT JOIN subjects sub ON t.subject_id = sub.id
      LEFT JOIN boards b ON t.board_id = b.id
      LEFT JOIN classes c ON t.class_id = c.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'student') {
      const profile = await db.get('SELECT * FROM student_profiles WHERE user_id = ?', [req.user.id]);
      if (profile) {
        sql += ' AND t.board_id = ? AND t.class_id = ?';
        params.push(profile.board_id, profile.class_id);
      }
    }

    if (class_id) { sql += ' AND t.class_id = ?'; params.push(class_id); }
    if (subject_id) { sql += ' AND t.subject_id = ?'; params.push(subject_id); }
    if (board_id) { sql += ' AND t.board_id = ?'; params.push(board_id); }
    if (date) { sql += ' AND t.date = ?'; params.push(date); }

    sql += ' ORDER BY t.date DESC, t.created_at DESC';
    const topics = await db.all(sql, params);

    res.json({ success: true, topics });
  } catch (err) {
    console.error('Get topics error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.saveTopic = async (req, res) => {
  try {
    const { class_id, subject_id, board_id, topic_name, description, date, pg_no } = req.body;

    if (!topic_name || !date) {
      return res.status(400).json({ success: false, message: 'Topic name and date are required.' });
    }

    const result = await db.run(
      'INSERT INTO topics (teacher_id, class_id, subject_id, board_id, topic_name, description, pg_no, date) VALUES (?,?,?,?,?,?,?,?)',
      [req.user.id, class_id || null, subject_id || null, board_id || null, topic_name, description || null, pg_no || null, date]
    );

    const topicId = result.lastID;

    // Notify all students in that class/board
    const students = await db.all(`
      SELECT u.id FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      WHERE sp.board_id = ? AND sp.class_id = ? AND u.is_active = 1
    `, [board_id || null, class_id || null]);

    // Create notification
    const notifResult = await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, 'New Topic Covered', `Topic "${topic_name}" has been covered today.`, 'class', class_id || '']
    );

    const notificationId = notifResult.lastID;

    // Add recipients
    for (const s of students) {
      await db.run(
        'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
        [notificationId, s.id]
      );
    }

    res.status(201).json({
      success: true,
      message: 'Topic saved and students notified.',
      topicId
    });
  } catch (err) {
    console.error('Save topic error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// HOMEWORK
// ============================================

exports.assignHomework = async (req, res) => {
  try {
    const { class_id, subject_id, board_id, title, description, due_date, pg_no } = req.body;

    if (!title || !due_date) {
      return res.status(400).json({ success: false, message: 'Title and due date are required.' });
    }

    const result = await db.run(
      'INSERT INTO homework (teacher_id, class_id, subject_id, board_id, title, description, pg_no, due_date) VALUES (?,?,?,?,?,?,?,?)',
      [req.user.id, class_id || null, subject_id || null, board_id || null, title, description || null, pg_no || null, due_date]
    );

    const homeworkId = result.lastID;

    const students = await db.all(`
      SELECT u.id FROM users u
      JOIN student_profiles sp ON sp.user_id = u.id
      WHERE sp.class_id = ? AND u.is_active = 1
    `, [class_id || null]);

    for (const s of students) {
      await db.run(
        'INSERT INTO student_homework (homework_id, student_id, status) VALUES (?,?,?)',
        [homeworkId, s.id, 'pending']
      );
    }

    const notifResult = await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, 'New Homework Assigned', `Homework "${title}" has been assigned. Due: ${due_date}`, 'class', class_id || '']
    );

    const notificationId = notifResult.lastID;
    for (const s of students) {
      await db.run(
        'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
        [notificationId, s.id]
      );
    }

    res.status(201).json({ success: true, message: 'Homework assigned.', homeworkId });
  } catch (err) {
    console.error('Assign homework error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getMyHomework = async (req, res) => {
  try {
    const homework = await db.all(`
      SELECT sh.id, sh.status, sh.submitted_at, sh.remarks,
             h.id as homework_id, h.title, h.description, h.due_date, h.created_at,
             u.name as teacher_name, sub.name as subject_name
      FROM student_homework sh
      JOIN homework h ON h.id = sh.homework_id
      JOIN users u ON h.teacher_id = u.id
      LEFT JOIN subjects sub ON h.subject_id = sub.id
      WHERE sh.student_id = ?
      ORDER BY h.due_date ASC
    `, [req.user.id]);

    res.json({ success: true, homework });
  } catch (err) {
    console.error('Get my homework error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.updateHomeworkStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, remarks } = req.body;

    const sh = await db.get('SELECT * FROM student_homework WHERE id = ? AND student_id = ?', [id, req.user.id]);
    if (!sh) {
      return res.status(404).json({ success: false, message: 'Homework record not found.' });
    }

    await db.run(
      'UPDATE student_homework SET status = ?, remarks = ?, submitted_at = CURRENT_TIMESTAMP WHERE id = ?',
      [status, remarks || null, id]
    );

    res.json({ success: true, message: 'Homework status updated.' });
  } catch (err) {
    console.error('Update homework status error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getHomeworkSubmissions = async (req, res) => {
  try {
    const { class_id } = req.query;

    let sql = `
      SELECT sh.id, sh.status, sh.submitted_at, sh.remarks,
             h.title, h.due_date,
             u.id as student_id, u.name as student_name, sp.roll_no
      FROM student_homework sh
      JOIN homework h ON h.id = sh.homework_id
      JOIN users u ON sh.student_id = u.id
      JOIN student_profiles sp ON sp.user_id = u.id
      WHERE h.teacher_id = ?
    `;
    const params = [req.user.id];

    if (class_id) {
      sql += ' AND sp.class_id = ?';
      params.push(class_id);
    }

    sql += ' ORDER BY h.due_date ASC, u.name ASC';
    const submissions = await db.all(sql, params);

    res.json({ success: true, submissions });
  } catch (err) {
    console.error('Get homework submissions error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// DOUBTS
// ============================================

exports.submitDoubt = async (req, res) => {
  try {
    const { subject, topic, question } = req.body;

    if (!subject || !topic || !question) {
      return res.status(400).json({ success: false, message: 'Subject, topic, and question are required.' });
    }

    const profile = await db.get('SELECT * FROM student_profiles WHERE user_id = ?', [req.user.id]);
    let assignedTeacherId = null;

    if (profile) {
      const teachers = await db.all(`
        SELECT u.id FROM users u
        JOIN teacher_profiles tp ON tp.user_id = u.id
        WHERE u.role = 'teacher' AND u.is_active = 1
      `);
      if (teachers.length > 0) {
        assignedTeacherId = teachers[0].id;
      }
    }

    const result = await db.run(
      'INSERT INTO doubts (student_id, subject, topic, question, assigned_teacher_id) VALUES (?,?,?,?,?)',
      [req.user.id, subject, topic, question, assignedTeacherId]
    );

    const doubtId = result.lastID;

    if (assignedTeacherId) {
      const notifResult = await db.run(
        'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
        [req.user.id, 'New Doubt Raised', `Student ${req.user.name} raised a doubt in ${subject} - ${topic}`, 'individual', assignedTeacherId.toString()]
      );
      await db.run(
        'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
        [notifResult.lastID, assignedTeacherId]
      );
    }

    res.status(201).json({ success: true, message: 'Doubt submitted. Teacher notified.', doubtId });
  } catch (err) {
    console.error('Submit doubt error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getDoubts = async (req, res) => {
  try {
    const { status } = req.query;

    let sql = `
      SELECT d.id, d.subject, d.topic, d.question, d.status, d.created_at, d.resolved_at,
             u.id as student_id, u.name as student_name, sp.roll_no
      FROM doubts d
      JOIN users u ON d.student_id = u.id
      JOIN student_profiles sp ON sp.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'teacher') {
      const tp = await db.get('SELECT assigned_classes FROM teacher_profiles WHERE user_id = ?', [req.user.id]);
      sql += ' AND sp.class_id IN (SELECT value FROM json_each(?))';
      params.push(tp ? tp.assigned_classes : '[]');
    }

    if (status) {
      sql += ' AND d.status = ?';
      params.push(status);
    }

    sql += ' ORDER BY d.created_at DESC';
    const doubts = await db.all(sql, params);

    res.json({ success: true, doubts });
  } catch (err) {
    console.error('Get doubts error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.resolveDoubt = async (req, res) => {
  try {
    const { id } = req.params;
    const doubt = await db.get('SELECT * FROM doubts WHERE id = ?', [id]);
    if (!doubt) {
      return res.status(404).json({ success: false, message: 'Doubt not found.' });
    }

    await db.run(
      'UPDATE doubts SET status = ?, resolved_at = CURRENT_TIMESTAMP WHERE id = ?',
      ['resolved', id]
    );

    const notifResult = await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, 'Doubt Resolved', `Your doubt in ${doubt.subject} - ${doubt.topic} has been resolved.`, 'individual', doubt.student_id.toString()]
    );
    await db.run(
      'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
      [notifResult.lastID, doubt.student_id]
    );

    res.json({ success: true, message: 'Doubt marked as resolved.' });
  } catch (err) {
    console.error('Resolve doubt error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// LEARNING PROGRESS
// ============================================

exports.recordProgress = async (req, res) => {
  try {
    const { student_id, topic_id, score, remarks } = req.body;

    if (!student_id || score === undefined) {
      return res.status(400).json({ success: false, message: 'Student ID and score are required.' });
    }

    await db.run(
      'INSERT INTO learning_progress (student_id, topic_id, score, remarks) VALUES (?,?,?,?)',
      [student_id, topic_id || null, score, remarks || null]
    );

    const student = await db.get('SELECT name FROM users WHERE id = ?', [student_id]);
    const profile = await db.get('SELECT * FROM parent_profiles WHERE child_name = ?', [student ? student.name : '']);
    if (profile) {
      const parentUser = await db.get('SELECT id FROM users WHERE id = ?', [profile.user_id]);
      if (parentUser) {
        const notifResult = await db.run(
          'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
          [req.user.id, 'Learning Progress Update', `${student.name} scored ${score} on a topic. ${remarks || ''}`, 'individual', parentUser.id.toString()]
        );
        await db.run(
          'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
          [notifResult.lastID, parentUser.id]
        );
      }
    }

    res.status(201).json({ success: true, message: 'Learning progress recorded.' });
  } catch (err) {
    console.error('Record progress error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getProgress = async (req, res) => {
  try {
    let sql = `
      SELECT lp.id, lp.score, lp.remarks, lp.date,
             t.topic_name, sub.name as subject_name
      FROM learning_progress lp
      LEFT JOIN topics t ON lp.topic_id = t.id
      LEFT JOIN subjects sub ON t.subject_id = sub.id
      WHERE lp.student_id = ?
    `;
    let params = [req.user.id];

    if (req.user.role === 'parent') {
      const profile = await db.get('SELECT * FROM parent_profiles WHERE user_id = ?', [req.user.id]);
      if (profile && profile.child_name) {
        const child = await db.get('SELECT id FROM users WHERE LOWER(name) = LOWER(?) AND role = ?', [profile.child_name, 'student']);
        if (child) {
          params[0] = child.id;
        }
      }
    }

    sql += ' ORDER BY lp.date DESC';
    const progress = await db.all(sql, params);

    res.json({ success: true, progress });
  } catch (err) {
    console.error('Get progress error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

// ============================================
// PARENT REQUIREMENTS
// ============================================

exports.addParentRequirement = async (req, res) => {
  try {
    const { student_id, subject, topic, focus_area } = req.body;

    if (!student_id || !subject || !topic || !focus_area) {
      return res.status(400).json({ success: false, message: 'All fields are required.' });
    }

    const profile = await db.get('SELECT * FROM parent_profiles WHERE user_id = ?', [req.user.id]);
    if (!profile) {
      return res.status(403).json({ success: false, message: 'Parent profile not found.' });
    }

    const result = await db.run(
      'INSERT INTO parent_requirements (parent_id, student_id, subject, topic, focus_area) VALUES (?,?,?,?,?)',
      [req.user.id, student_id, subject, topic, focus_area]
    );

    const requirementId = result.lastID;

    const teachers = await db.all(`
      SELECT u.id FROM users u
      JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE u.role = 'teacher' AND u.is_active = 1
    `);

    const notifResult = await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, 'Parent Focus Requirement', `Parent requested focus on ${subject} - ${topic}: ${focus_area}`, 'individual', '']
    );

    const notificationId = notifResult.lastID;
    for (const t of teachers) {
      await db.run(
        'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
        [notificationId, t.id]
      );
    }

    res.status(201).json({ success: true, message: 'Requirement added. Teachers notified.', requirementId });
  } catch (err) {
    console.error('Add parent requirement error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getParentRequirements = async (req, res) => {
  try {
    const requirements = await db.all(`
      SELECT pr.id, pr.subject, pr.topic, pr.focus_area, pr.status, pr.created_at,
             u.id as parent_id, u.name as parent_name,
             s.id as student_id, s.name as student_name
      FROM parent_requirements pr
      JOIN users u ON pr.parent_id = u.id
      JOIN users s ON pr.student_id = s.id
      WHERE pr.status = 'active'
      ORDER BY pr.created_at DESC
    `);

    res.json({ success: true, requirements });
  } catch (err) {
    console.error('Get parent requirements error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};
