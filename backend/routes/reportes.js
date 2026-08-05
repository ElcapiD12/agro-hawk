// ─── Agro Hawk · Rutas de reportes ───────────────────────────────────────────
const express  = require('express');
const router   = express.Router();
const { verificarToken, soloAdmin } = require('../middlewares/auth');
const { supabase } = require('../services/supabaseService');

// ── GET /reportes — listar todos los reportes ────────────────────────────────
router.get('/', verificarToken, async (req, res) => {
  try {
    let query = supabase
      .from('reportes')
      .select(`
        *,
        vuelos (
          id,
          inicio,
          fin,
          crop_type,
          zonas ( id, nombre, hectareas ),
          lecturas_sensores ( temperatura, humedad_aire, humedad_suelo )
        )
      `)
      .order('generado_en', { ascending: false });

    if (req.usuario.rol !== 'admin' && req.usuario.zona_id) {
      // Filtrar por zona asignada si no es admin
      query = query.eq('vuelos.zona_id', req.usuario.zona_id);
    }

    const { data: reportes, error } = await query;
    if (error) throw error;

    // Agrupar reportes por Zona / Cultivo para el seguimiento histórico
    const historialPorZona = {};

    reportes.forEach(r => {
      const zonaNombre = r.vuelos?.zonas?.nombre || 'Zona General';
      if (!historialPorZona[zonaNombre]) {
        historialPorZona[zonaNombre] = {
          zona_id: r.vuelos?.zonas?.id,
          zona_nombre: zonaNombre,
          crop_type: r.vuelos?.crop_type || 'fresa',
          reportes: []
        };
      }
      historialPorZona[zonaNombre].reportes.push(r);
    });

    res.json({ 
      ok: true, 
      reportes,               // Formato plano (para lista cronológica)
      historialPorZona        // Formato agrupado por cultivo/zona
    });

  } catch (err) {
    console.error('[Reportes] Excepción:', err);
    res.status(500).json({ ok: false, error: 'Error interno al consultar reportes' });
  }
});

// ── GET /reportes/:id — detalle completo de un reporte con alertas ───────────
router.get('/:id', verificarToken, async (req, res) => {
  try {
    const { data: reporte, error } = await supabase
      .from('reportes')
      .select(`
        *,
        vuelos (
          id, crop_type, inicio, fin, modo,
          bateria_inicio, bateria_fin,
          zonas ( nombre, hectareas ),
          detecciones ( enfermedad, confianza, coord_x, coord_y, imagen_url, detectado_en ),
          lecturas_sensores ( temperatura, humedad_suelo, humedad_aire, velocidad_viento, lluvia, leido_en )
        ),
        usuarios ( nombre )
      `)
      .eq('id', req.params.id)
      .single();

    if (error) throw error;

    // Traer alertas asociadas al vuelo
    const { data: alertas } = await supabase
      .from('alertas')
      .select('*')
      .eq('vuelo_id', reporte.vuelos.id)
      .order('timestamp', { ascending: false });

    res.json({ ok: true, data: { ...reporte, alertas } });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── PATCH /reportes/:id/revisar — marcar como revisado ───────────────────────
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
