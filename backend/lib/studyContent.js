// Bit-by-bit study notes, practice questions, module quizzes and the final
// exam for Web Development Fundamentals. Shared by seed.js and by the
// one-off live-database updater so both stay identical.

const WEB_LESSON_NOTES = {
  "Introduction to HTML": [
    "BIT 1 — HTML describes structure, not appearance: tags give content meaning.",
    "BIT 2 — Every page follows one skeleton: <!DOCTYPE html>, then <html>, a <head> for information about the page, and a <body> for everything visitors see.",
    "BIT 3 — Headings run h1 to h6. Use one main h1, then h2/h3 in order — headings are an outline, not a font-size shortcut.",
    "BIT 4 — Links use <a href=\"...\">. Images use <img src=\"...\" alt=\"...\"> — alt text is required for accessibility and when images fail to load.",
    "BIT 5 — Lists: <ul> for bullets, <ol> for ordered steps, always wrapping items in <li>. Prefer semantic tags (header, nav, main, section, footer) over generic divs.",
    "BIT 6 — Forms need <label for=\"...\"> connected to an input by matching id, and every input needs a name so its value can be submitted.",
    "TRY IT — Build a one-page profile: skeleton, one h1, a paragraph, a list of skills, one link, one image with alt text.",
    "EXAM FOCUS — The document skeleton, href vs src, why alt matters, and semantic tags."
  ],
  "CSS Styling & Layout": [
    "BIT 1 — Three selector levels to know: element (p), class (.card) and id (#title). Classes are reusable; an id targets one element.",
    "BIT 2 — When rules compete, more specific wins: inline style beats #id, which beats .class, which beats an element selector. Equal specificity? The later rule wins.",
    "BIT 3 — The box model, inside out: content, then padding, then border, then margin. Margin is space outside the border.",
    "BIT 4 — Set * { box-sizing: border-box; } once, so declared widths include padding and borders — layouts stop overflowing unexpectedly.",
    "BIT 5 — Flexbox lines items along one axis: justify-content spreads them, align-items lines them up. Grid designs in rows and columns with gap for spacing.",
    "BIT 6 — Keep one spacing rhythm (for example 8px, 16px, 24px) and a small color/type scale so pages look designed, not random.",
    "TRY IT — Style three cards in a row with flexbox: same padding, gap, border and a hover background.",
    "EXAM FOCUS — Specificity order, padding vs margin, and what justify-content vs align-items control."
  ],
  "Responsive Design": [
    "BIT 1 — Always include the viewport meta tag: <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">. Without it, phones zoom out and media queries misbehave.",
    "BIT 2 — Design mobile-first: write the small-screen styles as the base, then layer enhancements with min-width media queries.",
    "BIT 3 — Make sizes fluid: widths in %, containers with max-width, and images with max-width: 100% so nothing overflows.",
    "BIT 4 — Layouts that adapt: flex-wrap lets rows wrap, and grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)) reflows cards automatically.",
    "BIT 5 — Breakpoints are choices, not magic numbers: common starting points are around 600px and 900px — pick them where your layout actually breaks.",
    "BIT 6 — Test like a user: resize the browser, use device toolbars, tap targets stay finger-sized, and text stays readable without zooming.",
    "TRY IT — Take last lesson's three cards and make them stack on a phone, sit 2-across on a tablet, and 3-across on a desktop.",
    "EXAM FOCUS — The viewport meta tag and correct @media syntax with min-width values."
  ],
  "JS Basics": [
    "BIT 1 — Store values with let (can change) or const (stays fixed). Avoid var in modern code. Read a variable by using its name.",
    "BIT 2 — Core types: string (\"text\"), number (42), boolean (true/false). Template literals with backticks `${expr}` splice values into text.",
    "BIT 3 — Decisions use if / else if / else with comparisons. Prefer === (strict equality) so \"5\" does not equal 5.",
    "BIT 4 — Loops repeat work: for loops count steps, for...of walks each item in an array. Arrays hold ordered lists: const scores = [10, 20];",
    "BIT 5 — Functions bundle reusable steps: function name(input) { ...; return result; }. Calling it with different inputs reuses the same logic.",
    "BIT 6 — Objects group related data: const user = { name: \"Amina\", score: 9 }; access with dot notation user.score.",
    "TRY IT — In the console: store your score in a let, test it with if/else, loop over an array of three names, and wrap it in a function.",
    "EXAM FOCUS — const vs let, === vs ==, loop syntax, and what a function returns."
  ],
  "DOM Manipulation": [
    "BIT 1 — The DOM is the page as a tree of objects. JavaScript reaches it through document: querySelector('#id'), querySelector('.class') or querySelector('tag').",
    "BIT 2 — Change visible text with textContent (safe: treats input as text). innerHTML inserts markup, so never put untrusted input straight into it.",
    "BIT 3 — React to users with addEventListener: element.addEventListener('click', myHandler). The handler is a function passed in, not called immediately.",
    "BIT 4 — Change appearance with classList.add / remove / toggle — put visual rules in CSS classes and toggle them from JS.",
    "BIT 5 — Build new nodes with document.createElement, set their text, then appendChild to a parent. For forms, call event.preventDefault() to stop page reloads.",
    "BIT 6 — Debug in the browser: console.log values, inspect elements, and watch which handler runs when you click.",
    "TRY IT — Make a counter: a number, a + button, a reset button, all wired with addEventListener and textContent.",
    "EXAM FOCUS — querySelector syntax, textContent vs innerHTML, and addEventListener(event, handler)."
  ],
  "Build a Mini Project": [
    "BIT 1 — Plan before code: write the one feature, sketch the screen, and list what “done” means (acceptance checks).",
    "BIT 2 — Build in layers: semantic HTML first, responsive CSS second, JavaScript last. Each layer works on its own.",
    "BIT 3 — Keep one source of truth: a JS state variable/array, then a render function that draws the UI from that state every time.",
    "BIT 4 — Wire events next: buttons and forms update state, then call render. Optional upgrade: persist state with localStorage.",
    "BIT 5 — Test the edges: empty input, invalid input, very long text, and a narrow phone screen — break it before users do.",
    "BIT 6 — Ship it: clean code, a short README (what it does, how to run it), and a public link (for example GitHub Pages).",
    "TRY IT — Ship the counter or a to-do list: plan it, build it layer by layer, test empty/invalid input, publish the link.",
    "EXAM FOCUS — Your project checklist and how to explain: problem, features, one bug you fixed, and what you would build next."
  ]
};

