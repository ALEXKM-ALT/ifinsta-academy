const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

// Get schools with departments and programs
router.get('/schools', (req, res) => {
  const db = req.db;
  const schools = db.all('SELECT * FROM schools ORDER BY name');
  schools.forEach(school => {
    school.departments = db.all('SELECT * FROM departments WHERE school_id = ? ORDER BY name', [school.id]);
    school.departments.forEach(dept => {
      dept.programs = db.all('SELECT * FROM programs WHERE department_id = ? ORDER BY name', [dept.id]);
    });
  });
  res.json(schools);
});

// Create school (admin)
router.post('/schools', requireRole('super_admin'), (req, res) => {
  const { name, description } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name is required' });
  const db = req.db;
  const result = db.run('INSERT INTO schools (name, description) VALUES (?, ?)', [name, description || null]);
  res.status(201).json({ id: result.lastInsertRowid });
});

// Get departments
router.get('/departments', (req, res) => {
  const db = req.db;
  res.json(db.all('SELECT * FROM departments ORDER BY name'));
});

// Create department (admin)
router.post('/departments', requireRole('super_admin'), (req, res) => {
  const { school_id, name, description } = req.body || {};
  if (!school_id || !name) {
    return res.status(400).json({ error: 'school_id and name are required' });
  }
  const db = req.db;
  const result = db.run(
    'INSERT INTO departments (school_id, name, description) VALUES (?, ?, ?)',
    [school_id, name, description || null]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

// Get programs with course counts
router.get('/programs', (req, res) => {
  const db = req.db;
  const programs = db.all(
    `SELECT p.*, d.name as department_name, s.name as school_name,
       (SELECT COUNT(*) FROM courses c WHERE c.program_id = p.id) as course_count,
       (SELECT COUNT(*) FROM enrollments e JOIN courses c ON e.course_id = c.id WHERE c.program_id = p.id) as enrollment_count
     FROM programs p
     LEFT JOIN departments d ON p.department_id = d.id
     LEFT JOIN schools s ON d.school_id = s.id
     ORDER BY p.name`
  );
  res.json(programs);
});

// Get one program with its courses
router.get('/programs/:id', (req, res) => {
  const db = req.db;
  const program = db.get(
    `SELECT p.*, d.name as department_name, s.name as school_name
     FROM programs p
     LEFT JOIN departments d ON p.department_id = d.id
     LEFT JOIN schools s ON d.school_id = s.id
     WHERE p.id = ?`,
    [req.params.id]
  );
  if (!program) return res.status(404).json({ error: 'Program not found' });
  program.courses = db.all(
    `SELECT c.*, (SELECT COUNT(*) FROM modules m WHERE m.course_id = c.id) as module_count,
       (SELECT COUNT(*) FROM lessons l JOIN modules m ON l.module_id = m.id WHERE m.course_id = c.id) as lesson_count,
       (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) as enrollment_count,
       (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.course_id = c.id) as rating
     FROM courses c WHERE c.program_id = ? ORDER BY c.created_at DESC`,
    [req.params.id]
  );
  res.json(program);
});

// Create program (admin)
router.post('/programs', requireRole('super_admin'), (req, res) => {
  const { department_id, name, description, duration_weeks } = req.body || {};
  if (!department_id || !name) {
    return res.status(400).json({ error: 'department_id and name are required' });
  }
  const db = req.db;
  const result = db.run(
    'INSERT INTO programs (department_id, name, description, duration_weeks) VALUES (?, ?, ?, ?)',
    [department_id, name, description || null, duration_weeks || null]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

module.exports = router;
