/**
 * Chequeo de sesión. Si no hay token vigente en sessionStorage,
 * manda de vuelta al login. Se incluye antes de app.js en panel.html.
 */
function obtenerTokenValido() {
  const token = sessionStorage.getItem('admin_token');
  const expira = sessionStorage.getItem('admin_expira');
  if (!token || !expira || new Date(expira) <= new Date()) {
    sessionStorage.removeItem('admin_token');
    sessionStorage.removeItem('admin_expira');
    window.location.href = 'login.html';
    return null;
  }
  return token;
}

function cerrarSesion() {
  sessionStorage.removeItem('admin_token');
  sessionStorage.removeItem('admin_expira');
  window.location.href = 'login.html';
}

document.addEventListener('DOMContentLoaded', () => {
  obtenerTokenValido();
  const btnLogout = document.getElementById('btn-logout');
  if (btnLogout) btnLogout.addEventListener('click', cerrarSesion);
});
