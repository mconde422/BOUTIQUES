/**
 * auth.js — Page de connexion
 */

import api from './api.js';
import { toast } from './utils.js';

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
    const { token, user } = await api.post('/auth/login', { username, password });
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    window.location.href = '/pages/dashboard.html';
  } catch (err) {
    toast(err.message, 'error');
    setLoading(false);
  }
});

// Déjà connecté → redirection
if (localStorage.getItem('token')) {
  window.location.href = '/pages/dashboard.html';
}
