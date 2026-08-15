/* ============================================================================
    LÓGICA DE LA PÁGINA: login.html
    ============================================================================ */

document.getElementById('form-login').addEventListener('submit', async (evento) => {
  evento.preventDefault();

  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const botonLogin = document.getElementById('btn-login');
  const alertaError = document.getElementById('alerta-error');

  // Reset UI state
  alertaError.classList.add('d-none');
  botonLogin.disabled = true;
  botonLogin.textContent = 'Iniciando sesión...';

  const { error } = await iniciarSesion(email, password);

  if (error) {
    alertaError.textContent = traducirErrorAuth(error.message);
    alertaError.classList.remove('d-none');
    botonLogin.disabled = false;
    botonLogin.textContent = 'Iniciar sesión';
    return;
  }

  // Login succeeded – verify the session on the server before leaving the page.
  try {
    const usuario = await obtenerUsuarioVerificado(); // server‑checked session
    if (usuario) {
      // Small pause prevents the old auto‑redirect block from firing again.
      await new Promise(r => setTimeout(r, 200));
      const perfil = await obtenerPerfilActual();
      window.location.href = perfil?.rol === 'admin'
        ? 'admin/index.html'
        : 'biblioteca.html';
    } else {
      throw new Error('No se pudo validar la sesión.');
    }
  } catch (err) {
    console.error('Error al validar sesión después del login:', err);
    alertaError.textContent = 'Hubo un problema inesperado. Inténtalo de nuevo.';
    alertaError.classList.remove('d-none');
    botonLogin.disabled = false;
    botonLogin.textContent = 'Iniciar sesión';
  }
});

/* --------------------------------------------------------------
   AUTO‑REDIRECT ON PAGE LOAD
   --------------------------------------------------------------
   If a verified session already exists, jump straight to the library.
   This replaces the previous token‑only check to avoid false redirects.
-------------------------------------------------------------- */
(async () => {
  const usuario = await obtenerUsuarioVerificado();
  if (!usuario) return;

  // Intentamos obtener el perfil. Si falla la consulta, aún podemos ir a la biblioteca.
  const { perfil, motivo, detalle } = await obtenerPerfilActualODiagnostico();
  if (perfil) {
    window.location.href = perfil.rol === 'admin'
      ? 'admin/index.html'
      : 'biblioteca.html';
    return;
  }

  if (motivo === 'errorConsulta') {
    console.warn('Error al cargar el perfil (continuando a biblioteca):', detalle);
    // Redirigimos de todas formas para evitar quedar atrapados en la página de login.
    window.location.href = 'biblioteca.html';
    return;
  }
})();
