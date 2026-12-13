const db = require('./src/config/db');

async function inspect() {
  try {
    const users = await db.all('SELECT id, name, role, email FROM users ORDER BY id');
    console.log('USERS:');
    users.forEach(u => console.log(' ', u.id, u.role, u.name, u.email));

    const sp = await db.all('SELECT * FROM student_profiles ORDER BY id');
    console.log('\nSTUDENT_PROFILES:');
    sp.forEach(r => console.log(' ', r));

    const pp = await db.all('SELECT * FROM parent_profiles ORDER BY id');
    console.log('\nPARENT_PROFILES:');
    pp.forEach(r => console.log(' ', r));

    const boards = await db.all('SELECT * FROM boards');
    console.log('\nBOARDS:', boards.map(b => b.id + ':' + b.name));

    const classes = await db.all('SELECT * FROM classes');
    console.log('CLASSES:', classes.map(c => c.id + ':' + c.name + '(board ' + c.board_id + ')'));

    process.exit(0);
  } catch (err) {
    console.error('ERR:', err.message);
    process.exit(1);
  }
}
inspect();
