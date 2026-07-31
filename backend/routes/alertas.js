const express = require('express');
const router = express.Router();
const { supabase } = require('../services/supabaseService'); // fix #1: destructurar igual que en reportes.js y sensores.js
const { verificarToken } = require('../middlewares/auth');    // fix #6: proteger rutas

// POST /api/alertas → crear nueva alerta
router.post('/', verificarToken, async (req, res) => {        // fix #6
  try {
    const { tipo, mensaje, campo, timestamp, vuelo_id } = req.body;
    if (!tipo || !mensaje || !campo || !vuelo_id) {
      return res.status(400).json({ error: 'Datos incompletos' });
    }

    const { data, error } = await supabase
      .from('alertas')
      .insert([{ tipo, mensaje, campo, timestamp, vuelo_id }])
      .select()   // fix #2: sin esto, data siempre viene null en supabase-js v2
      .single();  // regresa el objeto directo en vez de un array

    if (error) {
      console.error('[Alertas] Error al guardar:', error);
      return res.status(500).json({ error: 'Error al guardar alerta' });
    }

    res.status(201).json({ ok: true, alerta: data }); // ya no data[0]
  } catch (err) {
    console.error('[Alertas] Excepción:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// GET /api/alertas → listar alertas recientes, filtradas por rol
router.get('/', verificarToken, async (req, res) => {
  try {
    let query = supabase
      .from('alertas')
      .select(`*, vuelos ( zona_id )`)
      .order('timestamp', { ascending: false })
      .limit(50);

    if (req.usuario.rol !== 'admin') {
      // el agrónomo solo ve alertas de vuelos en SU zona
      query = query.eq('vuelos.zona_id', req.usuario.zona_id);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[Alertas] Error al consultar:', error);
      return res.status(500).json({ error: 'Error al consultar alertas' });
    }

    res.json({ ok: true, alertas: data });
  } catch (err) {
    console.error('[Alertas] Excepción:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

module.exports = router;