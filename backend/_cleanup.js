const db = require('./src/config/db');
(async () => {
  await db.run(`DELETE FROM users WHERE name LIKE 'Test %' OR name LIKE 'Bad %' OR name LIKE 'Dup %' OR name LIKE 'P2%' OR name LIKE 'Tch %' OR name LIKE 'New Student Test'`);
  console.log('Cleaned up test users.');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
