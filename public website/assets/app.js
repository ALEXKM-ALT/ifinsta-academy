/* IFINSTA Academy - shared client helpers */
const IFINSTA = (() => {
  const API = '';

  function getToken() { return localStorage.getItem('token'); }
  function getUser() {
    try { return JSON.parse(localStorage.getItem('user') || 'null'); } catch { return null; }
  }
  function setSession(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  }
  function clearSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }
  function authHeaders() {
    const t = getToken();
    return t ? { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
  }

  async function api(path, opts = {}) {
    const res = await fetch(API + path, {
      headers: {
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(getToken() ? { Authorization: 'Bearer ' + getToken() } : {}),
        ...(opts.headers || {})
      },
      ...opts
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Request failed');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtMoney(amount, currency) {
    const n = Number(amount || 0);
    const cur = currency || 'KES';
    if (n === 0) return 'Free';
    return cur + ' ' + n.toLocaleString();
  }

  function fmtNumber(n) {
    return Number(n || 0).toLocaleString();
  }

  function fmtDate(d) {
    if (!d) return '-';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function fmtDateTime(d) {
    if (!d) return '-';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return String(d);
    return dt.toLocaleString('en-GB', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function timeAgo(d) {
    if (!d) return '';
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return '';
    const diff = Math.floor((Date.now() - dt.getTime()) / 1000);
    if (diff < 60) return 'just now';
    if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
    if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
    return fmtDate(d);
  }

  function initials(first, last) {
    return ((first || '').trim()[0] || '') + ((last || '').trim()[0] || '') || 'U';
  }

  function dashboardPath(role) {
    const map = {
      super_admin: '/core/dashboards/Super Admin/index.html',
      instructor: '/core/dashboards/Instructor/index.html',
      tutor: '/core/dashboards/Tutor/index.html',
      student: '/core/dashboards/Student/index.html',
      organization: '/core/dashboards/Organization/index.html',
      parent: '/core/dashboards/Parent-Guardian/index.html'
    };
    return map[role] || '/';
  }

  function requireAuth(roles) {
    const user = getUser();
    const token = getToken();
    if (!user || !token) {
      window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname + window.location.search);
      return null;
    }
    if (roles && !roles.includes(user.role)) {
      window.location.href = dashboardPath(user.role);
      return null;
    }
    return user;
  }

  function logout() {
    clearSession();
    window.location.href = '/login';
  }

  function setMsg(el, text, type) {
    if (!el) return;
    el.className = 'form-msg ' + (type || 'error');
    el.textContent = text;
    el.style.display = 'block';
  }
  function clearMsg(el) { if (el) { el.style.display = 'none'; el.textContent = ''; el.className = 'form-msg'; } }

  function levelLabel(level) {
    const m = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
    return m[level] || 'All levels';
  }

  function categoryFromTitle(title) {
    const t = (title || '').toLowerCase();
    if (/(web|python|java|program|cloud|devops|cyber|network|software|it|computer)/.test(t)) return 'Technology';
    if (/(data|ai|machine|analytics|science)/.test(t)) return 'Data & AI';
    if (/(business|manage|market|entrepreneur|account|finance)/.test(t)) return 'Business';
    if (/(design|ui|ux|graphic|product)/.test(t)) return 'Design';
    if (/(agri|farm)/.test(t)) return 'Agriculture';
    if (/(english|language|communication)/.test(t)) return 'Languages';
    return 'Professional';
  }

  function thumbClass(title) {
    const cat = categoryFromTitle(title);
    return {
      Technology: 'thumb-tech', Business: 'thumb-business', Design: 'thumb-design',
      Agriculture: 'thumb-agri', Languages: 'thumb-lang', 'Data & AI': 'thumb-data'
    }[cat] || 'thumb-tech';
  }

  function iconFor(title) {
    const cat = categoryFromTitle(title);
    return { Technology: '</>', Business: 'B', Design: 'D', Agriculture: 'A', Languages: 'L', 'Data & AI': '{ }', Professional: '*' }[cat] || '*';
  }

  function parseList(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch { /* fall through */ }
    return String(value).split(/\r?\n|\|/).map(s => s.trim()).filter(Boolean);
  }

  function stars(rating, count) {
    const r = Math.round(Number(rating || 0));
    const full = '★'.repeat(Math.max(0, Math.min(5, r)));
    const off = '☆'.repeat(Math.max(0, 5 - r));
    const label = Number(rating || 0) > 0 ? Number(rating).toFixed(1) : 'New';
    return `<span class="rating-row"><span class="stars">${full}<span class="off">${off}</span></span><strong>${label}</strong>${count !== undefined ? `<span>(${fmtNumber(count)})</span>` : ''}</span>`;
  }

  function toast(message, type = 'success', title) {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-wrap';
      wrap.setAttribute('aria-live', 'polite');
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `${title ? `<strong>${esc(title)}</strong>` : ''}${esc(message)}`;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied to clipboard.', 'success');
      return true;
    } catch {
      toast('Could not copy. Select and copy manually.', 'error');
      return false;
    }
  }

  function initNav() {
    const toggle = document.getElementById('menuToggle');
    const links = document.getElementById('navLinks');
    if (toggle && links) toggle.addEventListener('click', () => links.classList.toggle('open'));

    const user = getUser();
    const signIn = document.getElementById('navSignIn');
    const cta = document.getElementById('navCta');
    if (user && signIn) {
      signIn.textContent = 'Dashboard';
      signIn.href = dashboardPath(user.role);
    }
    if (user && cta) {
      cta.textContent = 'My learning';
      cta.href = dashboardPath(user.role);
    }
    const signOut = document.getElementById('logout');
    if (signOut) signOut.addEventListener('click', (e) => { e.preventDefault(); logout(); });
  }

  function courseCard(c, opts = {}) {
    const cat = c.category || categoryFromTitle(c.title);
    const thumb = thumbClass(c.title);
    const isFree = Number(c.price) === 0 || Number(c.is_free) === 1;
    const price = isFree ? '<span class="price free">Free</span>' : `<span class="price">KES ${Number(c.price || 0).toLocaleString()} <small>one-time</small></span>`;
    const rating = c.rating ? stars(c.rating, c.review_count) : '<span class="rating-row"><span class="stars off">☆☆☆☆☆</span><strong>New</strong></span>';
    const lessons = Number(c.lesson_count || 0);
    const learners = Number(c.enrollment_count || 0);
    return `
      <article class="course-card">
        <div class="course-thumb ${thumb}">
          <span class="thumb-label">${esc(cat)}</span>
          <span class="thumb-icon">${iconFor(c.title)}</span>
        </div>
        <div class="course-body">
          <div class="course-meta">
            <span>${esc(levelLabel(c.level))}</span>
            <span>·</span>
            <span>${lessons ? lessons + ' lessons' : 'Self-paced'}</span>
            ${learners ? `<span>·</span><span>${fmtNumber(learners)} learners</span>` : ''}
          </div>
          <h3><a href="/Courses/course.html?id=${encodeURIComponent(c.id)}">${esc(c.title)}</a></h3>
          <p>${esc((c.description || 'A practical course designed to help you build real, usable skills.').slice(0, 130))}${(c.description || '').length > 130 ? '...' : ''}</p>
          ${rating}
          <div class="course-footer">
            ${price}
            <a class="btn btn-soft btn-sm" href="/Courses/course.html?id=${encodeURIComponent(c.id)}">${opts.cta || 'View course'}</a>
          </div>
        </div>
      </article>`;
  }

  function skeletonCards(count = 3) {
    return Array.from({ length: count }).map(() => '<div class="skeleton skeleton-card"></div>').join('');
  }

  function initFaq(root) {
    (root || document).querySelectorAll('.faq-question').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = btn.closest('.faq-item');
        item.classList.toggle('open');
        btn.setAttribute('aria-expanded', item.classList.contains('open') ? 'true' : 'false');
      });
    });
  }

  function debounce(fn, ms = 250) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), ms);
    };
  }

  function share(title, url) {
    const link = url || window.location.href;
    if (navigator.share) {
      navigator.share({ title: title || document.title, url: link }).catch(() => {});
    } else {
      copy(link);
    }
  }

  return {
    api, getToken, getUser, setSession, clearSession, authHeaders,
    esc, fmtMoney, fmtNumber, fmtDate, fmtDateTime, timeAgo, initials,
    dashboardPath, requireAuth, logout, setMsg, clearMsg,
    levelLabel, categoryFromTitle, thumbClass, iconFor, parseList,
    stars, toast, copy, initNav, courseCard, skeletonCards, initFaq, debounce, share
  };
})();
