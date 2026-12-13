const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.use(authenticateToken);

// ---------- BOARDS ----------
router.get('/boards', async (req, res) => {
  const boards = await db.all('SELECT * FROM boards ORDER BY name');
  res.json({ success: true, boards });
});

router.post('/boards', authorizeRoles('admin'), async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'Board name required.' });
  try {
    const result = await db.run('INSERT INTO boards (name) VALUES (?)', [name]);
    res.status(201).json({ success: true, id: result.lastID });
  } catch (e) {
    res.status(409).json({ success: false, message: 'Board already exists.' });
  }
});

router.delete('/boards/:id', authorizeRoles('admin'), async (req, res) => {
  await db.run('DELETE FROM boards WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Board deleted.' });
});

// ---------- SCHOOLS ----------
router.get('/schools', async (req, res) => {
  const schools = await db.all(`
    SELECT s.id, s.name, s.address, b.name as board_name
    FROM schools s LEFT JOIN boards b ON s.board_id = b.id
    ORDER BY s.name
  `);
  res.json({ success: true, schools });
});

router.post('/schools', authorizeRoles('admin'), async (req, res) => {
  const { name, board_id, address } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'School name required.' });
  const result = await db.run('INSERT INTO schools (name, board_id, address) VALUES (?,?,?)', [name, board_id || null, address || null]);
  res.status(201).json({ success: true, id: result.lastID });
});

router.delete('/schools/:id', authorizeRoles('admin'), async (req, res) => {
  await db.run('DELETE FROM schools WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'School deleted.' });
});

// ---------- CLASSES ----------
router.get('/classes', async (req, res) => {
  const classes = await db.all(`
    SELECT c.id, c.name, b.name as board_name
    FROM classes c LEFT JOIN boards b ON c.board_id = b.id
    ORDER BY b.name, c.name
  `);
  res.json({ success: true, classes });
});

router.post('/classes', authorizeRoles('admin'), async (req, res) => {
  const { name, board_id } = req.body;
  if (!name || !board_id) return res.status(400).json({ success: false, message: 'Class name and board required.' });

  // Prevent duplicate classes for the same board
  const existing = await db.get('SELECT id FROM classes WHERE name = ? AND board_id = ?', [name, board_id]);
  if (existing) {
    return res.status(409).json({ success: false, message: 'Class already exists for this board.' });
  }

  const result = await db.run('INSERT INTO classes (name, board_id) VALUES (?,?)', [name, board_id]);
  res.status(201).json({ success: true, id: result.lastID });
});

router.delete('/classes/:id', authorizeRoles('admin'), async (req, res) => {
  await db.run('DELETE FROM classes WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Class deleted.' });
});

// ---------- SUBJECTS ----------
router.get('/subjects', async (req, res) => {
  const { board_id, class_id } = req.query;
  let sql = `
    SELECT s.id, s.name, b.name as board_name, c.name as class_name
    FROM subjects s
    LEFT JOIN boards b ON s.board_id = b.id
    LEFT JOIN classes c ON s.class_id = c.id
    WHERE 1=1
  `;
  const params = [];
  if (board_id) { sql += ' AND s.board_id = ?'; params.push(board_id); }
  if (class_id) { sql += ' AND s.class_id = ?'; params.push(class_id); }
  sql += ' ORDER BY s.name';
  const subjects = await db.all(sql, params);
  res.json({ success: true, subjects });
});

router.post('/subjects', authorizeRoles('admin'), async (req, res) => {
  const { name, board_id, class_id } = req.body;
  if (!name || !board_id || !class_id) return res.status(400).json({ success: false, message: 'All fields required.' });
  const result = await db.run('INSERT INTO subjects (name, board_id, class_id) VALUES (?,?,?)', [name, board_id, class_id]);
  res.status(201).json({ success: true, id: result.lastID });
});

router.delete('/subjects/:id', authorizeRoles('admin'), async (req, res) => {
  await db.run('DELETE FROM subjects WHERE id = ?', [req.params.id]);
  res.json({ success: true, message: 'Subject deleted.' });
});

module.exports = router;
