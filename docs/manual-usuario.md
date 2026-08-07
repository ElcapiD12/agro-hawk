# Manual de Usuario — Agro Hawk

> Este manual es para el operador del sistema y el agrónomo que usa el dashboard.
> No necesitas saber programación para seguir estas instrucciones.
> Si tienes un problema técnico, contacta al equipo de desarrollo.

---

## Índice

1. [¿Qué es Agro Hawk?](#qué-es-agro-hawk)
2. [Requisitos para usar el sistema](#requisitos-para-usar-el-sistema)
3. [Iniciar sesión](#iniciar-sesión)
4. [El dashboard — vista general](#el-dashboard--vista-general)
5. [Cómo hacer un vuelo de monitoreo](#cómo-hacer-un-vuelo-de-monitoreo)
6. [Entender las detecciones](#entender-las-detecciones)
7. [Leer los sensores](#leer-los-sensores)
8. [Consultar reportes](#consultar-reportes)
9. [Gestionar zonas (Admin)](#gestionar-zonas-admin)
10. [Roles de usuario](#roles-de-usuario)
11. [Preguntas frecuentes](#preguntas-frecuentes)
12. [Contacto y soporte](#contacto-y-soporte)

---

## ¿Qué es Agro Hawk?

Agro Hawk es un sistema de monitoreo agrícola que usa un **dron con cámara** e **inteligencia artificial** para detectar enfermedades en cultivos de fresa y tomate.

El sistema hace tres cosas principales:

**1. Monitoreo aéreo**
El dron sobrevuela el cultivo y transmite video en tiempo real al dashboard. No necesitas caminar surco por surco — el dron revisa todo el campo en minutos.

**2. Detección automática de enfermedades**
Mientras el dron vuela, el sistema analiza el video automáticamente. Si detecta señales de una enfermedad aparece un rectángulo de colores sobre el área afectada en pantalla.

**3. Reportes con recomendaciones**
Al terminar cada vuelo, el sistema genera un reporte automático con el número de detecciones, el porcentaje del cultivo afectado y una recomendación de qué hacer.

---

## Requisitos para usar el sistema

- ✅ Computadora o laptop con navegador (Chrome o Firefox recomendado)
- ✅ Conexión a internet o red WiFi local
- ✅ El servidor Agro Hawk corriendo (el equipo técnico lo configura)
- ✅ Tu usuario y contraseña (te los da el administrador)
- ✅ El dron cargado con batería suficiente
- ✅ La base de control encendida en campo

---

## Iniciar sesión

1. Abre el navegador y ve a la dirección del sistema
2. Ingresa tu **correo electrónico** y **contraseña**
3. Haz clic en **Ingresar** o presiona **Enter**

> Si olvidaste tu contraseña, contacta al administrador del sistema.

---

## El dashboard — vista general

### Barra lateral izquierda

- **◈ Monitor** — vista principal con video en vivo y detecciones
- **◉ Sensores** — historial de lecturas ambientales
- **◧ Reportes** — lista de reportes generados
- **◫ Zonas** — gestión de zonas *(solo admin)*
- Tu nombre y rol en la parte inferior
- Botón **⏻** para cerrar sesión

### Indicador de conexión

- 🟢 **Verde — Conectado:** recibiendo datos en tiempo real
- ⚫ **Gris — Desconectado:** sin conexión con el servidor

---

## Cómo hacer un vuelo de monitoreo

### Paso 1 — Preparar el equipo

1. Dron encendido y con batería suficiente
2. Base de control encendida en campo
3. Dron conectado a su red WiFi

### Paso 2 — Seleccionar la zona

En la vista **Monitor**, parte superior derecha:
1. Haz clic en **"Seleccionar zona..."**
2. Elige la zona de cultivo a monitorear

> Si la zona no aparece, pídele al administrador que la cree.

### Paso 3 — Iniciar el vuelo

1. Haz clic en **▶ Iniciar Vuelo**
2. El video aparecerá automáticamente si el dron está conectado
3. Los botones cambian a **■ Finalizar** y **⚠ Abortar**

### Paso 4 — Durante el vuelo

- El **video** se muestra en tiempo real
- Las **detecciones** aparecen como rectángulos de colores
- Los **sensores** se actualizan cada 5 segundos
- La **lista de detecciones** crece con cada hallazgo

### Paso 5 — Finalizar el vuelo

1. Aterriza el dron
2. Haz clic en **■ Finalizar**
3. Confirma en el diálogo
4. El reporte se genera automáticamente
5. Aparece un aviso en la esquina inferior derecha

### ¿Cuándo usar Abortar?

Para emergencias — cuando necesitas detener el registro sin generar reporte. Los datos se guardan pero el reporte no se genera.

---

## Entender las detecciones

### Los rectángulos de colores

| Color | Enfermedad |
|---|---|
| 🟣 Rosa | Botrytis (moho gris) |
| 🟡 Ámbar | Oidio (cenicilla) |
| 🟣 Morado | Antracnosis |
| 🔵 Azul | Mancha angular |
| 🔴 Rojo | Tizón tardío |
| 🟠 Naranja | Fusarium |
| 🟢 Verde claro | Mosca blanca |
| 🟢 Lima | Mancha bacteriana |

### El porcentaje de confianza

Cada detección muestra algo como **"botrytis 89%"**:

- **90% o más** — Alta confianza. Muy probable que sea esa enfermedad
- **75% - 89%** — Confianza media. Revisar físicamente para confirmar
- **Menos de 75%** — El sistema no reporta estas detecciones

### ¿Qué hago cuando aparece una detección?

1. No te alarmes — es una alerta, no un diagnóstico definitivo
2. Toma nota de la zona donde apareció el rectángulo
3. Revisa físicamente esa área después del vuelo
4. Consulta la recomendación en el reporte al finalizar

---

## Leer los sensores

### Valores y alertas

| Sensor | Alerta ámbar | Alerta roja |
|---|---|---|
| Temperatura | Mayor de 35°C | Mayor de 40°C o menor de 5°C |
| Hum. Aire | Mayor de 80% | Mayor de 90% |
| Hum. Suelo | Mayor de 80% o menor de 20% | — |
| Viento | Mayor de 15 km/h | Mayor de 20 km/h |
| Lluvia | Cuando llueve | — |

> Si el viento está en **rojo**, considera aterrizar el dron — afecta la estabilidad del vuelo.

### Relación entre sensores y enfermedades

- **Humedad > 80% + temperatura 15-25°C** → riesgo de Botrytis en fresa
- **Temperatura > 25°C + humedad baja** → riesgo de Oidio
- **Lluvia + viento** → riesgo de Mancha bacteriana en tomate

---

## Consultar reportes

### Acceder a los reportes

1. Haz clic en **◧ Reportes**
2. Haz clic en **↻ Actualizar**
3. Aparece una tarjeta por zona, con el resultado del vuelo más reciente

### Qué hacer ahora — lo primero que ves

Cada tarjeta muestra de inmediato, sin necesidad de hacer clic en nada:

- **"Qué hacer ahora"** — la acción recomendada, en lenguaje claro. Es lo primero y más grande de la tarjeta, porque es lo que necesitas para actuar rápido.
- **Badge de tendencia** (junto al nombre de la zona) — 📉 Mejorando, 🚨 Empeorando, o ⚖️ Estabilizado, comparado contra el vuelo anterior de esa misma zona.
- **Badge de urgencia** — cuánto tiempo tienes para actuar: "Actuar en menos de 24h", "Actuar en 48–72h", o "Monitoreo rutinario".

### ¿Por qué? — el detalle técnico, si lo necesitas

Debajo de la recomendación hay un enlace **"¿Por qué? →"**. Haz clic para desplegar:
- La explicación agronómica de por qué se recomienda esa acción (qué patógeno se detectó y qué condición ambiental lo favorece)
- La **confianza del modelo de IA** — qué tan seguro está el sistema de la detección (ej. "91%")

No es obligatorio abrirlo — está pensado para el agrónomo que quiere entender el cultivo más a fondo, no solo aplicar la solución.

### Los niveles de tratamiento (fases MIP)

La recomendación siempre indica un nivel:

| Nivel | Qué significa |
|---|---|
| **NIVEL 0 — Preventivo** | Sin enfermedad detectada. Solo mantenimiento rutinario. |
| **NIVEL 1 — Primera detección / Evolución favorable** | Primer registro en la zona, o el tratamiento anterior está funcionando. |
| **NIVEL 2 — Tratamiento de cura y rotación** | La afectación empeora o se mantiene igual — requiere acción de choque. |
| **Requiere revisión manual** | El sistema detectó algo que no reconoce con un tratamiento definido — consulta a un agrónomo antes de actuar. |

### Entender el porcentaje de área afectada

| Porcentaje | Qué significa | Acción |
|---|---|---|
| 0% - 10% | Afectación baja | Monitorear, aplicar preventivo si hay riesgo |
| 10% - 20% | Afectación media | Tratar las zonas identificadas |
| Más de 20% | Afectación alta | Tratamiento inmediato |

### Ver el historial de vuelos

Cada tarjeta tiene una sección **"Historial de Vuelos Anteriores"** — haz clic en **"Desplegar ▼"** para ver los vuelos previos de esa misma zona y comparar cómo ha evolucionado la afectación con el tiempo.

### Ver detalle de un vuelo anterior

Haz clic sobre cualquier vuelo dentro del historial para ver:
- Todas las enfermedades detectadas en ese vuelo específico
- Porcentaje de afectación y número de detecciones
- La recomendación que se dio en ese momento


## Gestionar zonas (Admin)

### Crear una zona nueva

1. Ve a **◫ Zonas**
2. Ingresa el **nombre**, **cultivo** (Fresa o Tomate) y **hectáreas** (opcional)
3. Haz clic en **+ Crear**

La zona aparece inmediatamente en el selector del Monitor.

---

## Roles de usuario

| Permiso | Admin | Agrónomo |
|---|---|---|
| Ver vuelos de todas las zonas | ✅ | ❌ Solo su zona |
| Crear zonas | ✅ | ❌ |
| Iniciar / finalizar vuelos | ✅ | ✅ |
| Consultar reportes | ✅ | ✅ Solo su zona |
| Marcar reportes como revisados | ✅ | ❌ |

---

## Preguntas frecuentes

**¿Por qué no veo el video del dron?**
Verifica que el dron esté encendido, conectado a WiFi y que hayas hecho clic en "Iniciar Vuelo".

**¿Puedo usar el sistema desde mi celular?**
Funciona pero no es óptimo. Se recomienda computadora o laptop.

**¿Qué pasa si el internet se corta durante el vuelo?**
Los datos guardados permanecen. El dashboard se reconecta automáticamente al recuperar la conexión.

**¿Con qué frecuencia debo hacer vuelos?**
- Temporada de lluvias: cada 3-4 días
- Condiciones normales: cada 7-10 días
- Si detectas síntomas físicos: inmediatamente

**¿El sistema reemplaza al agrónomo?**
No. Es una herramienta de apoyo. Siempre confirma en campo y consulta con un agrónomo antes de aplicar tratamientos.

**¿Puedo exportar los reportes?**
Por ahora solo se consultan en el dashboard. La exportación a PDF está planificada para una versión futura.

**El sistema detectó muchas enfermedades de golpe, ¿es normal?**
Puede ser una falsa alarma si las condiciones de luz eran malas (contraluz, nubes, atardecer). Verifica físicamente antes de actuar.

---

## Contacto y soporte

**Problemas técnicos con el sistema:**
Diego Emanuel Guerrero Ramírez — utm24090798@utma.edu.mx

**Problemas con el hardware del dron o sensores:**
Brandon de Jesús Regalado Piña — Mecatrónica UTMa

---

*Manual de Usuario — Agro Hawk v2.0*
*Universidad Tecnológica Metropolitana de Aguascalientes — Agosto 2026*
