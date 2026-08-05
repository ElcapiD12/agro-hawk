// ─── Agro Hawk · Rutas de zonas ──────────────────────────────────────────────

const express  = require('express');
const router   = express.Router();
const { verificarToken, soloAdmin } = require('../middlewares/auth');
const { supabase, obtenerZonas } = require('../services/supabaseService');

// ── GET /zonas — listar zonas ─────────────────────────────────────────────────
router.get('/', verificarToken, async (req, res) => {
  try {
    let query = supabase
      .from('zonas')
      .select('*')
      .order('nombre');

    // Admin ve todas — agrónomo solo ve las suyas
    if (req.usuario.rol !== 'admin') {
      query = query.eq('created_by', req.usuario.id);
    }

    const { data, error } = await query;
    if (error) throw error;
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});
// ── POST /zonas — crear zona (solo admin) ─────────────────────────────────────
router.post('/', verificarToken, async (req, res) => {
  try {
    const { 
      nombre, 
      crop_type, 
      hectareas, 
      num_surcos, 
      distancia_surcos,
      largo,
      ancho 
    } = req.body;

    if (!nombre || !crop_type) {
      return res.status(400).json({ ok: false, error: 'nombre y crop_type son requeridos.' });
    }

    const { data, error } = await supabase
      .from('zonas')
      .insert({ 
        nombre, 
        crop_type, 
        hectareas,
        num_surcos,
        distancia_surcos,
        largo,
        ancho,
        created_by: req.usuario.id 
      })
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

async function cargarZonasEnSelect() {
  const res = await fetch(`${window.BACKEND_URL}/api/zonas`, {
    headers: { Authorization: `Bearer ${window.APP_STATE.token}` }
  });
  const { data } = await res.json();

  const select = document.getElementById('select-zona');
  select.innerHTML = '<option value="">Seleccionar zona...</option>' +
    data.map(z => `
      <option value="${z.id}"
        data-crop-type="${z.crop_type}"
        data-num-surcos="${z.num_surcos}"
        data-nombre="${z.nombre}">
        ${z.nombre} (${z.crop_type})
      </option>
    `).join('');
}

module.exports = router;
