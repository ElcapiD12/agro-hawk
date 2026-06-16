// ─── Agro Hawk · Rutas de sensores ───────────────────────────────────────────
// El ESP32 de la base de control hace POST a /sensores con sus lecturas.
// El dashboard hace GET para ver el estado actual.

const express = require('express');
const router  = express.Router();
const { verificarToken } = require('../middlewares/auth');
const db      = require('../services/supabaseService');
const { SENSORS } = require('../config/constants');

// ── POST /sensores — recibir lectura del ESP32 ────────────────────────────────
// Esta ruta NO requiere token — el ESP32 no puede autenticarse como usuario.
// Se protege con una API key simple en el header.

router.post('/', async (req, res) => {
  const apiKey = req.headers['x-sensor-key'];

  if (apiKey !== process.env.SENSOR_API_KEY) {
    return res.status(401).json({ ok: false, error: 'API key inválida.' });
  }

  try {
    const { vuelo_id, humedad_suelo, humedad_aire, temperatura, velocidad_viento, lluvia } = req.body;

    if (!vuelo_id) {
      return res.status(400).json({ ok: false, error: 'vuelo_id es requerido.' });
    }

    const lectura = await db.guardarLecturaSensor({
      vuelo_id,
      humedad_suelo,
      humedad_aire,
      temperatura,
      velocidad_viento,
      lluvia: lluvia || false,
    });

    // Emitir la lectura en tiempo real al dashboard vía WebSocket
    req.app.get('wss')?.clients.forEach((client) => {
      if (client.readyState === 1) {
        client.send(JSON.stringify({ tipo: 'sensor', data: lectura }));
      }
    });

    // Verificar condiciones de vuelo seguro (para Fase 2)
    const condicionesSeguras = _verificarCondiciones({ velocidad_viento, humedad_aire, temperatura });

    res.json({ ok: true, data: lectura, condicionesSeguras });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── GET /sensores/ultima/:vuelo_id — última lectura ───────────────────────────
router.get('/ultima/:vuelo_id', verificarToken, async (req, res) => {
  try {
    const lectura = await db.obtenerUltimaLectura(req.params.vuelo_id);
    res.json({ ok: true, data: lectura });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Verificar condiciones seguras para vuelo ──────────────────────────────────
// Preparado para Fase 2 (vuelo autónomo).
// En Fase 1 solo se almacena — no bloquea nada.

function _verificarCondiciones({ velocidad_viento, humedad_aire, temperatura }) {
  return (
    velocidad_viento  <= SENSORS.MAX_WIND_SPEED_KMH   &&
    humedad_aire      <= SENSORS.MAX_HUMIDITY_PERCENT  &&
    temperatura       >= SENSORS.MIN_TEMP_CELSIUS      &&
    temperatura       <= SENSORS.MAX_TEMP_CELSIUS
  );
}

module.exports = router;
