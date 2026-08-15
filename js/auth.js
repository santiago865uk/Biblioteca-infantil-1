/* ============================================================================
   FUNCIONES DE AUTENTICACIÓN
   ============================================================================
   Funciones compartidas por todas las páginas que necesitan interactuar
   con Supabase Auth. Requiere que supabase-config.js se cargue ANTES de
   este archivo (define la variable global `cliente`).
   ============================================================================ */

/**
 * Registra un nuevo usuario con email y contraseña.
 * El perfil en la tabla "profiles" se crea automáticamente vía trigger
 * de base de datos (ver supabase/migrations/001_esquema_inicial.sql).
 */
async function registrarUsuario(email, password, nombreCompleto) {
  const { data, error } = await cliente.auth.signUp({
    email,
    password,
    options: {
      data: { nombre_completo: nombreCompleto },
    },
  })
  return { data, error }
}

/**
 * Inicia sesión con email y contraseña.
 */
async function iniciarSesion(email, password) {
  const { data, error } = await cliente.auth.signInWithPassword({ email, password })
  return { data, error }
}

/**
 * Cierra la sesión del usuario actual y redirige a login.html.
 * Calcula la ruta correcta según la profundidad de la página actual
 * (por ejemplo, desde admin/libros.html debe ir a ../login.html).
 */
async function cerrarSesion() {
  const { error } = await cliente.auth.signOut()
  if (!error) {
    const estaEnSubcarpeta = window.location.pathname.includes('/admin/')
    window.location.href = estaEnSubcarpeta ? '../login.html' : 'login.html'
  }
  return { error }
}

/**
 * Envía un correo de recuperación de contraseña.
 * El enlace del correo redirige a actualizar-password.html
 */
async function enviarRecuperacionPassword(email) {
  const { data, error } = await cliente.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/actualizar-password.html`,
  })
  return { data, error }
}

/**
 * Actualiza la contraseña del usuario (usado tras hacer clic en el enlace
 * de recuperación, cuando Supabase ya generó una sesión temporal).
 */
async function actualizarPassword(nuevaPassword) {
  const { data, error } = await cliente.auth.updateUser({ password: nuevaPassword })
  return { data, error }
}

/**
 * Obtiene la sesión actual (o null si no hay usuario autenticado).
 *
 * NOTA: getSession() solo lee lo que haya guardado en el almacenamiento
 * local del navegador; NO confirma con el servidor de Supabase que ese
 * token siga siendo válido. Es útil para casos donde no importa una
 * verificación estricta (por ejemplo, decidir qué mostrar en la navbar),
 * pero NO debe usarse como única comprobación de seguridad. Para eso,
 * usa obtenerUsuarioVerificado().
 */
async function obtenerSesionActual() {
  const { data } = await cliente.auth.getSession()
  return data.session
}

/**
 * Verifica la identidad del usuario consultando directamente al servidor
 * de autenticación de Supabase (no solo lo guardado en el navegador).
 * Es la forma recomendada por Supabase para proteger rutas y datos:
 * https://supabase.com/docs/guides/auth/server-side/nextjs#security
 * Devuelve el usuario autenticado y verificado, o null si no hay uno.
 */
async function obtenerUsuarioVerificado() {
  const { data, error } = await cliente.auth.getUser()
  if (error || !data.user) return null
  return data.user
}

// La navbar y el protector de ruta pueden necesitar el perfil al mismo tiempo.
// Compartir esta promesa evita duplicar peticiones en una misma página.
let perfilActualPromise = null

/**
 * Obtiene el perfil completo (incluye el rol) del usuario autenticado.
 * Devuelve null si no hay sesión o si el usuario no pudo verificarse
 * contra el servidor de Supabase (evita confiar ciegamente en datos
 * locales del navegador, que en teoría podrían ser manipulados).
 */
async function obtenerPerfilActual() {
  const { perfil } = await obtenerPerfilActualODiagnostico()
  return perfil
}

/**
 * Devuelve la identidad necesaria para operaciones del usuario (favoritos,
 * historial y marcadores). Estas tablas se autorizan con auth.uid(), por lo
 * que pueden seguir funcionando aunque falte una fila antigua en profiles.
 */
async function obtenerUsuarioParaDatos() {
  const perfil = await obtenerPerfilActual()
  if (perfil) return perfil

  const usuario = await obtenerUsuarioVerificado()
  return usuario ? { id: usuario.id, email: usuario.email } : null
}

/**
 * Igual que obtenerPerfilActual(), pero distingue ENTRE dos casos que
 * protegerRuta() debe tratar distinto:
 *   - "sinSesion": no hay usuario autenticado -> hay que ir a login.html
 *   - "errorConsulta": el usuario SÍ está autenticado, pero la consulta a
 *     la tabla "profiles" falló (columna inexistente, RLS mal configurado,
 *     fila faltante, etc.) -> NO hay que redirigir a login, porque login.js
 *     detecta la sesión activa y rebota de vuelta, creando un bucle
 *     infinito de redirecciones (y agotando la cuota de peticiones de
 *     Supabase). En este caso se debe mostrar un error en pantalla.
 *
 * Devuelve { perfil, motivo } donde motivo es null si todo salió bien.
 */
async function obtenerPerfilActualODiagnostico() {
  if (perfilActualPromise) return perfilActualPromise
  perfilActualPromise = obtenerPerfilActualODiagnosticoSinCache()
  return perfilActualPromise
}

async function obtenerPerfilActualODiagnosticoSinCache() {
  const usuario = await obtenerUsuarioVerificado()
  if (!usuario) return { perfil: null, motivo: 'sinSesion' }

  const { data, error } = await cliente
    .from('profiles')
    .select('*')
    .eq('id', usuario.id)
    .maybeSingle()

  if (error) {
    console.error('Error al obtener el perfil:', error.message)
    return { perfil: null, motivo: 'errorConsulta', detalle: error.message }
  }
  if (!data) {
    return { perfil: null, motivo: 'sinPerfil', detalle: 'Perfil no encontrado' }
  }
  return { perfil: data, motivo: null }
}

/**
 * Traduce los mensajes de error más comunes de Supabase Auth al español,
 * para mostrar algo entendible al usuario en lugar del mensaje en inglés.
 */
function traducirErrorAuth(mensaje) {
  const traducciones = {
    'Invalid login credentials': 'Correo o contraseña incorrectos.',
    'User already registered': 'Ya existe una cuenta con este correo.',
    'Email not confirmed': 'Debes confirmar tu correo antes de iniciar sesión.',
    'Password should be at least 6 characters': 'La contraseña debe tener al menos 6 caracteres.',
  }
  return traducciones[mensaje] || mensaje
}
