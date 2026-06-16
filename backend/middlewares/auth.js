// ─── Agro Hawk · Middleware de autenticación ─────────────────────────────────
// Verifica que cada request tenga un token JWT válido de Supabase.
// También adjunta el usuario y su rol al objeto req para usarlo en las rutas.

const { createClient } = require('@supabase/supabase-js');
const { ROLES } = require('../config/constants');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

// ── Verificar token ───────────────────────────────────────────────────────────

async function verificarToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token de autenticación requerido.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    // Verificar el JWT con Supabase
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({ error: 'Token inválido o expirado.' });
    }

    // Obtener datos adicionales del usuario (rol, zona asignada)
    const { data: perfil } = await supabase
      .from('usuarios')
      .select('nombre, rol, zona_id')
      .eq('id', user.id)
      .single();

    // Adjuntar usuario al request para usarlo en las rutas
    req.usuario = {
      id:      user.id,
      email:   user.email,
      nombre:  perfil?.nombre || 'Usuario',
      rol:     perfil?.rol    || ROLES.AGRONOMO,
      zona_id: perfil?.zona_id || null,
    };

    next();
  } catch (err) {
    return res.status(500).json({ error: 'Error al verificar autenticación.' });
  }
}

// ── Verificar rol de admin ────────────────────────────────────────────────────
// Usar después de verificarToken en rutas que solo el admin puede acceder.

function soloAdmin(req, res, next) {
  if (req.usuario.rol !== ROLES.ADMIN) {
    return res.status(403).json({ error: 'Acceso restringido a administradores.' });
  }
  next();
}

module.exports = { verificarToken, soloAdmin };
