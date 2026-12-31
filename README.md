# HERMES · SCADA 2.6 con control OTA

Panel web para supervisar un ESP32 con PZEM-004T, consultar el histórico y controlar el ventilador y el foco. La numeración del panel es independiente de la versión del firmware.

## Publicación

Coloca los 12 archivos juntos en la raíz publicada del sitio. Conserva los nombres y las extensiones. El punto de entrada es index.html. El panel carga Chart.js localmente y utiliza la API configurada en control.js e index.html. El archivo _headers contiene las cabeceras para alojamientos compatibles. Si el sitio está en un dominio diferente, comprueba que la API admita ese origen.

## Uso

1. En Configuración introduce la clave de operador en el navegador y pulsa Conectar y verificar. La clave se mantiene en memoria durante la sesión.
2. Comprueba que hay un informe reciente de la placa. Para solicitar mantenimiento cuando sea seguro detener el equipo, pulsa Parar y buscar OTA y confirma.
3. El panel envía una orden STOP mediante /api/orden. El firmware compatible revisa las versiones firmadas durante 15 minutos en reposo. Cada nueva orden STOP aceptada sin fallo puede abrir esta ventana. El botón normal de encendido puede activar las salidas.
4. La confirmación del servidor indica que registró la orden. Comprueba la versión instalada en el LCD del ESP32 después del reinicio. En el firmware v3 el LCD también muestra el estado WiFi y las consultas OTA.

## Alcance

Los servicios de medición, históricos y distribución de firmware se administran por separado. La página requiere el servicio HERMES existente. Mantén fuera del repositorio las claves, los archivos privados de Arduino, los binarios, el publicador y el Worker generado. El código web no contiene la clave de operador.

La licencia de Chart.js se encuentra en Chart-LICENSE.txt.

## Firmware v4

El SCADA presenta la versión instalada, la señal WiFi y el motivo de parada según el último informe de la placa. Al perder la conexión se desconoce el estado actual. El motivo queda en la memoria de la placa hasta otra parada o un reinicio. En Manual Placa los mandos locales siguen funcionando sin red tras seleccionar el modo. En Manual Panel se vigila la comunicación entre el ESP32 y la API. Antes de abandonar la sesión, pulsa Parar salidas y espera la confirmación. Los porcentajes son órdenes de salida.

## Diagnóstico V5
En SCADA con la placa en STOP, observar varios informes. La frecuencia procede del PZEM. El ESP32 cuenta los flancos ascendentes que pasan el filtro de la biblioteca. No es un osciloscopio. El intervalo se oculta al perder la señal. Los contadores resumen la última ventana y pueden diferir del estado instantáneo. Una lectura cero no identifica por sí sola el componente averiado. El diagnóstico requiere que el Worker SCADA conserve los campos de rep de la placa.
