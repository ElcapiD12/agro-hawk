// ─── Agro Hawk · sensorPanel.js ──────────────────────────────────────────────
//
// Maneja la visualización de datos de sensores en tiempo real.
// Recibe lecturas del ESP32 vía WebSocket y actualiza la UI.
//
// Responsabilidades:
//   - Actualizar los valores de temperatura, humedad, viento y lluvia
//   - Cambiar el color del valor si supera límites de alerta
//   - Guardar historial de lecturas para la vista de Sensores
//   - Detectar condiciones de riesgo para el cultivo
//
// ¿Por qué un módulo separado para esto?
// El panel de sensores se actualiza cada 5 segundos con datos nuevos.
// Separarlo de app.js mantiene el código organizado — si algo falla
// en los sensores, sabes exactamente dónde buscar.
// ─────────────────────────────────────────────────────────────────────────────

const SensorPanel = (() => {

  // Límites de alerta por variable
  // Si un valor supera estos límites, el número se pone en ámbar o rojo
  // Están basados en condiciones que favorecen enfermedades en fresa y tomate
  const LIMITES = {
    temperatura: {
      min:     5,    // Bajo este valor hay riesgo de helada
      max:     35,   // Sobre este valor hay estrés térmico
      peligro: 40,   // Crítico
    },
    humedad_aire: {
      alerta:  80,   // Sobre 80% favorece Botrytis y Oidio en fresa
      peligro: 90,   // Sobre 90% es condición crítica para hongos
    },
    humedad_suelo: {
      min:    20,    // Bajo 20% hay estrés hídrico
      max:    80,    // Sobre 80% hay riesgo de pudrición de raíz
    },
    velocidad_viento: {
      alerta:  15,   // Sobre 15 km/h el dron pierde estabilidad
      peligro: 20,   // Sobre 20 km/h no es seguro volar
    },
  };

  // Historial de lecturas del vuelo actual
  // Máximo 100 lecturas — suficiente para graficar 8 minutos a 5s/lectura
  const MAX_HISTORIAL = 100;
  let _historial = [];

  // ── Actualizar panel ────────────────────────────────────────────────────────
  // Esta función la llama app.js cada vez que llega un mensaje tipo 'sensor'
  // del WebSocket. Recibe el objeto lectura directo de la base de datos.

  function actualizar(lectura) {
    if (!lectura) return;

    // Guardar en historial para la vista de Sensores
    _historial.push({ ...lectura, timestamp: new Date() });
    if (_historial.length > MAX_HISTORIAL) {
      // Si superamos el máximo, eliminar la lectura más antigua
      _historial.shift();
    }

    // Actualizar cada valor en la UI
    _actualizarTemperatura(lectura.temperatura);
    _actualizarHumedadAire(lectura.humedad_aire);
    _actualizarHumedadSuelo(lectura.humedad_suelo);
    _actualizarViento(lectura.velocidad_viento);
    _actualizarLluvia(lectura.lluvia);

    // Verificar si las condiciones representan riesgo para el cultivo
    _verificarCondicionesRiesgo(lectura);
  }

  // ── Actualizar cada sensor individualmente ──────────────────────────────────
  // Cada función actualiza el texto Y el color del elemento en el DOM.

  function _actualizarTemperatura(valor) {
    const el = document.getElementById('s-temp');
    if (!el || valor == null) return;

    el.textContent = `${valor.toFixed(1)}°C`;

    // Limpiar clases anteriores y aplicar la que corresponde
    el.className = 'sensor-value';
    if (valor >= LIMITES.temperatura.peligro || valor < LIMITES.temperatura.min) {
      el.classList.add('danger'); // Rojo
    } else if (valor >= LIMITES.temperatura.max) {
      el.classList.add('alert');  // Ámbar
    }
    // Si está en rango normal no agrega clase — queda verde (color por defecto)
  }

  function _actualizarHumedadAire(valor) {
    const el = document.getElementById('s-hum-aire');
    if (!el || valor == null) return;

    el.textContent = `${valor.toFixed(0)}%`;
    el.className = 'sensor-value';

    if (valor >= LIMITES.humedad_aire.peligro) {
      el.classList.add('danger');
    } else if (valor >= LIMITES.humedad_aire.alerta) {
      el.classList.add('alert');
    }
  }

  function _actualizarHumedadSuelo(valor) {
    const el = document.getElementById('s-hum-suelo');
    if (!el || valor == null) return;

    el.textContent = `${valor.toFixed(0)}%`;
    el.className = 'sensor-value';

    if (valor > LIMITES.humedad_suelo.max || valor < LIMITES.humedad_suelo.min) {
      el.classList.add('alert');
    }
  }

  function _actualizarViento(valor) {
    const el = document.getElementById('s-viento');
    if (!el || valor == null) return;

    el.textContent = `${valor.toFixed(1)} km/h`;
    el.className = 'sensor-value';

    if (valor >= LIMITES.velocidad_viento.peligro) {
      el.classList.add('danger'); // Rojo — no es seguro volar
    } else if (valor >= LIMITES.velocidad_viento.alerta) {
      el.classList.add('alert');  // Ámbar — precaución
    }
  }

  function _actualizarLluvia(valor) {
    const el = document.getElementById('s-lluvia');
    if (!el) return;

    if (valor === true) {
      el.textContent = 'Sí';
      el.className = 'sensor-value alert'; // Ámbar cuando llueve
    } else {
      el.textContent = 'No';
      el.className = 'sensor-value';
    }
  }

  // ── Verificar condiciones de riesgo ─────────────────────────────────────────
  // Analiza la lectura completa y genera alertas si detecta condiciones
  // que favorecen la aparición de enfermedades.
  // Por ahora solo loguea — en el futuro podría mostrar un toast/notificación.

  function _verificarCondicionesRiesgo(lectura) {
    const alertas = [];

    // Condición de alto riesgo para Botrytis en fresa:
    // humedad del aire > 80% + temperatura entre 15-25°C
    if (
      lectura.humedad_aire   >= 80 &&
      lectura.temperatura    >= 15 &&
      lectura.temperatura    <= 25
    ) {
      alertas.push('⚠️ Condiciones favorables para Botrytis (humedad alta + temperatura media)');
    }

    // Condición de riesgo para Oidio:
    // temperatura alta + humedad baja (contraintuitivo pero real)
    if (lectura.temperatura >= 25 && lectura.humedad_aire < 60) {
      alertas.push('⚠️ Condiciones favorables para Oidio (temperatura alta, humedad baja)');
    }

    // Viento peligroso para el vuelo
    if (lectura.velocidad_viento >= LIMITES.velocidad_viento.peligro) {
      alertas.push('🛑 Viento excesivo — considerar abortar el vuelo');
    }

    // Por ahora las alertas van a consola
    // En el siguiente sprint se mostrarán como notificaciones en el dashboard
    alertas.forEach(a => console.warn('[SensorPanel]', a));
  }

  // ── Limpiar historial ───────────────────────────────────────────────────────
  // Se llama cuando termina o se aborta un vuelo

  function limpiar() {
    _historial = [];

    // Resetear todos los valores a '--'
    const ids = ['s-temp', 's-hum-aire', 's-hum-suelo', 's-viento', 's-lluvia'];
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.className  = 'sensor-value';
        el.textContent = '--';
      }
    });
  }

  // ── Obtener historial ───────────────────────────────────────────────────────
  // La vista de Sensores usa esto para mostrar la gráfica de lecturas

  function obtenerHistorial() {
    return [..._historial]; // Copia para que nadie modifique el original
  }

  // ── Renderizar vista de historial ───────────────────────────────────────────
  // Genera una tabla simple con el historial del vuelo activo.
  // En el futuro esto puede reemplazarse con una librería de gráficas como Chart.js

  function renderizarHistorial() {
    const contenedor = document.getElementById('sensores-content');
    if (!contenedor) return;

    if (_historial.length === 0) {
      contenedor.innerHTML = '<p class="no-data centered">Sin lecturas aún. Inicia un vuelo para ver datos.</p>';
      return;
    }

    // Calcular promedios del vuelo
    const total       = _historial.length;
    const promedioTemp   = (_historial.reduce((s, l) => s + (l.temperatura || 0), 0) / total).toFixed(1);
    const promedioHumAire = (_historial.reduce((s, l) => s + (l.humedad_aire || 0), 0) / total).toFixed(0);
    const promedioHumSuelo = (_historial.reduce((s, l) => s + (l.humedad_suelo || 0), 0) / total).toFixed(0);
    const promedioViento  = (_historial.reduce((s, l) => s + (l.velocidad_viento || 0), 0) / total).toFixed(1);

    contenedor.innerHTML = `
      <!-- Tarjetas de resumen -->
      <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:20px;">
        ${_tarjetaResumen('Temp. Promedio',    promedioTemp + '°C',     's')}
        ${_tarjetaResumen('Hum. Aire Prom.',   promedioHumAire + '%',   's')}
        ${_tarjetaResumen('Hum. Suelo Prom.',  promedioHumSuelo + '%',  's')}
        ${_tarjetaResumen('Viento Promedio',   promedioViento + ' km/h','s')}
      </div>

      <!-- Tabla de lecturas -->
      <div class="panel-card">
        <h3 class="card-title">Lecturas del vuelo (${total} registros)</h3>
        <div style="overflow-x:auto; margin-top:8px;">
          <table style="width:100%; border-collapse:collapse; font-size:13px;">
            <thead>
              <tr style="color:var(--text-muted); border-bottom:1px solid var(--border);">
                <th style="padding:8px; text-align:left;">Hora</th>
                <th style="padding:8px; text-align:right;">Temp.</th>
                <th style="padding:8px; text-align:right;">Hum. Aire</th>
                <th style="padding:8px; text-align:right;">Hum. Suelo</th>
                <th style="padding:8px; text-align:right;">Viento</th>
                <th style="padding:8px; text-align:center;">Lluvia</th>
              </tr>
            </thead>
            <tbody>
              ${_historial.slice().reverse().map(l => `
                <tr style="border-bottom:1px solid var(--border);">
                  <td style="padding:8px; color:var(--text-muted);">
                    ${new Date(l.leido_en || l.timestamp).toLocaleTimeString('es-MX')}
                  </td>
                  <td style="padding:8px; text-align:right;">${l.temperatura?.toFixed(1) ?? '--'}°C</td>
                  <td style="padding:8px; text-align:right; ${l.humedad_aire >= 80 ? 'color:var(--amber)' : ''}">${l.humedad_aire?.toFixed(0) ?? '--'}%</td>
                  <td style="padding:8px; text-align:right;">${l.humedad_suelo?.toFixed(0) ?? '--'}%</td>
                  <td style="padding:8px; text-align:right; ${l.velocidad_viento >= 15 ? 'color:var(--amber)' : ''}">${l.velocidad_viento?.toFixed(1) ?? '--'} km/h</td>
                  <td style="padding:8px; text-align:center;">${l.lluvia ? '🌧' : '☀️'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // Genera el HTML de una tarjeta de resumen
  function _tarjetaResumen(label, valor) {
    return `
      <div class="panel-card" style="text-align:center;">
        <div style="font-size:28px; font-family:var(--font-display); color:var(--accent); letter-spacing:1px;">
          ${valor}
        </div>
        <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px; margin-top:4px;">
          ${label}
        </div>
      </div>
    `;
  }

  return {
    actualizar,
    limpiar,
    obtenerHistorial,
    renderizarHistorial,
  };

})();

// Cuando el usuario abre la vista de Sensores, renderizar el historial
// Esto lo hacemos aquí para no saturar app.js con lógica de módulos
document.addEventListener('DOMContentLoaded', () => {
  document.querySelector('[data-view="sensores"]')?.addEventListener('click', () => {
    // Pequeño delay para que la vista ya esté visible cuando renderizamos
    setTimeout(() => SensorPanel.renderizarHistorial(), 50);
  });
});