const WEB_PRACTICE = {
  "Introduction to HTML": [
    { prompt: "Which tag creates a hyperlink?", type: "multiple_choice", options: ["<link>", "<a>", "<href>", "<url>"], correct_answer: "<a>", explanation: "The anchor tag <a> uses its href attribute to point to another page or address." },
    { prompt: "Every image should have meaningful alt text.", type: "true_false", options: ["True", "False"], correct_answer: "True", explanation: "Alt text describes the image for screen readers and appears if the image fails to load." }
  ],
  "CSS Styling & Layout": [
    { prompt: "Which selector is most specific in normal CSS: element, class, or id?", type: "multiple_choice", options: ["Element", "Class", "Id", "All equal"], correct_answer: "Id", explanation: "Specificity order: inline style, then #id, then .class, then element selectors." },
    { prompt: "Padding sits between the content and the border.", type: "true_false", options: ["True", "False"], correct_answer: "True", explanation: "Box model order is content, padding, border, margin. Margin is outside the border." }
  ],
  "Responsive Design": [
    { prompt: "What does the viewport meta tag primarily do?", type: "multiple_choice", options: ["Loads JavaScript", "Sets the page width to the device width", "Validates HTML", "Hides the scrollbar"], correct_answer: "Sets the page width to the device width", explanation: "width=device-width tells mobile browsers to use the real screen width and initial-scale=1 stops unwanted zoom-out." },
    { prompt: "A mobile-first stylesheet puts larger-screen rules inside max-width queries.", type: "true_false", options: ["True", "False"], correct_answer: "False", explanation: "Mobile-first means base styles for small screens, then min-width queries layer in larger-screen enhancements." }
  ],
  "JS Basics": [
    { prompt: "Which keyword declares a value that should not be reassigned?", type: "multiple_choice", options: ["var", "let", "const", "static"], correct_answer: "const", explanation: "const creates a binding that cannot be reassigned (objects inside it can still change)." },
    { prompt: "What does 5 === \"5\" evaluate to?", type: "multiple_choice", options: ["True", "False"], correct_answer: "False", explanation: "Strict equality === also compares types, so number 5 is not string \"5\"." }
  ],
  "DOM Manipulation": [
    { prompt: "Which line selects the first element with id=\"title\"?", type: "multiple_choice", options: ["document.querySelector('title')", "document.querySelector('#title')", "document.getElement('title')", "document.find('#title')"], correct_answer: "document.querySelector('#title')", explanation: "querySelector uses CSS selectors: # for id, . for class, and a tag name for elements." },
    { prompt: "textContent treats assigned markup as literal text, unlike innerHTML.", type: "true_false", options: ["True", "False"], correct_answer: "True", explanation: "textContent never parses HTML, which makes it the safe choice for user-provided text." }
  ],
  "Build a Mini Project": [
    { prompt: "What is the first layer to build in a mini project?", type: "multiple_choice", options: ["JavaScript events", "CSS animations", "Semantic HTML structure", "localStorage"], correct_answer: "Semantic HTML structure", explanation: "Build HTML first, then CSS, then JavaScript — each layer works on its own." },
    { prompt: "Edge-case testing includes trying empty or invalid input.", type: "true_false", options: ["True", "False"], correct_answer: "True", explanation: "Testing empty, invalid and extreme input before users do is part of shipping well." }
  ]
};

