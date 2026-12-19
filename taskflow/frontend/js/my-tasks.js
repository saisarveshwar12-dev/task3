(function () {
  const { apiFetch, escapeHtml, formatDate, isOverdue, showToast } = window.TaskFlow;
  const { initAppLayout } = window.TaskFlowLayout;

  let myTasks = [];

  function renderMyTasks() {
    const q = document.getElementById('mt-search').value.trim().toLowerCase();
    const statusFilter = document.getElementById('mt-status-filter').value;
    const prioFilter = document.getElementById('mt-priority-filter').value;

    const filtered = myTasks.filter((t) => {
      const matchQ = !q || t.title.toLowerCase().includes(q) || (t.projectId?.name || '').toLowerCase().includes(q);
      const matchPrio = !prioFilter || t.priority === prioFilter;
      let matchStatus = true;
      if (statusFilter === 'overdue') matchStatus = isOverdue(t.dueDate, t.status);
      else if (statusFilter) matchStatus = t.status === statusFilter;
      return matchQ && matchPrio && matchStatus;
    });

    document.getElementById('mt-count').textContent = `${filtered.length} task${filtered.length === 1 ? '' : 's'}`;
    const container = document.getElementById('my-tasks-list');

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">✅</div>
          <h3 style="margin-bottom:6px;">No matching tasks</h3>
          <p class="text-sm">Tasks assigned to you across projects will appear here.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered
      .map((t) => {
        const overdue = isOverdue(t.dueDate, t.status);
        return `
          <div class="card card-hover flex items-center justify-between gap-4" style="flex-wrap:wrap;padding:16px 20px;">
            <div style="min-width:240px;flex:1;">
              <div class="flex items-center gap-2 mb-2">
                <span class="badge priority-${escapeHtml(t.priority)}">${escapeHtml(t.priority)}</span>
                <span class="badge badge-neutral">${escapeHtml(t.projectId?.name || 'Project')}</span>
                ${overdue ? '<span class="badge badge-danger">Overdue</span>' : ''}
              </div>
              <a href="/project-board.html?id=${t.projectId?._id}" class="fw-600" style="font-size:1rem;">${escapeHtml(t.title)}</a>
              <div class="text-xs text-muted mt-2">
                ${t.dueDate ? `Due ${escapeHtml(formatDate(t.dueDate))}` : 'No due date'} · 💬 ${t.commentCount || 0} comments
              </div>
            </div>
            <div class="flex items-center gap-2">
              <select class="form-control mt-status-select" data-id="${t._id}" style="width:150px;">
                ${['To Do', 'In Progress', 'Review', 'Done']
                  .map((s) => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${s}</option>`)
                  .join('')}
              </select>
              <a href="/project-board.html?id=${t.projectId?._id}" class="btn btn-secondary btn-sm">Open Board</a>
            </div>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('.mt-status-select').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          const res = await apiFetch(`/api/tasks/${sel.dataset.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: sel.value })
          });
          const idx = myTasks.findIndex((item) => item._id === sel.dataset.id);
          if (idx >= 0) myTasks[idx] = res.task;
          renderMyTasks();
          showToast(`Status updated to ${sel.value}`, 'success');
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await initAppLayout('my-tasks', 'My Tasks');
    if (!user) return;

    try {
      const data = await apiFetch('/api/tasks/my-tasks');
      myTasks = data.tasks || [];
      renderMyTasks();
    } catch (err) {
      showToast(err.message, 'danger');
    }

    document.getElementById('mt-search').addEventListener('input', renderMyTasks);
    document.getElementById('mt-status-filter').addEventListener('change', renderMyTasks);
    document.getElementById('mt-priority-filter').addEventListener('change', renderMyTasks);
  });
})();
