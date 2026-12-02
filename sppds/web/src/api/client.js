const TOKEN_KEY = 'sppds_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(method, url, body, isForm = false) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isForm) headers['Content-Type'] = 'application/json';

  const res = await fetch(url, {
    method,
    headers,
    body: isForm && body ? body : body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }

  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `Gagal (${res.status})`);
    err.status = res.status;
    err.code = data?.error;
    err.details = data?.details;
    if (res.status === 401 && !url.includes('/auth/login')) {
      clearToken();
      window.location.href = '/login';
    }
    throw err;
  }
  return data;
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body),
  put: (url, body) => request('PUT', url, body),
  del: (url) => request('DELETE', url),
  upload: (url, file, field = 'file') => {
    const fd = new FormData();
    fd.append(field, file);
    return request('POST', url, fd, true);
  },
};