(function () {
  const { apiFetch, escapeHtml, formatDate, timeAgo, isOverdue, renderAvatar, showToast } = window.TaskFlow;
  const { initAppLayout, getSocket } = window.TaskFlowLayout;

  const params = new URLSearchParams(window.location.search);
  const projectId = params.get('id');

  let currentUser = null;
  let project = null;
  let tasks = [];
  let activeTaskId = null;
  let draggedTaskId = null;

  function populateMemberDropdowns() {
    if (!project) return;
    const members = project.members || [];
    const optionsHtml =
      '<option value="">Unassigned</option>' +
      members.map((m) => `<option value="${m._id}">${escapeHtml(m.name)} (@${escapeHtml(m.username)})</option>`).join('');

    document.getElementById('ct-assignee').innerHTML = optionsHtml;
    document.getElementById('td-assignee').innerHTML = optionsHtml;

    const filterEl = document.getElementById('board-assignee-filter');
    const prevVal = filterEl.value;
    filterEl.innerHTML =
      '<option value="">All Assignees</option><option value="unassigned">Unassigned</option>' +
      members.map((m) => `<option value="${m._id}">${escapeHtml(m.name)}</option>`).join('');
    filterEl.value = prevVal;
  }

  function populateColumnDropdowns() {
    if (!project) return;
    const cols = project.columns || ['To Do', 'In Progress', 'Review', 'Done'];
    const html = cols.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    document.getElementById('ct-status').innerHTML = html;
    document.getElementById('td-status').innerHTML = html;
  }

  function renderProjectHeader() {
    if (!project) return;
    document.getElementById('board-project-name').textContent = project.name;
    document.getElementById('board-project-status').textContent = project.status;
    document.getElementById('board-project-desc').textContent = project.description || '';
    document.getElementById('board-members-avatars').innerHTML = (project.members || [])
      .slice(0, 6)
      .map((m) => renderAvatar(m, 'avatar-sm'))
      .join('');
    populateMemberDropdowns();
    populateColumnDropdowns();
  }

  function getFilteredTasks() {
    const q = document.getElementById('board-search').value.trim().toLowerCase();
    const prio = document.getElementById('board-priority-filter').value;
    const assignee = document.getElementById('board-assignee-filter').value;

    return tasks.filter((t) => {
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.labels || []).some((l) => l.toLowerCase().includes(q));
      const matchPrio = !prio || t.priority === prio;
      let matchAssignee = true;
      if (assignee === 'unassigned') matchAssignee = !t.assignedTo;
      else if (assignee) matchAssignee = t.assignedTo?._id === assignee;
      return matchQ && matchPrio && matchAssignee;
    });
  }

  function renderBoard() {
    if (!project) return;
    const board = document.getElementById('kanban-board');
    const cols = project.columns || ['To Do', 'In Progress', 'Review', 'Done'];
    const visibleTasks = getFilteredTasks();

    board.innerHTML = cols
      .map((col) => {
        const colTasks = visibleTasks.filter((t) => t.status === col);
        return `
          <section class="kanban-column" data-column="${escapeHtml(col)}">
            <div class="kanban-col-header">
              <div class="flex items-center gap-2">
                <span>${escapeHtml(col)}</span>
                <span class="badge badge-neutral">${colTasks.length}</span>
              </div>
              <div class="flex items-center gap-1">
                <button class="btn btn-ghost btn-sm rename-col-btn" data-col="${escapeHtml(col)}" title="Rename Column">✏️</button>
                <button class="btn btn-ghost btn-sm delete-col-btn" data-col="${escapeHtml(col)}" title="Delete Empty Column">🗑️</button>
              </div>
            </div>
            <div class="kanban-col-body" data-column="${escapeHtml(col)}">
              ${
                colTasks.length === 0
                  ? `<div class="text-xs text-muted" style="text-align:center;padding:24px 10px;">Drop tasks here</div>`
                  : colTasks.map((t) => renderTaskCard(t)).join('')
              }
            </div>
          </section>
        `;
      })
      .join('');

    bindBoardEvents();
  }

  function renderTaskCard(t) {
    const overdue = isOverdue(t.dueDate, t.status);
    const labelsHtml = (t.labels || [])
      .map((l) => `<span class="task-label">${escapeHtml(l)}</span>`)
      .join('');

    return `
      <article class="task-card" draggable="true" data-task-id="${t._id}">
        <div class="flex items-center justify-between gap-2 mb-2">
          <span class="badge priority-${escapeHtml(t.priority)}">${escapeHtml(t.priority)}</span>
          <span class="text-xs text-muted">${escapeHtml(t.status)}</span>
        </div>
        <div class="task-card-title">${escapeHtml(t.title)}</div>
        ${labelsHtml ? `<div class="task-labels">${labelsHtml}</div>` : ''}
        <div class="task-card-footer">
          <div class="flex items-center gap-2">
            ${renderAvatar(t.assignedTo, 'avatar-sm')}
            <span>${escapeHtml(t.assignedTo?.name || 'Unassigned')}</span>
          </div>
          <div class="flex items-center gap-2">
            ${t.dueDate ? `<span class="${overdue ? 'overdue-text' : ''}">📅 ${escapeHtml(formatDate(t.dueDate))}</span>` : ''}
            <span>💬 ${t.commentCount || 0}</span>
          </div>
        </div>
      </article>
    `;
  }

  function bindBoardEvents() {
    document.querySelectorAll('.task-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        draggedTaskId = card.dataset.taskId;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        draggedTaskId = null;
        document.querySelectorAll('.kanban-column').forEach((c) => c.classList.remove('drag-over'));
      });
      card.addEventListener('click', () => {
        openTaskDetail(card.dataset.taskId);
      });
    });

    document.querySelectorAll('.kanban-column').forEach((colEl) => {
      colEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        colEl.classList.add('drag-over');
      });
      colEl.addEventListener('dragleave', () => {
        colEl.classList.remove('drag-over');
      });
      colEl.addEventListener('drop', async (e) => {
        e.preventDefault();
        colEl.classList.remove('drag-over');
        const targetCol = colEl.dataset.column;
        if (!draggedTaskId || !targetCol) return;

        const task = tasks.find((t) => t._id === draggedTaskId);
        if (!task || task.status === targetCol) return;

        const prevStatus = task.status;
        task.status = targetCol;
        renderBoard();

        try {
          const res = await apiFetch(`/api/tasks/${task._id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: targetCol })
          });
          upsertTask(res.task);
        } catch (err) {
          task.status = prevStatus;
          renderBoard();
          showToast(err.message, 'danger');
        }
      });
    });

    document.querySelectorAll('.rename-col-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const oldName = btn.dataset.col;
        const newName = prompt('Rename column:', oldName);
        if (!newName || newName.trim() === oldName) return;
        try {
          const res = await apiFetch(`/api/projects/${projectId}/columns`, {
            method: 'PUT',
            body: JSON.stringify({ oldName, newName: newName.trim() })
          });
          project.columns = res.columns;
          tasks.forEach((t) => {
            if (t.status === oldName) t.status = newName.trim();
          });
          populateColumnDropdowns();
          renderBoard();
          showToast('Column renamed.', 'success');
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });

    document.querySelectorAll('.delete-col-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const colName = btn.dataset.col;
        if (!confirm(`Delete empty column "${colName}"?`)) return;
        try {
          const res = await apiFetch(`/api/projects/${projectId}/columns/${encodeURIComponent(colName)}`, {
            method: 'DELETE'
          });
          project.columns = res.columns;
          populateColumnDropdowns();
          renderBoard();
          showToast('Column deleted.', 'success');
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  function upsertTask(updatedTask) {
    const idx = tasks.findIndex((t) => t._id === updatedTask._id);
    if (idx >= 0) {
      tasks[idx] = updatedTask;
    } else {
      tasks.unshift(updatedTask);
    }
    renderBoard();
  }

  async function openTaskDetail(taskId) {
    activeTaskId = taskId;
    try {
      const data = await apiFetch(`/api/tasks/${taskId}`);
      const t = data.task;

      document.getElementById('td-id').value = t._id;
      document.getElementById('td-title').value = t.title;
      document.getElementById('td-desc').value = t.description || '';
      document.getElementById('td-status').value = t.status;
      document.getElementById('td-priority').value = t.priority;
      document.getElementById('td-assignee').value = t.assignedTo?._id || '';
      document.getElementById('td-due').value = t.dueDate ? new Date(t.dueDate).toISOString().slice(0, 10) : '';
      document.getElementById('td-labels').value = (t.labels || []).join(', ');
      document.getElementById('td-status-badge').textContent = t.status;
      const prioBadge = document.getElementById('td-priority-badge');
      prioBadge.textContent = t.priority;
      prioBadge.className = `badge priority-${t.priority}`;
      document.getElementById('td-meta').textContent = `Created by ${t.createdBy?.name || 'Member'} · ${timeAgo(t.createdAt)}`;

      renderAttachments(t.attachments || []);
      document.getElementById('task-detail-modal').classList.remove('hidden');
      await loadComments(taskId);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  function renderAttachments(attachments) {
    const el = document.getElementById('td-attachments-list');
    if (!attachments || attachments.length === 0) {
      el.innerHTML = '<span class="text-xs text-muted">No files attached.</span>';
      return;
    }
    el.innerHTML = attachments
      .map(
        (a) => `
        <div class="flex items-center justify-between" style="padding:6px 10px;background:var(--surface-2);border-radius:6px;margin-bottom:6px;">
          <a href="${escapeHtml(a.url)}" target="_blank" style="color:var(--primary);font-weight:500;">📎 ${escapeHtml(a.originalName)}</a>
          <span class="text-xs text-muted">${Math.round((a.size || 0) / 1024)} KB</span>
        </div>
      `
      )
      .join('');
  }

  async function loadComments(taskId) {
    const listEl = document.getElementById('td-comments-list');
    listEl.innerHTML = '<div class="spinner"></div>';
    try {
      const data = await apiFetch(`/api/tasks/${taskId}/comments`);
      renderCommentsList(data.comments || []);
    } catch (err) {
      listEl.innerHTML = `<div class="text-sm text-muted">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderCommentsList(comments) {
    const listEl = document.getElementById('td-comments-list');
    if (!comments || comments.length === 0) {
      listEl.innerHTML = '<div class="text-sm text-muted">No comments yet. Start the discussion!</div>';
      return;
    }
    listEl.innerHTML = comments
      .map((c) => {
        const isOwn = c.userId?._id === currentUser._id;
        return `
          <div class="comment-item" data-comment-id="${c._id}">
            <div class="comment-header">
              <div class="flex items-center gap-2">
                ${renderAvatar(c.userId, 'avatar-sm')}
                <span class="fw-600 text-sm">${escapeHtml(c.userId?.name || 'User')}</span>
                <span class="text-xs text-muted">${escapeHtml(timeAgo(c.createdAt))} ${c.isEdited ? '(edited)' : ''}</span>
              </div>
              ${
                isOwn
                  ? `<div class="flex gap-1">
                       <button type="button" class="btn btn-ghost btn-sm edit-comment-btn" data-id="${c._id}" data-text="${escapeHtml(c.text)}">Edit</button>
                       <button type="button" class="btn btn-ghost btn-sm delete-comment-btn" data-id="${c._id}">Delete</button>
                     </div>`
                  : ''
              }
            </div>
            <div class="text-sm" style="white-space:pre-wrap;">${escapeHtml(c.text)}</div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.edit-comment-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const updated = prompt('Edit your comment:', btn.dataset.text);
        if (!updated || !updated.trim()) return;
        try {
          await apiFetch(`/api/comments/${btn.dataset.id}`, {
            method: 'PUT',
            body: JSON.stringify({ text: updated.trim() })
          });
          await loadComments(activeTaskId);
          showToast('Comment updated.', 'success');
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });

    listEl.querySelectorAll('.delete-comment-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Delete this comment?')) return;
        try {
          await apiFetch(`/api/comments/${btn.dataset.id}`, { method: 'DELETE' });
          await loadComments(activeTaskId);
          const taskObj = tasks.find((t) => t._id === activeTaskId);
          if (taskObj && taskObj.commentCount > 0) {
            taskObj.commentCount -= 1;
            renderBoard();
          }
          showToast('Comment deleted.', 'success');
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  function setupRealtime() {
    const sock = getSocket();
    if (!sock || !projectId) return;

    sock.emit('project:join', projectId, (ack) => {
      const ind = document.getElementById('realtime-indicator');
      if (ack?.ok && ind) {
        ind.style.color = 'var(--success)';
      }
    });

    sock.on('task:created', (task) => {
      if (task.projectId?._id === projectId || task.projectId === projectId) {
        upsertTask(task);
      }
    });

    sock.on('task:updated', (task) => {
      upsertTask(task);
    });

    sock.on('task:statusChanged', (task) => {
      upsertTask(task);
    });

    sock.on('task:assigned', (task) => {
      upsertTask(task);
    });

    sock.on('task:deleted', ({ taskId }) => {
      tasks = tasks.filter((t) => t._id !== taskId);
      renderBoard();
    });

    sock.on('project:columns', ({ columns }) => {
      if (project) {
        project.columns = columns;
        populateColumnDropdowns();
        renderBoard();
      }
    });

    sock.on('project:updated', (updatedProj) => {
      if (updatedProj._id === projectId) {
        project = updatedProj;
        renderProjectHeader();
      }
    });

    sock.on('comment:added', ({ taskId }) => {
      const t = tasks.find((item) => item._id === taskId);
      if (t) {
        t.commentCount = (t.commentCount || 0) + 1;
        renderBoard();
      }
      if (activeTaskId === taskId && !document.getElementById('task-detail-modal').classList.contains('hidden')) {
        loadComments(taskId);
      }
    });

    sock.on('comment:updated', ({ taskId }) => {
      if (activeTaskId === taskId && !document.getElementById('task-detail-modal').classList.contains('hidden')) {
        loadComments(taskId);
      }
    });

    sock.on('comment:deleted', ({ taskId }) => {
      if (activeTaskId === taskId && !document.getElementById('task-detail-modal').classList.contains('hidden')) {
        loadComments(taskId);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    currentUser = await initAppLayout('projects', 'Project Board');
    if (!currentUser) return;

    if (!projectId) {
      window.location.href = '/projects.html';
      return;
    }

    try {
      const [projData, tasksData] = await Promise.all([
        apiFetch(`/api/projects/${projectId}`),
        apiFetch(`/api/tasks/project/${projectId}`)
      ]);
      project = projData.project;
      tasks = tasksData.tasks || [];
      renderProjectHeader();
      renderBoard();
      setupRealtime();
    } catch (err) {
      showToast(err.message, 'danger');
      document.getElementById('kanban-board').innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }

    document.getElementById('board-search').addEventListener('input', renderBoard);
    document.getElementById('board-priority-filter').addEventListener('change', renderBoard);
    document.getElementById('board-assignee-filter').addEventListener('change', renderBoard);

    document.getElementById('add-column-btn').addEventListener('click', async () => {
      const name = prompt('Enter new column name:');
      if (!name || !name.trim()) return;
      try {
        const res = await apiFetch(`/api/projects/${projectId}/columns`, {
          method: 'POST',
          body: JSON.stringify({ name: name.trim() })
        });
        project.columns = res.columns;
        populateColumnDropdowns();
        renderBoard();
        showToast('Column added.', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    const createModal = document.getElementById('create-task-modal');
    const closeCreate = () => createModal.classList.add('hidden');
    document.getElementById('new-task-btn').addEventListener('click', () => {
      document.getElementById('create-task-form').reset();
      createModal.classList.remove('hidden');
    });
    document.getElementById('close-create-task-modal').addEventListener('click', closeCreate);
    document.getElementById('cancel-create-task-modal').addEventListener('click', closeCreate);

    document.getElementById('create-task-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const labelsRaw = document.getElementById('ct-labels').value;
      const payload = {
        projectId,
        title: document.getElementById('ct-title').value.trim(),
        description: document.getElementById('ct-desc').value.trim(),
        status: document.getElementById('ct-status').value,
        priority: document.getElementById('ct-priority').value,
        assignedTo: document.getElementById('ct-assignee').value || null,
        dueDate: document.getElementById('ct-due').value || null,
        labels: labelsRaw ? labelsRaw.split(',').map((s) => s.trim()).filter(Boolean) : []
      };

      try {
        const res = await apiFetch('/api/tasks', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        upsertTask(res.task);
        closeCreate();
        showToast('Task created!', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    document.getElementById('close-task-detail-modal').addEventListener('click', () => {
      document.getElementById('task-detail-modal').classList.add('hidden');
      activeTaskId = null;
    });

    document.getElementById('task-detail-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeTaskId) return;
      const labelsRaw = document.getElementById('td-labels').value;
      const payload = {
        title: document.getElementById('td-title').value.trim(),
        description: document.getElementById('td-desc').value.trim(),
        status: document.getElementById('td-status').value,
        priority: document.getElementById('td-priority').value,
        assignedTo: document.getElementById('td-assignee').value || null,
        dueDate: document.getElementById('td-due').value || null,
        labels: labelsRaw ? labelsRaw.split(',').map((s) => s.trim()).filter(Boolean) : []
      };

      try {
        const res = await apiFetch(`/api/tasks/${activeTaskId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        upsertTask(res.task);
        document.getElementById('td-status-badge').textContent = res.task.status;
        document.getElementById('td-priority-badge').textContent = res.task.priority;
        document.getElementById('td-priority-badge').className = `badge priority-${res.task.priority}`;
        showToast('Task updated.', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    document.getElementById('td-delete-btn').addEventListener('click', async () => {
      if (!activeTaskId || !confirm('Delete this task permanently?')) return;
      try {
        await apiFetch(`/api/tasks/${activeTaskId}`, { method: 'DELETE' });
        tasks = tasks.filter((t) => t._id !== activeTaskId);
        renderBoard();
        document.getElementById('task-detail-modal').classList.add('hidden');
        activeTaskId = null;
        showToast('Task deleted.', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    document.getElementById('td-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file || !activeTaskId) return;
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await apiFetch(`/api/tasks/${activeTaskId}/attachments`, {
          method: 'POST',
          body: formData
        });
        upsertTask(res.task);
        renderAttachments(res.task.attachments || []);
        showToast('File attached.', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        e.target.value = '';
      }
    });

    document.getElementById('add-comment-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activeTaskId) return;
      const input = document.getElementById('new-comment-input');
      const text = input.value.trim();
      if (!text) return;

      try {
        await apiFetch(`/api/tasks/${activeTaskId}/comments`, {
          method: 'POST',
          body: JSON.stringify({ text })
        });
        input.value = '';
        await loadComments(activeTaskId);
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  });
})();
