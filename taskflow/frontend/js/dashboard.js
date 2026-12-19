(function () {
  const { apiFetch, escapeHtml, formatDate, timeAgo, isOverdue, renderAvatar, showToast } = window.TaskFlow;
  const { initAppLayout } = window.TaskFlowLayout;

  async function loadDashboard() {
    try {
      const data = await apiFetch('/api/projects/dashboard/summary');
      const s = data.stats || {};
      document.getElementById('stat-total-projects').textContent = s.totalProjects ?? 0;
      document.getElementById('stat-active-projects').textContent = s.activeProjects ?? 0;
      document.getElementById('stat-completed-projects').textContent = s.completedProjects ?? 0;
      document.getElementById('stat-assigned-tasks').textContent = s.totalAssignedTasks ?? 0;
      document.getElementById('stat-pending-tasks').textContent = s.pendingTasks ?? 0;
      document.getElementById('stat-overdue-tasks').textContent = s.overdueTasks ?? 0;

      const deadlinesEl = document.getElementById('upcoming-deadlines-list');
      if (!data.upcomingDeadlines || data.upcomingDeadlines.length === 0) {
        deadlinesEl.innerHTML = `<div class="empty-state"><div class="empty-state-icon">📅</div><div>No upcoming deadlines across your projects.</div></div>`;
      } else {
        deadlinesEl.innerHTML = data.upcomingDeadlines
          .map((t) => {
            const overdue = isOverdue(t.dueDate, t.status);
            return `
              <a href="/project-board.html?id=${t.projectId?._id}" class="flex items-center justify-between gap-3" style="padding:11px 0;border-bottom:1px solid var(--border);">
                <div style="min-width:0;">
                  <div class="fw-600 text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.title)}</div>
                  <div class="text-xs text-muted">${escapeHtml(t.projectId?.name || 'Project')} · <span class="badge priority-${escapeHtml(t.priority)}">${escapeHtml(t.priority)}</span></div>
                </div>
                <div class="flex items-center gap-2" style="flex-shrink:0;">
                  <span class="text-xs ${overdue ? 'overdue-text' : 'text-muted'}">${overdue ? 'Overdue · ' : ''}${escapeHtml(formatDate(t.dueDate))}</span>
                  ${renderAvatar(t.assignedTo, 'avatar-sm')}
                </div>
              </a>
            `;
          })
          .join('');
      }

      const activitiesEl = document.getElementById('recent-activities-list');
      if (!data.recentActivities || data.recentActivities.length === 0) {
        activitiesEl.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚡</div><div>No recent activity yet. Create a project or task to get started!</div></div>`;
      } else {
        activitiesEl.innerHTML = data.recentActivities
          .map(
            (a) => `
            <div class="flex items-center gap-3" style="padding:10px 0;border-bottom:1px solid var(--border);">
              ${renderAvatar(a.userId, 'avatar-sm')}
              <div style="min-width:0;flex:1;">
                <div class="text-sm">${escapeHtml(a.details)}</div>
                <div class="text-xs text-muted">${escapeHtml(a.projectId?.name || '')} · ${escapeHtml(timeAgo(a.createdAt))}</div>
              </div>
            </div>
          `
          )
          .join('');
      }
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await initAppLayout('dashboard', 'Dashboard');
    if (!user) return;

    const firstName = (user.name || user.username || 'there').split(' ')[0];
    document.getElementById('welcome-heading').textContent = `Welcome back, ${firstName}!`;

    await loadDashboard();

    const modal = document.getElementById('quick-project-modal');
    const openModal = () => modal.classList.remove('hidden');
    const closeModal = () => modal.classList.add('hidden');

    document.getElementById('quick-create-project-btn').addEventListener('click', openModal);
    document.getElementById('close-quick-project-modal').addEventListener('click', closeModal);
    document.getElementById('cancel-quick-project-modal').addEventListener('click', closeModal);

    document.getElementById('quick-project-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('save-quick-project-btn');
      btn.disabled = true;
      btn.textContent = 'Creating...';
      try {
        const res = await apiFetch('/api/projects', {
          method: 'POST',
          body: JSON.stringify({
            name: document.getElementById('qp-name').value.trim(),
            description: document.getElementById('qp-desc').value.trim(),
            status: document.getElementById('qp-status').value,
            dueDate: document.getElementById('qp-due').value || null
          })
        });
        showToast('Project created!', 'success');
        closeModal();
        window.location.href = `/project-board.html?id=${res.project._id}`;
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create Project';
      }
    });
  });
})();
