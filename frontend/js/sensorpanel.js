// ─── Agro Hawk · sensorPanel.js ──────────────────────────────────────────────

const SensorPanel = (() => {

  const LIMITES = {
    temperatura:      { min: 5,  max: 35, peligro: 40 },
    humedad_aire:     { alerta: 80, peligro: 90 },
    humedad_suelo:    { min: 20, max: 80 },
    velocidad_viento: { alerta: 15, peligro: 20 },
  };

  const MAX_HISTORIAL = 50;
  let _historial   = [];
  let _chart       = null;
  let _campoActual = 'temperatura';

  const CAMPOS = {
    temperatura:      { label: 'Temperatura (°C)',        color: '#ef4444', unidad: '°C'   },
    humedad_aire:     { label: 'Humedad del Aire (%)',    color: '#0ea5e9', unidad: '%'    },
    humedad_suelo:    { label: 'Humedad del Suelo (%)',   color: '#38c172', unidad: '%'    },
    velocidad_viento: { label: 'Velocidad del Viento',    color: '#f59e0b', unidad: ' km/h'},
    presion:          { label: 'Presión Atmosférica',     color: '#a78bfa', unidad: ' hPa' },
  };

  // ── Actualizar panel en tiempo real ────────────────────────────────────────
  function actualizar(lectura) {
    if (!lectura) return;

    _historial.push({ ...lectura, timestamp: new Date() });
    if (_historial.length > MAX_HISTORIAL) _historial.shift();

    _actualizarTemperatura(lectura.temperatura);
    _actualizarHumedadAire(lectura.humedad_aire);
    _actualizarHumedadSuelo(lectura.humedad_suelo);
    _actualizarViento(lectura.velocidad_viento);
    _actualizarLluvia(lectura.lluvia);
    _actualizarPresion(lectura.presion);
    _actualizarOrientacion(lectura.orientacion);
    _verificarCondicionesRiesgo(lectura);

    if (_chart) _actualizarGrafica();
    _actualizarResumen();
  }

  // ── Actualizar cada sensor ─────────────────────────────────────────────────
  function _actualizarTemperatura(valor) {
    const el = document.getElementById('s-temp');
    if (!el || valor == null) return;
    el.textContent = `${valor.toFixed(1)}°C`;
    el.className   = 'sensor-value';
    if (valor >= LIMITES.temperatura.peligro || valor < LIMITES.temperatura.min) el.classList.add('danger');
    else if (valor >= LIMITES.temperatura.max) el.classList.add('alert');
  }

  function _actualizarHumedadAire(valor) {
    const el = document.getElementById('s-hum-aire');
    if (!el || valor == null) return;
    el.textContent = `${valor.toFixed(0)}%`;
    el.className   = 'sensor-value';
    if (valor >= LIMITES.humedad_aire.peligro) el.classList.add('danger');
    else if (valor >= LIMITES.humedad_aire.alerta) el.classList.add('alert');
  }

  function _actualizarHumedadSuelo(valor) {
    const el = document.getElementById('s-hum-suelo');
    if (!el || valor == null) return;
    el.textContent = `${valor.toFixed(0)}%`;
    el.className   = 'sensor-value';
    if (valor > LIMITES.humedad_suelo.max || valor < LIMITES.humedad_suelo.min) el.classList.add('alert');
  }

  function _actualizarViento(valor) {
    const el = document.getElementById('s-viento');
    if (!el || valor == null) return;
    el.textContent = `${valor.toFixed(1)} km/h`;
    el.className   = 'sensor-value';
    if (valor >= LIMITES.velocidad_viento.peligro) el.classList.add('danger');
    else if (valor >= LIMITES.velocidad_viento.alerta) el.classList.add('alert');
  }

  function _actualizarLluvia(valor) {
    const el = document.getElementById('s-lluvia');
    if (!el) return;
    el.textContent = valor ? 'Sí' : 'No';
    el.className   = valor ? 'sensor-value alert' : 'sensor-value';
  }

  function _actualizarPresion(valor) {
    const el = document.getElementById('s-presion');
    if (!el || valor == null) return;
    el.textContent = `${valor.toFixed(1)} hPa`;
    el.className   = 'sensor-value';
  }

  function _actualizarOrientacion(valor) {
    const el     = document.getElementById('s-orientacion');
    const flecha = document.getElementById('s-orientacion-flecha');
    if (!el || valor == null || valor < 0) return;

    const puntos = ['N','NE','E','SE','S','SO','O','NO'];
    const punto  = puntos[Math.round(valor / 45) % 8];
    el.textContent = `${valor.toFixed(0)}° ${punto}`;

    // Rotar la flecha de brújula si existe
    if (flecha) flecha.style.transform = `rotate(${valor}deg)`;
  }

  // ── Verificar condiciones de riesgo ────────────────────────────────────────
  function _verificarCondicionesRiesgo(lectura) {
  // Temperatura
  if (lectura.temperatura >= LIMITES.temperatura.peligro || lectura.temperatura < LIMITES.temperatura.min) {
    _mostrarAlertaGlobal("critical", "⚠️ Temperatura fuera de rango", "temperatura");
    return;
  } else if (lectura.temperatura >= LIMITES.temperatura.max) {
    _mostrarAlertaGlobal("warning", "ℹ️ Temperatura alta", "temperatura");
    return;
  }

  // Humedad aire
  if (lectura.humedad_aire >= LIMITES.humedad_aire.peligro) {
    _mostrarAlertaGlobal("critical", "⚠️ Humedad aire peligrosa", "humedad_aire");
    return;
  } else if (lectura.humedad_aire >= LIMITES.humedad_aire.alerta) {
    _mostrarAlertaGlobal("warning", "ℹ️ Humedad aire elevada", "humedad_aire");
    return;
  }

  // Humedad suelo
  if (lectura.humedad_suelo < LIMITES.humedad_suelo.min || lectura.humedad_suelo > LIMITES.humedad_suelo.max) {
    _mostrarAlertaGlobal("warning", "ℹ️ Humedad suelo fuera de rango", "humedad_suelo");
    return;
  }

  // Viento
  if (lectura.velocidad_viento >= LIMITES.velocidad_viento.peligro) {
    _mostrarAlertaGlobal("critical", "🛑 Viento excesivo", "velocidad_viento");
    return;
  } else if (lectura.velocidad_viento >= LIMITES.velocidad_viento.alerta) {
    _mostrarAlertaGlobal("warning", "ℹ️ Viento elevado", "velocidad_viento");
    return;
  }

  // Si nada está fuera de rango
  _mostrarAlertaGlobal("normal", "✅ Condiciones normales", "temperatura");
}



  // ── Gráfica ────────────────────────────────────────────────────────────────
  function _inicializarChart() {
    const canvas = document.getElementById('sensor-chart');
    if (!canvas) return;
    if (_chart) { _chart.destroy(); _chart = null; }

    const campo = CAMPOS[_campoActual];

    _chart = new Chart(canvas, {
      type: 'line',
      data: {
        labels:   [],
        datasets: [{
          label:            campo.label,
          data:             [],
          borderColor:      campo.color,
          backgroundColor:  campo.color + '20',
          borderWidth:      2,
          pointRadius:      3,
          pointHoverRadius: 5,
          fill:             true,
          tension:          0.4,
        }]
      },
      options: {
        responsive:          true,
        maintainAspectRatio: false,
        animation:           { duration: 300 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#112040',
            titleColor:      '#e2e8f0',
            bodyColor:       '#94a3b8',
            borderColor:     '#1e3a6e',
            borderWidth:     1,
            callbacks: {
              label: ctx => `${ctx.parsed.y.toFixed(1)}${campo.unidad}`,
            }
          },
        },
        scales: {
          x: {
            grid:  { color: '#1e3a6e' },
            ticks: { color: '#475569', maxTicksLimit: 8, font: { size: 11 } },
          },
          y: {
            grid:  { color: '#1e3a6e' },
            ticks: { color: '#475569', font: { size: 11 },
              callback: val => val + campo.unidad
            },
          }
        }
      }
    });
  }

  function _actualizarGrafica() {
    if (!_chart || _historial.length === 0) return;

    const labels  = _historial.map(l => {
      const d = new Date(l.leido_en || l.timestamp);
      return d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    });
    const valores = _historial.map(l => l[_campoActual] ?? 0);

    _chart.data.labels           = labels;
    _chart.data.datasets[0].data = valores;
    _chart.update('none');
  }

  // ── Cambiar campo de la gráfica ────────────────────────────────────────────
  // IDs de botones: btn-sensor-temperatura, btn-sensor-humedad_aire, etc.
  function cambiarGrafica(campo) {
    _campoActual = campo;

    Object.keys(CAMPOS).forEach(c => {
      const btn = document.getElementById(`btn-sensor-${c}`);
      if (btn) {
        btn.style.background = c === campo ? 'var(--accent)' : 'var(--bg-input)';
        btn.style.color      = c === campo ? 'var(--bg-base)' : 'var(--text-primary)';
      }
    });

    _inicializarChart();
    _actualizarGrafica();
  }

  // ── Tarjetas de resumen ────────────────────────────────────────────────────
  function _actualizarResumen() {
    const contenedor = document.getElementById('sensor-resumen');
    if (!contenedor || _historial.length === 0) return;

    const total = _historial.length;
    const avg   = campo => (_historial.reduce((s, l) => s + (l[campo] || 0), 0) / total).toFixed(1);
    const tienePresion     = _historial.some(l => l.presion > 0);
    const tieneOrientacion = _historial.some(l => l.orientacion >= 0);

    contenedor.innerHTML = `
      ${_tarjetaResumen('Temp. Promedio',   avg('temperatura') + '°C')}
      ${_tarjetaResumen('Hum. Aire Prom.',  avg('humedad_aire') + '%')}
      ${_tarjetaResumen('Hum. Suelo Prom.', avg('humedad_suelo') + '%')}
      ${_tarjetaResumen('Viento Promedio',  avg('velocidad_viento') + ' km/h')}
      ${tienePresion     ? _tarjetaResumen('Presión Prom.',  avg('presion') + ' hPa') : ''}
      ${tieneOrientacion ? _tarjetaResumen('Orientación',    avg('orientacion') + '°') : ''}
    `;
  }

  function _tarjetaResumen(label, valor) {
    return `
      <div class="panel-card" style="text-align:center;">
        <div style="font-family:var(--font-display); font-size:22px; color:var(--accent); letter-spacing:1px;">
          ${valor}
        </div>
        <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px; margin-top:4px;">
          ${label}
        </div>
      </div>
    `;
  }

  // ── Renderizar vista completa ──────────────────────────────────────────────
  function renderizarHistorial() {
    _actualizarResumen();
    if (_historial.length > 0) {
      _inicializarChart();
      _actualizarGrafica();
    }
  }

  // ── Limpiar ────────────────────────────────────────────────────────────────
  function limpiar() {
    _historial = [];
    ['s-temp','s-hum-aire','s-hum-suelo','s-viento','s-lluvia','s-presion','s-orientacion']
      .forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.className = 'sensor-value'; el.textContent = '--'; }
      });
    if (_chart) { _chart.destroy(); _chart = null; }
  }

  function obtenerHistorial() { return [..._historial]; }

  return { actualizar, limpiar, obtenerHistorial, renderizarHistorial, cambiarGrafica, manejarAlertaWS };
})();

