const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const initSqlJs = require('sql.js');
const { migrate } = require('./lib/migrate');
const { ensureBadgeCatalog, awardBadge } = require('./lib/badges');
const { applyWebStudyContent } = require('./lib/studyContent');

const dbPath = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(__dirname, 'ifinsta.db');
const now = Date.now();
const iso = (offsetDays = 0) => new Date(now + offsetDays * 86400000).toISOString();

async function seed() {
  const SQL = await initSqlJs();
  let db;

  if (fs.existsSync(dbPath)) {
    db = new SQL.Database(fs.readFileSync(dbPath));
  } else {
    db = new SQL.Database();
  }

  db.run(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  migrate(db);

  const lastId = () => db.exec('SELECT last_insert_rowid() AS id')[0].values[0][0];
  const insert = (sql, params = []) => {
    db.run(sql, params);
    return lastId();
  };
  const rows = (sql, params = []) => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const out = [];
    while (stmt.step()) out.push(stmt.getAsObject());
    stmt.free();
    return out;
  };

  // Clear data in dependency-safe order
  [
    'practice_attempts', 'practice_questions',
    'lab_submissions', 'lab_exercises',
    'lesson_progress', 'submissions', 'questions', 'assessments', 'lessons', 'modules',
    'user_badges', 'badges',
    'reviews', 'certificates', 'payments', 'enrollments', 'live_classes',
    'tutor_assignments', 'parent_links', 'notifications', 'contact_messages',
    'password_resets', 'courses', 'programs', 'departments', 'schools',
    'organizations', 'users', 'settings'
  ].forEach(table => db.run(`DELETE FROM ${table}`));
  ensureBadgeCatalog(db);

  // Users
  const password = bcrypt.hashSync('password123', 10);
  const addUser = (email, first, last, role, phone, headline = null, bio = null) => insert(
    `INSERT INTO users (email, password, first_name, last_name, role, phone, headline, bio, verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    [email, password, first, last, role, phone, headline, bio]
  );

  const adminId = addUser('admin@ifinsta.com', 'Super', 'Admin', 'super_admin', '+254700000000', 'Platform administrator', 'Keeping IFINSTA Academy secure, fast and learner-first.');
  const johnId = addUser('john@ifinsta.com', 'John', 'Doe', 'instructor', '+254711111111', 'Full-stack engineer & educator', 'I help learners ship real products with web technologies and Python.');
  const janeId = addUser('jane@ifinsta.com', 'Jane', 'Smith', 'tutor', '+254722222222', 'Learning coach & data analyst', 'I support learners through blockers with practical, patient coaching.');
  const aliceId = addUser('student@ifinsta.com', 'Alice', 'Wangari', 'student', '+254733333333', 'Frontend learner', 'Building a portfolio one project at a time.');
  const corpId = addUser('corp@ifinsta.com', 'Acme', 'Corp', 'organization', '+254744444444', 'Learning & development team', 'Upskilling our product and data teams.');
  const parentId = addUser('parent@ifinsta.com', 'Mary', 'Wanjiku', 'parent', '+254755555555', 'Parent / guardian', 'Supporting my learner on the journey.');
  const sarahId = addUser('sarah@ifinsta.com', 'Sarah', 'Kim', 'instructor', '+254766666666', 'Data scientist & mentor', 'I teach data science through real datasets and practical projects.');
  const brianId = addUser('brian@ifinsta.com', 'Brian', 'Otieno', 'student', '+254777777777', 'Python learner', 'Transitioning into data work.');
  const graceId = addUser('grace@ifinsta.com', 'Grace', 'Achieng', 'student', '+254788888888', 'Product designer', 'Designing accessible digital products.');
  const kevinId = addUser('kevin@ifinsta.com', 'Kevin', 'Mwangi', 'student', '+254799999999', 'Web development learner', 'Learning to build for the web.');

  db.run('UPDATE users SET organization_id = ? WHERE id IN (?, ?, ?)', [corpId, corpId, brianId, graceId]);

  insert('INSERT INTO organizations (id, name, contact_email, plan, seats) VALUES (?, ?, ?, ?, ?)', [
    corpId, 'Acme Corp', 'corp@ifinsta.com', 'team', 25
  ]);

  insert('INSERT INTO parent_links (parent_id, student_id) VALUES (?, ?)', [parentId, aliceId]);
  insert('INSERT INTO parent_links (parent_id, student_id) VALUES (?, ?)', [parentId, kevinId]);

  // Schools, departments, programs
  const techSchool = insert('INSERT INTO schools (name, description) VALUES (?, ?)', ['School of Technology', 'Technology, data and computing programs.']);
  const bizSchool = insert('INSERT INTO schools (name, description) VALUES (?, ?)', ['School of Business', 'Business, management and marketing programs.']);
  const designSchool = insert('INSERT INTO schools (name, description) VALUES (?, ?)', ['School of Design', 'Design, product and creative programs.']);

  const csDept = insert('INSERT INTO departments (school_id, name, description) VALUES (?, ?, ?)', [techSchool, 'Computer Science', 'Software and computing.']);
  const itDept = insert('INSERT INTO departments (school_id, name, description) VALUES (?, ?, ?)', [techSchool, 'Information Technology', 'Networks, cloud and security.']);
  const bizDept = insert('INSERT INTO departments (school_id, name, description) VALUES (?, ?, ?)', [bizSchool, 'Business Administration', 'Management and entrepreneurship.']);
  const designDept = insert('INSERT INTO departments (school_id, name, description) VALUES (?, ?, ?)', [designSchool, 'Digital Media', 'Product and interface design.']);

  const csProgram = insert('INSERT INTO programs (department_id, name, description, duration_weeks) VALUES (?, ?, ?, ?)', [csDept, 'BSc Computer Science', 'A practical computer science pathway.', 208]);
  const itProgram = insert('INSERT INTO programs (department_id, name, description, duration_weeks) VALUES (?, ?, ?, ?)', [itDept, 'Diploma in Information Technology', 'Hands-on IT, cloud and security skills.', 104]);
  const bbaProgram = insert('INSERT INTO programs (department_id, name, description, duration_weeks) VALUES (?, ?, ?, ?)', [bizDept, 'Bachelor of Business Administration', 'Business, management and strategy.', 156]);
  const designProgram = insert('INSERT INTO programs (department_id, name, description, duration_weeks) VALUES (?, ?, ?, ?)', [designDept, 'Certificate in Digital Product Design', 'Design thinking, UX and interface craft.', 24]);

  // Courses
  const addCourse = (programId, title, description, price, level, category, featured, weeks, createdBy, outcomes, requirements) => insert(
    `INSERT INTO courses
      (program_id, title, description, price, level, is_free, created_by, category, outcomes, requirements,
       featured, duration_weeks, language, certificate, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'English', 1, CURRENT_TIMESTAMP)`,
    [
      programId, title, description, price, level, price === 0 ? 1 : 0, createdBy, category,
      JSON.stringify(outcomes), JSON.stringify(requirements), featured, weeks
    ]
  );

  const webId = addCourse(csProgram, 'Web Development Fundamentals',
    'Build responsive, interactive websites with HTML, CSS and JavaScript. Ship a portfolio-ready project.',
    0, 'beginner', 'Technology', 1, 8, johnId,
    ['Build responsive web pages with HTML and CSS', 'Write JavaScript to add interactivity', 'Use the DOM and browser APIs', 'Ship a portfolio-ready website'],
    ['A computer with internet access', 'No prior coding experience required']);

  const pythonId = addCourse(csProgram, 'Python Programming',
    'Learn Python from first principles through practical scripts, data handling and a final project.',
    1500, 'beginner', 'Technology', 1, 10, johnId,
    ['Write clean Python programs', 'Work with files, JSON and APIs', 'Use functions and modules confidently', 'Complete a practical Python project'],
    ['A computer with internet access', 'Basic computer literacy']);

  const dataId = addCourse(csProgram, 'Data Science with Python',
    'Analyse real datasets with pandas, visualise insights and build your first machine learning models.',
    2500, 'intermediate', 'Data & AI', 1, 12, sarahId,
    ['Clean and explore real datasets', 'Build and evaluate regression models', 'Communicate insights with visualisations', 'Complete an end-to-end data project'],
    ['Basic Python knowledge', 'Comfort with secondary-school mathematics']);

  const securityId = addCourse(itProgram, 'Network Security',
    'Understand threats, harden networks and practise defensive operations in a hands-on lab.',
    2000, 'intermediate', 'Technology', 0, 10, johnId,
    ['Explain common network threats', 'Configure firewalls and monitoring', 'Apply cryptography fundamentals', 'Run a basic incident response'],
    ['Basic networking knowledge', 'Familiarity with the command line']);

  const businessId = addCourse(bbaProgram, 'Business Management',
    'Learn how great teams plan, operate and grow - with practical management frameworks.',
    1000, 'beginner', 'Business', 0, 8, johnId,
    ['Write a practical business plan', 'Set goals and measure performance', 'Lead and motivate a team', 'Manage operations and change'],
    ['No prior business experience required']);

  const designId = addCourse(designProgram, 'UI/UX Design Essentials',
    'Design useful, beautiful interfaces using research, wireframes and prototyping.',
    1800, 'beginner', 'Design', 1, 8, sarahId,
    ['Run lightweight user research', 'Create wireframes and user flows', 'Design accessible interfaces', 'Build an interactive prototype'],
    ['A computer with internet access', 'Figma account (free)']);

  const marketingId = addCourse(bbaProgram, 'Digital Marketing',
    'Plan and run digital campaigns across search, social and email - and measure what works.',
    1200, 'beginner', 'Business', 0, 6, johnId,
    ['Define an audience and positioning', 'Plan a content calendar', 'Run social and email campaigns', 'Measure results with analytics'],
    ['No prior marketing experience required']);

  const pmId = addCourse(bbaProgram, 'Project Management',
    'Plan, deliver and communicate projects with confidence using agile and traditional methods.',
    1400, 'intermediate', 'Business', 0, 8, johnId,
    ['Scope projects and manage stakeholders', 'Build realistic plans and budgets', 'Manage risk and change', 'Deliver with agile ceremonies'],
    ['Some workplace experience is helpful']);

  const cloudId = addCourse(itProgram, 'Cloud Fundamentals',
    'Understand cloud models, deploy workloads and apply identity, security and monitoring basics.',
    1600, 'beginner', 'Technology', 0, 8, johnId,
    ['Explain cloud service and deployment models', 'Deploy a simple workload', 'Apply identity and security basics', 'Monitor and troubleshoot services'],
    ['Basic IT literacy']);

  const mlId = addCourse(csProgram, 'Applied Machine Learning',
    'Go from model selection to deployment with a capstone project using modern ML tooling.',
    2800, 'advanced', 'Data & AI', 0, 14, sarahId,
    ['Engineer features for real problems', 'Select and tune models', 'Evaluate models responsibly', 'Deploy a model behind an API'],
    ['Comfort with Python and statistics', 'Completed Data Science with Python or equivalent']);

  // Curriculum
  const curriculum = {
    [webId]: [
      ['HTML & CSS Foundations', 'Structure and style pages with confidence.', [
        ['Introduction to HTML', 'Learn the building blocks of every web page: elements, attributes and document structure.', 35, 'https://developer.mozilla.org/en-US/docs/Web/HTML'],
        ['CSS Styling & Layout', 'Use the box model, flexbox and grid to build clean layouts.', 45, 'https://developer.mozilla.org/en-US/docs/Web/CSS'],
        ['Responsive Design', 'Make pages work beautifully on phones, tablets and desktops.', 40, null]
      ]],
      ['JavaScript Essentials', 'Add logic and interactivity to your pages.', [
        ['JS Basics', 'Variables, functions, conditionals and loops.', 40, 'https://developer.mozilla.org/en-US/docs/Web/JavaScript'],
        ['DOM Manipulation', 'Select, update and respond to elements on the page.', 50, null],
        ['Build a Mini Project', 'Ship a small interactive app and publish it.', 60, null]
      ]]
    ],
    [pythonId]: [
      ['Python Foundations', 'Get comfortable with the language.', [
        ['Variables & Data Types', 'Strings, numbers, lists, dictionaries and when to use each.', 35, 'https://docs.python.org/3/tutorial/'],
        ['Control Flow', 'Make decisions and repeat work with confidence.', 40, null],
        ['Functions & Modules', 'Write reusable code and organise it into modules.', 45, null]
      ]],
      ['Working with Data', 'Use Python on real files and services.', [
        ['Files & JSON', 'Read, write and transform structured data.', 40, null],
        ['APIs & Requests', 'Fetch data from web APIs safely.', 45, null],
        ['Final Project', 'Build a small tool that solves a real problem.', 60, null]
      ]]
    ],
    [dataId]: [
      ['Data Foundations', 'Get hands-on with the data science stack.', [
        ['NumPy & Pandas', 'Load, inspect and transform tabular data.', 50, 'https://pandas.pydata.org/docs/'],
        ['Data Cleaning', 'Handle missing values, duplicates and outliers.', 45, null],
        ['Exploratory Analysis', 'Ask questions of data and visualise the answers.', 50, null]
      ]],
      ['Machine Learning Intro', 'Build and evaluate your first models.', [
        ['Regression', 'Predict continuous outcomes and interpret coefficients.', 55, null],
        ['Classification', 'Predict categories and evaluate trade-offs.', 55, null],
        ['Model Evaluation', 'Use the right metrics and avoid common traps.', 45, null]
      ]]
    ],
    [securityId]: [
      ['Security Foundations', 'Think like a defender.', [
        ['Threat Models', 'Identify assets, attackers and likely attack paths.', 45, null],
        ['Network Protocols', 'Understand how traffic moves and where it can be attacked.', 50, null],
        ['Cryptography Basics', 'Hashing, encryption and key management in practice.', 50, null]
      ]],
      ['Defensive Operations', 'Put controls to work.', [
        ['Firewalls & IDS', 'Configure and reason about network controls.', 55, null],
        ['Incident Response', 'Detect, contain and learn from incidents.', 50, null],
        ['Security Audit Project', 'Assess a small environment and write recommendations.', 70, null]
      ]]
    ],
    [businessId]: [
      ['Management Foundations', 'The essentials of running a business.', [
        ['Planning & Strategy', 'Turn goals into a practical plan.', 45, null],
        ['Organisational Behaviour', 'Understand how teams and incentives work.', 40, null],
        ['Operations', 'Design processes that deliver reliably.', 45, null]
      ]],
      ['Leading Teams', 'Get the best from people.', [
        ['Motivation', 'Apply motivation theory in real teams.', 40, null],
        ['Communication', 'Run clear meetings and give useful feedback.', 40, null],
        ['Change Management', 'Lead people through change with empathy.', 45, null]
      ]]
    ],
    [designId]: [
      ['Design Foundations', 'Start with the user.', [
        ['Design Thinking', 'Frame problems and generate strong options.', 40, null],
        ['User Research', 'Run interviews and turn findings into insight.', 45, null],
        ['Information Architecture', 'Organise content so people can find things.', 45, null]
      ]],
      ['Interface Design', 'Make it usable and beautiful.', [
        ['Wireframing', 'Sketch flows and layouts before polishing.', 40, null],
        ['Visual Design', 'Type, colour, spacing and hierarchy.', 50, null],
        ['Prototyping in Figma', 'Build an interactive prototype and test it.', 60, 'https://www.figma.com/resources/learn-design/']
      ]]
    ],
    [marketingId]: [
      ['Marketing Foundations', 'Know who you are talking to.', [
        ['Audience & Positioning', 'Define a clear audience and value proposition.', 40, null],
        ['Content Strategy', 'Plan content that earns attention.', 40, null],
        ['SEO Basics', 'Help the right people find you.', 45, null]
      ]],
      ['Campaigns', 'Run and measure campaigns.', [
        ['Social Ads', 'Plan, launch and iterate paid social.', 45, null],
        ['Email Marketing', 'Build a list and write emails people open.', 40, null],
        ['Analytics', 'Measure what matters and report clearly.', 45, null]
      ]]
    ],
    [pmId]: [
      ['Project Foundations', 'Set projects up to succeed.', [
        ['Scope & Stakeholders', 'Define success and align the people who matter.', 45, null],
        ['Planning & Scheduling', 'Build plans that survive contact with reality.', 50, null],
        ['Risk Management', 'Find risks early and plan responses.', 40, null]
      ]],
      ['Delivery', 'Ship with confidence.', [
        ['Agile Delivery', 'Use ceremonies and flow to deliver iteratively.', 50, null],
        ['Budgeting', 'Track cost and value without surprises.', 45, null],
        ['Project Simulation', 'Run a realistic project end to end.', 70, null]
      ]]
    ],
    [cloudId]: [
      ['Cloud Basics', 'Understand the building blocks.', [
        ['Cloud Models', 'IaaS, PaaS, SaaS and shared responsibility.', 40, null],
        ['Compute & Storage', 'Choose the right service for the job.', 45, null],
        ['Networking', 'Connect services securely.', 45, null]
      ]],
      ['Operations', 'Run workloads safely.', [
        ['Identity & Security', 'Apply least privilege and strong authentication.', 45, null],
        ['Monitoring', 'Observe systems and respond to signals.', 45, null],
        ['Deploy a Workload', 'Ship a small workload end to end.', 60, null]
      ]]
    ],
    [mlId]: [
      ['ML Foundations', 'Build strong models.', [
        ['Supervised Learning', 'Framing problems and choosing baselines.', 55, null],
        ['Feature Engineering', 'Turn raw data into useful signals.', 55, null],
        ['Model Selection', 'Compare models honestly.', 50, null]
      ]],
      ['Applied ML', 'Take models to production.', [
        ['Deep Learning Intro', 'Neural networks without the hype.', 60, null],
        ['Deployment', 'Serve a model behind an API.', 55, null],
        ['Capstone Project', 'Deliver an end-to-end ML project.', 90, null]
      ]]
    ]
  };

  Object.entries(curriculum).forEach(([courseId, modules]) => {
    modules.forEach(([title, description, lessons], moduleIndex) => {
      const moduleId = insert(
        'INSERT INTO modules (course_id, title, description, order_index) VALUES (?, ?, ?, ?)',
        [courseId, title, description, moduleIndex + 1]
      );
      lessons.forEach(([lessonTitle, content, minutes, resource], lessonIndex) => {
        insert(
          `INSERT INTO lessons (module_id, title, content, duration_minutes, order_index, resource_url, is_preview)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [moduleId, lessonTitle, content, minutes, lessonIndex + 1, resource, moduleIndex === 0 && lessonIndex === 0 ? 1 : 0]
        );
      });
    });
  });

  // Assessments
  const addQuestion = (assessmentId, text, type, options, correct, points) => insert(
    'INSERT INTO questions (assessment_id, question_text, type, options, correct_answer, points) VALUES (?, ?, ?, ?, ?, ?)',
    [assessmentId, text, type, options ? JSON.stringify(options) : null, correct, points]
  );

  const webQuiz = insert(
    `INSERT INTO assessments (course_id, title, description, type, total_points, time_limit_minutes, pass_score, max_attempts, instructions)
     VALUES (?, ?, ?, 'quiz', 100, 20, 70, 3, ?)`,
    [webId, 'Web Development Quiz 1', 'Check your understanding of HTML, CSS and JavaScript fundamentals.', 'You can take this quiz up to 3 times. Your best score counts.']
  );
  addQuestion(webQuiz, 'What does HTML stand for?', 'multiple_choice', ['Hyper Text Markup Language', 'High Text Machine Language', 'Hyperlinks and Text Markup Language', 'Home Tool Markup Language'], 'Hyper Text Markup Language', 25);
  addQuestion(webQuiz, 'CSS is used for styling web pages.', 'true_false', ['True', 'False'], 'True', 25);
  addQuestion(webQuiz, 'Which keyword declares a constant in JavaScript?', 'multiple_choice', ['var', 'let', 'const', 'define'], 'const', 25);
  addQuestion(webQuiz, 'What does DOM stand for?', 'short_answer', null, 'Document Object Model', 25);

  // Web Development study pack: bit-by-bit notes, practice questions,
  // Final Exam Revision module, module quizzes and the final exam.
  applyWebStudyContent({ insert, rows, courseId: webId });

  const pythonQuiz = insert(
    `INSERT INTO assessments (course_id, title, description, type, total_points, time_limit_minutes, pass_score, max_attempts, instructions)
     VALUES (?, ?, ?, 'quiz', 100, 20, 70, 3, ?)`,
    [pythonId, 'Python Basics Quiz', 'A quick check on variables, control flow and functions.', 'Take your time. You can retry up to 3 times.']
  );
  addQuestion(pythonQuiz, 'Which of these is a valid Python list?', 'multiple_choice', ['[1, 2, 3]', '(1, 2, 3)', '{1, 2, 3}', '<1, 2, 3>'], '[1, 2, 3]', 25);
  addQuestion(pythonQuiz, 'Python is a dynamically typed language.', 'true_false', ['True', 'False'], 'True', 25);
  addQuestion(pythonQuiz, 'Which keyword defines a function in Python?', 'multiple_choice', ['func', 'def', 'function', 'lambda'], 'def', 25);
  addQuestion(pythonQuiz, 'What is the result of len("hello")?', 'short_answer', null, '5', 25);

  const dataCheckpoint = insert(
    `INSERT INTO assessments (course_id, title, description, type, total_points, time_limit_minutes, pass_score, max_attempts, instructions)
     VALUES (?, ?, ?, 'quiz', 100, 25, 70, 3, ?)`,
    [dataId, 'Data Science Checkpoint', 'Test your understanding of data preparation and model evaluation.', 'Use the course notes if you need them. Your best attempt counts.']
  );
  addQuestion(dataCheckpoint, 'Which pandas function loads a CSV file?', 'multiple_choice', ['pd.read_csv()', 'pd.load_csv()', 'pd.open_csv()', 'pd.csv()'], 'pd.read_csv()', 25);
  addQuestion(dataCheckpoint, 'Overfitting means a model performs well on training data but poorly on new data.', 'true_false', ['True', 'False'], 'True', 25);
  addQuestion(dataCheckpoint, 'Which metric is best for a balanced classification problem?', 'multiple_choice', ['Accuracy', 'Mean squared error', 'R-squared', 'Silhouette score'], 'Accuracy', 25);
  addQuestion(dataCheckpoint, 'What does RMSE stand for?', 'short_answer', null, 'Root Mean Squared Error', 25);

  // IFINSTA Lab exercises for Data Science (datasets + auto-checked answers)
  const labOrderRows = [
    [101, 'Amina', 'Nairobi', 'Laptop', 1, 85000, '2026-09-03'],
    [102, 'Brian', 'Mombasa', 'Mouse', 4, 1200, '2026-09-04'],
    [103, 'Cathy', 'Kisumu', 'Keyboard', 2, 4500, '2026-09-05'],
    [104, 'David', 'Nairobi', 'Cable', 3, 300, '2026-09-06'],
    [105, 'Esther', 'Nakuru', 'Monitor', 2, 18000, '2026-09-07'],
    [106, 'Frank', 'Mombasa', 'Headphones', 1, 6500, '2026-09-08'],
    [107, 'Grace', 'Kisumu', 'Laptop', 1, 92000, '2026-09-09'],
    [108, 'Hassan', 'Nairobi', 'Mouse', 1, 950, '2026-09-10'],
    [109, 'Irene', 'Nakuru', 'Keyboard', 1, 4700, '2026-09-11'],
    [110, 'John', 'Mombasa', 'Monitor', 1, 17500, '2026-09-12'],
    [111, 'Kavya', 'Kisumu', 'Cable', 5, 320, '2026-09-13'],
    [112, 'Liam', 'Nairobi', 'Headphones', 2, 6900, '2026-09-14']
  ];
  const labOrdersCsv = 'order_id,customer,region,product,quantity,unit_price,order_date\n' +
    labOrderRows.map(r => r.join(',')).join('\n');
  const labOrdersSql =
    'CREATE TABLE orders (order_id INTEGER, customer TEXT, region TEXT, product TEXT, quantity INTEGER, unit_price REAL, order_date TEXT);' +
    labOrderRows.map(r => {
      const vals = r.map(v => typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : v).join(', ');
      return `INSERT INTO orders VALUES (${vals});`;
    }).join(' ');
  const labTotalRevenue = labOrderRows.reduce((s, r) => s + r[4] * r[5], 0);

  const addLab = (title, description, instructions, type, starter, expectedSql, expectedAnswer, tolerance) => insert(
    `INSERT INTO lab_exercises
      (course_id, title, description, instructions, type, starter_code, dataset_name, dataset_csv,
       dataset_sql, expected_sql, expected_answer, answer_tolerance, max_attempts, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 'orders.csv — IFINSTA sample store', ?, ?, ?, ?, ?, 0, ?)`,
    [
      dataId, title, description, instructions, type, starter,
      labOrdersCsv, labOrdersSql, expectedSql || null, expectedAnswer ?? null, tolerance || 0, sarahId
    ]
  );

  addLab(
    'Lab 1: Big Orders Report',
    'Find the orders worth more than KES 1,000 using the IFINSTA sample store dataset.',
    'Table: orders(order_id, customer, region, product, quantity, unit_price, order_date).\n\nWrite a SELECT that returns order_id, customer and the order total (quantity * unit_price, alias it AS total) for orders worth more than 1000, highest total first.',
    'sql',
    'SELECT order_id, customer,\n       quantity * unit_price AS total\nFROM orders\nWHERE\nORDER BY total DESC;',
    'SELECT order_id, customer, quantity * unit_price AS total FROM orders WHERE quantity * unit_price > 1000 ORDER BY total DESC',
    null, 0
  );

  addLab(
    'Lab 2: Revenue by Region',
    'Aggregate the sample store data to see which region earns the most.',
    'Using the same orders table, write a SELECT that returns region, the number of orders (COUNT(*) AS orders) and total revenue (SUM(quantity * unit_price) AS revenue), grouped by region and ordered by revenue from highest to lowest.',
    'sql',
    'SELECT region,\n       COUNT(*) AS orders,\n       SUM(quantity * unit_price) AS revenue\nFROM orders\nGROUP BY region\nORDER BY revenue DESC;',
    'SELECT region, COUNT(*) AS orders, SUM(quantity * unit_price) AS revenue FROM orders GROUP BY region ORDER BY revenue DESC',
    null, 0
  );

  addLab(
    'Lab 3: Total Revenue Check',
    'Data interpretation: compute the store\u2019s total revenue from the dataset.',
    `Look at the orders dataset above. What is the total revenue across ALL orders (quantity * unit_price summed)? Enter just the number, e.g. 123456.50.`,
    'answer',
    '',
    null,
    String(labTotalRevenue.toFixed(2)),
    0.01
  );

  const labRegionRevenue = {};
  labOrderRows.forEach(r => {
    labRegionRevenue[r[2]] = (labRegionRevenue[r[2]] || 0) + r[4] * r[5];
  });
  const labPythonExpected = Object.entries(labRegionRevenue)
    .sort((a, b) => b[1] - a[1])
    .map(([region, revenue]) => `${region}: ${revenue.toFixed(2)}`)
    .join('\n');

  addLab(
    'Lab 4 (Python): Revenue by Region',
    'Notebook-style lab: edit Python, run it against orders.csv, and match the expected output.',
    'The file orders.csv is in your workspace (preview below). Write Python that reads it, totals quantity * unit_price per region, and prints one line per region in the form "Region: revenue" with revenue to 2 decimals, highest first — e.g. "Nairobi: 12345.00".',
    'python',
    [
      'import csv',
      'from collections import defaultdict',
      '',
      'totals = defaultdict(float)',
      "with open('orders.csv') as f:",
      '    for row in csv.DictReader(f):',
      "        totals[row['region']] += int(row['quantity']) * float(row['unit_price'])",
      '',
      'for region, revenue in sorted(totals.items(), key=lambda kv: kv[1], reverse=True):',
      "    print(f'{region}: {revenue:.2f}')"
    ].join('\n'),
    null,
    labPythonExpected,
    0
  );

  // Enrollments and progress
  const addEnrollment = (userId, courseId, progress, completed, paymentStatus = 'paid') => insert(
    'INSERT INTO enrollments (user_id, course_id, progress, completed, payment_status, last_accessed_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)',
    [userId, courseId, progress, completed, paymentStatus]
  );

  const aliceWeb = addEnrollment(aliceId, webId, 100, 1);
  const alicePython = addEnrollment(aliceId, pythonId, 33, 0);
  const brianPython = addEnrollment(brianId, pythonId, 50, 0);
  const graceData = addEnrollment(graceId, dataId, 20, 0);
  const kevinWeb = addEnrollment(kevinId, webId, 0, 0);
  const brianDesign = addEnrollment(brianId, designId, 60, 0);

  const markLessons = (enrollmentId, userId, courseId, count) => {
    const lessons = db.exec(
      `SELECT l.id FROM lessons l JOIN modules m ON l.module_id = m.id WHERE m.course_id = ? ORDER BY m.order_index, l.order_index LIMIT ?`,
      [courseId, count]
    );
    if (!lessons.length) return;
    lessons[0].values.forEach(([lessonId]) => {
      db.run(
        `INSERT INTO lesson_progress (enrollment_id, lesson_id, user_id, completed, completed_at)
         VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)`,
        [enrollmentId, lessonId, userId]
      );
    });
  };

  markLessons(aliceWeb, aliceId, webId, 6);
  markLessons(alicePython, aliceId, pythonId, 2);
  markLessons(brianPython, brianId, pythonId, 3);
  markLessons(graceData, graceId, dataId, 1);
  markLessons(brianDesign, brianId, designId, 4);

  // Payments
  const addPayment = (userId, courseId, amount, status, method, txn) => insert(
    'INSERT INTO payments (user_id, course_id, amount, currency, status, payment_method, transaction_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [userId, courseId, amount, 'KES', status, method, txn]
  );
  addPayment(aliceId, pythonId, 1500, 'completed', 'M-Pesa', 'MPESA-ALICE-001');
  addPayment(brianId, pythonId, 1500, 'completed', 'M-Pesa', 'MPESA-BRIAN-001');
  addPayment(graceId, dataId, 2500, 'completed', 'Card', 'CARD-GRACE-001');
  addPayment(brianId, designId, 1800, 'completed', 'Card', 'CARD-BRIAN-002');

  // Certificates
  insert(
    'INSERT INTO certificates (user_id, course_id, credential_id, status) VALUES (?, ?, ?, ?)',
    [aliceId, webId, 'IFINSTA-2026-WEB001', 'issued']
  );
  awardBadge(db, {
    userId: aliceId,
    slug: 'course-graduate',
    courseId: webId,
    awardedBy: adminId,
    evidence: 'Certificate IFINSTA-2026-WEB001 issued for Web Development Fundamentals.'
  });
  awardBadge(db, {
    userId: aliceId,
    slug: 'first-certificate',
    courseId: null,
    awardedBy: adminId,
    evidence: 'First certificate IFINSTA-2026-WEB001 issued.'
  });

  // Reviews
  const addReview = (userId, courseId, rating, comment) => insert(
    'INSERT INTO reviews (user_id, course_id, rating, comment) VALUES (?, ?, ?, ?)',
    [userId, courseId, rating, comment]
  );
  addReview(aliceId, webId, 5, 'Clear lessons and a project I could actually put in my portfolio.');
  addReview(kevinId, webId, 4, 'Great starting point. I would love even more JavaScript practice.');
  addReview(brianId, pythonId, 4, 'Practical and well paced. The API lesson was especially useful.');
  addReview(graceId, dataId, 5, 'The dataset projects made the concepts click.');

  // Live classes
  insert(
    `INSERT INTO live_classes (course_id, title, description, scheduled_at, duration_minutes, meeting_url, created_by, status)
     VALUES (?, ?, ?, ?, 60, ?, ?, 'scheduled')`,
    [webId, 'Live Q&A: Build your first page', 'Bring your questions and we will build a page together.', iso(3), 'https://meet.example.com/ifinsta-web-qa', johnId]
  );
  insert(
    `INSERT INTO live_classes (course_id, title, description, scheduled_at, duration_minutes, meeting_url, created_by, status)
     VALUES (?, ?, ?, ?, 60, ?, ?, 'scheduled')`,
    [pythonId, 'Python office hours', 'Open session for blockers, code review and next steps.', iso(5), 'https://meet.example.com/ifinsta-python-hours', johnId]
  );
  insert(
    `INSERT INTO live_classes (course_id, title, description, scheduled_at, duration_minutes, meeting_url, created_by, status)
     VALUES (?, ?, ?, ?, 75, ?, ?, 'scheduled')`,
    [dataId, 'Data lab walkthrough', 'Walk through a real dataset from cleaning to insight.', iso(7), 'https://meet.example.com/ifinsta-data-lab', sarahId]
  );

  // Tutor assignments
  insert('INSERT INTO tutor_assignments (tutor_id, student_id, course_id) VALUES (?, ?, ?)', [janeId, aliceId, webId]);
  insert('INSERT INTO tutor_assignments (tutor_id, student_id, course_id) VALUES (?, ?, ?)', [janeId, brianId, pythonId]);
  insert('INSERT INTO tutor_assignments (tutor_id, student_id, course_id) VALUES (?, ?, ?)', [janeId, graceId, dataId]);

  // Support tickets
  insert('INSERT INTO support_tickets (user_id, subject, description, priority, status) VALUES (?, ?, ?, ?, ?)', [
    aliceId, 'Certificate name spelling', 'Please confirm the spelling of my name on my certificate.', 'medium', 'open'
  ]);
  insert('INSERT INTO support_tickets (user_id, subject, description, priority, status) VALUES (?, ?, ?, ?, ?)', [
    brianId, 'Payment confirmation', 'My M-Pesa payment shows completed but I want to confirm access.', 'high', 'in_progress'
  ]);

  // Notifications
  insert('INSERT INTO notifications (user_id, title, body, link) VALUES (?, ?, ?, ?)', [
    aliceId, 'Certificate issued', 'Your Web Development Fundamentals certificate is ready. Credential ID: IFINSTA-2026-WEB001', '/verify?id=IFINSTA-2026-WEB001'
  ]);
  insert('INSERT INTO notifications (user_id, title, body, link) VALUES (?, ?, ?, ?)', [
    johnId, 'New learner enrolled', 'A new learner enrolled in Web Development Fundamentals.', '/core/dashboards/Instructor/index.html'
  ]);

  // Contact messages
  insert('INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)', [
    'Amina Yusuf', 'amina@example.com', 'Team training', 'We would like to train 15 staff in data fundamentals. Can you help?'
  ]);

  // Settings
  const addSetting = (key, value) => insert('INSERT INTO settings (key, value) VALUES (?, ?)', [key, value]);
  addSetting('site_name', 'IFINSTA Academy');
  addSetting('tagline', 'Learn. Build. Grow.');
  addSetting('currency', 'KES');
  addSetting('support_email', 'support@ifinsta.academy');
  addSetting('pass_score', '70');

  fs.writeFileSync(dbPath, Buffer.from(db.export()));

  console.log('Seed data created successfully:', dbPath);
  console.log('Admin:      admin@ifinsta.com / password123');
  console.log('Instructor: john@ifinsta.com / password123');
  console.log('Tutor:      jane@ifinsta.com / password123');
  console.log('Student:    student@ifinsta.com / password123');
  console.log('Org:        corp@ifinsta.com / password123');
  console.log('Parent:     parent@ifinsta.com / password123');
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
