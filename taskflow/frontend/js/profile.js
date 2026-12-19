(function () {
  const { apiFetch, setAuth, renderAvatar, showToast } = window.TaskFlow;
  const { initAppLayout } = window.TaskFlowLayout;

  function populateProfile(user) {
    document.getElementById('profile-avatar-preview').innerHTML = renderAvatar(user, 'avatar-lg');
    document.getElementById('profile-display-name').textContent = user.name;
    document.getElementById('profile-display-meta').textContent = `@${user.username} · ${user.jobTitle || 'Member'} · Role: ${user.role}`;
    document.getElementById('pf-name').value = user.name || '';
    document.getElementById('pf-username').value = user.username || '';
    document.getElementById('pf-email').value = user.email || '';
    document.getElementById('pf-job').value = user.jobTitle || '';
    document.getElementById('pf-bio').value = user.bio || '';
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const user = await initAppLayout('profile', 'Profile Settings');
    if (!user) return;
    populateProfile(user);

    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData();
      formData.append('name', document.getElementById('pf-name').value.trim());
      formData.append('username', document.getElementById('pf-username').value.trim());
      formData.append('jobTitle', document.getElementById('pf-job').value.trim());
      formData.append('bio', document.getElementById('pf-bio').value.trim());
      const avatarFile = document.getElementById('pf-avatar').files?.[0];
      if (avatarFile) formData.append('avatar', avatarFile);

      try {
        const res = await apiFetch('/api/auth/profile', {
          method: 'PUT',
          body: formData
        });
        setAuth(null, res.user);
        populateProfile(res.user);
        showToast('Profile updated!', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    document.getElementById('password-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await apiFetch('/api/auth/password', {
          method: 'PUT',
          body: JSON.stringify({
            currentPassword: document.getElementById('pw-current').value,
            newPassword: document.getElementById('pw-new').value
          })
        });
        document.getElementById('password-form').reset();
        showToast('Password updated successfully.', 'success');
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  });
})();
