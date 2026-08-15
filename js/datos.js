/* ============================================================================
   FUNCIONES DE ACCESO A DATOS (LIBROS, CATEGORÍAS, FAVORITOS, HISTORIAL)
   ============================================================================
   Requiere que supabase-config.js se cargue antes (variable global `cliente`).
   
   NOMBRES DE COLUMNAS DE LA BD (esquema real):
   - books: titulo, autor, descripcion, sinopsis, categoria_id, edad_recomendada,
            idioma, portada_url, archivo_pdf_url, numero_paginas, destacado,
            publicado, fuente_dominio_publico, anio_publicacion_original,
            creado_por, creado_en, actualizado_en
   - categories: nombre, descripcion, icono, color, creado_en
   - favorites: usuario_id, libro_id, creado_en
   - reading_history: usuario_id, libro_id, ultima_pagina, porcentaje_completado,
                      completado, primera_lectura, ultima_lectura
   - bookmarks: usuario_id, libro_id, pagina, nota, creado_en
   - profiles: email, nombre_completo, nombre_usuario, avatar_url, rol,
               fecha_nacimiento, creado_en, actualizado_en
   ========================================================================= */

/**
 * Normaliza los campos de un libro para coincidir con los nombres esperados.
 * Como la BD ya usa nombres en español, esto es mayormente un passthrough,
 * pero mantiene compatibilidad por si algún dato viene con nombres ingleses.
 */
function normalizarLibro(libro) {
  if (!libro) return null
  return {
    id: libro.id,
    titulo: libro.titulo || libro.title,
    autor: libro.autor || libro.author,
    descripcion: libro.descripcion || libro.description,
    sinopsis: libro.sinopsis,
    categoria_id: libro.categoria_id || libro.category_id,
    edad_recomendada: libro.edad_recomendada || '6-8',
    idioma: libro.idioma || 'es',
    portada_url: libro.portada_url || libro.cover_url,
    archivo_pdf_url: libro.archivo_pdf_url || libro.file_url || libro.pdf_url,
    numero_paginas: libro.numero_paginas || libro.total_pages,
    destacado: libro.destacado !== undefined ? libro.destacado : libro.is_featured,
    publicado: libro.publicado !== undefined ? libro.publicado : true,
    fuente_dominio_publico: libro.fuente_dominio_publico,
    anio_publicacion_original: libro.anio_publicacion_original,
    creado_por: libro.creado_por,
    creado_en: libro.creado_en || libro.created_at,
    actualizado_en: libro.actualizado_en || libro.updated_at,
    categories: libro.categories,
  }
}

/**
 * Obtiene todas las categorías, ordenadas alfabéticamente.
 */
async function obtenerCategorias() {
  const { data, error } = await cliente
    .from('categories')
    .select('*')
    .order('nombre', { ascending: true })

  if (error) {
    console.error('Error al obtener categorías:', error.message)
    return []
  }

  return (data || []).map(cat => ({
    id: cat.id,
    nombre: cat.nombre,
    descripcion: cat.descripcion,
    icono: cat.icono,
    color: cat.color,
    creado_en: cat.creado_en,
  }))
}

/**
 * Obtiene todas las categorías en un objeto mapa para acceso rápido.
 */
async function obtenerCategoriasMap() {
  const categorias = await obtenerCategorias()
  const mapa = {}
  categorias.forEach(cat => {
    mapa[cat.id] = cat
  })
  return mapa
}

/**
 * Obtiene libros publicados, con filtros opcionales de búsqueda, categoría
 * y edad recomendada. Incluye el nombre/color de la categoría asociada.
 */
async function obtenerLibros({ busqueda = '', categoriaId = '', edad = '' } = {}) {
  const categoriasMap = await obtenerCategoriasMap()

  const { data, error } = await cliente
    .from('books')
    .select('*')
    .eq('publicado', true)
    .order('creado_en', { ascending: false })

  if (error) {
    console.error('Error al obtener libros:', error.message)
    throw new Error(error.message)
  }

  let libros = (data || []).map(libro => {
    const libro_normalizado = normalizarLibro(libro)
    if (libro_normalizado.categoria_id && categoriasMap[libro_normalizado.categoria_id]) {
      libro_normalizado.categories = categoriasMap[libro_normalizado.categoria_id]
    }
    return libro_normalizado
  })

  if (busqueda) {
    const busquedaLower = busqueda.toLowerCase()
    libros = libros.filter(l =>
      (l.titulo && l.titulo.toLowerCase().includes(busquedaLower)) ||
      (l.autor && l.autor.toLowerCase().includes(busquedaLower))
    )
  }

  if (categoriaId) {
    libros = libros.filter(l => l.categoria_id === categoriaId)
  }

  if (edad) {
    libros = libros.filter(l => l.edad_recomendada === edad)
  }

  return libros
}

/**
 * Obtiene los libros marcados como destacados.
 */
async function obtenerLibrosDestacados() {
  const categoriasMap = await obtenerCategoriasMap()

  const { data, error } = await cliente
    .from('books')
    .select('*')
    .eq('destacado', true)
    .limit(6)

  if (error) {
    console.error('Error al obtener destacados:', error.message)
    return []
  }

  return (data || []).map(libro => {
    const libro_normalizado = normalizarLibro(libro)
    if (libro_normalizado.categoria_id && categoriasMap[libro_normalizado.categoria_id]) {
      libro_normalizado.categories = categoriasMap[libro_normalizado.categoria_id]
    }
    return libro_normalizado
  })
}

/**
 * Obtiene el detalle completo de un libro por su id.
 */
