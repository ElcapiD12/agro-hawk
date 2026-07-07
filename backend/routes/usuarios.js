// ─── Agro Hawk · Rutas de usuarios ───────────────────────────────────────────

const express  = require('express');
const router   = express.Router();
const { verificarToken, soloAdmin } = require('../middlewares/auth');
const { supabase } = require('../services/supabaseService');

// ── GET /usuarios — listar todos los usuarios ─────────────────────────────────
router.get('/', verificarToken, soloAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase
  .from('usuarios')
  .select('*')
  .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── POST /usuarios — crear usuario nuevo ──────────────────────────────────────
router.post('/', verificarToken, soloAdmin, async (req, res) => {
  try {
    const { nombre, email, rol } = req.body;

    if (!nombre || !email) {
      return res.status(400).json({ ok: false, error: 'nombre y email son requeridos.' });
    }

    const contrasena = _generarContrasena();

    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password:      contrasena,
      email_confirm: true,
    });

    if (authError) throw authError;

    const { error: perfilError } = await supabase
      .from('usuarios')
      .insert({
        id:                  authData.user.id,
        nombre,
        email,
        rol:                 rol || 'agronomo',
        activo:              true,
        contrasena_temporal: contrasena,
      });

    if (perfilError) throw perfilError;

    res.status(201).json({
      ok: true,
      data: {
        id:                  authData.user.id,
        nombre,
        email,
        rol,
        contrasena_temporal: contrasena,
      }
    });

  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── PATCH /usuarios/:id — editar usuario ──────────────────────────────────────
router.patch('/:id', verificarToken, soloAdmin, async (req, res) => {
  try {
    const { nombre, rol, activo, zonas_ids } = req.body;
    const userId = req.params.id;

    // Actualizar perfil
    const { error } = await supabase
      .from('usuarios')
      .update({ nombre, rol, activo })
      .eq('id', userId);

    if (error) throw error;

    // Actualizar zonas si se enviaron
    if (zonas_ids !== undefined) {
      // Eliminar relaciones anteriores
      await supabase
        .from('usuario_zonas')
        .delete()
        .eq('usuario_id', userId);

      // Insertar nuevas relaciones
      if (zonas_ids.length > 0) {
        const relaciones = zonas_ids.map(zona_id => ({
          usuario_id: userId,
          zona_id,
        }));

        await supabase
          .from('usuario_zonas')
          .insert(relaciones);
      }
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── PATCH /usuarios/:id/desactivar ────────────────────────────────────────────
router.patch('/:id/desactivar', verificarToken, soloAdmin, async (req, res) => {
  try {
    const { error } = await supabase
      .from('usuarios')
      .update({ activo: false })
      .eq('id', req.params.id);

    if (error) throw error;
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Generar contraseña automática ─────────────────────────────────────────────
function _generarContrasena() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  let contrasena = '';
  for (let i = 0; i < 10; i++) {
    contrasena += chars[Math.floor(Math.random() * chars.length)];
  }
  return contrasena;
}
// ── POST /usuarios/cambiar-contrasena — primer login ──────────────────────────
router.post('/cambiar-contrasena', verificarToken, async (req, res) => {
  try {
    const { contrasena_actual, contrasena_nueva } = req.body;
    const userId = req.usuario.id;

    if (!contrasena_actual || !contrasena_nueva) {
      return res.status(400).json({ ok: false, error: 'Ambas contraseñas son requeridas.' });
    }

    if (contrasena_nueva.length < 8) {
      return res.status(400).json({ ok: false, error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
    }

    // Verificar que la contraseña temporal coincide con la guardada
    const { data: perfil, error: perfilError } = await supabase
      .from('usuarios')
      .select('contrasena_temporal')
      .eq('id', userId)
      .single();

    if (perfilError) throw perfilError;

    if (perfil.contrasena_temporal !== contrasena_actual) {
      return res.status(401).json({ ok: false, error: 'La contraseña actual es incorrecta.' });
    }

    // Actualizar contraseña en Supabase Auth
    const { error: authError } = await supabase.auth.admin.updateUserById(
      userId,
      { password: contrasena_nueva }
    );

    if (authError) throw authError;

    // Borrar la contraseña temporal — ya no es necesaria
    const { error: updateError } = await supabase
      .from('usuarios')
      .update({ contrasena_temporal: null })
      .eq('id', userId);

    if (updateError) throw updateError;

    res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });

  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});
module.exports = router;