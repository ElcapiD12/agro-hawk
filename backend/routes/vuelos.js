// ─── Agro Hawk · Rutas de vuelos ─────────────────────────────────────────────

const express  = require('express');
const router   = express.Router();
const { verificarToken, soloAdmin } = require('../middlewares/auth');
const db       = require('../services/supabaseService');
const stream   = require('../services/streamService');
const { generarRecomendacion, analizarFrame } = require('../services/aiService');
const { FLIGHT_STATES } = require('../config/constants');


// ── GET /vuelos — listar vuelos ───────────────────────────────────────────────
router.get('/', verificarToken, async (req, res) => {
  try {
    // Admin ve todos — agrónomo solo ve su zona
    const zona_id = req.usuario.rol === 'admin' ? null : req.usuario.zona_id;
    const vuelos  = await db.obtenerVuelos(zona_id);
    res.json({ ok: true, data: vuelos });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── POST /vuelos — iniciar vuelo ──────────────────────────────────────────────
router.post('/', verificarToken, async (req, res) => {
  try {
    const { zona_id, crop_type, bateria_inicio } = req.body;

    if (!zona_id || !crop_type) {
      return res.status(400).json({ ok: false, error: 'zona_id y crop_type son requeridos.' });
    }

    // Cerrar cualquier vuelo "huérfano" antes de crear uno nuevo —
    // pasa cuando el navegador se cerró/recargó a media captura sin
    // pasar por /finalizar o /abortar.
    const vueloHuerfano = await db.obtenerVueloActivo();
    if (vueloHuerfano) {
      console.warn(`[Vuelos] Cerrando vuelo huérfano ${vueloHuerfano.id} antes de iniciar uno nuevo`);
      await db.abortarVuelo(vueloHuerfano.id);
      stream.desconectar();
    }

    const vuelo = await db.crearVuelo({
      zona_id,
      piloto_id:     req.usuario.id,
      crop_type,
      bateria_inicio: bateria_inicio || 100,
    });

    // Iniciar captura del stream automáticamente al crear el vuelo
stream.conectar(async (frameData) => {
  try {
    const wss = req.app.get('wss');
    wss?.clients.forEach((client) => {
      if (client.readyState === 1) {
        client.send(JSON.stringify({ tipo: 'frame', ...frameData }));
      }
    });
    if (frameData.sendToAI && vuelo.id) {
      try {
        const detecciones = await analizarFrame({
          frame:     frameData.frame,
          vuelo_id:  vuelo.id,
          crop_type: vuelo.crop_type,
        });
        if (detecciones && detecciones.length > 0) {
          wss?.clients.forEach((client) => {
            if (client.readyState === 1) {
              client.send(JSON.stringify({ tipo: 'detecciones', data: detecciones }));
            }
          });
        }
      } catch (errIA) {
        console.error('[Stream] Error en analizarFrame:', errIA.message);
      }
    }
  } catch (errCallback) {
    console.error('[Stream] Error en callback:', errCallback.message);
  }
});

    res.status(201).json({ ok: true, data: vuelo });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── PATCH /vuelos/:id/finalizar — terminar vuelo ──────────────────────────────
router.patch('/:id/finalizar', verificarToken, async (req, res) => {
  try {
    const { bateria_fin } = req.body;
    const vuelo_id = req.params.id;

    // Finalizar el vuelo
    const vuelo = await db.finalizarVuelo(vuelo_id, bateria_fin || 0);

    // Obtener todas las detecciones del vuelo para generar reporte
    const detecciones = await db.obtenerDeteccionesPorVuelo(vuelo_id);

    const total              = detecciones.length;
    const porcentaje_afectado = total > 0 ? Math.min((total / 100) * 5, 100) : 0;
    const recomendacion      = generarRecomendacion(detecciones, vuelo.crop_type);

    // Generar reporte automático
    const reporte = await db.generarReporte({
      vuelo_id,
      generado_por:      req.usuario.id,
      total_detecciones: total,
      porcentaje_afectado,
      recomendacion,
    });

    // Detener stream
    stream.desconectar();

    res.json({ ok: true, data: { vuelo, reporte } });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── PATCH /vuelos/:id/abortar — abortar vuelo ─────────────────────────────────
router.patch('/:id/abortar', verificarToken, async (req, res) => {
  try {
    const vuelo = await db.abortarVuelo(req.params.id);
    stream.desconectar();
    res.json({ ok: true, data: vuelo });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /vuelos/:id/detecciones ───────────────────────────────────────────────
router.get('/:id/detecciones', verificarToken, async (req, res) => {
  try {
    const detecciones = await db.obtenerDeteccionesPorVuelo(req.params.id);
    res.json({ ok: true, data: detecciones });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});


module.exports = router;
