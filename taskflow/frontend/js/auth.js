(function () {
  const { apiFetch, setAuth, getToken, toggleTheme } = window.TaskFlow;

  if (getToken()) {
    window.location.href = '/dashboard.html';
    return;
  }

  const themeBtn = document.getElementById('auth-theme-btn');
  if (themeBtn) {
    themeBtn.textContent = document.documentElement.getAttribute('data-theme') === 'dark' ? '☀️' : '🌙';
    themeBtn.addEventListener('click', () => {
      const next = toggleTheme();
      themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
    });
  }

  const errorBox = document.getElementById('auth-error');
  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  const fillDemoBtn = document.getElementById('fill-demo-btn');
  if (fillDemoBtn) {
    fillDemoBtn.addEventListener('click', () => {
      document.getElementById('identifier').value = 'alex@taskflow.io';
      document.getElementById('password').value = 'Password123!';
    });
  }

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBox.classList.add('hidden');
      const btn = document.getElementById('login-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Signing in...';

      try {
        const identifier = document.getElementById('identifier').value.trim();
        const password = document.getElementById('password').value;
        const data = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password })
        });
        setAuth(data.token, data.user);
        window.location.href = '/dashboard.html';
      } catch (err) {
        showError(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    });
  }

  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBox.classList.add('hidden');
      const btn = document.getElementById('register-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Creating account...';

      try {
        const payload = {
          name: document.getElementById('name').value.trim(),
          username: document.getElementById('username').value.trim(),
          jobTitle: document.getElementById('jobTitle').value.trim(),
          email: document.getElementById('email').value.trim(),
          password: document.getElementById('password').value
        };
        const data = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        setAuth(data.token, data.user);
        window.location.href = '/dashboard.html';
      } catch (err) {
        showError(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create Account';
      }
    });
  }
})();
