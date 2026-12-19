(function () {
  const { apiFetch, escapeHtml, timeAgo, renderAvatar, showToast } = window.TaskFlow;
  const { initAppLayout, updateNotificationBadges } = window.TaskFlowLayout;

  let notifications = [];
  let onlyUnread = false;

  function renderNotifications() {
    const listEl = document.getElementById('notifications-page-list');
    const items = onlyUnread ? notifications.filter((n) => !n.isRead) : notifications;

    if (items.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state" style="border:none;">
          <div class="empty-state-icon">🔔</div>
          <h3 style="margin-bottom:6px;">No notifications</h3>
          <p class="text-sm">${onlyUnread ? 'You have no unread notifications.' : 'Activity updates will appear here.'}</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = items
      .map(
        (n) => `
        <div class="notif-item flex items-center justify-between gap-3 ${n.isRead ? '' : 'unread'}" style="padding:14px 18px;">
          <div class="flex items-center gap-3" style="min-width:0;flex:1;">
            ${renderAvatar(n.senderId, 'avatar-sm')}
            <div style="min-width:0;">
              <div class="text-sm" style="font-weight:${n.isRead ? '400' : '600'};">${escapeHtml(n.message)}</div>
              <div class="text-xs text-muted mt-2">${escapeHtml(n.projectId?.name || 'Workspace')} · ${escapeHtml(timeAgo(n.createdAt))}</div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            ${n.projectId?._id ? `<a href="/project-board.html?id=${n.projectId._id}" class="btn btn-secondary btn-sm">Open</a>` : ''}
            ${!n.isRead ? `<button class="btn btn-ghost btn-sm mark-one-read" data-id="${n._id}">Mark read</button>` : ''}
          </div>
        </div>
      `
      )
      .join('');

    listEl.querySelectorAll('.mark-one-read').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          const res = await apiFetch(`/api/notifications/${btn.dataset.id}/read`, { method: 'PATCH' });
          updateNotificationBadges(res.unreadCount);
          const n = notifications.find((item) => item._id === btn.dataset.id);
          if (n) n.isRead = true;
          renderNotifications();
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  async function loadNotifications() {
    try {
      const data = await apiFetch('/api/notifications');
      notifications = data.notifications || [];
      updateNotificationBadges(data.unreadCount || 0);
      renderNotifications();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await initAppLayout('notifications', 'Notifications');
    if (!user) return;

    await loadNotifications();

    document.getElementById('filter-all-notifs').addEventListener('click', () => {
      onlyUnread = false;
      renderNotifications();
    });
    document.getElementById('filter-unread-notifs').addEventListener('click', () => {
      onlyUnread = true;
      renderNotifications();
    });

    document.getElementById('page-mark-all-read').addEventListener('click', async () => {
      try {
        await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
        notifications.forEach((n) => (n.isRead = true));
        updateNotificationBadges(0);
        renderNotifications();
        showToast('All notifications marked as read.', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    window.addEventListener('taskflow:notification', loadNotifications);
  });
})();
