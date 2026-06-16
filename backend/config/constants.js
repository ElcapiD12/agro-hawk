// ─── Agro Hawk · Configuración central ───────────────────────────────────────
// Todas las constantes del sistema en un solo lugar.
// Nunca uses números o strings mágicos directamente en el código.

const CONFIG = {
  // Servidor
  PORT: process.env.PORT || 3000,

  // Stream del dron (se intenta capturar directo del Ourlife M10)
  // Si no responde, el sistema cae automáticamente al ESP32-CAM
  DRONE: {
    STREAM_URL_PRIMARY:   process.env.DRONE_STREAM_URL  || 'http://192.168.1.1:8080/video',
    STREAM_URL_FALLBACK:  process.env.ESP32_STREAM_URL  || 'http://192.168.4.1:81/stream',
    CONNECTION_TIMEOUT_MS: 5000,
  },

  // Detección de enfermedades
  AI: {
    // Confianza mínima para registrar una detección (0 a 1)
    CONFIDENCE_THRESHOLD: 0.75,
    // Cada cuántos frames se analiza una imagen (no todos, ahorra procesamiento)
    FRAME_INTERVAL: 10,
    // URL del servicio Python con YOLOv8 (corre en paralelo al backend Node)
    INFERENCE_URL: process.env.INFERENCE_URL || 'http://localhost:5000/detect',
  },

  // Sensores de la base de control (ESP32)
  SENSORS: {
    // Condiciones máximas para permitir vuelo autónomo (Fase 2)
    MAX_WIND_SPEED_KMH: 20,
    MAX_HUMIDITY_PERCENT: 90,
    MIN_TEMP_CELSIUS: 5,
    MAX_TEMP_CELSIUS: 40,
    // Cada cuántos segundos se espera una lectura del ESP32
    READING_INTERVAL_SEC: 5,
  },

  // Tipos de cultivo soportados
  CROP_TYPES: ['fresa', 'tomate'],

  // Enfermedades que el modelo puede detectar por cultivo
  DISEASES: {
    fresa:  ['botrytis', 'oidio', 'antracnosis', 'mancha_angular'],
    tomate: ['tizon_tardio', 'fusarium', 'mosca_blanca', 'mancha_bacteriana'],
  },

  // Estados posibles de un vuelo
  FLIGHT_STATES: {
    ACTIVE:    'activo',
    COMPLETED: 'completado',
    ABORTED:   'abortado',
  },

  // Modos de vuelo (Fase 1 = manual, Fase 2 = autonomo)
  FLIGHT_MODES: {
    MANUAL:    'manual',
    AUTONOMOUS: 'autonomo',
  },

  // Roles de usuario
  ROLES: {
    ADMIN:    'admin',
    AGRONOMO: 'agronomo',
  },
};

module.exports = CONFIG;
