(function () {
  const {
    requireAuth,
    getToken,
    getUser,
    setAuth,
    logout,
    apiFetch,
    escapeHtml,
    renderAvatar,
    timeAgo,
    toggleTheme,
    showToast
  } = window.TaskFlow;

  let socket = null;

  function getSocket() {
    if (socket) return socket;
    if (typeof window.io === 'function' && getToken()) {
      socket = window.io({
        auth: { token: getToken() }
      });
    }
    return socket;
  }

  async function refreshCurrentUser() {
    try {
      const data = await apiFetch('/api/auth/me');
      setAuth(null, data.user);
      return data.user;
    } catch {
      return getUser();
    }
  }

  async function initAppLayout(activePage, pageTitle) {
    if (!requireAuth()) return null;

    const user = await refreshCurrentUser();
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';

    const sidebarHtml = `
      <aside class="sidebar" id="app-sidebar">
        <div class="sidebar-brand">
          <span class="brand-logo">TF</span>
          <span>TaskFlow</span>
        </div>
        <nav class="sidebar-nav">
          <a href="/dashboard.html" class="nav-item ${activePage === 'dashboard' ? 'active' : ''}">
            <span>📊</span><span>Dashboard</span>
          </a>
          <a href="/projects.html" class="nav-item ${activePage === 'projects' ? 'active' : ''}">
            <span>📁</span><span>Projects</span>
          </a>
          <a href="/my-tasks.html" class="nav-item ${activePage === 'my-tasks' ? 'active' : ''}">
            <span>✅</span><span>My Tasks</span>
          </a>
          <a href="/notifications.html" class="nav-item ${activePage === 'notifications' ? 'active' : ''}">
            <span>🔔</span><span>Notifications</span>
            <span class="nav-badge hidden" id="sidebar-notif-badge">0</span>
          </a>
          <a href="/profile.html" class="nav-item ${activePage === 'profile' ? 'active' : ''}">
            <span>👤</span><span>Profile</span>
          </a>
        </nav>
        <div class="sidebar-footer">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2" style="min-width:0;">
              ${renderAvatar(user, 'avatar-sm')}
              <div style="min-width:0;">
                <div class="fw-600 text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(user?.name || 'User')}</div>
                <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">@${escapeHtml(user?.username || '')}</div>
              </div>
            </div>
            <button class="btn btn-ghost btn-icon" id="logout-btn" title="Log out">🚪</button>
          </div>
        </div>
      </aside>
    `;

    const topbarHtml = `
      <header class="topbar">
        <div class="topbar-left">
          <button class="btn btn-secondary btn-icon mobile-menu-btn" id="mobile-menu-btn" aria-label="Toggle Menu">☰</button>
          <h1 class="page-title">${escapeHtml(pageTitle)}</h1>
        </div>
        <div class="topbar-right">
          <button class="btn btn-secondary btn-icon" id="theme-toggle-btn" title="Toggle Light/Dark Mode">
            ${currentTheme === 'dark' ? '☀️' : '🌙'}
          </button>
          <div class="notif-wrapper">
            <button class="btn btn-secondary btn-icon" id="notif-bell-btn" title="Notifications">
              🔔
              <span class="notif-dot hidden" id="topbar-notif-badge">0</span>
            </button>
            <div class="notif-dropdown hidden" id="notif-dropdown">
              <div class="notif-header">
                <span>Notifications</span>
                <button class="btn btn-ghost btn-sm" id="mark-all-read-btn">Mark all read</button>
              </div>
              <div class="notif-list" id="notif-dropdown-list">
                <div class="p-3 text-center text-muted text-sm">Loading...</div>
              </div>
              <a href="/notifications.html" class="btn btn-ghost btn-sm" style="border-top:1px solid var(--border);border-radius:0;padding:10px;">
                View all notifications
              </a>
            </div>
          </div>
          <a href="/profile.html" title="Profile">${renderAvatar(user)}</a>
        </div>
      </header>
    `;

    const shell = document.getElementById('app-shell');
    const mainContent = document.getElementById('page-content');
    if (shell && mainContent) {
      shell.insertAdjacentHTML('afterbegin', sidebarHtml);
      const mainArea = document.createElement('div');
      mainArea.className = 'main-area';
      mainArea.innerHTML = topbarHtml;
      mainArea.appendChild(mainContent);
      shell.appendChild(mainArea);
    }

    document.getElementById('logout-btn')?.addEventListener('click', logout);
    document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
      document.getElementById('app-sidebar')?.classList.toggle('open');
    });

    document.getElementById('theme-toggle-btn')?.addEventListener('click', (e) => {
      const next = toggleTheme();
      e.currentTarget.textContent = next === 'dark' ? '☀️' : '🌙';
    });

    const bellBtn = document.getElementById('notif-bell-btn');
    const dropdown = document.getElementById('notif-dropdown');
    bellBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('hidden');
      if (!dropdown.classList.contains('hidden')) {
        loadNotificationsDropdown();
      }
    });

    document.addEventListener('click', (e) => {
      if (dropdown && !dropdown.contains(e.target) && e.target !== bellBtn) {
        dropdown.classList.add('hidden');
      }
    });

    document.getElementById('mark-all-read-btn')?.addEventListener('click', async () => {
      try {
        await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
        updateNotificationBadges(0);
        loadNotificationsDropdown();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    await loadNotificationsDropdown();

    const sock = getSocket();
    if (sock) {
      sock.on('notification:new', (notif) => {
        showToast(notif.message, 'info');
        loadNotificationsDropdown();
        window.dispatchEvent(new CustomEvent('taskflow:notification', { detail: notif }));
      });
    }

    return user;
  }

  function updateNotificationBadges(count) {
    const topBadge = document.getElementById('topbar-notif-badge');
    const sideBadge = document.getElementById('sidebar-notif-badge');
    [topBadge, sideBadge].forEach((el) => {
      if (!el) return;
      if (count > 0) {
        el.textContent = count > 99 ? '99+' : String(count);
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });
  }

  async function loadNotificationsDropdown() {
    try {
      const data = await apiFetch('/api/notifications');
      updateNotificationBadges(data.unreadCount || 0);
      const list = document.getElementById('notif-dropdown-list');
      if (!list) return;

      if (!data.notifications || data.notifications.length === 0) {
        list.innerHTML = `<div class="text-center text-muted text-sm" style="padding:24px;">You're all caught up!</div>`;
        return;
      }

      list.innerHTML = data.notifications
        .slice(0, 8)
        .map(
          (n) => `
          <div class="notif-item ${n.isRead ? '' : 'unread'}" data-id="${n._id}" data-project="${n.projectId?._id || ''}">
            <div style="font-weight:${n.isRead ? '400' : '600'};">${escapeHtml(n.message)}</div>
            <div class="text-xs text-muted mt-2">${escapeHtml(timeAgo(n.createdAt))}</div>
          </div>
        `
        )
        .join('');

      list.querySelectorAll('.notif-item').forEach((item) => {
        item.addEventListener('click', async () => {
          const id = item.dataset.id;
          const projId = item.dataset.project;
          try {
            await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
          } catch {}
          if (projId) {
            window.location.href = `/project-board.html?id=${projId}`;
          } else {
            loadNotificationsDropdown();
          }
        });
      });
    } catch {}
  }

  window.TaskFlowLayout = {
    initAppLayout,
    getSocket,
    loadNotificationsDropdown,
    updateNotificationBadges
  };
})();