document.addEventListener('DOMContentLoaded', () => {
  document.querySelector('[data-view="sensores"]')?.addEventListener('click', () => {
    setTimeout(() => SensorPanel.renderizarHistorial(), 50);
  });
});

// sensorpanel.js — versión que solo reacciona al WebSocket, no genera alertas

// Mapeo tipo de alerta (backend) → métrica del sensor (para redirigir a la gráfica correcta)
const TIPO_A_METRICA = {
  viento_alto: 'velocidad_viento',
  humedad_alta: 'humedad_aire',
  temperatura_fuera_rango: 'temperatura',
  lluvia_detectada: 'lluvia'
};

const ALERT_TIMEOUT_MS = 8000; // tiempo visible antes de desaparecer

function manejarAlertaWS(alerta) {
  const stack = document.getElementById('alert-stack');
  if (!stack) return;

  const esCritica = ['viento_alto', 'temperatura_fuera_rango'].includes(alerta.tipo);

  const card = document.createElement('div');
  card.className = 'alert-card ' + (esCritica ? 'alert-critical' : 'alert-warning');
  card.textContent = `${alerta.mensaje} (${alerta.campo})`;

  card.onclick = () => {
    const metrica = TIPO_A_METRICA[alerta.tipo] || 'temperatura';
    SensorPanel.cambiarGrafica(metrica);
    document.querySelector('[data-view="sensores"]')?.click();
    _quitarCard(card);
  };

  stack.appendChild(card);

  setTimeout(() => _quitarCard(card), ALERT_TIMEOUT_MS);
}

function _quitarCard(card) {
  if (!card.isConnected || card.classList.contains('saliendo')) return;
  card.classList.add('saliendo');
  card.addEventListener('animationend', () => card.remove(), { once: true });
}