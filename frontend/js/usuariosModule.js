// ─── Agro Hawk · usuariosModule.js ───────────────────────────────────────────
//
// Gestión de usuarios desde el dashboard de admin.
// Permite crear, editar y desactivar campesinos/agrónomos.
// ─────────────────────────────────────────────────────────────────────────────

const UsuariosModule = (() => {

  let _usuarios = [];
  let _zonas    = [];

  // ── Cargar y renderizar lista ─────────────────────────────────────────────
  async function cargar() {
    try {
      _usuarios = await API.obtenerUsuarios();
      _zonas    = await API.obtenerZonas();
      _renderizarLista();
    } catch (err) {
      console.error('[Usuarios] Error al cargar:', err);
    }
  }

  function _renderizarLista() {
    const lista = document.getElementById('usuarios-lista');
    if (!lista) return;

    if (_usuarios.length === 0) {
      lista.innerHTML = '<p class="no-data centered">No hay usuarios registrados.</p>';
      return;
    }

    lista.innerHTML = _usuarios.map(u => _htmlTarjeta(u)).join('');

    // Eventos de botones
    lista.querySelectorAll('.btn-editar-usuario').forEach(btn => {
      btn.addEventListener('click', () => _abrirModalEditar(btn.dataset.id));
    });

    lista.querySelectorAll('.btn-desactivar-usuario').forEach(btn => {
      btn.addEventListener('click', () => _desactivar(btn.dataset.id));
    });

    lista.querySelectorAll('.btn-activar-usuario').forEach(btn => {
      btn.addEventListener('click', () => _activar(btn.dataset.id));
    });
  }

  function _htmlTarjeta(u) {
    const iniciales = u.nombre
      .split(' ')
      .map(p => p[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    return `
      <div class="usuario-card ${u.activo ? '' : 'inactivo'}">
        <div class="usuario-header">
          <div class="usuario-avatar ${u.rol}">${iniciales}</div>
          <div class="usuario-info">
            <div class="usuario-nombre">${u.nombre}</div>
            <div class="usuario-email">${u.email}</div>
          </div>
        </div>

        <span class="usuario-rol ${u.rol}">${u.rol}</span>


        ${u.contrasena_temporal ? `
          <div style="
            background:var(--bg-input); border-radius:4px;
            padding:8px; font-size:12px; margin-bottom:10px;
            border-left:3px solid var(--amber);
          ">
            <span style="color:var(--text-muted);">Contraseña temporal:</span>
            <span style="color:var(--amber); font-weight:600; margin-left:6px;">
              ${u.contrasena_temporal}
            </span>
          </div>
        ` : ''}

        <div class="usuario-acciones">
          <button class="btn-sm btn-sm-primary btn-editar-usuario" data-id="${u.id}">
            ✏ Editar
          </button>
          ${u.activo
            ? `<button class="btn-sm btn-sm-danger btn-desactivar-usuario" data-id="${u.id}">
                ⊘ Desactivar
               </button>`
            : `<button class="btn-sm btn-sm-success btn-activar-usuario" data-id="${u.id}">
                ✓ Activar
               </button>`
          }
        </div>
      </div>
    `;
  }

  // ── Modal crear usuario ───────────────────────────────────────────────────
  function abrirModalCrear() {
    _mostrarModal({
      titulo:    'Nuevo Usuario',
      usuario:   null,
      onGuardar: _crear,
    });
  }

  // ── Modal editar usuario ──────────────────────────────────────────────────
  function _abrirModalEditar(userId) {
    const usuario = _usuarios.find(u => u.id === userId);
    if (!usuario) return;

    _mostrarModal({
      titulo:    'Editar Usuario',
      usuario,
      onGuardar: (datos) => _editar(userId, datos),
    });
  }

  // ── Modal compartido ──────────────────────────────────────────────────────
  function _mostrarModal({ titulo, usuario, onGuardar }) {
    document.getElementById('usuario-modal')?.remove();

    const zonasSeleccionadas = usuario?.usuario_zonas?.map(uz => uz.zona_id) || [];

    const modal = document.createElement('div');
    modal.id    = 'usuario-modal';
    modal.style.cssText = `
      position:fixed; inset:0; z-index:1000;
      background:rgba(0,0,0,0.88);
      display:flex; align-items:center; justify-content:center;
      padding:20px;
    `;

    modal.innerHTML = `
      <div style="
        background:var(--bg-panel); border:1px solid var(--border-light);
        border-radius:10px; width:100%; max-width:500px;
        padding:24px;
      ">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
          <h2 style="font-family:var(--font-display); font-size:24px; letter-spacing:3px;">
            ${titulo.toUpperCase()}
          </h2>
          <button id="cerrar-usuario-modal" style="background:none;border:none;color:var(--text-muted);font-size:22px;cursor:pointer;">✕</button>
        </div>

        <div style="display:flex; flex-direction:column; gap:12px;">

          <div>
            <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">
              Nombre completo
            </label>
            <input type="text" id="u-nombre" class="input"
              value="${usuario?.nombre || ''}"
              placeholder="Ej: Juan García López" />
          </div>

          <div>
            <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">
              Correo electrónico
            </label>
            <input type="email" id="u-email" class="input"
              value="${usuario?.email || ''}"
              placeholder="correo@ejemplo.com"
              ${usuario ? 'disabled style="opacity:0.5"' : ''} />
          </div>

          <div>
            <label style="font-size:12px; color:var(--text-muted); display:block; margin-bottom:4px;">
              Rol
            </label>
            <select id="u-rol" class="input">
              <option value="agronomo" ${usuario?.rol === 'agronomo' ? 'selected' : ''}>Agrónomo</option>
              <option value="admin"    ${usuario?.rol === 'admin'    ? 'selected' : ''}>Administrador</option>
            </select>
          </div>



          <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:8px; padding-top:16px; border-top:1px solid var(--border);">
            <button id="cerrar-usuario-modal-2" class="btn" style="background:var(--bg-input);color:var(--text-primary);">
              Cancelar
            </button>
            <button id="btn-guardar-usuario" class="btn btn-primary">
              ${usuario ? 'Guardar cambios' : 'Crear usuario'}
            </button>
          </div>

        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Eventos
    document.getElementById('cerrar-usuario-modal')?.addEventListener('click',   () => modal.remove());
    document.getElementById('cerrar-usuario-modal-2')?.addEventListener('click', () => modal.remove());
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });

    document.getElementById('btn-guardar-usuario')?.addEventListener('click', async () => {
      const nombre    = document.getElementById('u-nombre').value.trim();
      const email     = document.getElementById('u-email').value.trim();
      const rol       = document.getElementById('u-rol').value;
      const zonas_ids = [...modal.querySelectorAll('input[type=checkbox]:checked')]
                          .map(cb => cb.value);

      if (!nombre) { alert('El nombre es requerido.'); return; }
      if (!usuario && !email) { alert('El email es requerido.'); return; }

      try {
        document.getElementById('btn-guardar-usuario').textContent = 'Guardando...';
        await onGuardar({ nombre, email, rol, zonas_ids });
        modal.remove();
        await cargar();
      } catch (err) {
        console.error('[Usuarios] Error al guardar:', err);
        alert('Error al guardar el usuario.');
        document.getElementById('btn-guardar-usuario').textContent = usuario ? 'Guardar cambios' : 'Crear usuario';
      }
    });
  }

  // ── Acciones CRUD ─────────────────────────────────────────────────────────
  async function _crear(datos) {
    const resultado = await API.crearUsuario(datos);
    // Mostrar contraseña temporal en un alert para que el admin la anote
    alert(`✓ Usuario creado\n\nContraseña temporal: ${resultado.contrasena_temporal}\n\nComunícala al usuario — solo se muestra una vez.`);
    return resultado;
  }

  async function _editar(userId, datos) {
    return await API.editarUsuario(userId, datos);
  }

  async function _desactivar(userId) {
    if (!confirm('¿Desactivar este usuario? No podrá iniciar sesión.')) return;
    await API.desactivarUsuario(userId);
    await cargar();
  }

  async function _activar(userId) {
    await API.editarUsuario(userId, { activo: true });
    await cargar();
  }

  return {
    cargar,
    abrirModalCrear,
  };

})();