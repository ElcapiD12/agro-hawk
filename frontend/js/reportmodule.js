// ─── Agro Hawk · reportModule.js (mejorado) ──────────────────────────────────

const ReportModule = (() => {

  // ── Renderizar lista de reportes ───────────────────────────────────────────
  function renderizarLista(reportes) {
    const contenedor = document.getElementById('reportes-lista');
    if (!contenedor) return;

    if (!reportes || reportes.length === 0) {
      contenedor.innerHTML = '<p class="no-data centered">No hay reportes generados aún.</p>';
      return;
    }

    contenedor.innerHTML = reportes.map(r => _htmlTarjetaReporte(r)).join('');

    contenedor.querySelectorAll('.reporte-card').forEach(card => {
      card.addEventListener('click', () => _verDetalle(card.dataset.id));
    });
  }

  function _htmlTarjetaReporte(r) {
    const zona    = r.vuelos?.zonas?.nombre  || 'Zona desconocida';
    const crop    = r.vuelos?.crop_type      || '--';
    const fecha   = _formatearFecha(r.generado_en);
    const porcent = r.porcentaje_afectado?.toFixed(1) || '0.0';
    const estado  = r.estado === 'revisado';

    // Duración del vuelo
    const duracion = _calcularDuracion(r.vuelos?.inicio, r.vuelos?.fin);

    return `
      <div class="reporte-card ${estado ? 'revisado' : ''}" data-id="${r.id}">
        <div class="reporte-header">
          <div>
            <div class="reporte-zona">${zona}</div>
            <div class="reporte-fecha">${fecha} · ${duracion}</div>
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
        <div class="reporte-recomendacion">${r.recomendacion || 'Sin recomendación.'}</div>
        <div style="margin-top:10px; font-size:11px; color:${estado ? 'var(--text-muted)' : 'var(--amber)'}; text-align:right;">
          ${estado ? '✓ Revisado' : '● Pendiente de revisión'}
        </div>
      </div>
    `;
  }

  // ── Ver detalle ────────────────────────────────────────────────────────────
  async function _verDetalle(reporteId) {
    try {
      const reporte = await API.obtenerReporte(reporteId);
      _mostrarModal(reporte);
    } catch (err) {
      console.error('[ReportModule] Error al obtener detalle:', err);
    }
  }

  function _mostrarModal(reporte) {
    document.getElementById('reporte-modal')?.remove();

    const vuelo       = reporte.vuelos || {};
    const zona        = vuelo.zonas?.nombre          || 'Zona desconocida';
    const hectareas   = vuelo.zonas?.hectareas        || null;
    const crop        = vuelo.crop_type               || '--';
    const detecciones = vuelo.detecciones             || [];
    const sensores    = vuelo.lecturas_sensores        || [];
    const fecha       = _formatearFecha(reporte.generado_en);
    const esAdmin     = window.APP_STATE?.usuario?.rol === 'admin';

    // ── Métricas de vuelo ──────────────────────────────────────────────────
    const duracion       = _calcularDuracion(vuelo.inicio, vuelo.fin);
    const bateriaUsada   = (vuelo.bateria_inicio != null && vuelo.bateria_fin != null)
                          ? (vuelo.bateria_inicio - vuelo.bateria_fin) + '%'
                          : '--';

    // ── Agrupación de detecciones ──────────────────────────────────────────
    const porEnfermedad = detecciones.reduce((acc, d) => {
      if (!acc[d.enfermedad]) acc[d.enfermedad] = { count: 0, imagen: null, confianzas: [] };
      acc[d.enfermedad].count++;
      acc[d.enfermedad].confianzas.push(d.confianza);
      if (!acc[d.enfermedad].imagen && d.imagen_url) acc[d.enfermedad].imagen = d.imagen_url;
      return acc;
    }, {});

    // ── Promedios de sensores ──────────────────────────────────────────────
    const totalS       = sensores.length;
    const avg = (campo) => totalS
      ? (sensores.reduce((s, l) => s + (l[campo] || 0), 0) / totalS).toFixed(1)
      : '--';
    const promedioTemp   = avg('temperatura');
    const promedioHumA   = parseFloat(avg('humedad_aire')).toFixed(0);
    const promedioHumS   = parseFloat(avg('humedad_suelo')).toFixed(0);
    const promedioViento = avg('velocidad_viento');
    const tuvoLluvia     = sensores.some(s => s.lluvia);

    const modal = document.createElement('div');
    modal.id    = 'reporte-modal';
    modal.style.cssText = `
      position:fixed; inset:0; z-index:1000;
      background:rgba(0,0,0,0.88);
      display:flex; align-items:center; justify-content:center;
      padding:20px;
    `;

    modal.innerHTML = `
      <style>
        @keyframes slideUp { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        .rm-section-title {
          font-family:var(--font-display); font-size:12px; letter-spacing:2px;
          color:var(--text-secondary); margin-bottom:10px; text-transform:uppercase;
        }
        .rm-grid-4 { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; }
        .rm-grid-3 { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
        .rm-grid-2 { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; }
        .rm-stat {
          background:var(--bg-card); border:1px solid var(--border);
          border-radius:6px; padding:14px; text-align:center;
        }
        .rm-stat-val {
          font-family:var(--font-display); font-size:24px;
          letter-spacing:1px; color:var(--accent);
        }
        .rm-stat-lbl {
          font-size:10px; color:var(--text-muted);
          text-transform:uppercase; letter-spacing:1px; margin-top:4px;
        }
        .rm-enf-tag {
          background:var(--bg-card); border:1px solid var(--border);
          border-radius:8px; padding:10px 14px;
          display:flex; align-items:center; gap:10px;
          cursor:default;
        }
        .rm-enf-img {
          width:36px; height:36px; border-radius:4px;
          object-fit:cover; border:1px solid var(--border);
          flex-shrink:0;
        }
        .rm-enf-no-img {
          width:36px; height:36px; border-radius:4px;
          background:var(--bg-input); border:1px solid var(--border);
          display:flex; align-items:center; justify-content:center;
          font-size:16px; flex-shrink:0;
        }
        #heatmap-canvas {
          width:100%; border-radius:6px;
          border:1px solid var(--border);
          display:block;
        }
      </style>

      <div style="
        background:var(--bg-panel); border:1px solid var(--border-light);
        border-radius:10px; width:100%; max-width:740px;
        max-height:90vh; overflow-y:auto;
        animation:slideUp 0.25s ease;
      ">
        <!-- Header -->
        <div style="
          display:flex; justify-content:space-between; align-items:flex-start;
          padding:24px 24px 16px; border-bottom:1px solid var(--border);
          margin-bottom:20px;
        ">
          <div>
            <h2 style="font-family:var(--font-display); font-size:26px; letter-spacing:3px; color:var(--text-primary);">
              REPORTE DE VUELO
            </h2>
            <p style="color:var(--text-muted); font-size:12px; margin-top:4px;">
              ${zona}${hectareas ? ' · ' + hectareas + ' ha' : ''} · ${crop} · ${fecha}
            </p>
          </div>
          <button id="cerrar-modal" style="background:none;border:none;color:var(--text-muted);font-size:22px;cursor:pointer;padding:4px;">✕</button>
        </div>

        <div style="padding:0 24px 24px; display:flex; flex-direction:column; gap:20px;">

          <!-- SECCIÓN 1: Métricas del vuelo -->
          <div>
            <div class="rm-section-title">Resumen del vuelo</div>
            <div class="rm-grid-4">
              <div class="rm-stat">
                <div class="rm-stat-val">${reporte.total_detecciones}</div>
                <div class="rm-stat-lbl">Detecciones</div>
              </div>
              <div class="rm-stat">
                <div class="rm-stat-val" style="${reporte.porcentaje_afectado > 20 ? 'color:var(--danger)' : reporte.porcentaje_afectado > 10 ? 'color:var(--amber)' : ''}">
                  ${reporte.porcentaje_afectado?.toFixed(1) || '0'}%
                </div>
                <div class="rm-stat-lbl">Área afectada</div>
              </div>
              <div class="rm-stat">
                <div class="rm-stat-val" style="font-size:18px;">${duracion}</div>
                <div class="rm-stat-lbl">Duración</div>
              </div>
              <div class="rm-stat">
                <div class="rm-stat-val" style="${bateriaUsada !== '--' && parseInt(bateriaUsada) > 40 ? 'color:var(--amber)' : ''}">${bateriaUsada}</div>
                <div class="rm-stat-lbl">Batería usada</div>
              </div>
            </div>
          </div>

          <!-- SECCIÓN 2: Recomendación -->
          <div>
            <div class="rm-section-title">Recomendación</div>
            <div style="
              background:var(--bg-card); border:1px solid var(--border);
              border-left:3px solid var(--accent);
              border-radius:6px; padding:16px;
              font-size:13px; line-height:1.6; color:var(--text-primary);
            ">${reporte.recomendacion || 'Sin recomendación generada.'}</div>
          </div>

          <!-- SECCIÓN 3: Enfermedades detectadas con imagen y confianza promedio -->
          ${Object.keys(porEnfermedad).length > 0 ? `
          <div>
            <div class="rm-section-title">Enfermedades detectadas</div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${Object.entries(porEnfermedad)
                .sort((a, b) => b[1].count - a[1].count)
                .map(([enf, info]) => {
                  const confProm = (info.confianzas.reduce((s,c)=>s+c,0)/info.confianzas.length*100).toFixed(0);
                  return `
                  <div class="rm-enf-tag">
                    ${info.imagen
                      ? `<img class="rm-enf-img" src="${info.imagen}" alt="${enf}" onerror="this.style.display='none'">`
                      : `<div class="rm-enf-no-img">🌿</div>`
                    }
                    <div style="flex:1;">
                      <div style="font-size:13px; font-weight:500; color:var(--text-primary); text-transform:capitalize;">
                        ${enf.replace(/_/g, ' ')}
                      </div>
                      <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
                        ${info.count} detecciones · ${confProm}% confianza promedio
                      </div>
                    </div>
                    <span style="
                      background:var(--amber); color:#0d1208;
                      border-radius:10px; padding:2px 10px;
                      font-size:12px; font-weight:700;
                    ">${info.count}</span>
                  </div>
                `}).join('')}
            </div>
          </div>
          ` : ''}

          <!-- SECCIÓN 4: Mapa de calor de detecciones -->
          ${detecciones.length > 0 ? `
          <div>
            <div class="rm-section-title">Mapa de detecciones (vista aérea del campo)</div>
            <canvas id="heatmap-canvas" height="200"></canvas>
          </div>
          ` : ''}

          <!-- SECCIÓN 5: Condiciones ambientales -->
          ${totalS > 0 ? `
          <div>
            <div class="rm-section-title">Condiciones ambientales (promedio del vuelo)</div>
            <div class="rm-grid-4">
              <div class="rm-stat">
                <div class="rm-stat-val">${promedioTemp}°C</div>
                <div class="rm-stat-lbl">Temperatura</div>
              </div>
              <div class="rm-stat">
                <div class="rm-stat-val">${promedioHumA}%</div>
                <div class="rm-stat-lbl">Hum. Aire</div>
              </div>
              <div class="rm-stat">
                <div class="rm-stat-val">${promedioHumS}%</div>
                <div class="rm-stat-lbl">Hum. Suelo</div>
              </div>
              <div class="rm-stat">
                <div class="rm-stat-val" style="font-size:18px;">${promedioViento}</div>
                <div class="rm-stat-lbl">Viento km/h</div>
              </div>
            </div>
            <div style="margin-top:8px; text-align:right; font-size:11px; color:var(--text-muted);">
              ${totalS} lecturas · Lluvia: ${tuvoLluvia ? 'Sí' : 'No'}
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
            <button id="cerrar-modal-2" class="btn" style="background:var(--bg-input);color:var(--text-primary);">
              Cerrar
            </button>
          </div>

        </div>
      </div>
    `;
    const alertas = reporte.alertas || [];

const htmlAlertas = alertas.length === 0
  ? '<p class="no-data">No se registraron alertas en este vuelo.</p>'
  : alertas.map(a => `
      <div class="alert-item ${a.tipo}">
        <strong>${a.mensaje}</strong>
        <div style="font-size:11px; color:#94a3b8;">
          ${new Date(a.timestamp).toLocaleString("es-MX")} — Sensor: ${a.campo}
        </div>
      </div>
    `).join('');

modal.innerHTML += `
  <div class="rm-section">
    <div class="rm-section-title">Alertas registradas</div>
    ${htmlAlertas}
  </div>
`;


    document.body.appendChild(modal);

    // ── Dibujar mapa de calor en el canvas ─────────────────────────────────
    if (detecciones.length > 0) {
      requestAnimationFrame(() => {
        const canvas = document.getElementById('heatmap-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const W   = canvas.offsetWidth || 680;
        const H   = 200;
        canvas.width  = W;
        canvas.height = H;

        // Fondo campo
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0,   '#1a3a1a');
        grad.addColorStop(0.5, '#2a5a2a');
        grad.addColorStop(1,   '#1a3a1a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        // Hileras
        ctx.strokeStyle = 'rgba(100,180,60,0.15)';
        ctx.lineWidth   = 1;
        for (let i = 0; i < 12; i++) {
          const y = (i / 12) * H;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
        }

        // Puntos de calor (por enfermedad con color distinto)
        const colores = {
          botrytis:         '#e05555',
          oidio:            '#e0a030',
          antracnosis:      '#c040c0',
          mancha_angular:   '#4080e0',
          tizon_tardio:     '#e05555',
          fusarium:         '#e06020',
          mosca_blanca:     '#40c0a0',
          mancha_bacteriana:'#8060e0',
        };

        detecciones.forEach(d => {
          const x      = d.coord_x * W;
          const y      = d.coord_y * H;
          const radio  = 18 + (d.confianza * 12);
          const color  = colores[d.enfermedad] || '#e0c040';

          // Aura exterior
          const aura = ctx.createRadialGradient(x, y, 0, x, y, radio * 1.8);
          aura.addColorStop(0,   color + '55');
          aura.addColorStop(1,   color + '00');
          ctx.fillStyle = aura;
          ctx.beginPath(); ctx.arc(x, y, radio * 1.8, 0, Math.PI * 2);
          ctx.fill();

          // Punto central
          ctx.fillStyle   = color + 'cc';
          ctx.strokeStyle = color;
          ctx.lineWidth   = 1.5;
          ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        });

        // Leyenda de enfermedades presentes
        const enfsPresentes = [...new Set(detecciones.map(d => d.enfermedad))];
        let lx = 10;
        enfsPresentes.forEach(enf => {
          const color = colores[enf] || '#e0c040';
          ctx.fillStyle   = color;
          ctx.beginPath(); ctx.arc(lx + 5, H - 10, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle   = 'rgba(255,255,255,0.8)';
          ctx.font        = '10px DM Sans, sans-serif';
          ctx.fillText(enf.replace(/_/g, ' '), lx + 14, H - 6);
          lx += ctx.measureText(enf.replace(/_/g, ' ')).width + 26;
        });

        // Total de puntos
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font      = '10px DM Sans, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(`${detecciones.length} puntos detectados`, W - 8, H - 6);
      });
    }

    // ── Eventos ────────────────────────────────────────────────────────────
    document.getElementById('cerrar-modal')?.addEventListener('click',   () => modal.remove());
    document.getElementById('cerrar-modal-2')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });

    document.getElementById('btn-revisar-reporte')?.addEventListener('click', async (e) => {
      try {
        await API.revisarReporte(e.target.dataset.id);
        modal.remove();
        renderizarLista(await API.obtenerReportes());
      } catch (err) {
        console.error('[ReportModule] Error al revisar:', err);
      }
    });
  }

  // ── Toast al finalizar vuelo ───────────────────────────────────────────────
  function mostrarReporteRapido(reporte) {
    document.getElementById('toast-reporte')?.remove();

    const toast = document.createElement('div');
    toast.id    = 'toast-reporte';
    toast.style.cssText = `
      position:fixed; bottom:24px; right:24px;
      background:var(--bg-card); border:1px solid var(--accent);
      border-left:4px solid var(--accent); border-radius:8px;
      padding:16px 20px; max-width:340px; z-index:999;
      box-shadow:0 8px 32px rgba(0,0,0,0.4);
      animation:slideUp 0.3s ease;
    `;

    toast.innerHTML = `
      <div style="font-family:var(--font-display);font-size:14px;letter-spacing:2px;color:var(--accent);margin-bottom:8px;">
        ✓ REPORTE GENERADO
      </div>
      <div style="font-size:13px;color:var(--text-primary);margin-bottom:4px;">
        ${reporte.total_detecciones} detecciones encontradas
      </div>
      <div style="font-size:12px;color:var(--text-secondary);line-height:1.5;margin-bottom:12px;">
        ${reporte.recomendacion?.substring(0, 100)}${reporte.recomendacion?.length > 100 ? '...' : ''}
      </div>
      <button id="btn-ver-reporte" style="
        background:none; border:1px solid var(--accent); color:var(--accent);
        border-radius:4px; padding:6px 12px; cursor:pointer;
        font-size:12px; font-family:var(--font-body);
      ">Ver reporte completo →</button>
    `;

    document.body.appendChild(toast);

    document.getElementById('btn-ver-reporte')?.addEventListener('click', () => {
      toast.remove();
      _verDetalle(reporte.id);
    });

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(() => toast.remove(), 300);
    }, 8000);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  function _calcularDuracion(inicio, fin) {
    if (!inicio || !fin) return '--';
    const ms      = new Date(fin) - new Date(inicio);
    const minutos = Math.floor(ms / 60000);
    const segundos= Math.floor((ms % 60000) / 1000);
    return minutos > 0 ? `${minutos}m ${segundos}s` : `${segundos}s`;
  }

  function _formatearFecha(isoString) {
    if (!isoString) return '--';
    return new Date(isoString).toLocaleString('es-MX', {
      day:'2-digit', month:'short', year:'numeric',
      hour:'2-digit', minute:'2-digit',
    });
  }

  return { renderizarLista, mostrarReporteRapido };

})();