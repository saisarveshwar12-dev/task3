(function () {
  const { apiFetch, escapeHtml, formatDate, renderAvatar, showToast } = window.TaskFlow;
  const { initAppLayout } = window.TaskFlowLayout;

  let currentUser = null;
  let allProjects = [];
  let activeMemberProject = null;

  function statusBadgeClass(status) {
    switch (status) {
      case 'Active': return 'badge-primary';
      case 'Completed': return 'badge-success';
      case 'On Hold': return 'badge-warning';
      default: return 'badge-neutral';
    }
  }

  function renderProjects() {
    const container = document.getElementById('projects-container');
    const q = document.getElementById('project-search').value.trim().toLowerCase();
    const statusFilter = document.getElementById('project-status-filter').value;

    const filtered = allProjects.filter((p) => {
      const matchesQ = !q || p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q);
      const matchesStatus = !statusFilter || p.status === statusFilter;
      return matchesQ && matchesStatus;
    });

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-state-icon">📁</div>
          <h3 style="margin-bottom:6px;">No projects found</h3>
          <p class="text-sm mb-3">Create a new project to start organizing tasks with your team.</p>
          <button class="btn btn-primary" onclick="document.getElementById('new-project-btn').click()">+ Create Project</button>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered
      .map((p) => {
        const isOwner = p.ownerId?._id === currentUser._id || currentUser.role === 'admin';
        const total = p.taskCount || 0;
        const done = p.completedTaskCount || 0;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;

        return `
          <div class="card card-hover project-card">
            <div class="project-color-bar" style="background:${escapeHtml(p.color || '#6366f1')};"></div>
            <div class="flex items-center justify-between gap-2">
              <span class="badge ${statusBadgeClass(p.status)}">${escapeHtml(p.status)}</span>
              <div class="flex items-center gap-1">
                <button class="btn btn-ghost btn-sm members-btn" data-id="${p._id}" title="Team Members">👥 ${p.members?.length || 1}</button>
                ${
                  isOwner
                    ? `<button class="btn btn-ghost btn-sm edit-proj-btn" data-id="${p._id}" title="Edit Project">✏️</button>
                       <button class="btn btn-ghost btn-sm delete-proj-btn" data-id="${p._id}" title="Delete Project">🗑️</button>`
                    : ''
                }
              </div>
            </div>

            <div>
              <h3 style="font-size:1.08rem;margin-bottom:4px;">${escapeHtml(p.name)}</h3>
              <p class="text-sm text-muted" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:40px;">
                ${escapeHtml(p.description || 'No description provided.')}
              </p>
            </div>

            <div>
              <div class="flex items-center justify-between text-xs text-muted mb-2">
                <span>Progress (${done}/${total} tasks)</span>
                <span>${pct}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:${escapeHtml(p.color || '#6366f1')};"></div></div>
            </div>

            <div class="flex items-center justify-between mt-2" style="padding-top:10px;border-top:1px solid var(--border);">
              <div class="avatar-stack">
                ${(p.members || []).slice(0, 4).map((m) => renderAvatar(m, 'avatar-sm')).join('')}
                ${p.members && p.members.length > 4 ? `<span class="avatar avatar-sm" style="background:var(--surface-2);color:var(--text);">+${p.members.length - 4}</span>` : ''}
              </div>
              <div class="flex items-center gap-2">
                <span class="text-xs text-muted">${p.dueDate ? 'Due ' + escapeHtml(formatDate(p.dueDate)) : ''}</span>
                <a href="/project-board.html?id=${p._id}" class="btn btn-primary btn-sm">Open Board →</a>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    container.querySelectorAll('.edit-proj-btn').forEach((btn) => {
      btn.addEventListener('click', () => openEditProjectModal(btn.dataset.id));
    });
    container.querySelectorAll('.delete-proj-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleDeleteProject(btn.dataset.id));
    });
    container.querySelectorAll('.members-btn').forEach((btn) => {
      btn.addEventListener('click', () => openMembersModal(btn.dataset.id));
    });
  }

  async function fetchProjects() {
    try {
      const data = await apiFetch('/api/projects');
      allProjects = data.projects || [];
      renderProjects();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  function openCreateProjectModal() {
    document.getElementById('project-modal-title').textContent = 'Create Project';
    document.getElementById('pm-id').value = '';
    document.getElementById('pm-name').value = '';
    document.getElementById('pm-desc').value = '';
    document.getElementById('pm-status').value = 'Active';
    document.getElementById('pm-color').value = '#6366f1';
    document.getElementById('pm-start').value = new Date().toISOString().slice(0, 10);
    document.getElementById('pm-due').value = '';
    document.getElementById('pm-owner-group').classList.add('hidden');
    document.getElementById('project-modal').classList.remove('hidden');
  }

  function openEditProjectModal(projectId) {
    const p = allProjects.find((item) => item._id === projectId);
    if (!p) return;

    document.getElementById('project-modal-title').textContent = 'Edit Project';
    document.getElementById('pm-id').value = p._id;
    document.getElementById('pm-name').value = p.name;
    document.getElementById('pm-desc').value = p.description || '';
    document.getElementById('pm-status').value = p.status || 'Active';
    document.getElementById('pm-color').value = p.color || '#6366f1';
    document.getElementById('pm-start').value = p.startDate ? new Date(p.startDate).toISOString().slice(0, 10) : '';
    document.getElementById('pm-due').value = p.dueDate ? new Date(p.dueDate).toISOString().slice(0, 10) : '';

    const ownerSelect = document.getElementById('pm-owner');
    ownerSelect.innerHTML = (p.members || [])
      .map((m) => `<option value="${m._id}" ${m._id === p.ownerId?._id ? 'selected' : ''}>${escapeHtml(m.name)} (@${escapeHtml(m.username)})</option>`)
      .join('');
    document.getElementById('pm-owner-group').classList.remove('hidden');
    document.getElementById('project-modal').classList.remove('hidden');
  }

  async function handleDeleteProject(projectId) {
    const p = allProjects.find((item) => item._id === projectId);
    if (!confirm(`Delete project "${p?.name}" and all its tasks? This cannot be undone.`)) return;
    try {
      await apiFetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      showToast('Project deleted.', 'success');
      await fetchProjects();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  function openMembersModal(projectId) {
    activeMemberProject = allProjects.find((p) => p._id === projectId);
    if (!activeMemberProject) return;

    document.getElementById('members-modal-title').textContent = `Team · ${activeMemberProject.name}`;
    const isOwner = activeMemberProject.ownerId?._id === currentUser._id || currentUser.role === 'admin';
    document.getElementById('add-member-section').classList.toggle('hidden', !isOwner);
    document.getElementById('member-search-results').innerHTML = '';
    document.getElementById('member-search-input').value = '';
    renderCurrentMembers();
    document.getElementById('members-modal').classList.remove('hidden');
  }

  function renderCurrentMembers() {
    if (!activeMemberProject) return;
    const isOwner = activeMemberProject.ownerId?._id === currentUser._id || currentUser.role === 'admin';
    const list = document.getElementById('current-members-list');
    list.innerHTML = (activeMemberProject.members || [])
      .map((m) => {
        const isProjOwner = m._id === activeMemberProject.ownerId?._id;
        return `
          <div class="flex items-center justify-between gap-2" style="padding:10px 0;border-bottom:1px solid var(--border);">
            <div class="flex items-center gap-2">
              ${renderAvatar(m, 'avatar-sm')}
              <div>
                <div class="text-sm fw-600">${escapeHtml(m.name)} ${isProjOwner ? '<span class="badge badge-primary">Owner</span>' : ''}</div>
                <div class="text-xs text-muted">@${escapeHtml(m.username)} · ${escapeHtml(m.email)}</div>
              </div>
            </div>
            ${
              isOwner && !isProjOwner
                ? `<button class="btn btn-danger btn-sm remove-member-btn" data-uid="${m._id}">Remove</button>`
                : ''
            }
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('.remove-member-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const data = await apiFetch(`/api/projects/${activeMemberProject._id}/members/${btn.dataset.uid}`, {
            method: 'DELETE'
          });
          activeMemberProject = data.project;
          showToast('Member removed.', 'success');
          renderCurrentMembers();
          await fetchProjects();
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  async function searchUsersToAdd() {
    const q = document.getElementById('member-search-input').value.trim();
    const resultsEl = document.getElementById('member-search-results');
    try {
      const data = await apiFetch(`/api/auth/users/search?q=${encodeURIComponent(q)}`);
      const existingIds = new Set((activeMemberProject.members || []).map((m) => m._id));
      const candidates = (data.users || []).filter((u) => !existingIds.has(u._id));

      if (candidates.length === 0) {
        resultsEl.innerHTML = `<div class="text-xs text-muted">No matching users available to add.</div>`;
        return;
      }

      resultsEl.innerHTML = candidates
        .map(
          (u) => `
          <div class="flex items-center justify-between gap-2" style="padding:8px;background:var(--surface-2);border-radius:8px;margin-bottom:6px;">
            <div class="flex items-center gap-2">
              ${renderAvatar(u, 'avatar-sm')}
              <div>
                <div class="text-sm fw-600">${escapeHtml(u.name)}</div>
                <div class="text-xs text-muted">@${escapeHtml(u.username)} · ${escapeHtml(u.email)}</div>
              </div>
            </div>
            <button class="btn btn-primary btn-sm add-member-confirm-btn" data-uid="${u._id}">Add</button>
          </div>
        `
        )
        .join('');

      resultsEl.querySelectorAll('.add-member-confirm-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const res = await apiFetch(`/api/projects/${activeMemberProject._id}/members`, {
              method: 'POST',
              body: JSON.stringify({ userId: btn.dataset.uid })
            });
            activeMemberProject = res.project;
            showToast(res.message, 'success');
            renderCurrentMembers();
            searchUsersToAdd();
            await fetchProjects();
          } catch (err) {
            showToast(err.message, 'danger');
          }
        });
      });
    } catch (err) {
      showToast(err.message, 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', async () => {
    currentUser = await initAppLayout('projects', 'Projects');
    if (!currentUser) return;

    await fetchProjects();

    document.getElementById('project-search').addEventListener('input', renderProjects);
    document.getElementById('project-status-filter').addEventListener('change', renderProjects);
    document.getElementById('new-project-btn').addEventListener('click', openCreateProjectModal);

    const closeProjModal = () => document.getElementById('project-modal').classList.add('hidden');
    document.getElementById('close-project-modal').addEventListener('click', closeProjModal);
    document.getElementById('cancel-project-modal').addEventListener('click', closeProjModal);

    document.getElementById('project-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('pm-id').value;
      const payload = {
        name: document.getElementById('pm-name').value.trim(),
        description: document.getElementById('pm-desc').value.trim(),
        status: document.getElementById('pm-status').value,
        color: document.getElementById('pm-color').value,
        startDate: document.getElementById('pm-start').value || undefined,
        dueDate: document.getElementById('pm-due').value || null
      };
      if (id) {
        payload.ownerId = document.getElementById('pm-owner').value;
      }

      try {
        if (id) {
          await apiFetch(`/api/projects/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
          showToast('Project updated.', 'success');
        } else {
          await apiFetch('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
          showToast('Project created.', 'success');
        }
        closeProjModal();
        await fetchProjects();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    const closeMembersModal = () => document.getElementById('members-modal').classList.add('hidden');
    document.getElementById('close-members-modal').addEventListener('click', closeMembersModal);
    document.getElementById('done-members-modal').addEventListener('click', closeMembersModal);
    document.getElementById('member-search-btn').addEventListener('click', searchUsersToAdd);
    document.getElementById('member-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        searchUsersToAdd();
      }
    });
  });
})();
