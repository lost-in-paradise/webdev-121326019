const signinSection = document.getElementById('signin-section');
const signupSection = document.getElementById('signup-section');
const errorDiv = document.getElementById('error-message');

const errorMap = {
  unverified: 'Your Google address is not verified.',
  google_failed: 'Google authentication failed',
  invalid_state: 'Invalid authentication state',
  session_expired: 'Your session has expired. Please sign in again.'
};
const urlParams = new URLSearchParams(window.location.search);
const errorCode = urlParams.get('error');
if (errorCode && errorMap[errorCode]) {
  errorDiv.textContent = errorMap[errorCode];
  errorDiv.style.display = 'block';
}

document.getElementById('to-signup').addEventListener('click', (e) => {
  e.preventDefault();
  errorDiv.textContent = '';
  errorDiv.style.display = 'none';
  signinSection.style.display = 'none';
  signupSection.style.display = 'block';
});

document.getElementById('to-signin').addEventListener('click', (e) => {
  e.preventDefault();
  errorDiv.textContent = '';
  errorDiv.style.display = 'none';
  signupSection.style.display = 'none';
  signinSection.style.display = 'block';
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;
  const submitBtn = document.getElementById('login-form').querySelector('button[type="submit"]');
  const originalText = submitBtn.textContent;

  errorDiv.textContent = '';
  errorDiv.style.display = 'none';
  submitBtn.disabled = true;
  submitBtn.textContent = 'Signing in…';

  try {
    const res = await (window.apiFetch || fetch)('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      window.location.href = data.redirect || '/events';
      return;
    } else {
      errorDiv.textContent = data.error || 'Failed to sign in. Please try again.';
      errorDiv.style.display = 'block';
    }
  } catch (err) {
    errorDiv.textContent = 'Could not reach the server. Check your connection and try again.';
    errorDiv.style.display = 'block';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = originalText;
  }
});

document.getElementById('signup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('signup-email').value;
  const password = document.getElementById('signup-password').value;
  const submitBtn = document.getElementById('signup-form').querySelector('button[type="submit"]');
  const originalText = submitBtn.textContent;

  errorDiv.textContent = '';
  errorDiv.style.display = 'none';
  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating account…';

  try {
    const res = await (window.apiFetch || fetch)('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      window.location.href = data.redirect || '/events';
      return;
    } else {
      errorDiv.textContent = data.error || 'Failed to create account. Please try again.';
      errorDiv.style.display = 'block';
    }
  } catch (err) {
    errorDiv.textContent = 'Could not reach the server. Check your connection and try again.';
    errorDiv.style.display = 'block';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = originalText;
  }
});
