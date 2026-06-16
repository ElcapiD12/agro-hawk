// ─── Agro Hawk · Rutas de zonas ──────────────────────────────────────────────

const express  = require('express');
const router   = express.Router();
const { verificarToken, soloAdmin } = require('../middlewares/auth');
const { supabase, obtenerZonas } = require('../services/supabaseService');

// ── GET /zonas — listar zonas ─────────────────────────────────────────────────
router.get('/', verificarToken, async (req, res) => {
  try {
    const zonas = await obtenerZonas();
    res.json({ ok: true, data: zonas });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── POST /zonas — crear zona (solo admin) ─────────────────────────────────────
router.post('/', verificarToken, soloAdmin, async (req, res) => {
  try {
    const { nombre, crop_type, hectareas, descripcion } = req.body;

    if (!nombre || !crop_type) {
      return res.status(400).json({ ok: false, error: 'nombre y crop_type son requeridos.' });
    }

    const { data, error } = await supabase
      .from('zonas')
      .insert({ nombre, crop_type, hectareas, created_by: req.usuario.id })
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /zonas/:id/historial — historial de vuelos de una zona ────────────────
router.get('/:id/historial', verificarToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('vuelos')
      .select(`
        id, inicio, fin, estado, crop_type, modo,
        reportes ( total_detecciones, porcentaje_afectado, recomendacion )
      `)
      .eq('zona_id', req.params.id)
      .order('inicio', { ascending: false });

    if (error) throw error;
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