const WEB_REVISION_MODULE = {
  title: "Final Exam Revision — Notes, Practice & Mock Test",
  description: "Bit-by-bit revision notes, one last practice set, and your exam-day plan.",
  lessons: [
    {
      title: "HTML & CSS Final Exam Notes",
      content: "Fast bit-by-bit revision of the HTML and CSS most likely to be examined.",
      minutes: 30,
      resource: "https://developer.mozilla.org/en-US/docs/Web/CSS",
      notes: [
        "BIT 1 — Skeleton first: doctype, html, head (title, meta viewport, stylesheet link), body.",
        "BIT 2 — Structure tags to name on sight: header, nav, main, section, footer, h1–h6, p, ul/ol/li, a, img, form + label + input.",
        "BIT 3 — href points a link somewhere; src loads a resource. alt describes an image. name submits a form value; id labels and selects one element.",
        "BIT 4 — CSS cascade: inline > #id > .class > element; later rule wins ties. box-sizing: border-box stops padding overflow surprises.",
        "BIT 5 — Box model order: content → padding → border → margin. Flexbox: justify-content = main axis, align-items = cross axis. Grid: rows, columns, gap.",
        "BIT 6 — Responsive essentials: viewport meta, mobile-first min-width queries, fluid % widths, max-width containers/images, wrap/auto-fit layouts.",
        "TRY IT — From a blank file, rebuild a responsive card page in 10 minutes without looking back.",
        "EXAM FOCUS — Skeleton, specificity, box model, flexbox axes, viewport + media queries."
      ]
    },
    {
      title: "JavaScript Final Exam Notes",
      content: "Fast bit-by-bit revision of the JavaScript most likely to be examined.",
      minutes: 30,
      resource: "https://developer.mozilla.org/en-US/docs/Web/JavaScript",
      notes: [
        "BIT 1 — Variables: const for fixed bindings, let for values that change. Strings, numbers, booleans; template literals splice ${values} into text.",
        "BIT 2 — Decisions: if / else if / else. Always === for comparisons. Loop with for (counting) or for...of (each array item).",
        "BIT 3 — Functions: inputs are parameters, outputs are return values. Arrays are ordered lists; objects group named properties (user.score).",
        "BIT 4 — DOM: querySelector('#id' | '.class' | 'tag'), textContent to change text safely, classList to toggle CSS classes.",
        "BIT 5 — Events: element.addEventListener('click', handler) — pass the function, do not call it. preventDefault() stops form reloads.",
        "BIT 6 — Project pattern: state variable → render() draws UI → events update state → render again. Test empty/invalid input and small screens.",
        "TRY IT — Rebuild the counter blind: let score, two buttons, textContent update, one if guard.",
        "EXAM FOCUS — ===, querySelector syntax, addEventListener form, and the state→render pattern."
      ]
    },
    {
      title: "Final Exam Day Plan & Mock Test",
      content: "A calm, bit-by-bit plan for exam day — plus how to use the mock final exam.",
      minutes: 20,
      resource: null,
      notes: [
        "BIT 1 — Read each question twice; underline command words (list, explain, write code for, choose).",
        "BIT 2 — Budget time by marks: roughly one minute per mark, and never let one question eat the paper.",
        "BIT 3 — Start with what you know. Flag hard questions, finish the rest, then return with fresh eyes.",
        "BIT 4 — For code questions: structure first (HTML), then CSS, then JS — partial, working layers earn marks.",
        "BIT 5 — Check before submitting: tags closed, ids matched, === used, no console-breaking typos.",
        "BIT 6 — Mock test rule: sit the Final Exam timed, with notes closed for your first attempt — then revise only the topics you missed, bit by bit.",
        "TRY IT — Open the Web Development Final Exam in Assessments and attempt it timed in one sitting.",
        "EXAM FOCUS — Your personal error list from the mock test is your highest-value revision material."
      ]
    }
  ]
};

