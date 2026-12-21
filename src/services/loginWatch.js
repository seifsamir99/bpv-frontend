import axios from 'axios';

// When a call is refused because the login ran out, the page is left as it is,
// a login box opens over it (AuthGate), and the same call is sent again after
// the login. The server refused it before doing anything, so nothing runs twice
// and a half-filled voucher is not lost.
const LOGIN_NEEDED = 'newell-login-needed';
let waiting = [];

const needsLogin = (status, body) => status === 401 && !!body?.login;

const waitForLogin = () => new Promise((resolve) => {
  waiting.push(resolve);
  window.dispatchEvent(new Event(LOGIN_NEEDED));
});

export const onLoginNeeded = (fn) => {
  window.addEventListener(LOGIN_NEEDED, fn);
  return () => window.removeEventListener(LOGIN_NEEDED, fn);
};

export function loginDone() {
  const go = waiting;
  waiting = [];
  go.forEach((resolve) => resolve());
}

// Every axios.create() in services/ passes through here: a new instance does
// not inherit the handlers of the shared axios.
export function watchLogin(instance) {
  instance.interceptors.response.use(undefined, async (err) => {
    if (!needsLogin(err.response?.status, err.response?.data) || err.config?.noLoginBox) throw err;
    await waitForLogin();
    return instance.request(err.config);
  });
  return instance;
}

let installed = false;
export function installLoginWatch() {
  if (installed) return;
  installed = true;
  watchLogin(axios);
  const plainFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const res = await plainFetch(...args);
    if (res.status !== 401) return res;
    const body = await res.clone().json().catch(() => null);
    if (!needsLogin(res.status, body)) return res;
    await waitForLogin();
    return plainFetch(...args);
  };
}
