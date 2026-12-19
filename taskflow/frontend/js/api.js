(function () {
  const TOKEN_KEY = 'taskflow_token';
  const USER_KEY = 'taskflow_user';
  const THEME_KEY = 'taskflow_theme';

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    return saved;
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
    return next;
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setAuth(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.location.href = '/login.html';
  }

  function requireAuth() {
    const token = getToken();
    if (!token) {
      window.location.href = '/login.html';
      return false;
    }
    return true;
  }

  async function apiFetch(url, options = {}) {
    const token = getToken();
    const headers = { ...(options.headers || {}) };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(url, { ...options, headers });
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    if (res.status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/register')) {
      logout();
      throw new Error(data.message || 'Session expired');
    }

    if (!res.ok) {
      throw new Error(data.message || `Request failed (${res.status})`);
    }
    return data;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function renderAvatar(user, sizeClass = '') {
    if (!user) return `<span class="avatar ${sizeClass}" title="Unassigned">?</span>`;
    const name = escapeHtml(user.name || user.username || 'User');
    if (user.profilePicture) {
      return `<span class="avatar ${sizeClass}" title="${name}"><img src="${escapeHtml(user.profilePicture)}" alt="${name}"></span>`;
    }
    return `<span class="avatar ${sizeClass}" title="${name}">${escapeHtml(getInitials(user.name || user.username))}</span>`;
  }

  function formatDate(date) {
    if (!date) return 'No date';
    if (window.dayjs) return window.dayjs(date).format('MMM D, YYYY');
    return new Date(date).toLocaleDateString();
  }

  function timeAgo(date) {
    if (!date) return '';
    if (window.dayjs && window.dayjs.extend && window.dayjs_plugin_relativeTime) {
      window.dayjs.extend(window.dayjs_plugin_relativeTime);
      return window.dayjs(date).fromNow();
    }
    const diffSec = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (diffSec < 60) return 'just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  }

  function isOverdue(date, status) {
    if (!date || status === 'Done') return false;
    return new Date(date).getTime() < Date.now();
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 220);
    }, 3400);
  }

  initTheme();

  window.TaskFlow = {
    initTheme,
    toggleTheme,
    getToken,
    setAuth,
    getUser,
    logout,
    requireAuth,
    apiFetch,
    escapeHtml,
    renderAvatar,
    formatDate,
    timeAgo,
    isOverdue,
    showToast
  };
})();