WEB_REVISION_MODULE.lessons.forEach(lesson => {
  WEB_PRACTICE[lesson.title] = [
    lesson.title.includes("HTML")
      ? { prompt: "Which CSS rule sets every element's width to include padding and border?", type: "multiple_choice", options: ["margin: 0 auto", "* { box-sizing: border-box; }", "display: block", "position: relative"], correct_answer: "* { box-sizing: border-box; }", explanation: "box-sizing: border-box makes declared widths include padding and borders, preventing overflow." }
      : lesson.title.includes("JavaScript")
        ? { prompt: "Which call safely changes an element's visible text?", type: "multiple_choice", options: ["el.innerText = userInput", "el.textContent = userInput", "el.html = userInput", "el.value = userInput"], correct_answer: "el.textContent = userInput", explanation: "textContent inserts text without parsing markup, so user input cannot inject HTML." }
        : { prompt: "Best first step on exam day?", type: "multiple_choice", options: ["Start with the hardest question", "Read the paper and secure easy marks first", "Write everything you know anywhere", "Leave checking to the end only"], correct_answer: "Read the paper and secure easy marks first", explanation: "Reading first, then banking easy marks, protects your time and confidence." }
  ];
});

const quizQuestion = (prompt, type, options, correct_answer, explanation) =>
  ({ prompt, type, options: options || null, correct_answer, explanation });

