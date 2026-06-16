// ─── Agro Hawk · reportModule.js ─────────────────────────────────────────────
//
// Maneja la visualización de reportes generados al finalizar cada vuelo.
//
// Responsabilidades:
//   - Renderizar la lista de reportes en la vista de Reportes
//   - Mostrar un resumen rápido al finalizar un vuelo (sin cambiar de vista)
//   - Ver el detalle completo de un reporte con sus detecciones
//   - Marcar reportes como revisados (solo admin)
// ─────────────────────────────────────────────────────────────────────────────

const ReportModule = (() => {

  // ── Renderizar lista de reportes ────────────────────────────────────────────
  // app.js llama a esto cuando el usuario abre la vista de Reportes
  // o cuando hace clic en "Actualizar"

  function renderizarLista(reportes) {
    const contenedor = document.getElementById('reportes-lista');
    if (!contenedor) return;

    if (!reportes || reportes.length === 0) {
      contenedor.innerHTML = '<p class="no-data centered">No hay reportes generados aún.</p>';
      return;
    }

    contenedor.innerHTML = reportes.map(r => _htmlTarjetaReporte(r)).join('');

    // Agregar evento de clic a cada tarjeta para ver el detalle
    contenedor.querySelectorAll('.reporte-card').forEach(card => {
      card.addEventListener('click', () => {
        const reporteId = card.dataset.id;
        _verDetalle(reporteId);
      });
    });
  }

  // ── HTML de una tarjeta de reporte ──────────────────────────────────────────
  // Genera el HTML de una tarjeta individual en la lista de reportes

  function _htmlTarjetaReporte(r) {
    const zona    = r.vuelos?.zonas?.nombre     || 'Zona desconocida';
    const crop    = r.vuelos?.crop_type         || '--';
    const fecha   = _formatearFecha(r.generado_en);
    const porcent = r.porcentaje_afectado?.toFixed(1) || '0.0';
    const estado  = r.estado === 'revisado';

    return `
      <div class="reporte-card ${estado ? 'revisado' : ''}" data-id="${r.id}">

        <div class="reporte-header">
          <div>
            <div class="reporte-zona">${zona}</div>
            <div class="reporte-fecha">${fecha}</div>
          </div>
          <span class="reporte-crop ${crop}">${crop}</span>
        </div>

        <div class="reporte-stats">
          <div class="reporte-stat">
            <div class="stat-value">${r.total_detecciones}</div>
            <div class="stat-label">Detecciones</div>
          </div>
          <div class="reporte-stat">
            <div class="stat-value" style="${parseFloat(porcent) > 20 ? 'color:var(--danger)' : parseFloat(porcent) > 10 ? 'color:var(--amber)' : ''}">
              ${porcent}%
            </div>
            <div class="stat-label">Área afectada</div>
          </div>
        </div>

        <div class="reporte-recomendacion">
          ${r.recomendacion || 'Sin recomendación generada.'}
        </div>

        <!-- Indicador de estado -->
        <div style="margin-top:10px; font-size:11px; color:${estado ? 'var(--text-muted)' : 'var(--amber)'}; text-align:right;">
          ${estado ? '✓ Revisado' : '● Pendiente de revisión'}
        </div>

      </div>
    `;
  }

  // ── Ver detalle de un reporte ───────────────────────────────────────────────
  // Abre un modal con el detalle completo: detecciones, sensores, recomendación

  async function _verDetalle(reporteId) {
    try {
      const reporte = await API.obtenerReporte(reporteId);
      _mostrarModal(reporte);
    } catch (err) {
      console.error('[ReportModule] Error al obtener detalle:', err);
    }
  }

  function _mostrarModal(reporte) {
    // Eliminar modal anterior si existe
    document.getElementById('reporte-modal')?.remove();

    const vuelo       = reporte.vuelos;
    const zona        = vuelo?.zonas?.nombre     || 'Zona desconocida';
    const crop        = vuelo?.crop_type         || '--';
    const detecciones = vuelo?.detecciones       || [];
    const sensores    = vuelo?.lecturas_sensores || [];
    const fecha       = _formatearFecha(reporte.generado_en);
    const esAdmin     = window.APP_STATE?.usuario?.rol === 'admin';

    // Agrupar detecciones por enfermedad para el resumen
    const porEnfermedad = detecciones.reduce((acc, d) => {
      acc[d.enfermedad] = (acc[d.enfermedad] || 0) + 1;
      return acc;
    }, {});

    // Calcular promedios de sensores
    const totalSensores  = sensores.length;
    const promedioTemp   = totalSensores
      ? (sensores.reduce((s, l) => s + (l.temperatura || 0), 0) / totalSensores).toFixed(1)
      : '--';
    const promedioHum    = totalSensores
      ? (sensores.reduce((s, l) => s + (l.humedad_aire || 0), 0) / totalSensores).toFixed(0)
      : '--';

    const modal = document.createElement('div');
    modal.id    = 'reporte-modal';
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 1000;
      background: rgba(0,0,0,0.85);
      display: flex; align-items: center; justify-content: center;
      padding: 24px;
      animation: fadeIn 0.2s ease;
    `;

    modal.innerHTML = `
      <style>
        @keyframes fadeIn { from { opacity:0; } to { opacity:1; } }
        @keyframes slideUp { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:translateY(0); } }
      </style>

      <div style="
        background: var(--bg-panel);
        border: 1px solid var(--border-light);
        border-radius: 10px;
        width: 100%; max-width: 700px;
        max-height: 85vh;
        overflow-y: auto;
        animation: slideUp 0.25s ease;
      ">

        <!-- Header del modal -->
        <div style="
          display:flex; justify-content:space-between; align-items:flex-start;
          padding: 24px 24px 0;
          border-bottom: 1px solid var(--border);
          padding-bottom: 16px;
          margin-bottom: 20px;
        ">
          <div>
            <h2 style="font-family:var(--font-display); font-size:26px; letter-spacing:3px; color:var(--text-primary);">
              REPORTE DE VUELO
            </h2>
            <p style="color:var(--text-muted); font-size:12px; margin-top:4px;">${zona} · ${crop} · ${fecha}</p>
          </div>
          <button id="cerrar-modal" style="
            background:none; border:none; color:var(--text-muted);
            font-size:22px; cursor:pointer; padding:4px; line-height:1;
          ">✕</button>
        </div>

        <div style="padding: 0 24px 24px;">

          <!-- Métricas principales -->
          <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin-bottom:20px;">
            ${_statCard('Detecciones', reporte.total_detecciones)}
            ${_statCard('Área afectada', (reporte.porcentaje_afectado?.toFixed(1) || '0') + '%',
              reporte.porcentaje_afectado > 20 ? 'var(--danger)' : reporte.porcentaje_afectado > 10 ? 'var(--amber)' : null)}
            ${_statCard('Temp. promedio', promedioTemp + '°C')}
          </div>

          <!-- Recomendación -->
          <div style="
            background:var(--bg-card); border:1px solid var(--border);
            border-left: 3px solid var(--accent);
            border-radius: 6px; padding:16px; margin-bottom:20px;
          ">
            <div style="font-family:var(--font-display); font-size:13px; letter-spacing:2px; color:var(--accent); margin-bottom:8px;">
              RECOMENDACIÓN
            </div>
            <p style="font-size:13px; line-height:1.6; color:var(--text-primary);">
              ${reporte.recomendacion || 'Sin recomendación generada.'}
            </p>
          </div>

          <!-- Enfermedades detectadas -->
          ${Object.keys(porEnfermedad).length > 0 ? `
            <div style="margin-bottom:20px;">
              <div style="font-family:var(--font-display); font-size:13px; letter-spacing:2px; color:var(--text-secondary); margin-bottom:10px;">
                ENFERMEDADES DETECTADAS
              </div>
              <div style="display:flex; flex-wrap:wrap; gap:8px;">
                ${Object.entries(porEnfermedad).map(([enf, cant]) => `
                  <div style="
                    background:var(--bg-card); border:1px solid var(--border);
                    border-radius:20px; padding:6px 14px;
                    font-size:13px; display:flex; align-items:center; gap:8px;
                  ">
                    <span style="text-transform:capitalize;">${enf.replace('_', ' ')}</span>
                    <span style="
                      background:var(--amber); color:#0d1208;
                      border-radius:10px; padding:1px 7px;
                      font-size:11px; font-weight:700;
                    ">${cant}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          <!-- Condiciones ambientales promedio -->
          ${totalSensores > 0 ? `
            <div style="margin-bottom:20px;">
              <div style="font-family:var(--font-display); font-size:13px; letter-spacing:2px; color:var(--text-secondary); margin-bottom:10px;">
                CONDICIONES AMBIENTALES (PROMEDIO DEL VUELO)
              </div>
              <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px;">
                ${_statCard('Temperatura', promedioTemp + '°C')}
                ${_statCard('Hum. Aire', promedioHum + '%')}
                ${_statCard('Lecturas', totalSensores)}
                ${_statCard('Lluvia', sensores.some(s => s.lluvia) ? 'Sí' : 'No')}
              </div>
            </div>
          ` : ''}

          <!-- Acciones -->
          <div style="display:flex; gap:10px; justify-content:flex-end; padding-top:16px; border-top:1px solid var(--border);">
            ${esAdmin && reporte.estado !== 'revisado' ? `
              <button id="btn-revisar-reporte" class="btn btn-primary" data-id="${reporte.id}">
                ✓ Marcar como revisado
              </button>
            ` : ''}
            <button id="cerrar-modal-2" class="btn" style="background:var(--bg-input); color:var(--text-primary);">
              Cerrar
            </button>
          </div>

        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Eventos del modal
    document.getElementById('cerrar-modal')?.addEventListener('click',   () => modal.remove());
    document.getElementById('cerrar-modal-2')?.addEventListener('click', () => modal.remove());

    // Cerrar al hacer clic fuera del contenido
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    // Marcar como revisado (solo admin)
    document.getElementById('btn-revisar-reporte')?.addEventListener('click', async (e) => {
      const id = e.target.dataset.id;
      try {
        await API.revisarReporte(id);
        modal.remove();
        // Recargar la lista para reflejar el cambio
        const reportes = await API.obtenerReportes();
        renderizarLista(reportes);
      } catch (err) {
        console.error('[ReportModule] Error al revisar reporte:', err);
      }
    });
  }

  // ── Resumen rápido al finalizar vuelo ───────────────────────────────────────
  // Muestra un toast/banner pequeño con el resumen del reporte
  // sin que el usuario tenga que ir a la vista de Reportes

  function mostrarReporteRapido(reporte) {
    // Eliminar toast anterior si existe
    document.getElementById('toast-reporte')?.remove();

    const toast = document.createElement('div');
    toast.id    = 'toast-reporte';
    toast.style.cssText = `
      position: fixed;
      bottom: 24px; right: 24px;
      background: var(--bg-card);
      border: 1px solid var(--accent);
      border-left: 4px solid var(--accent);
      border-radius: 8px;
      padding: 16px 20px;
      max-width: 340px;
      z-index: 999;
      animation: slideUp 0.3s ease;
      box-shadow: 0 8px 32px rgba(0,0,0,0.4);
    `;

    toast.innerHTML = `
      <div style="font-family:var(--font-display); font-size:14px; letter-spacing:2px; color:var(--accent); margin-bottom:8px;">
        ✓ REPORTE GENERADO
      </div>
      <div style="font-size:13px; color:var(--text-primary); margin-bottom:4px;">
        ${reporte.total_detecciones} detecciones encontradas
      </div>
      <div style="font-size:12px; color:var(--text-secondary); line-height:1.5; margin-bottom:12px;">
        ${reporte.recomendacion?.substring(0, 100)}${reporte.recomendacion?.length > 100 ? '...' : ''}
      </div>
      <button id="btn-ver-reporte" style="
        background:none; border:1px solid var(--accent); color:var(--accent);
        border-radius:4px; padding:6px 12px; cursor:pointer;
        font-size:12px; font-family:var(--font-body);
      ">Ver reporte completo →</button>
    `;

    document.body.appendChild(toast);

    // Al hacer clic en "Ver reporte completo" abre el modal
    document.getElementById('btn-ver-reporte')?.addEventListener('click', () => {
      toast.remove();
      _verDetalle(reporte.id);
    });

    // El toast desaparece solo después de 8 segundos
    setTimeout(() => {
      toast.style.animation = 'fadeOut 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }, 8000);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  function _statCard(label, valor, color = null) {
    return `
      <div style="
        background:var(--bg-card); border:1px solid var(--border);
        border-radius:6px; padding:14px; text-align:center;
      ">
        <div style="font-family:var(--font-display); font-size:26px; letter-spacing:1px; color:${color || 'var(--accent)'};">
          ${valor}
        </div>
        <div style="font-size:10px; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px; margin-top:4px;">
          ${label}
        </div>
      </div>
    `;
  }

  function _formatearFecha(isoString) {
    if (!isoString) return '--';
    return new Date(isoString).toLocaleString('es-MX', {
      day:    '2-digit',
      month:  'short',
      year:   'numeric',
      hour:   '2-digit',
      minute: '2-digit',
    });
  }

  return {
    renderizarLista,
    mostrarReporteRapido,
  };

})();