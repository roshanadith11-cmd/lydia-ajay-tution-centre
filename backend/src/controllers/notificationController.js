const db = require('../config/db');

exports.sendNotification = async (req, res) => {
  try {
    const { title, message, target_type, target_value } = req.body;

    if (!title || !message || !target_type) {
      return res.status(400).json({ success: false, message: 'Title, message, and target_type are required.' });
    }

    const validTypes = ['all', 'board', 'school', 'class', 'grade', 'individual', 'custom'];
    if (!validTypes.includes(target_type)) {
      return res.status(400).json({ success: false, message: 'Invalid target_type.' });
    }

    const result = await db.run(
      'INSERT INTO notifications (sender_id, title, message, target_type, target_value) VALUES (?,?,?,?,?)',
      [req.user.id, title, message, target_type, target_value || null]
    );

    const notificationId = result.lastID;

    let recipientUserIds = [];

    if (target_type === 'all') {
      recipientUserIds = await db.all('SELECT id FROM users WHERE is_active = 1');
    } else if (target_type === 'individual') {
      recipientUserIds = [{ id: parseInt(target_value) }];
    } else if (target_type === 'board') {
      recipientUserIds = await db.all(`
        SELECT u.id FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        WHERE sp.board_id = ? AND u.is_active = 1
      `, [target_value]);
    } else if (target_type === 'school') {
      recipientUserIds = await db.all(`
        SELECT u.id FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        WHERE sp.school_id = ? AND u.is_active = 1
      `, [target_value]);
    } else if (target_type === 'class' || target_type === 'grade') {
      recipientUserIds = await db.all(`
        SELECT u.id FROM users u
        JOIN student_profiles sp ON sp.user_id = u.id
        WHERE sp.class_id = ? AND u.is_active = 1
      `, [target_value]);
    } else if (target_type === 'custom') {
      recipientUserIds = target_value.split(',').map(id => ({ id: parseInt(id.trim()) })).filter(x => !isNaN(x.id));
    }

    if (target_type === 'all' || target_type === 'school' || target_type === 'class' || target_type === 'grade') {
      const allStaff = await db.all("SELECT id FROM users WHERE is_active = 1 AND role IN ('teacher','parent')");
      allStaff.forEach(s => {
        if (!recipientUserIds.find(r => r.id === s.id)) recipientUserIds.push(s);
      });
    }

    for (const u of recipientUserIds) {
      await db.run(
        'INSERT INTO notification_recipients (notification_id, user_id) VALUES (?,?)',
        [notificationId, u.id]
      );
    }

    res.status(201).json({
      success: true,
      message: `Notification sent to ${recipientUserIds.length} recipient(s).`,
      notificationId
    });
  } catch (err) {
    console.error('Send notification error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getMyNotifications = async (req, res) => {
  try {
    const { unread_only } = req.query;

    let sql = `
      SELECT n.id, n.title, n.message, n.target_type, n.created_at,
             nr.is_read, nr.id as recipient_id,
             s.name as sender_name
      FROM notifications n
      JOIN notification_recipients nr ON nr.notification_id = n.id
      JOIN users s ON n.sender_id = s.id
      WHERE nr.user_id = ?
    `;
    const params = [req.user.id];

    if (unread_only === 'true') {
      sql += ' AND nr.is_read = 0';
    }

    sql += ' ORDER BY n.created_at DESC';
    const notifications = await db.all(sql, params);

    res.json({ success: true, notifications });
  } catch (err) {
    console.error('Get notifications error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    await db.run('UPDATE notification_recipients SET is_read = 1 WHERE id = ? AND user_id = ?', [id, req.user.id]);
    res.json({ success: true, message: 'Marked as read.' });
  } catch (err) {
    console.error('Mark read error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};

exports.getUnreadCount = async (req, res) => {
  try {
    const count = (await db.get(
      'SELECT COUNT(*) as c FROM notification_recipients WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    )).c;
    res.json({ success: true, unreadCount: count });
  } catch (err) {
    console.error('Unread count error:', err);
    res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
};
