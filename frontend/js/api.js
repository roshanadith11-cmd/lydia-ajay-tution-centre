// ============================================
// API CONFIGURATION
// ============================================
const API_BASE = 'http://localhost:5000/api'; // Change to your deployed backend URL

let token = localStorage.getItem('lt_token') || '';

function setToken(t) {
  token = t;
  if (t) localStorage.setItem('lt_token', t);
  else localStorage.removeItem('lt_token');
}

function getToken() {
  return token;
}

// ============================================
// FETCH WRAPPER (with JWT + error handling)
// ============================================
async function apiRequest(endpoint, options = {}) {
  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE}${endpoint}`;
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  try {
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401 || res.status === 403) {
      setToken(null);
      if (window.location.pathname.includes('/login/') === false) {
        window.location.href = 'login/student-login.html';
      }
      throw new Error(data.message || 'Authentication failed');
    }

    if (!res.ok) {
      throw new Error(data.message || `Request failed (${res.status})`);
    }

    return data;
  } catch (err) {
    if (err.message.startsWith('Request failed') || err.message.startsWith('Authentication')) {
      throw err;
    }
    throw new Error(err.message || 'Network error - is the backend running?');
  }
}

// ============================================
// CONVENIENCE METHODS
// ============================================
const api = {
  get: (url) => apiRequest(url, { method: 'GET' }),
  post: (url, body) => apiRequest(url, { method: 'POST', body: JSON.stringify(body) }),
  put: (url, body) => apiRequest(url, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (url) => apiRequest(url, { method: 'DELETE' }),
};

// ============================================
// AUTH HELPERS
// ============================================
async function login(role, credentials) {
  const data = await api.post('/auth/login', { role, ...credentials });
  if (data.success) {
    setToken(data.token);
    localStorage.setItem('lt_user', JSON.stringify(data.user));
    localStorage.setItem('lt_profile', JSON.stringify(data.profile || {}));
    return data;
  }
  throw new Error(data.message || 'Login failed');
}

function logout() {
  setToken(null);
  localStorage.removeItem('lt_user');
  localStorage.removeItem('lt_profile');
  window.location.href = 'index.html';
}

function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem('lt_user') || 'null'); } catch { return null; }
}
function getCurrentProfile() {
  try { return JSON.parse(localStorage.getItem('lt_profile') || 'null'); } catch { return null; }
}
function isAuthenticated() { return !!getToken(); }
function getUserRole() { const u = getCurrentUser(); return u ? u.role : null; }

// ============================================
// NAV BAR (injected on every page)
// ============================================
function renderNavbar(containerId = 'navbar') {
  const user = getCurrentUser();
  const el = document.getElementById(containerId);
  if (!el || !user) return;

  const isAdmin = user.role === 'admin';
  const isTeacher = user.role === 'teacher';
  const isStudent = user.role === 'student';
  const isParent = user.role === 'parent';

  let links = '';
  if (isAdmin) {
    links = `
      <a href="dashboard/admin-dashboard.html">Admin Dashboard</a>
      <a href="users.html">Manage Users</a>
      <a href="grades.html">Manage Grades</a>
      <a href="notifications.html">Send Notification</a>
    `;
  } else if (isTeacher) {
    links = `
      <a href="dashboard/teacher-dashboard.html">Teacher Dashboard</a>
      <a href="topics.html">Save Topic</a>
      <a href="homework.html">Assign Homework</a>
      <a href="doubts.html">View Doubts</a>
      <a href="grades.html">Manage Grades</a>
      <a href="notifications.html">Send Notification</a>
    `;
  } else if (isStudent) {
    links = `
      <a href="dashboard/student-dashboard.html">Dashboard</a>
      <a href="topics.html">Today's Topics</a>
      <a href="homework.html">My Homework</a>
      <a href="doubts.html">Submit Doubt</a>
      <a href="grades.html">My Grades</a>
      <a href="progress.html">Learning Progress</a>
      <a href="notifications.html">Notifications</a>
    `;
  } else if (isParent) {
    links = `
      <a href="dashboard/parent-dashboard.html">Dashboard</a>
      <a href="topics.html">Topics Covered</a>
      <a href="grades.html">Child's Grades</a>
      <a href="progress.html">Child's Progress</a>
      <a href="requirements.html">Focus Requirements</a>
      <a href="notifications.html">Notifications</a>
    `;
  }

  el.innerHTML = `
    <nav class="top-nav">
      <div class="nav-brand">Lydia Tuition Portal</div>
      <div class="nav-links">${links}</div>
      <div class="nav-user">
        <span>👤 ${user.name} (${user.role})</span>
        <button onclick="logout()" class="btn-logout">Logout</button>
      </div>
    </nav>
  `;
}

// ============================================
// UI UTILITIES
// ============================================
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString();
}
