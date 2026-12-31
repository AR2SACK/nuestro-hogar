# Nuestro Hogar 2.6

Calculadora web de finanzas en pareja: presupuesto, ingresos, gastos individuales y compartidos, simulación de inversiones, alertas, comparador de escenarios y costos de mudanza.

## Acceso

Sitio de GitHub Pages (cuando esté disponible): https://ar2sack.github.io/nuestro-hogar/

## Seguimiento de inversiones (2.1)

- Abre `Seguimiento` desde la navegación: [registro de carteras](https://ar2sack.github.io/nuestro-hogar/seguimiento.html).
- Registra aportaciones y retiros mensuales para cada integrante, en MXN o USD.
- Guarda una valoración de cartera por persona y mes; compara capital neto aportado y valor actual, en ambas divisas con un tipo de cambio indicado.
- Los datos de seguimiento son reales y están separados de los escenarios hipotéticos; las aportaciones registradas no se descuentan de nuevo del presupuesto.
- El respaldo JSON desde Mis datos incluye presupuestos y seguimiento. No hay sincronización automática ni cotizaciones en vivo.

## Funciones

- Fórmula: ingresos menos gastos menos inversión comprometida = dinero libre.
- No es un diario de compras ni tiene una categoría separada de ahorro.
- Las aportaciones a inversión pueden ser $0; escenarios de interés compuesto son hipotéticos, no garantías.
- Los escenarios se guardan localmente en el dispositivo y navegador. Para cambiar de equipo, exportar/importar un respaldo JSON en la app.
- Alertas de presupuesto: se evalúan con la aplicación abierta; no son notificaciones remotas con la app cerrada.
- Diseño adaptable y archivos PWA para instalación desde navegadores compatibles.

## Publicación

GitHub Pages: Settings → Pages → Deploy from a branch, rama main, carpeta / (root). El sitio usa index.html.

## Privacidad

De forma predeterminada conserva el funcionamiento local. Se incluye una integración opcional con Supabase (correo autorizado, código temporal, Row Level Security y sincronización) que permanece INACTIVA hasta configurar el proyecto, ejecutar SQL y autorizar miembros. Un PIN fijo incrustado en el sitio público no ofrece privacidad.

## Tipo de cambio USD/MXN (2.2)

El seguimiento consulta automáticamente la tasa de referencia diaria en Frankfurter (sin clave de API). Puedes elegir la fecha exacta de una aportación o valoración; se conserva la tasa aplicada y la fecha publicada de origen. La actualización no modifica movimientos históricos. En caso de no contar con la tasa online, puedes introducirla manualmente y se marca su procedencia. No son precios de compra/venta de divisas.

## Identidad visual

El logotipo de Nuestro Hogar utiliza un nudo infinito geométrico de inspiración celta, verde sobre fondo marfil, seleccionado para representar unión y continuidad. Se incorpora en la interfaz, el favicon y los íconos instalables de 192 y 512 píxeles. 

## Seguimiento por activo (v2.3)

Cada operación registra propietario (tú/pareja), fecha, compra o venta, activo (símbolo libre), plataforma, unidades y cantidad con moneda MXN o USD y tipo de cambio histórico capturado. Los activos del mismo símbolo se consolidan entre plataformas sin perder sus posiciones individuales. La valoración es manual por activo, plataforma y mes; los resúmenes advierten cuando las valoraciones están incompletas. Los movimientos y valoraciones anteriores sin detalle quedan históricos y disponibles para clasificación. Las compras del mes incluyen posibles reinversiones, por lo que no representan necesariamente nuevos depósitos de efectivo. Para resguardar los datos, usa Mis datos → Exportar respaldo JSON.

## Equivalencias USD del seguimiento por activo (v2.4)

La vista **Posiciones por activo y plataforma** y el **Total acumulado por activo** muestran en columnas separadas el flujo neto invertido y el valor declarado, tanto en MXN como su equivalencia USD. Para las equivalencias USD de consulta se divide el monto en MXN entre la última tasa USD/MXN de referencia recuperada de Frankfurter. La aplicación muestra la fecha publicada y la fuente de la tasa, e indica expresamente cuando se usa el último dato guardado por no haberse podido comprobar en línea. La nueva tasa refresca las tablas inmediatamente. Los registros históricos (importe, unidades y tipo de cambio de operación) no cambian. El valor de los activos es el registrado manualmente, no una cotización de mercado en vivo.

## Acceso privado y sincronización (v2.5)

Esta versión contiene la interfaz de acceso por correo y código temporal, código de sincronización por hogar, control de versiones para evitar sobrescribir cambios simultáneos y RLS. **La sincronización no está activada en el despliegue inicial** porque falta un proyecto Supabase del propietario, su configuración pública y la autorización explícita de usuarios. Consulta [SUPABASE_SETUP.md](SUPABASE_SETUP.md) para la activación. No subas contraseñas, claves `service_role` ni llaves secretas. Antes de vincular, utiliza «Exportar respaldo JSON». Para evitar pérdidas, los cambios simultáneos detienen la sincronización y requieren resolución manual.

## Acceso abierto sin invitaciones (v2.6)

Por decisión del propietario, la página de GitHub Pages se abre libremente **sin iniciar sesión, PIN o invitación**. Las funcionalidades de presupuesto, simulación y seguimiento de inversiones por activo/plataforma/unidades/moneda permanecen disponibles. Los datos personales se guardan en `localStorage` de cada navegador o aplicación instalada; **no** se sincronizan entre dispositivos ni se ponen a disposición de los visitantes. Para mover registros, exportar e importar un respaldo JSON desde «Mis datos».

El sitio ya no carga `cloud-config.js` ni `cloud-sync.js`, y `cloud-config.js` queda vaciado para desactivar también HTML antiguo que siga en caché. El esquema de Supabase queda archivado en el repositorio, pero la aplicación pública no lo utiliza. No se han eliminado ni cambiado las claves `localStorage` ni los registros privados existentes. **La instalación en la pantalla de inicio de iPhone puede utilizar almacenamiento independiente de Safari**: exporta e importa un respaldo para transferir registros y no elimines una instalación con datos sin respaldarla.
