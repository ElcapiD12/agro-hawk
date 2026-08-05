// ─── Agro Hawk · Servidor principal ──────────────────────────────────────────
// Express + WebSocket en un solo servidor.
// WebSocket maneja: frames de video, lecturas de sensores y alertas en tiempo real.

require('dotenv').config();

const express    = require('express');
const http       = require('http');
const { WebSocketServer } = require('ws');
const cors       = require('cors');

const { PORT }   = require('./config/constants');
const { analizarFrame } = require('./services/aiService');
const { verificarToken } = require('./middlewares/auth');
const supabaseService = require('./services/supabaseService'); // 👈 Importamos servicio único

// ── Rutas ─────────────────────────────────────────────────────────────────────
const rutasVuelos   = require('./routes/vuelos');
const rutasSensores = require('./routes/sensores');
const rutasReportes = require('./routes/reportes');
const rutasZonas    = require('./routes/zonas');

const app    = express();
const server = http.createServer(app);
const wss    = new WebSocketServer({ server });
const rutasUsuarios = require('./routes/usuarios');
const alertasRouter = require('./routes/alertas');
app.use('/api/alertas', alertasRouter);


// Guardar la instancia de WebSocket para que las rutas puedan acceder a ella
app.set('wss', wss);

// ── Middlewares ───────────────────────────────────────────────────────────────
app.use(cors({
  origin: ['http://127.0.0.1:5500', 'http://localhost:5500', 'http://localhost:3000'],
  credentials: true,
}));
app.use(express.json({ limit: '5mb' })); // Límite alto para frames en base64

// ── Rutas de la API ───────────────────────────────────────────────────────────
app.use('/api/usuarios', rutasUsuarios);
app.use('/api/vuelos',   rutasVuelos);
app.use('/api/sensores', rutasSensores);
app.use('/api/reportes', rutasReportes);
app.use('/api/zonas',    rutasZonas);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ ok: true, servicio: 'Agro Hawk API', version: '1.0.0' });
});

// ── WebSocket ─────────────────────────────────────────────────────────────────

wss.on('connection', (ws) => {
  console.log('[WS] Cliente conectado. Total:', wss.clients.size);

  ws.on('message', async (mensaje) => {
    try {
      const data = JSON.parse(mensaje);

      switch (data.tipo) {
  case 'analizar_frame': {
    if (data.frame && data.vuelo_id && data.crop_type) {
      const detecciones = await analizarFrame({
        frame: data.frame,
        vuelo_id: data.vuelo_id,
        crop_type: data.crop_type,
      });
      if (detecciones) {
        ws.send(JSON.stringify({ tipo: 'detecciones', data: detecciones }));
      }
    }
    break;
  }

  case 'detecciones': {
    const detecciones = data.data;
    console.log('[WS] Detecciones recibidas:', detecciones.length);

    try {
      for (const det of detecciones) {
        await supabaseService.guardarDeteccion(det);
      }
      console.log('[WS] Detecciones guardadas en BD');
    } catch (error) {
      console.error('[WS] Error al guardar detecciones:', error.message);
    }

    broadcast({ tipo: 'detecciones', data: detecciones });
    break;
  }

  case 'ping': {
    ws.send(JSON.stringify({ tipo: 'pong', timestamp: new Date().toISOString() }));
    break;
  }

  default:
    console.warn('[WS] Tipo de mensaje desconocido:', data.tipo);
}
    } catch (err) {
      console.error('[WS] Error procesando mensaje:', err.message);
    }
  });

  ws.on('close', () => {
    console.log('[WS] Cliente desconectado. Total:', wss.clients.size);
  });

  ws.send(JSON.stringify({
    tipo:    'bienvenida',
    mensaje: 'Conectado a Agro Hawk',
    timestamp: new Date().toISOString(),
  }));
});

// ── Broadcast ────────────────────────────────────────────────────────────────
function broadcast(data) {
  const mensaje = JSON.stringify(data);
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(mensaje);
    }
  });
}

app.set('broadcast', broadcast);

// ── Iniciar servidor ──────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║       Agro Hawk API · v1.0.0         ║
║  Servidor: http://localhost:${PORT}     ║
║  WebSocket: ws://localhost:${PORT}      ║
╚══════════════════════════════════════╝
  `);
});

// en supabaseService.js — nueva función
async function obtenerVueloActivo() {
  const { data, error } = await supabase
    .from('vuelos')
    .select('id, zona_id, estado')
    .eq('estado', 'activo')
    .maybeSingle();

  if (error) throw error;
  return data;
}

module.exports = { app, server };
