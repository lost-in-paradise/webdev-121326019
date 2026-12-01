// Shared application helper script: apiFetch, header, theme toggle

/**
 * Wraps fetch. On 401 (except /api/auth/login and /api/auth/signup),
 * redirects to /login?error=session_expired and returns a promise that
 * never resolves so no subsequent page code executes.
 */
async function apiFetch(url, options) {
  const res = await fetch(url, options);
  if (res.status === 401) {
    const urlStr = typeof url === 'string' ? url : (url && url.url) || '';
    const isAuthRoute = urlStr.includes('/api/auth/login') || urlStr.includes('/api/auth/signup');
    if (!isAuthRoute) {
      window.location.href = '/login?error=session_expired';
      return new Promise(() => {});
    }
  }
  return res;
}

/**
 * Sets up theme toggle button behavior:
 * Toggles data-theme on <html> between 'light' and 'dark', saves in localStorage inside try/catch,
 * and updates aria-pressed and aria-label.
 * Uses window.matchMedia('(prefers-color-scheme: dark)').matches when data-theme is unset.
 */
function setupThemeToggle(btn) {
  if (!btn) return;

  function getEffectiveTheme() {
    const attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') {
      return attr;
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  function updateButton(theme) {
    if (theme === 'dark') {
      btn.setAttribute('aria-pressed', 'true');
      btn.setAttribute('aria-label', 'Switch to light theme');
      btn.title = 'Switch to light theme';
      btn.textContent = '☀️';
    } else {
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Switch to dark theme');
      btn.title = 'Switch to dark theme';
      btn.textContent = '🌙';
    }
  }

  updateButton(getEffectiveTheme());

  btn.addEventListener('click', () => {
    const current = getEffectiveTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch (e) {}
    updateButton(next);
  });
}

/**
 * Initializes the application header on signed-in pages:
 * Fetches GET /api/me and fills <header id="app-header">.
 */
async function initHeader() {
  const header = document.getElementById('app-header');
  if (!header) return;

  try {
    const res = await apiFetch('/api/me');
    if (!res.ok) return;
    const data = await res.json();
    const email = (data.user && data.user.email) || data.email || '';
    const role = (data.user && data.user.role) || data.role || '';

    header.textContent = '';

    // Navigation (left)
    const nav = document.createElement('nav');
    nav.className = 'header-nav';

    const brandLink = document.createElement('a');
    brandLink.href = '/events';
    brandLink.className = 'header-brand';
    brandLink.textContent = 'Club Events';
    nav.appendChild(brandLink);

    const eventsLink = document.createElement('a');
    eventsLink.href = '/events';
    eventsLink.className = 'nav-link';
    eventsLink.textContent = 'Events';
    nav.appendChild(eventsLink);

    if (role === 'admin') {
      const usersLink = document.createElement('a');
      usersLink.id = 'users-link';
      usersLink.href = '/admin/users';
      usersLink.className = 'nav-link';
      usersLink.textContent = 'Users';
      nav.appendChild(usersLink);
    }

    header.appendChild(nav);

    // Actions (right)
    const actions = document.createElement('div');
    actions.className = 'header-actions';

    if (email) {
      const emailSpan = document.createElement('span');
      emailSpan.className = 'user-email';
      emailSpan.textContent = email;
      actions.appendChild(emailSpan);
    }

    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.id = 'theme-toggle';
    themeBtn.className = 'theme-toggle-btn';
    setupThemeToggle(themeBtn);
    actions.appendChild(themeBtn);

    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.id = 'logout-btn';
    logoutBtn.className = 'btn';
    logoutBtn.textContent = 'Log Out';
    logoutBtn.addEventListener('click', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch (e) {
      } finally {
        window.location.href = '/login';
      }
    });
    actions.appendChild(logoutBtn);

    header.appendChild(actions);
  } catch (err) {
    // Error handled
  }
}

// Global exposure
window.apiFetch = apiFetch;
window.setupThemeToggle = setupThemeToggle;
window.initHeader = initHeader;

// Auto-run on DOM ready
function autoInit() {
  const header = document.getElementById('app-header');
  if (header) {
    initHeader();
  }
  const loginThemeToggle = document.getElementById('theme-toggle');
  if (loginThemeToggle && !header) {
    setupThemeToggle(loginThemeToggle);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', autoInit);
} else {
  autoInit();
}
