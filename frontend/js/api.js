/**
 * api.js — Client HTTP centralisé
 * Toutes les requêtes vers /api passent par ce module.
 */

const API_BASE = '/api';

async function request(method, endpoint, body = null, isFormData = false) {
  const headers = {};
  if (!isFormData && body) headers['Content-Type'] = 'application/json';

  const opts = { method, headers, credentials: 'include' };
  if (body) {
    opts.body = isFormData ? body : JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, opts);
  } catch (networkErr) {
    throw new Error('Impossible de contacter le serveur. Vérifiez qu\'il est démarré.');
  }

  // Session expirée ou non authentifiée → retour login
  // (/auth/me est exclu : c'est requireAuth() qui gère lui-même la redirection dans ce cas)
  if (res.status === 401) {
    if (!endpoint.includes('/auth/login') && !endpoint.includes('/auth/me')) {
      window.location.href = '/pages/login.html';
      return;
    }
  }

  let data;
  const contentType = res.headers.get('Content-Type') || '';
  if (contentType.includes('application/json')) {
    data = await res.json().catch(() => ({}));
  } else {
    // Pour les téléchargements (backup)
    data = await res.blob().catch(() => ({}));
  }

  if (!res.ok) {
    throw new Error(data?.error || `Erreur ${res.status}`);
  }

  return data;
}

const api = {
  get:    (endpoint)            => request('GET',    endpoint),
  post:   (endpoint, body)      => request('POST',   endpoint, body),
  put:    (endpoint, body)      => request('PUT',    endpoint, body),
  patch:  (endpoint, body)      => request('PATCH',  endpoint, body),
  delete: (endpoint)            => request('DELETE', endpoint),
  upload: (endpoint, formData)  => request('POST',   endpoint, formData, true),

  // Téléchargement de fichier (blob)
  download: async (endpoint, filename) => {
    const res = await fetch(`${API_BASE}${endpoint}`, { credentials: 'include' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data?.error || `Erreur ${res.status}`);
    }

    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = filename || 'download';
    a.click();
    URL.revokeObjectURL(url);
  },
};

export default api;
