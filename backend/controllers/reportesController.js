// backend/controllers/reportesController.js
const { supabase } = require('../services/supabaseService');
const { evaluarEvolucionYRiesgo } = require('../services/agronomyService');

async function crearReporteVuelo(vueloId) {
  try {
    // 1. Obtener datos del vuelo y sus lecturas de sensores
    const { data: vuelo, error: errVuelo } = await supabase
      .from('vuelos')
      .select('*, zonas(*), lecturas_sensores(*)')
      .eq('id', vueloId)
      .single();

    if (errVuelo || !vuelo) throw new Error('Vuelo no encontrado');

    // 2. Obtener conteo y porcentaje de detecciones del vuelo
    const { data: detecciones } = await supabase
      .from('detecciones')
      .select('*')
      .eq('vuelo_id', vueloId);

    const totalDetecciones = detecciones ? detecciones.length : 0;
    // Cálculo estimado de porcentaje de área afectada
    const porcentajeAfectado = Math.min((totalDetecciones * 0.05), 100);

    // 3. Obtener el reporte anterior de la misma zona para comparar
    const { data: ultimoReporteZona } = await supabase
      .from('reportes')
      .select('*, vuelos!inner(zona_id)')
      .eq('vuelos.zona_id', vuelo.zona_id)
      .order('generado_en', { ascending: false })
      .limit(1)
      .maybeSingle();

    // 4. Correr la evaluación del Motor Agronómico
    const reporteTemp = {
      crop_type: vuelo.crop_type,
      porcentaje_afectado: porcentajeAfectado,
      enfermedad_principal: detecciones?.[0]?.clase || 'Botrytis'
    };

    const evaluacion = evaluarEvolucionYRiesgo(
      reporteTemp, 
      ultimoReporteZona, 
      vuelo.lecturas_sensores || []
    );

    // Formatear el texto final de la recomendación en el campo de la BD
    const textoRecomendacion = `[${evaluacion.prescripcion.fase}]\n• Químico: ${evaluacion.prescripcion.accion_quimica}\n• Biológico: ${evaluacion.prescripcion.accion_bio}\n• Alerta ESP32: ${evaluacion.prescripcion.alerta_sensor}`;

    // 5. Insertar reporte definitivo en Supabase
    const { data: nuevoReporte, error: errInsert } = await supabase
      .from('reportes')
      .insert([{
        vuelo_id: vueloId,
        total_detecciones: totalDetecciones,
        porcentaje_afectado: porcentajeAfectado,
        recomendacion: textoRecomendacion,
        estado: 'completado',
        generado_en: new Date().toISOString()
      }])
      .select();

    if (errInsert) throw errInsert;
    return nuevoReporte;

  } catch (error) {
    console.error('Error generando reporte:', error);
    throw error;
  }
}

module.exports = { crearReporteVuelo };