async function obtenerLibroPorId(libroId) {
  const categoriasMap = await obtenerCategoriasMap()

  const { data, error } = await cliente
    .from('books')
    .select('*')
    .eq('id', libroId)
    .single()

  if (error) {
    console.error('Error al obtener el libro:', error.message)
    return null
  }

  const libro_normalizado = normalizarLibro(data)
  if (libro_normalizado.categoria_id && categoriasMap[libro_normalizado.categoria_id]) {
    libro_normalizado.categories = categoriasMap[libro_normalizado.categoria_id]
  }
  return libro_normalizado
}

/**
 * Verifica si un libro está en los favoritos del usuario actual.
 */
async function esFavorito(usuarioId, libroId) {
  const { data, error } = await cliente
    .from('favorites')
    .select('id')
    .eq('usuario_id', usuarioId)
    .eq('libro_id', libroId)
    .maybeSingle()

  if (error) {
    console.error('Error al verificar favorito:', error.message)
    return false
  }
  return !!data
}

/**
 * Agrega un libro a favoritos.
 */
async function agregarFavorito(usuarioId, libroId) {
  const { error } = await cliente
    .from('favorites')
    .insert({ usuario_id: usuarioId, libro_id: libroId })
  return { error }
}

/**
 * Quita un libro de favoritos.
 */
async function quitarFavorito(usuarioId, libroId) {
  const { error } = await cliente
    .from('favorites')
    .delete()
    .eq('usuario_id', usuarioId)
    .eq('libro_id', libroId)
  return { error }
}

/**
 * Obtiene la lista de libros favoritos del usuario, con el detalle del libro.
 */
async function obtenerFavoritosUsuario(usuarioId) {
  const categoriasMap = await obtenerCategoriasMap()

  const { data, error } = await cliente
    .from('favorites')
    .select('id, creado_en, books(*)')
    .eq('usuario_id', usuarioId)
    .order('creado_en', { ascending: false })

  if (error) {
    console.error('Error al obtener favoritos:', error.message)
    throw new Error(error.message)
  }

  return (data || []).map(fav => ({
    ...fav,
    books: fav.books ? normalizarLibro(fav.books) : null,
    categories: fav.books?.categoria_id && categoriasMap[fav.books.categoria_id]
      ? categoriasMap[fav.books.categoria_id]
      : null,
  }))
}

/**
 * Obtiene (o null) el registro de progreso de lectura de un usuario/libro.
 */
async function obtenerProgresoLectura(usuarioId, libroId) {
  const { data, error } = await cliente
    .from('reading_history')
    .select('*')
    .eq('usuario_id', usuarioId)
    .eq('libro_id', libroId)
    .maybeSingle()

  if (error) {
    console.error('Error al obtener progreso de lectura:', error.message)
    return null
  }
  return data
}

/**
 * Crea o actualiza el progreso de lectura ("upsert"): guarda la última
 * página visitada y el porcentaje completado.
 */
async function guardarProgresoLectura(usuarioId, libroId, ultimaPagina, porcentajeCompletado, completado = false) {
  const { error } = await cliente
    .from('reading_history')
    .upsert(
      {
        usuario_id: usuarioId,
        libro_id: libroId,
        ultima_pagina: ultimaPagina,
        porcentaje_completado: porcentajeCompletado,
        completado: completado,
      },
      { onConflict: 'usuario_id,libro_id' }
    )
  return { error }
}

/**
 * Obtiene el historial de lectura del usuario, ordenado por más reciente.
 */
async function obtenerHistorialLectura(usuarioId) {
  const categoriasMap = await obtenerCategoriasMap()

  const { data, error } = await cliente
    .from('reading_history')
    .select('*, books(*)')
    .eq('usuario_id', usuarioId)
    .order('ultima_lectura', { ascending: false })

  if (error) {
    console.error('Error al obtener historial:', error.message)
    return []
  }

  return (data || []).map(hist => ({
    ...hist,
    books: hist.books ? normalizarLibro(hist.books) : null,
    categories: hist.books?.categoria_id && categoriasMap[hist.books.categoria_id]
      ? categoriasMap[hist.books.categoria_id]
      : null,
    porcentaje_completado: hist.porcentaje_completado || 0,
    completado: hist.completado || false,
  }))
}

/**
 * Obtiene los marcadores de un usuario para un libro específico.
 */
async function obtenerMarcadores(usuarioId, libroId) {
  const { data, error } = await cliente
    .from('bookmarks')
    .select('*')
    .eq('usuario_id', usuarioId)
    .eq('libro_id', libroId)
    .order('pagina', { ascending: true })

  if (error) {
    console.error('Error al obtener marcadores:', error.message)
    return []
  }
  return data || []
}

/**
 * Crea un nuevo marcador de página.
 */
async function crearMarcador(usuarioId, libroId, pagina, nota = '') {
  const { error } = await cliente
    .from('bookmarks')
    .insert({ usuario_id: usuarioId, libro_id: libroId, pagina, nota })
  return { error }
}

/**
 * Elimina un marcador por su id.
 */
async function eliminarMarcador(marcadorId) {
  const { error } = await cliente
    .from('bookmarks')
    .delete()
    .eq('id', marcadorId)
  return { error }
}

/**
 * Devuelve una etiqueta legible para el rango de edad almacenado en la BD.
 */
function etiquetaEdad(rangoEdad) {
  const etiquetas = {
    '3-5': '3 a 5 años',
    '6-8': '6 a 8 años',
    '9-12': '9 a 12 años',
    '13+': '13 años o más',
  }
  return etiquetas[rangoEdad] || rangoEdad
}
