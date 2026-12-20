// Built only into the isolated preview. Never put login tickets in a URL request or local storage.
async function signIn() {
  const ticket = location.hash.match(/^#login=([a-f0-9]{64})$/)?.[1];
  if (!ticket || !document.querySelector('meta[name="hex-preview"]')) return;
  history.replaceState(null, '', location.pathname);
  try {
    const r = await fetch('/api/test-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
    });
    if (!r.ok) throw Error();
    try {
      sessionStorage.removeItem('hex.cloud.seat');
      localStorage.setItem('hex.profile.changed', String(Date.now()));
    } catch {}
    location.reload();
  } catch {
    const notice = document.getElementById('toast');
    notice.textContent =
      document.documentElement.lang === 'en'
        ? 'Sign out first or use a fresh test link.'
        : '请先退出当前账号或使用最新测试链接。';
    notice.classList.remove('hidden');
    setTimeout(() => notice.classList.add('hidden'), 5000);
  }
}
window.addEventListener('hashchange', signIn);
signIn();
