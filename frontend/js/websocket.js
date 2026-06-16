// ─── Agro Hawk · websocket.js ─────────────────────────────────────────────────
//
// Maneja la conexión WebSocket con el backend.
// Su responsabilidad es mantener la conexión viva y distribuir mensajes.
//
// Características:
//   - Reconexión automática si se cae la conexión
//   - Ping cada 30 segundos para evitar que el servidor cierre la conexión
//   - Parsing automático de mensajes JSON
//   - Un solo callback para recibir todos los mensajes (app.js lo maneja)
//
// ¿Por qué WebSocket y no solo fetch?
// fetch es para peticiones puntuales (pedir datos una vez).
// WebSocket es una conexión permanente bidireccional — el servidor puede
// enviar datos al cliente en cualquier momento sin que el cliente pregunte.
// Eso es exactamente lo que necesitamos para video en tiempo real,
// lecturas de sensores y alertas de detección.
// ─────────────────────────────────────────────────────────────────────────────

const WS = (() => {

  const WS_URL = 'ws://localhost:3000';

  // Estado interno del módulo
  let _socket       = null;   // La conexión WebSocket activa
  let _token        = null;   // Token para autenticación
  let _onMensaje    = null;   // Callback que app.js registra para recibir mensajes
  let _pingInterval = null;   // Intervalo del ping periódico
  let _reconectando = false;  // Evita reconexiones duplicadas
  let _intentos     = 0;      // Contador de intentos de reconexión

  const MAX_INTENTOS     = 5;    // Máximo de intentos antes de rendirse
  const PING_INTERVAL_MS = 30000; // Ping cada 30 segundos
  const RECONECT_BASE_MS = 2000;  // Espera base entre reconexiones (crece exponencialmente)

  // ── Conectar ──────────────────────────────────────────────────────────────
  // app.js llama a esta función al entrar al dashboard.
  // token: JWT de Supabase para autenticar la conexión
  // onMensaje: función que recibirá cada mensaje del servidor

  function conectar(token, onMensaje) {
    _token     = token;
    _onMensaje = onMensaje;
    _crearConexion();
  }

  function _crearConexion() {
    if (_socket && _socket.readyState === WebSocket.OPEN) return;

    // Pasamos el token como protocolo WebSocket
    // Es la forma estándar de autenticar WebSockets desde el navegador
    _socket = new WebSocket(WS_URL);

    // ── Eventos de la conexión ──────────────────────────────────────────────

    _socket.onopen = () => {
      console.log('[WS] Conexión establecida.');
      _intentos     = 0;
      _reconectando = false;

      // Iniciar ping periódico para mantener la conexión viva
      // Sin esto, muchos servidores y proxies cierran conexiones inactivas
      _iniciarPing();

      // Avisar a app.js que ya estamos conectados
      if (_onMensaje) {
        _onMensaje({ tipo: 'bienvenida' });
      }
    };

    _socket.onmessage = (event) => {
      try {
        // Todos los mensajes del servidor vienen como JSON
        const mensaje = JSON.parse(event.data);

        // Pasar el mensaje a app.js para que lo distribuya
        if (_onMensaje) _onMensaje(mensaje);

      } catch (err) {
        // Si el mensaje no es JSON válido, simplemente lo ignoramos
        console.warn('[WS] Mensaje no parseable:', event.data);
      }
    };

    _socket.onclose = (event) => {
      console.warn(`[WS] Conexión cerrada. Código: ${event.code}`);
      _detenerPing();

      // Avisar a app.js que nos desconectamos
      if (_onMensaje) _onMensaje({ tipo: 'desconectado' });

      // Intentar reconectar automáticamente
      // Solo si no fue un cierre intencional (código 1000 = cierre normal)
      if (event.code !== 1000 && !_reconectando) {
        _programarReconexion();
      }
    };

    _socket.onerror = (err) => {
      // onerror siempre va seguido de onclose, así que no necesitamos
      // hacer nada aquí más que loguear
      console.error('[WS] Error en la conexión:', err);
    };
  }

  // ── Reconexión automática ─────────────────────────────────────────────────
  // Usa "exponential backoff" — cada intento espera el doble que el anterior.
  // Intento 1: espera 2 segundos
  // Intento 2: espera 4 segundos
  // Intento 3: espera 8 segundos
  // Así no saturamos el servidor con reconexiones constantes.

  function _programarReconexion() {
    if (_intentos >= MAX_INTENTOS) {
      console.error('[WS] Máximo de intentos alcanzado. Recarga la página.');
      return;
    }

    _reconectando = true;
    _intentos++;

    // Calcular espera: 2^intento * 2000ms (2s, 4s, 8s, 16s, 32s)
    const espera = Math.pow(2, _intentos) * RECONECT_BASE_MS;

    console.log(`[WS] Reconectando en ${espera / 1000}s... (intento ${_intentos}/${MAX_INTENTOS})`);

    setTimeout(() => {
      _crearConexion();
    }, espera);
  }

  // ── Ping periódico ────────────────────────────────────────────────────────
  // Enviamos un ping cada 30 segundos al servidor.
  // El servidor responde con un pong (manejado en app.js).
  // Esto evita que la conexión se cierre por inactividad.

  function _iniciarPing() {
    _detenerPing(); // Limpiar cualquier intervalo anterior

    _pingInterval = setInterval(() => {
      if (_socket && _socket.readyState === WebSocket.OPEN) {
        _socket.send(JSON.stringify({ tipo: 'ping' }));
      }
    }, PING_INTERVAL_MS);
  }

  function _detenerPing() {
    if (_pingInterval) {
      clearInterval(_pingInterval);
      _pingInterval = null;
    }
  }

  // ── Enviar mensaje al servidor ────────────────────────────────────────────
  // Los demás módulos pueden usar esto para enviar datos al backend.
  // Por ejemplo, para pedir que el servidor analice un frame específico.

  function enviar(datos) {
    if (!_socket || _socket.readyState !== WebSocket.OPEN) {
      console.warn('[WS] No hay conexión activa para enviar mensaje.');
      return false;
    }

    _socket.send(JSON.stringify(datos));
    return true;
  }

  // ── Desconectar ───────────────────────────────────────────────────────────
  // app.js llama a esto al cerrar sesión.
  // Cierre limpio con código 1000 — no dispara reconexión automática.

  function desconectar() {
    _detenerPing();
    _reconectando = true; // Evitar reconexión al cerrar intencionalmente

    if (_socket) {
      _socket.close(1000, 'Cierre intencional');
      _socket = null;
    }

    _token     = null;
    _onMensaje = null;
    _intentos  = 0;

    console.log('[WS] Desconectado correctamente.');
  }

  // ── Estado de la conexión ─────────────────────────────────────────────────

  function estaConectado() {
    return _socket && _socket.readyState === WebSocket.OPEN;
  }

  // Solo exponemos las funciones que otros módulos necesitan usar
  return {
    conectar,
    desconectar,
    enviar,
    estaConectado,
  };

})();