const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { securityHeaders } = require('./middleware/security');

const app = express();
const PORT = process.env.PORT || 4000;
const dbPath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(__dirname, 'ifinsta.db');
const allowedOrigins = (process.env.CORS_ORIGIN || `http://localhost:${PORT}`)
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(securityHeaders);
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Static assets — HTML pages are never cached so dashboard updates
// (new lesson notes/practice UI) reach browsers immediately.
function noCacheHtml(res, filePath) {
  if (filePath.endsWith('.html')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
}
const publicDir = path.join(__dirname, '../public website');
app.use(express.static(publicDir, { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0, setHeaders: noCacheHtml }));
app.use('/assets', express.static(path.join(publicDir, 'assets'), { setHeaders: noCacheHtml }));
app.use('/core', express.static(path.join(__dirname, '../core'), { setHeaders: noCacheHtml }));
app.use('/modules', express.static(path.join(__dirname, '../modules')));
app.use('/config', express.static(path.join(__dirname, '../config')));

// Database setup with sql.js (pure JS SQLite)
const initSqlJs = require('sql.js');
const { migrate } = require('./lib/migrate');
let db;

async function initDb() {
  const SQL = await initSqlJs();

  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }

  // Initialize schema
  const schemaPath = path.join(__dirname, 'schema.sql');
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.run(schema);
  }

  migrate(db);

  const normalizeParams = (args) => {
    const params = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
    return params.map(param => param === undefined ? null : param);
  };

  // Helper to run queries
  db.run = function (sql, ...args) {
    const stmt = this.prepare(sql);
    try {
      stmt.bind(normalizeParams(args));
      stmt.step();
    } finally {
      stmt.free();
    }

    const result = this.exec('SELECT last_insert_rowid() AS lastInsertRowid');
    return {
      lastInsertRowid: result[0].values[0][0],
      changes: this.getRowsModified()
    };
  };

  db.get = function (sql, ...args) {
    const stmt = this.prepare(sql);
    try {
      stmt.bind(normalizeParams(args));
      return stmt.step() ? stmt.getAsObject() : undefined;
    } finally {
      stmt.free();
    }
  };

  db.all = function (sql, ...args) {
    const stmt = this.prepare(sql);
    try {
      stmt.bind(normalizeParams(args));
      const results = [];
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
      return results;
    } finally {
      stmt.free();
    }
  };

  // Save database to file periodically
  const saveDb = () => {
    try {
      const data = db.export();
      fs.writeFileSync(dbPath, Buffer.from(data));
    } catch (e) {
      console.error('Failed to save DB:', e.message);
    }
  };
  setInterval(saveDb, 5000);
  app.locals.saveDb = saveDb;

  console.log('Database initialized:', dbPath);
}

// Make db available to routes
app.use((req, res, next) => {
  if (db) {
    req.db = db;
    next();
  } else {
    res.status(503).json({ error: 'Database not ready' });
  }
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/courses', require('./routes/courses'));
app.use('/api/users', require('./routes/users'));
app.use('/api/assessments', require('./routes/assessments'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/certificates', require('./routes/certificates'));
app.use('/api/badges', require('./routes/badges'));
app.use('/api/live-classes', require('./routes/liveClasses'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/support', require('./routes/support'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/academic', require('./routes/academic'));
app.use('/api/enrollments', require('./routes/enrollments'));
app.use('/api/learning', require('./routes/learning'));
app.use('/api/labs', require('./routes/labs'));
app.use('/api/practice', require('./routes/practice'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/notifications', require('./routes/notifications'));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', project: 'IFINSTA Academy', version: '1.1.0', time: new Date().toISOString() });
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', project: 'IFINSTA Academy', version: '1.1.0' });
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(publicDir, 'Home/login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(publicDir, 'Registration/index.html'));
});

app.get('/verify', (req, res) => {
  res.sendFile(path.join(publicDir, 'verify/index.html'));
});

app.get('/badge', (req, res) => {
  res.sendFile(path.join(publicDir, 'badge/index.html'));
});

app.get('/reset-password', (req, res) => {
  res.sendFile(path.join(publicDir, 'Home/reset-password.html'));
});

// Serve frontend
app.get('*', (req, res) => {
  const indexPath = path.join(publicDir, 'Home/index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.send('<h1>IFINSTA Academy</h1><p>Frontend files not found</p>');
  }
});

app.use((err, req, res, next) => {
  console.error('Unhandled request error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Internal server error' });
});

const shutdown = () => {
  try {
    if (db) fs.writeFileSync(dbPath, Buffer.from(db.export()));
  } catch (err) {
    console.error('Failed to save database on shutdown:', err);
  }
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`IFINSTA Academy backend running on port ${PORT}`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
});

module.exports = { app };
