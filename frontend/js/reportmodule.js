// frontend/js/reportModule.js

const ReportModule = (() => {

  function renderizarVista(dataBackend) {
    const contenedor = document.getElementById('reportes-container');
    if (!contenedor) return;

    let reportes = [];
    let historialPorZona = {};

    if (Array.isArray(dataBackend)) {
      reportes = dataBackend;
      reportes.forEach(r => {
        const zonaNombre = r.vuelos?.zonas?.nombre || r.zona || 'Zona General';
        if (!historialPorZona[zonaNombre]) {
          historialPorZona[zonaNombre] = {
            zona_nombre: zonaNombre,
            crop_type: r.vuelos?.crop_type || r.crop_type || 'fresa',
            reportes: []
          };
        }
        historialPorZona[zonaNombre].reportes.push(r);
      });
    } else if (dataBackend && typeof dataBackend === 'object') {
      reportes = dataBackend.reportes || [];
      historialPorZona = dataBackend.historialPorZona || {};
    }

    if (!reportes || reportes.length === 0) {
      contenedor.innerHTML = `<div class="empty-state" style="padding:20px; text-align:center;">No se registraron reportes aún.</div>`;
      return;
    }

    let html = `
      <div style="max-width:920px; margin:0 auto;">
        <h2 class="seccion-titulo" style="font-family:var(--font-display); font-size:20px; letter-spacing:1px; margin-bottom:14px; color:var(--text-primary);">
           SEGUIMIENTO CONTINUO POR ZONA Y CULTIVO
        </h2>
        <div class="agronomic-grid" style="display:flex; flex-direction:column; gap:16px;">
    `;

    Object.keys(historialPorZona).forEach((zonaKey, idx) => {
      const grupo = historialPorZona[zonaKey];
      const ultimoReporte = grupo.reportes[0];
      const reporteAnterior = grupo.reportes[1] || null;

      const pctUltimo = ultimoReporte.porcentaje_afectado || 0;
      const pctPrevio = reporteAnterior ? (reporteAnterior.porcentaje_afectado || 0) : pctUltimo;
      const dif = (pctUltimo - pctPrevio).toFixed(1);

      let tendenciaBadge = dif < 0 
        ? `<span style="background:rgba(34,197,94,0.15); color:#4ade80; padding:3px 10px; border-radius:12px; font-size:11px; font-weight:600;">📉 Mejorando (${dif}%)</span>`
        : dif > 0 
          ? `<span style="background:rgba(239,68,68,0.15); color:#f87171; padding:3px 10px; border-radius:12px; font-size:11px; font-weight:600;">🚨 Empeorando (+${dif}%)</span>`
          : `<span style="background:rgba(245,158,11,0.15); color:#fbbf24; padding:3px 10px; border-radius:12px; font-size:11px; font-weight:600;">⚖️ Estabilizado</span>`;

      const diagnosticoDetallado = _generarAnalisisCausal(ultimoReporte);

      html += `
        <div class="agronomic-card" style="background:var(--bg-card); border:1px solid var(--border); border-radius:10px; padding:16px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);">
          
          <!-- Encabezado compacto -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
            <div>
              <h3 style="font-size:16px; color:var(--accent); margin:0; font-weight:700; text-transform:uppercase;">${grupo.crop_type} — ${grupo.zona_nombre}</h3>
              <small style="color:var(--text-muted); font-size:11px;">Último escaneo: ${_formatearFecha(ultimoReporte.generado_en)}</small>
            </div>
            ${tendenciaBadge}
          </div>

          <!-- Grid Compacto 2 Columnas -->
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-bottom:12px;">
            
            <!-- Columna Izquierda: Métricas -->
            <div style="display:flex; flex-direction:column; gap:8px;">
              <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:6px; background:rgba(0,0,0,0.25); padding:10px; border-radius:6px; text-align:center;">
                <div>
                  <span style="display:block; font-size:18px; font-weight:700; color:var(--text-primary);">${ultimoReporte.total_detecciones}</span>
                  <span style="font-size:9px; color:var(--text-muted); text-transform:uppercase;">Detecciones</span>
                </div>
                <div>
                  <span style="display:block; font-size:18px; font-weight:700; color:${pctUltimo > 10 ? '#f87171' : 'var(--text-primary)'};">${pctUltimo.toFixed(1)}%</span>
                  <span style="font-size:9px; color:var(--text-muted); text-transform:uppercase;">Afectación</span>
                </div>
                <div>
                  <span style="display:block; font-size:18px; font-weight:700; color:var(--text-primary);">${grupo.reportes.length}</span>
                  <span style="font-size:9px; color:var(--text-muted); text-transform:uppercase;">Vuelos</span>
                </div>
              </div>

              <!-- Causa Raíz condensada -->
              <div style="background:rgba(255,255,255,0.02); border:1px solid var(--border-light); border-radius:6px; padding:10px; flex:1;">
                <div style="font-size:10px; font-weight:700; color:var(--accent); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
                  🧠 Diagnóstico Causa Raíz
                </div>
                <p style="font-size:11.5px; color:var(--text-secondary); line-height:1.4; margin:0;">
                  ${diagnosticoDetallado.razon}
                </p>
              </div>
            </div>

            <!-- Columna Derecha: Gráfica de Tendencia -->
            <div style="background:rgba(0,0,0,0.25); border:1px solid var(--border-light); border-radius:6px; padding:10px; display:flex; flex-direction:column; justify-content:space-between;">
              <div style="font-size:10.5px; font-weight:600; color:var(--text-primary); margin-bottom:4px; display:flex; justify-content:space-between;">
                <span>📈 Tendencia de Afectación</span>
                <span style="color:var(--text-muted); font-size:9.5px;">Histórico</span>
              </div>
              <div style="flex:1; display:flex; align-items:center;">
                <canvas id="chart-tendencia-${idx}" height="70" style="width:100%; max-height:75px;"></canvas>
              </div>
            </div>

          </div>

          <!-- PRESCRIPCIÓN AGRONÓMICA (Desplegable fino) -->
          <details style="background:rgba(255,255,255,0.02); border:1px solid var(--border); border-radius:6px; padding:8px 12px; margin-bottom:8px;">
            <summary style="cursor:pointer; color:var(--accent); font-size:12px; font-weight:600; outline:none;">
               Ver Prescripción Agronómica Adaptativa (MIP)
            </summary>
            <div style="margin-top:8px; font-size:12px; color:var(--text-secondary); line-height:1.4; border-top:1px solid var(--border); padding-top:8px;">
              ${ultimoReporte.recomendacion || 'Sin acciones correctivas registradas.'}
            </div>
          </details>

          <!-- DESPLEGABLE DE HISTORIAL (Muy discreto) -->
          <details style="background:rgba(0,0,0,0.2); border:1px solid var(--border); border-radius:6px; padding:8px 12px;">
            <summary style="cursor:pointer; color:var(--text-primary); font-size:12px; font-weight:600; display:flex; justify-content:space-between; align-items:center; outline:none;">
              <span> Historial de Vuelos Anteriores (${grupo.reportes.length - 1})</span>
              <span style="font-size:10px; color:var(--accent);">Desplegar ▼</span>
            </summary>
            
            <div style="margin-top:10px; display:flex; flex-direction:column; gap:6px; border-top:1px solid var(--border); padding-top:8px;">
              ${grupo.reportes.slice(1).length === 0 ? '<div style="font-size:11px; color:var(--text-muted);">No hay escaneos anteriores en esta zona.</div>' : ''}
              ${grupo.reportes.slice(1).map(r => `
                <div class="item-historial" data-id="${r.id}" style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-card); padding:8px 10px; border-radius:4px; border:1px solid var(--border); cursor:pointer; transition:border-color 0.2s;" onmouseover="this.style.borderColor='var(--accent)'" onmouseout="this.style.borderColor='var(--border)'">
                  <div>
                    <span style="font-size:11px; font-weight:600; color:var(--text-primary);">${_formatearFecha(r.generado_en)}</span>
                    <span style="font-size:10.5px; color:var(--text-muted); margin-left:8px;">${r.total_detecciones} detecciones · ${r.porcentaje_afectado?.toFixed(1)}% afectación</span>
                  </div>
                  <span style="font-size:10.5px; color:var(--accent); font-weight:600;">Ver detalhe →</span>
                </div>
              `).join('')}
            </div>
          </details>

        </div>
      `;
    });

    html += `</div></div>`;
    contenedor.innerHTML = html;

    // Renderizar Canvas de Tendencias
    Object.keys(historialPorZona).forEach((zonaKey, idx) => {
      const grupo = historialPorZona[zonaKey];
      _dibujarGraficaTendencia(`chart-tendencia-${idx}`, grupo.reportes);
    });

    // Eventos del historial
    contenedor.querySelectorAll('.item-historial').forEach(card => {
      card.addEventListener('click', () => _verDetalle(card.dataset.id));
    });
  }

  function _generarAnalisisCausal(reporte) {
    const pct = reporte.porcentaje_afectado || 0;
    if (pct > 8) {
      return {
        razon: `<b>Alto riesgo por Botrytis:</b> Humedad relativa foliar >82% combinada con baja ventilación favorece germinación de esporas en el sector Sur.`
      };
    } else if (pct > 2) {
      return {
        razon: `<b>Focos aislados:</b> Desarrollo por fluctuaciones térmicas nocturnas. Ralentizado pero requiere control de humedad.`
      };
    } else {
      return {
        razon: `<b>Condiciones óptimas:</b> Microclima dentro de parámetros. Ventilación adecuada evita condensación.`
      };
    }
  }

  function _dibujarGraficaTendencia(canvasId, reportes) {
    requestAnimationFrame(() => {
      const canvas = document.getElementById(canvasId);
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      
      const width = canvas.offsetWidth || 350;
      const height = 70;
      canvas.width = width;
      canvas.height = height;

      const datos = [...reportes].reverse().map(r => r.porcentaje_afectado || 0);
      if (datos.length < 2) {
        ctx.fillStyle = '#9ca3af';
        ctx.font = '10px sans-serif';
        ctx.fillText('Sin datos de tendencia', 10, 40);
        return;
      }

      const max = Math.max(...datos, 15);
      const stepX = width / (datos.length - 1);

      // Dibujar área con degradado bajo la línea
      const fillGrad = ctx.createLinearGradient(0, 0, 0, height);
      fillGrad.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
      fillGrad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');

      ctx.beginPath();
      datos.forEach((val, i) => {
        const x = i * stepX;
        const y = height - (val / max) * (height - 20) - 10;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Dibujar línea principal
      ctx.beginPath();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      datos.forEach((val, i) => {
        const x = i * stepX;
        const y = height - (val / max) * (height - 20) - 10;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Puntos y etiquetas
      datos.forEach((val, i) => {
        const x = i * stepX;
        const y = height - (val / max) * (height - 20) - 10;
        
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0ea5e9';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '9px sans-serif';
        ctx.fillText(`${val.toFixed(1)}%`, x - 10, y - 6);
      });
    });
  }

  async function _verDetalle(reporteId) {
    try {
      const reporte = await API.obtenerReporte(reporteId);
      _mostrarModal(reporte);
    } catch (err) {
      console.error('[ReportModule] Error:', err);
    }
  }

  function _mostrarModal(reporte) {
    document.getElementById('reporte-modal')?.remove();
    const fecha = _formatearFecha(reporte.generado_en);
    const modal = document.createElement('div');
    modal.id = 'reporte-modal';
    modal.style.cssText = `position:fixed; inset:0; z-index:1000; background:rgba(0,0,0,0.85); display:flex; align-items:center; justify-content:center; padding:20px;`;

    modal.innerHTML = `
      <div style="background:var(--bg-panel); border:1px solid var(--border-light); border-radius:10px; width:100%; max-width:550px; padding:20px;">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border); padding-bottom:10px; margin-bottom:14px;">
          <h3 style="margin:0; color:var(--accent); font-size:16px;">Reporte Histórico — ${fecha}</h3>
          <button id="close-m" style="background:none; border:none; color:var(--text-muted); font-size:18px; cursor:pointer;">✕</button>
        </div>
        <div style="font-size:12px; color:var(--text-primary); line-height:1.6;">
          <p style="margin:4px 0;"><b>Detecciones:</b> ${reporte.total_detecciones}</p>
          <p style="margin:4px 0;"><b>Porcentaje Afectado:</b> ${reporte.porcentaje_afectado?.toFixed(1)}%</p>
          <p style="margin:4px 0;"><b>Recomendación MIP:</b> ${reporte.recomendacion || 'Sin registro'}</p>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    document.getElementById('close-m').addEventListener('click', () => modal.remove());
  }

  function _formatearFecha(isoString) {
    if (!isoString) return '--';
    return new Date(isoString).toLocaleString('es-MX', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' });
  }

  return { renderizarVista };

})();