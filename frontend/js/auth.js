/**
 * auth.js — Page de connexion
 */

import api from './api.js';
import { toast, applyBranding } from './utils.js';

applyBranding();

const form    = document.getElementById('loginForm');
const btnText = document.getElementById('btnText');
const btnSpinner = document.getElementById('btnSpinner');

function setLoading(on) {
  btnText.style.display    = on ? 'none' : 'inline';
  btnSpinner.style.display = on ? 'inline-block' : 'none';
  form.querySelector('button[type=submit]').disabled = on;
}

form?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  if (!username || !password) {
    toast('Veuillez remplir tous les champs.', 'warning');
    return;
  }

  setLoading(true);

  try {
    await api.post('/auth/login', { username, password });
    window.location.href = '/pages/dashboard.html';
  } catch (err) {
    toast(err.message, 'error');
    setLoading(false);
  }
});

// Déjà connecté (session active) → redirection
api.get('/auth/me').then((user) => {
  if (user) window.location.href = '/pages/dashboard.html';
}).catch(() => {});
