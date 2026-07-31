// ─── Agro Hawk · Rutas de sensores ───────────────────────────────────────────
const express = require('express');
const router  = express.Router();
const { verificarToken } = require('../middlewares/auth');
const db      = require('../services/supabaseService');
const { supabase } = require('../services/supabaseService'); // necesario para insertar alertas
const { SENSORS } = require('../config/constants');

router.post('/', async (req, res) => {
  const apiKey = req.headers['x-sensor-key'];

  if (apiKey !== process.env.SENSOR_API_KEY) {
    return res.status(401).json({ ok: false, error: 'API key inválida.' });
  }

  try {
    const {
      vuelo_id,
      humedad_suelo,
      humedad_aire,
      temperatura,
      velocidad_viento,
      lluvia,
      presion,
      orientacion
    } = req.body;

    if (!vuelo_id) {
      return res.status(400).json({ ok: false, error: 'vuelo_id es requerido.' });
    }

    const lectura = await db.guardarLecturaSensor({
      vuelo_id, humedad_suelo, humedad_aire, temperatura,
      velocidad_viento, lluvia: lluvia || false, presion, orientacion
    });

    // Emitir la lectura en tiempo real (igual que antes)
    req.app.get('wss')?.clients.forEach((client) => {
      if (client.readyState === 1) {
        client.send(JSON.stringify({ tipo: 'sensor', data: lectura }));
      }
    });

    // ── fix #3 y #4: generar y emitir alertas automáticamente ──────────────
    const alertasGeneradas = await _generarAlertasSiCorresponde(vuelo_id, {
      velocidad_viento, humedad_aire, temperatura, lluvia
    });

    alertasGeneradas.forEach((alerta) => {
      req.app.get('wss')?.clients.forEach((client) => {
        if (client.readyState === 1) {
          client.send(JSON.stringify({ tipo: 'alerta', data: alerta }));
        }
      });
    });

    const condicionesSeguras = alertasGeneradas.length === 0;

    res.json({ ok: true, data: lectura, condicionesSeguras, alertas: alertasGeneradas });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/ultima/:vuelo_id', verificarToken, async (req, res) => {
  try {
    const lectura = await db.obtenerUltimaLectura(req.params.vuelo_id);
    res.json({ ok: true, data: lectura });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ── Evalúa condiciones individualmente, inserta y devuelve las alertas creadas
async function _generarAlertasSiCorresponde(vuelo_id, { velocidad_viento, humedad_aire, temperatura, lluvia }) {
  // Traemos el crop_type del vuelo para poblar el campo `campo`
  const { data: vuelo, error: errVuelo } = await supabase
    .from('vuelos')
    .select('crop_type')
    .eq('id', vuelo_id)
    .single();

  if (errVuelo) {
    console.error('[Alertas] No se pudo obtener crop_type del vuelo:', errVuelo);
    return [];
  }

  const campo = vuelo?.crop_type || 'desconocido';
  const candidatas = [];

  if (velocidad_viento > SENSORS.MAX_WIND_SPEED_KMH) {
    candidatas.push({
      tipo: 'viento_alto',
      mensaje: `Velocidad de viento (${velocidad_viento} km/h) supera el máximo seguro de ${SENSORS.MAX_WIND_SPEED_KMH} km/h.`
    });
  }

  if (humedad_aire > SENSORS.MAX_HUMIDITY_PERCENT) {
    candidatas.push({
      tipo: 'humedad_alta',
      mensaje: `Humedad del aire (${humedad_aire}%) supera el máximo de ${SENSORS.MAX_HUMIDITY_PERCENT}%.`
    });
  }

  if (temperatura < SENSORS.MIN_TEMP_CELSIUS || temperatura > SENSORS.MAX_TEMP_CELSIUS) {
    candidatas.push({
      tipo: 'temperatura_fuera_rango',
      mensaje: `Temperatura (${temperatura}°C) fuera del rango seguro (${SENSORS.MIN_TEMP_CELSIUS}°C–${SENSORS.MAX_TEMP_CELSIUS}°C).`
    });
  }

  if (lluvia) {
    candidatas.push({
      tipo: 'lluvia_detectada',
      mensaje: 'Se detectó lluvia en la zona de vuelo.'
    });
  }

  if (candidatas.length === 0) return [];

  const filas = candidatas.map(c => ({
    vuelo_id,
    tipo: c.tipo,
    mensaje: c.mensaje,
    campo,
    timestamp: new Date().toISOString()
  }));

  const { data, error } = await supabase
    .from('alertas')
    .insert(filas)
    .select();

  if (error) {
    console.error('[Alertas] Error al insertar alertas automáticas:', error);
    return [];
  }

  return data;
}

module.exports = router;