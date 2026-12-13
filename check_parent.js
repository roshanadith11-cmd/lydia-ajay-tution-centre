const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('database.sqlite');

db.all("SELECT u.id, u.name, u.role, u.dob, u.is_active FROM users u WHERE u.role = 'parent'", [], (err, rows) => {
  if (err) { console.error(err); return; }
  console.log('Parents:');
  rows.forEach(r => console.log('  ID:', r.id, '| Name:', r.name, '| DOB:', r.dob, '| Active:', r.is_active));

  db.all('SELECT * FROM parent_profiles', [], (err2, profiles) => {
    if (err2) { console.error(err2); return; }
    console.log('Parent Profiles:');
    profiles.forEach(p => console.log('  ID:', p.id, '| user_id:', p.user_id, '| child_name:', p.child_name));
    db.close();
  });
});
