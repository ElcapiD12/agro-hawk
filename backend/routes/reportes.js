// ─── Agro Hawk · Rutas de reportes ───────────────────────────────────────────

const express  = require('express');
const router   = express.Router();
const { verificarToken, soloAdmin } = require('../middlewares/auth');
const { supabase } = require('../services/supabaseService');
// ── GET /reportes — listar todos los reportes ─────────────────────────────────
router.get('/', verificarToken, async (req, res) => {
  try {
    let query = supabase
      .from('reportes')
      .select(`*, vuelos(crop_type, inicio, fin, zonas(nombre)), usuarios(nombre)`)
      .order('generado_en', { ascending: false });

    // Admin ve todos — agrónomo solo ve los suyos
    if (req.usuario.rol !== 'admin') {
      query = query.eq('generado_por', req.usuario.id);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /reportes/:id — detalle completo de un reporte ────────────────────────
// Incluye todas las detecciones y lecturas de sensores del vuelo relacionado
router.get('/:id', verificarToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('reportes')
      .select(`
        *,
        vuelos (
          crop_type, inicio, fin, modo,
          bateria_inicio, bateria_fin,
          zonas ( nombre, hectareas ),
          detecciones (
            enfermedad, confianza, coord_x, coord_y,
            imagen_url, detectado_en
          ),
          lecturas_sensores (
            temperatura, humedad_suelo, humedad_aire,
            velocidad_viento, lluvia, leido_en
          )
        ),
        usuarios ( nombre )
      `)
      .eq('id', req.params.id)
      .single();

    if (error) throw error;
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── PATCH /reportes/:id/revisar — marcar como revisado (solo admin) ───────────
router.patch('/:id/revisar', verificarToken, soloAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('reportes')
      .update({ estado: 'revisado' })
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) throw error;
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