const WEB_ASSESSMENTS = [
  {
    title: "HTML & CSS Module Quiz",
    type: "quiz",
    description: "Module 1 check: document structure, CSS cascade, box model and responsive basics.",
    time_limit_minutes: 15,
    pass_score: 70,
    max_attempts: 3,
    instructions: "Revise the lesson notes bit by bit first. Best score counts.",
    questions: [
      quizQuestion("Which attribute connects a <label> to its input?", "multiple_choice", ["name", "for", "href", "src"], "for", "The label's for attribute must match the input's id."),
      quizQuestion("Which selector wins: #card, .card, div, or *?", "multiple_choice", ["#card", ".card", "div", "*"], "#card", "Id selectors beat class, element and universal selectors in specificity."),
      quizQuestion("box-sizing: border-box makes width include padding and border.", "true_false", ["True", "False"], "True", "With border-box, declared width includes content, padding and border."),
      quizQuestion("Which media query applies styles at 900px wide and above?", "multiple_choice", ["@media (max-width: 900px)", "@media (min-width: 900px)", "@media width >= 900", "@media screen 900px"], "@media (min-width: 900px)", "Mobile-first code uses min-width queries to layer larger-screen styles."),
      quizQuestion("What does the viewport meta tag contain?", "short_answer", null, "width=device-width, initial-scale=1", "The viewport meta sets the layout width to the device width at scale 1.")
    ]
  },
  {
    title: "JavaScript Module Quiz",
    type: "quiz",
    description: "Module 2 check: variables, decisions, loops, functions, DOM and events.",
    time_limit_minutes: 15,
    pass_score: 70,
    max_attempts: 3,
    instructions: "Revise the lesson notes bit by bit first. Best score counts.",
    questions: [
      quizQuestion("Which statement correctly declares a reassignable variable?", "multiple_choice", ["const score = 0", "let score = 0", "fixed score = 0", "varies score = 0"], "let score = 0", "let declares a binding whose value may change; const may not be reassigned."),
      quizQuestion("for...of is used to loop over each item in an array.", "true_false", ["True", "False"], "True", "for (const item of array) visits every element in order."),
      quizQuestion("Which selects the first .card element?", "multiple_choice", ["querySelector('card')", "querySelector('.card')", "querySelector('#card')", "getCard('.card')"], "querySelector('.card')", "CSS selectors: dot for class, hash for id, bare word for tag."),
      quizQuestion("Which registers a click handler without calling it now?", "multiple_choice", ["btn.click(inc)", "btn.addEventListener('click', inc)", "btn.on('click')", "btn.setEvent('click', inc())"], "btn.addEventListener('click', inc)", "addEventListener takes the event name and the handler function reference."),
      quizQuestion("What does textContent do with markup in the assigned string?", "short_answer", null, "Displays it as literal text", "textContent never parses HTML; markup characters show as plain text.")
    ]
  },
  {
    title: "Web Development Final Exam",
    type: "exam",
    description: "Cumulative final exam across HTML, CSS, responsive design and JavaScript — sit it timed, notes closed.",
    time_limit_minutes: 45,
    pass_score: 70,
    max_attempts: 2,
    instructions: "First revise Module 3 (Final Exam Revision) bit by bit, then attempt this timed with notes closed. Review every wrong answer in the lesson notes afterwards.",
    questions: [
      quizQuestion("Which line belongs in every valid HTML document head for mobile?", "multiple_choice", ["<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">", "<meta responsive=\"true\">", "<viewport width=\"device\">", "<meta name=\"mobile\" content=\"yes\">"], "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">", "The viewport meta aligns the layout width with the device width."),
      quizQuestion("What is the correct class selector in CSS?", "multiple_choice", ["card", "#card", ".card", "class=card"], ".card", "Class selectors start with a dot."),
      quizQuestion("Space between a border and surrounding elements is called:", "multiple_choice", ["Padding", "Content", "Margin", "Gap"], "Margin", "Margin is outside the border; padding is inside it."),
      quizQuestion("Which media query targets screens 600px and wider?", "multiple_choice", ["@media (max-width: 600px)", "@media (min-width: 600px)", "@media (width: 600px)", "@media min 600px"], "@media (min-width: 600px)", "min-width queries apply at that width and above — the mobile-first pattern."),
      quizQuestion("Which keyword creates a non-reassignable binding?", "multiple_choice", ["let", "var", "const", "static"], "const", "const bindings cannot be reassigned."),
      quizQuestion("Why prefer === over == in comparisons?", "multiple_choice", ["It is shorter", "It compares values and types", "It works only on numbers", "It is required by HTML"], "It compares values and types", "Strict equality avoids surprising type coercion such as 5 == \"5\"."),
      quizQuestion("Which selects the element with id=\"score\"?", "multiple_choice", ["querySelector('score')", "querySelector('.score')", "querySelector('#score')", "querySelector('# Score')"], "querySelector('#score')", "Id selectors in querySelector start with #."),
      quizQuestion("Setting textContent from user input is safer than innerHTML.", "true_false", ["True", "False"], "True", "textContent does not parse markup, preventing injected HTML from running."),
      quizQuestion("Which correctly registers a click handler?", "multiple_choice", ["el.addEventListener('click', handler)", "el.click(handler)", "el.onClick(handler)", "el.addEvent('click', handler())"], "el.addEventListener('click', handler)", "addEventListener receives the event type and a handler reference."),
      quizQuestion("What is the main purpose of the <main> element?", "short_answer", null, "Mark the dominant content of the page", "main identifies the primary content region for assistive technology and structure.")
    ]
  }
];

/**
 * Apply notes, practice questions, revision module and assessments to a
 * course. `insert(sql, params)` and `rows(sql, params)` abstract over the
 * seed script's raw sql.js handle and the live updater script.
 */
function applyWebStudyContent({ insert, rows, courseId }) {
  const summary = { notesUpdated: 0, revisionLessons: 0, practiceInserted: 0, assessmentsInserted: 0 };

  const lessonRows = rows(
    `SELECT l.id, l.title FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = ? ORDER BY m.order_index, l.order_index`,
    [courseId]
  );
  const lessonIdByTitle = {};
  lessonRows.forEach(l => { if (!lessonIdByTitle[l.title]) lessonIdByTitle[l.title] = l.id; });

  Object.entries(WEB_LESSON_NOTES).forEach(([title, notes]) => {
    const lessonId = lessonIdByTitle[title];
    if (!lessonId) return;
    insert('UPDATE lessons SET transcript = ? WHERE id = ?', [notes.join('\n'), lessonId]);
    summary.notesUpdated++;
  });

  // Revision module (idempotent by title)
  const existingModule = rows('SELECT id FROM modules WHERE course_id = ? AND title = ?', [courseId, WEB_REVISION_MODULE.title]);
  if (!existingModule.length) {
    const maxOrder = rows('SELECT COALESCE(MAX(order_index), 0) AS max_order FROM modules WHERE course_id = ?', [courseId]);
    const moduleId = insert(
      'INSERT INTO modules (course_id, title, description, order_index) VALUES (?, ?, ?, ?)',
      [courseId, WEB_REVISION_MODULE.title, WEB_REVISION_MODULE.description, Number(maxOrder[0].max_order || 0) + 1]
    );
    WEB_REVISION_MODULE.lessons.forEach((lesson, idx) => {
      const lessonId = insert(
        `INSERT INTO lessons (module_id, title, content, duration_minutes, order_index, resource_url, transcript, is_preview)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
        [moduleId, lesson.title, lesson.content, lesson.minutes, idx + 1, lesson.resource, lesson.notes.join('\n')]
      );
      lessonIdByTitle[lesson.title] = lessonId;
      summary.revisionLessons++;
    });
  } else {
    WEB_REVISION_MODULE.lessons.forEach(lesson => {
      if (!lessonIdByTitle[lesson.title]) {
        const found = rows('SELECT id FROM lessons WHERE title = ? AND module_id = ?', [lesson.title, existingModule[0].id]);
        if (found.length) lessonIdByTitle[lesson.title] = found[0].id;
      }
    });
  }

  // Practice questions (only when the course has none yet)
  const existingPractice = rows(
    `SELECT COUNT(*) AS c FROM practice_questions pq JOIN lessons l ON l.id = pq.lesson_id JOIN modules m ON m.id = l.module_id WHERE m.course_id = ?`,
    [courseId]
  );
  if (!existingPractice.length || Number(existingPractice[0].c) === 0) {
    Object.entries(WEB_PRACTICE).forEach(([title, questions]) => {
      const lessonId = lessonIdByTitle[title];
      if (!lessonId) return;
      questions.forEach((q, idx) => {
        insert(
          `INSERT INTO practice_questions (lesson_id, prompt, type, options, correct_answer, explanation, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [lessonId, q.prompt, q.type, q.options ? JSON.stringify(q.options) : null, q.correct_answer, q.explanation || null, idx + 1]
        );
        summary.practiceInserted++;
      });
    });
  }

  // Module quizzes + final exam (idempotent by title)
  WEB_ASSESSMENTS.forEach(def => {
    const existing = rows('SELECT id FROM assessments WHERE course_id = ? AND title = ?', [courseId, def.title]);
    if (existing.length) return;
    const totalPoints = def.questions.reduce((sum, q) => sum + (q.type === 'short_answer' ? 10 : 10), 0);
    const assessmentId = insert(
      `INSERT INTO assessments (course_id, title, description, type, total_points, time_limit_minutes, pass_score, max_attempts, instructions)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [courseId, def.title, def.description, def.type, totalPoints, def.time_limit_minutes, def.pass_score, def.max_attempts, def.instructions]
    );
    def.questions.forEach(q => {
      insert(
        'INSERT INTO questions (assessment_id, question_text, type, options, correct_answer, points) VALUES (?, ?, ?, ?, ?, ?)',
        [assessmentId, q.prompt, q.type, q.options ? JSON.stringify(q.options) : null, q.correct_answer, 10]
      );
    });
    summary.assessmentsInserted++;
  });

  return summary;
}

module.exports = {
  WEB_LESSON_NOTES,
  WEB_PRACTICE,
  WEB_REVISION_MODULE,
  WEB_ASSESSMENTS,
  applyWebStudyContent
};
