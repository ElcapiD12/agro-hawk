// ─── Agro Hawk · simulador.js ────────────────────────────────────────────────
// Solo maneja el auto-abort remoto por lluvia detectada en tiempo real.
// El ciclo de vida normal del vuelo (iniciar/finalizar/abortar manual)
// ya vive completo en app.js — este archivo no lo duplica.
// ─────────────────────────────────────────────────────────────────────────────

const Simulador = (() => {

  function manejarAbortoRemoto(data) {
    if (STATE.vueloId !== data.vuelo_id) return;
    console.log('[Simulador] Vuelo abortado automáticamente:', data.razon);
    _resetearEstadoVuelo(); // reusa la función que ya existe en app.js
  }

  return { manejarAbortoRemoto };

})();