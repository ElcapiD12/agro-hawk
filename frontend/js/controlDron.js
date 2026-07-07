// ─── Agro Hawk · controlDron.js ──────────────────────────────────────────────
//
// Maneja la vista de control del dron — mapa del campo + cámara + telemetría.
// Es una vista limpia enfocada en el operador durante el vuelo.
// ─────────────────────────────────────────────────────────────────────────────

const ControlDron = (() => {

  // Estado interno del módulo
  let _canvas       = null;
  let _ctx          = null;
  let _animFrame    = null;
  let _dronePos     = 0;
  let _waypoints    = [];
  let _activo       = false;

  // Telemetría simulada — en Fase 2 viene del ESP32 vía WebSocket
  let _telemetria = {
    bateria:    100,
    velocidad:  0,
    altitud:    0,
    waypoint:   0,
  };

  // ── Inicializar la vista ──────────────────────────────────────────────────
  function inicializar() {
    const contenedor = document.getElementById('control-dron-content');
    if (!contenedor) return;

    const vuelo = window.APP_STATE?.vueloActivo;

    if (!vuelo) {
      contenedor.innerHTML = '<p class="no-data centered">Inicia un vuelo para ver el control del dron.</p>';
      return;
    }

    // Renderizar el layout completo
    contenedor.innerHTML = `
      <div class="cd-grid">

        <!-- Mapa del campo con ruta del dron -->
        <div class="cd-mapa">
          <canvas id="cd-canvas" style="width:100%; height:100%; display:block;"></canvas>
          <!-- Overlay de info sobre el mapa -->
          <div style="
            position:absolute; top:10px; left:10px;
            background:rgba(0,0,0,0.7); border-radius:6px;
            padding:8px 12px; font-size:11px; color:var(--text-secondary);
            letter-spacing:1px;
          ">
            <div>FRAME #<span id="cd-frame">--</span></div>
            <div style="margin-top:2px;">CULTIVO: <span style="color:var(--accent)">${vuelo.crop_type?.toUpperCase() || '--'}</span></div>
          </div>
          <!-- Indicador de fuente del stream -->
          <div style="
            position:absolute; top:10px; right:10px;
            background:rgba(0,0,0,0.7); border-radius:6px;
            padding:8px 12px; font-size:11px; color:var(--text-secondary);
          ">
            SRC: <span id="cd-src">SIMULADO</span>
          </div>
        </div>

        <!-- Panel lateral -->
        <div class="cd-panel">

          <!-- Telemetría: batería, velocidad, altitud -->
          <div class="panel-card">
            <h3 class="card-title">Telemetría</h3>
            <div class="cd-telemetria">
              <div class="cd-telem-item">
                <div class="cd-telem-valor" id="cd-bateria">100%</div>
                <div class="cd-telem-label">Batería</div>
              </div>
              <div class="cd-telem-item">
                <div class="cd-telem-valor" id="cd-velocidad">0 m/s</div>
                <div class="cd-telem-label">Velocidad</div>
              </div>
              <div class="cd-telem-item">
                <div class="cd-telem-valor" id="cd-altitud">0 m</div>
                <div class="cd-telem-label">Altitud</div>
              </div>
            </div>
          </div>

          <!-- Feed de cámara -->
          <div class="panel-card">
            <h3 class="card-title">Cámara en vivo</h3>
            <div class="cd-camera">
              <div class="cd-camera-label">FPV · DRON</div>
              <img id="cd-video" src="" alt="Feed cámara"
                style="display:none; width:100%; height:100%; object-fit:cover;">
              <div id="cd-video-placeholder" style="
                display:flex; align-items:center; justify-content:center;
                height:160px; color:var(--text-muted); font-size:12px;
              ">Sin señal de video</div>
            </div>
          </div>

          <!-- Estado del vuelo -->
          <div class="panel-card">
            <h3 class="card-title">Estado del vuelo</h3>
            <div>
              <div class="cd-estado-item">
                <span>Zona</span>
                <span>${vuelo.zona_nombre || 'Rancho Pepito'}</span>
              </div>
              <div class="cd-estado-item">
                <span>Waypoint</span>
                <span id="cd-waypoint">1 / --</span>
              </div>
              <div class="cd-estado-item">
                <span>Inicio</span>
                <span>${new Date(vuelo.inicio).toLocaleTimeString('es-MX')}</span>
              </div>
              <div class="cd-estado-item">
                <span>Estado</span>
                <span style="color:var(--success)">● Activo</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    `;

    // Inicializar canvas y animación
    _canvas = document.getElementById('cd-canvas');
    if (_canvas) {
      _ctx = _canvas.getContext('2d');
      _ajustarCanvas();
      _generarWaypoints();
      _iniciarAnimacion();
    }

    _activo = true;
  }

  // ── Ajustar canvas al tamaño del contenedor ───────────────────────────────
  function _ajustarCanvas() {
    if (!_canvas) return;
    const rect = _canvas.parentElement.getBoundingClientRect();
    _canvas.width  = rect.width  || 600;
    _canvas.height = rect.height || 450;
  }

  // ── Generar waypoints en zigzag ───────────────────────────────────────────
  // Simula una ruta típica de monitoreo agrícola
  // En Fase 2 estos vienen de Supabase (tabla waypoints)
  function _generarWaypoints() {
    if (!_canvas) return;
  const W   = _canvas.width;
  const H   = _canvas.height;
  const PAD = 40;

  // Usar datos reales de la zona si están disponibles
  const zona    = window.APP_STATE?.vueloActivo;
  const surcos  = zona?.num_surcos       || 7;
  const paso    = (W - PAD * 2) / (surcos - 1);

  _waypoints = [{ x: PAD, y: H - PAD }];

  for (let i = 0; i < surcos; i++) {
    const x = PAD + i * paso;
    if (i % 2 === 0) {
      _waypoints.push({ x, y: PAD });
      if (i < surcos - 1) _waypoints.push({ x, y: H - PAD });
    } else {
      _waypoints.push({ x, y: H - PAD });
      if (i < surcos - 1) _waypoints.push({ x, y: PAD });
    }
  }

  _waypoints.push({ x: PAD, y: H - PAD });

  const wpEl = document.getElementById('cd-waypoint');
  if (wpEl) wpEl.textContent = `1 / ${_waypoints.length}`;
}

  // ── Loop de animación ─────────────────────────────────────────────────────
  function _iniciarAnimacion() {
    let frameCount = 0;

    const tick = () => {
      if (!_activo) return;

      _dronePos += 0.002; // Velocidad de avance del dron
      if (_dronePos >= _waypoints.length - 1) _dronePos = 0;

      frameCount++;
      _dibujarMapa();
      _actualizarTelemetria(frameCount);

      _animFrame = requestAnimationFrame(tick);
    };

    _animFrame = requestAnimationFrame(tick);
  }

  // ── Dibujar el mapa del campo ─────────────────────────────────────────────
  function _dibujarMapa() {
    if (!_ctx || !_canvas) return;
    const W   = _canvas.width;
    const H   = _canvas.height;
    const PAD = 40;
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

    // Limpiar
    _ctx.clearRect(0, 0, W, H);

    // Fondo del campo — degradado verde
    const grad = _ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0,   '#1a3010');
    grad.addColorStop(0.5, '#243818');
    grad.addColorStop(1,   '#1a3010');
    _ctx.fillStyle = grad;
    _ctx.beginPath();
    _ctx.roundRect(0, 0, W, H, 8);
    _ctx.fill();

    // Borde del campo
    _ctx.strokeStyle = '#3d5228';
    _ctx.lineWidth   = 1.5;
    _ctx.beginPath();
    _ctx.roundRect(PAD / 2, PAD / 2, W - PAD, H - PAD, 6);
    _ctx.stroke();

    // Surcos del cultivo
    const zona   = window.APP_STATE?.vueloActivo;
    const surcos = zona?.num_surcos || 7;
    const paso   = (W - PAD * 2) / (surcos - 1);
    for (let i = 0; i < surcos; i++) {
      const x = PAD + i * paso;
      _ctx.strokeStyle = 'rgba(80,140,40,0.25)';
      _ctx.lineWidth   = Math.max(3, paso * 0.6);
      _ctx.beginPath();
      _ctx.moveTo(x, PAD);
      _ctx.lineTo(x, H - PAD);
      _ctx.stroke();
    }

    // Ruta planeada — línea punteada
    _ctx.strokeStyle  = 'rgba(168,200,64,0.4)';
    _ctx.lineWidth    = 1.5;
    _ctx.setLineDash([5, 4]);
    _ctx.beginPath();
    _waypoints.forEach((p, i) => i === 0 ? _ctx.moveTo(p.x, p.y) : _ctx.lineTo(p.x, p.y));
    _ctx.stroke();
    _ctx.setLineDash([]);

    // Ruta ya recorrida — línea sólida más brillante
    const recorrido = Math.floor(_dronePos);
    if (recorrido > 0) {
      _ctx.strokeStyle = 'rgba(168,200,64,0.8)';
      _ctx.lineWidth   = 2;
      _ctx.beginPath();
      _waypoints.slice(0, recorrido + 1).forEach((p, i) =>
        i === 0 ? _ctx.moveTo(p.x, p.y) : _ctx.lineTo(p.x, p.y)
      );
      _ctx.stroke();
    }

    // Base de despegue/aterrizaje
    const base = _waypoints[0];
    _ctx.fillStyle = '#1D9E75';
    _ctx.beginPath();
    _ctx.arc(base.x, base.y, 10, 0, Math.PI * 2);
    _ctx.fill();
    _ctx.fillStyle = '#fff';
    _ctx.font      = 'bold 10px sans-serif';
    _ctx.textAlign = 'center';
    _ctx.fillText('B', base.x, base.y + 4);

    // Waypoints visitados
    _waypoints.slice(1, -1).forEach((p, i) => {
      const visitado = i < recorrido;
      _ctx.fillStyle = visitado ? 'rgba(168,200,64,0.6)' : 'rgba(168,200,64,0.2)';
      _ctx.beginPath();
      _ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      _ctx.fill();
    });

    // Posición actual del dron
    const t  = _dronePos % 1;
    const ti = Math.floor(_dronePos) % (_waypoints.length - 1);
    const p1 = _waypoints[ti];
    const p2 = _waypoints[ti + 1] || _waypoints[ti];
    const dx = p1.x + (p2.x - p1.x) * t;
    const dy = p1.y + (p2.y - p1.y) * t;

    // Sombra del dron
    _ctx.fillStyle = 'rgba(0,0,0,0.3)';
    _ctx.beginPath();
    _ctx.ellipse(dx + 3, dy + 3, 10, 6, 0, 0, Math.PI * 2);
    _ctx.fill();

    // Dron
    _ctx.fillStyle   = '#E24B4A';
    _ctx.strokeStyle = '#fff';
    _ctx.lineWidth   = 1.5;
    _ctx.beginPath();
    _ctx.arc(dx, dy, 9, 0, Math.PI * 2);
    _ctx.fill();
    _ctx.stroke();

        // Dibujar dron con 4 hélices
    _ctx.save();
    _ctx.translate(dx, dy);

    // Brazos del dron
    _ctx.strokeStyle = '#fff';
    _ctx.lineWidth   = 1.5;
    // Brazo diagonal ↖↘
    _ctx.beginPath();
    _ctx.moveTo(-7, -7);
    _ctx.lineTo(7, 7);
    _ctx.stroke();
    // Brazo diagonal ↗↙
    _ctx.beginPath();
    _ctx.moveTo(7, -7);
    _ctx.lineTo(-7, 7);
    _ctx.stroke();

    // 4 hélices en las puntas
    [[-7,-7],[7,-7],[7,7],[-7,7]].forEach(([hx, hy]) => {
    _ctx.fillStyle = 'rgba(255,255,255,0.9)';
    _ctx.beginPath();
    _ctx.arc(hx, hy, 3, 0, Math.PI * 2);
    _ctx.fill();
    });

    // Centro del dron
    _ctx.fillStyle = '#E24B4A';
    _ctx.beginPath();
    _ctx.arc(0, 0, 3, 0, Math.PI * 2);
    _ctx.fill();

    _ctx.restore();

    // Actualizar frame counter
    const frameEl = document.getElementById('cd-frame');
    if (frameEl) frameEl.textContent = String(Math.floor(_dronePos * 100)).padStart(5, '0');

    // Actualizar waypoint actual
    const wpEl = document.getElementById('cd-waypoint');
    if (wpEl) wpEl.textContent = `${Math.min(ti + 1, _waypoints.length)} / ${_waypoints.length}`;
  }

  // ── Actualizar telemetría simulada ────────────────────────────────────────
  function _actualizarTelemetria(frame) {
    // Solo actualizar cada 30 frames para no ser tan agresivo
    if (frame % 30 !== 0) return;

    // Batería baja lentamente
    _telemetria.bateria = Math.max(0, 100 - (frame / 300));

    // Velocidad varía ligeramente
    _telemetria.velocidad = (4.5 + Math.sin(frame / 20) * 0.8).toFixed(1);

    // Altitud oscila alrededor de 6 metros
    _telemetria.altitud = (6 + Math.sin(frame / 15) * 0.5).toFixed(1);

    const bat = Math.round(_telemetria.bateria);
    const batEl = document.getElementById('cd-bateria');
    if (batEl) {
      batEl.textContent = bat + '%';
      batEl.style.color = bat < 30
        ? 'var(--danger)'
        : bat < 50
        ? 'var(--amber)'
        : 'var(--accent)';
    }

    const velEl = document.getElementById('cd-velocidad');
    if (velEl) velEl.textContent = _telemetria.velocidad + ' m/s';

    const altEl = document.getElementById('cd-altitud');
    if (altEl) altEl.textContent = _telemetria.altitud + ' m';
  }

  // ── Actualizar frame de cámara desde el WebSocket ─────────────────────────
  // app.js llama a esto cuando llega un frame tipo 'frame' del WebSocket
  function actualizarVideo(frame, source) {
    const img = document.getElementById('cd-video');
    const ph  = document.getElementById('cd-video-placeholder');
    const src = document.getElementById('cd-src');

    if (!img) return;

    if (img.style.display === 'none') {
      img.style.display = 'block';
      if (ph) ph.style.display = 'none';
    }

    img.src = `data:image/jpeg;base64,${frame}`;
    if (src) src.textContent = source === 'drone' ? 'DRON M10' : 'ESP32-CAM';
  }

  // ── Detener animación ─────────────────────────────────────────────────────
  function detener() {
    _activo = false;
    if (_animFrame) {
      cancelAnimationFrame(_animFrame);
      _animFrame = null;
    }
  }

  // ── Redimensionar ─────────────────────────────────────────────────────────
  function redimensionar() {
     if (_canvas) DetectionOverlay.redimensionar();
  }

  return {
    inicializar,
    actualizarVideo,
    detener,
    redimensionar,
  };

})();

window.addEventListener('resize', () => ControlDron.redimensionar());