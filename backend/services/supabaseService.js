// ─── Agro Hawk · Servicio Supabase ───────────────────────────────────────────
// Punto único de conexión con la base de datos.
// Todos los demás servicios importan desde aquí — nunca crean su propio cliente.

const { createClient } = require('@supabase/supabase-js');

const supabaseUrl  = process.env.SUPABASE_URL;
const supabaseKey  = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error('Faltan variables de entorno: SUPABASE_URL y SUPABASE_SERVICE_KEY');
}

const supabase = createClient(supabaseUrl, supabaseKey);

// ── Vuelos ────────────────────────────────────────────────────────────────────
async function crearVuelo({ zona_id, piloto_id, crop_type, bateria_inicio }) {
  const { data, error } = await supabase
    .from('vuelos')
    .insert({ zona_id, piloto_id, crop_type, bateria_inicio, modo: 'manual' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// ── Vuelos (agregar junto a las demás funciones de vuelos) ───────────────────
async function obtenerVueloActivo() {
  const { data, error } = await supabase
    .from('vuelos')
    .select('id, zona_id, estado')
    .eq('estado', 'activo')
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function finalizarVuelo(vuelo_id, bateria_fin) {
  const { data, error } = await supabase
    .from('vuelos')
    .update({ fin: new Date().toISOString(), estado: 'completado', bateria_fin })
    .eq('id', vuelo_id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function abortarVuelo(vuelo_id) {
  const { data, error } = await supabase
    .from('vuelos')
    .update({ fin: new Date().toISOString(), estado: 'abortado' })
    .eq('id', vuelo_id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function obtenerVuelos(zona_id = null) {
  let query = supabase
    .from('vuelos')
    .select('*, zonas(nombre, crop_type), usuarios(nombre)')
    .order('inicio', { ascending: false });

  if (zona_id) query = query.eq('zona_id', zona_id);

  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// ── Detecciones ───────────────────────────────────────────────────────────────
async function guardarDeteccion({ vuelo_id, enfermedad, confianza, crop_type, coord_x, coord_y, imagen_url }) {
  const { data, error } = await supabase
    .from('detecciones')
    .insert({ vuelo_id, enfermedad, confianza, crop_type, coord_x, coord_y, imagen_url })
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function obtenerDeteccionesPorVuelo(vuelo_id) {
  const { data, error } = await supabase
    .from('detecciones')
    .select('*')
    .eq('vuelo_id', vuelo_id)
    .order('detectado_en', { ascending: true });
  if (error) throw error;
  return data;
}

async function obtenerLecturasPorVuelo(vuelo_id) {
  const { data, error } = await supabase
    .from('lecturas_sensores')
    .select('*')
    .eq('vuelo_id', vuelo_id)
    .order('leido_en', { ascending: true });
  if (error) throw error;
  return data;
}
// ── Lecturas de sensores ──────────────────────────────────────────────────────
async function guardarLecturaSensor({
    vuelo_id,
    humedad_suelo,
    humedad_aire,
    temperatura,
    velocidad_viento,
    lluvia,
    presion,
    orientacion
}) {
  const { data, error } = await supabase
    .from('lecturas_sensores')
    .insert({
    vuelo_id,
    humedad_suelo,
    humedad_aire,
    temperatura,
    velocidad_viento,
    lluvia,
    presion,
    orientacion
})
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function obtenerUltimaLectura(vuelo_id) {
  const { data, error } = await supabase
    .from('lecturas_sensores')
    .select('*')
    .eq('vuelo_id', vuelo_id)
    .order('leido_en', { ascending: false })
    .limit(1)
    .single();
  if (error) throw error;
  return data;
}

// ── Reportes ──────────────────────────────────────────────────────────────────
async function generarReporte({ vuelo_id, generado_por, total_detecciones, porcentaje_afectado, recomendacion }) {
  const { data, error } = await supabase
    .from('reportes')
    .insert({ vuelo_id, generado_por, total_detecciones, porcentaje_afectado, recomendacion })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// ── Zonas ─────────────────────────────────────────────────────────────────────

async function obtenerZonas() {
  const { data, error } = await supabase
    .from('zonas')
    .select('*')
    .order('nombre');

  if (error) throw error;
  return data;
}

module.exports = {
  supabase,
  crearVuelo,
  finalizarVuelo,
  abortarVuelo,
  obtenerVuelos,
  obtenerVueloActivo, 
  guardarDeteccion,
  obtenerDeteccionesPorVuelo,
  guardarLecturaSensor,
  obtenerUltimaLectura,
  obtenerLecturasPorVuelo,
  generarReporte,
  obtenerZonas,
};
