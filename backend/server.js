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

// ── Rutas ─────────────────────────────────────────────────────────────────────
const rutasVuelos   = require('./routes/vuelos');
const rutasSensores = require('./routes/sensores');
const rutasReportes = require('./routes/reportes');
const rutasZonas    = require('./routes/zonas');

const app    = express();
const server = http.createServer(app);
const wss    = new WebSocketServer({ server });

// Guardar la instancia de WebSocket para que las rutas puedan acceder a ella
app.set('wss', wss);

// ── Middlewares ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '5mb' })); // Límite alto para frames en base64

// ── Rutas de la API ───────────────────────────────────────────────────────────
app.use('/api/vuelos',   rutasVuelos);
app.use('/api/sensores', rutasSensores);
app.use('/api/reportes', rutasReportes);
app.use('/api/zonas',    rutasZonas);

// Health check — para verificar que el servidor está vivo
app.get('/api/health', (req, res) => {
  res.json({ ok: true, servicio: 'Agro Hawk API', version: '1.0.0' });
});

// ── WebSocket ─────────────────────────────────────────────────────────────────

wss.on('connection', (ws) => {
  console.log('[WS] Cliente conectado. Total:', wss.clients.size);

  ws.on('message', async (mensaje) => {
    try {
      const data = JSON.parse(mensaje);

      // El dashboard puede enviar mensajes para:
      switch (data.tipo) {

        // Analizar un frame manualmente (para pruebas)
        case 'analizar_frame':
          if (data.frame && data.vuelo_id && data.crop_type) {
            const detecciones = await analizarFrame({
              frame:    data.frame,
              vuelo_id: data.vuelo_id,
              crop_type: data.crop_type,
            });
            if (detecciones) {
              ws.send(JSON.stringify({ tipo: 'detecciones', data: detecciones }));
            }
          }
          break;

        // Ping para mantener la conexión activa
        case 'ping':
          ws.send(JSON.stringify({ tipo: 'pong', timestamp: new Date().toISOString() }));
          break;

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

  // Enviar estado inicial al conectarse
  ws.send(JSON.stringify({
    tipo:    'bienvenida',
    mensaje: 'Conectado a Agro Hawk',
    timestamp: new Date().toISOString(),
  }));
});

// ── Broadcast a todos los clientes WebSocket ──────────────────────────────────
// Función disponible globalmente para que cualquier servicio pueda emitir eventos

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

module.exports = { app, server };
