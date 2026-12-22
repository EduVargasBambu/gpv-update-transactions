# GPV · Actualización masiva de transacciones

Con algunos roles personalizados de Grupo Vallas, el plug-in de impuestos no corre bien al crear o editar una transacción. Si un administrador la abre y la guarda, se corrige. Esta herramienta permite que el usuario elija las transacciones afectadas y las mande a abrir y guardar con permisos de administrador, sin pedírselo a TI.

Desarrollado por **Bambú Tech Services** (Eduardo Vargas).

Proyecto **SDF Account Customization** (un solo cliente), SuiteScript 2.1.

## Cómo funciona

```
Suitelet (corre como Administrator)
  Filtros: tipo · fecha inicial y final · subsidiaria · proveedor (opcional)
    └─ Buscar ─► Periodo abierto (n)      ─► el usuario marca ─► Actualizar seleccionadas
               └► No disponibles (n)        (periodo cerrado o bloqueado: solo se muestran)

Actualizar seleccionadas
  Revalida en el servidor ─► crea la Solicitud con sus líneas (un guardado) ─► lanza el Map/Reduce
                          └► abre la vista de la solicitud: avance %, estado por transacción

Map/Reduce
  map: abre y guarda cada transacción (load + save) ─► línea Actualizada o Error con el mensaje
  summarize: cierra la solicitud (Completada / Completada con errores) ─► correo al solicitante
```

Reglas principales:

- Tipos de transacción: **factura de proveedor** y **pago a proveedor**. Tipo y fechas son obligatorios.
- La subsidiaria se elige en la pantalla; por defecto es la del empleado. El Suitelet está abierto a **todos los roles** y corre como Administrator, así que cualquier usuario puede actualizar transacciones de cualquier subsidiaria. Es intencional (decisión del 22 dic 2026).
- **No disponibles**: periodo cerrado, bloqueado por completo o bloqueado para CxP. No se pueden guardar ni como Administrador.
- Máximo **500** resultados por búsqueda; si hay más, se pide afinar los filtros.
- Una transacción que ya está en una solicitud en curso no vuelve a aparecer hasta que esta termine.
- Se guarda con `load` + `save` completo, no con `submitFields`, para que corran los User Event del plug-in.
- Un error en una transacción no detiene a las demás: queda en su línea y en el correo.

## Estructura

```
src/
  Objects/
    Lists/        estado de la solicitud y estado de la línea
    Records/      Solicitud (customrecord_gpv_upd_request) y Línea (customrecord_gpv_upd_request_line)
    Scripts/SL/   Suitelet con su deployment (runasrole ADMINISTRATOR)
    Scripts/MR/   Map/Reduce con su deployment y parámetros
  FileCabinet/SuiteScripts/
    SL/           gpv_update_tran_sl.js      pantalla: rutas GET/POST, crea la solicitud, lanza el MR
    MR/           gpv_update_tran_mr.js      abre y guarda, registra resultados, manda el correo
    Libs/
      gpv_update_tran_lib.js          reglas puras: tipos, periodos, filtros, IDs de objetos
      gpv_update_tran_search_lib.js   búsquedas de transacciones y solicitudes
      gpv_update_tran_form_lib.js     formularios del Suitelet
      gpv_update_tran_email_lib.js    plantilla HTML del correo
      gpv_list_lib.js                 ID interno de un valor de lista por su scriptid
__tests__/        pruebas con Node (assert), sin dependencias
docs/
  superpowers/specs/   documento de diseño
  disenos/             vistas previas del correo y su generador
```

## Configuración

| Qué | Dónde | Valor |
|---|---|---|
| Remitente del correo | Parámetro `custscript_gpv_upd_email_author` del MR | Empleado sin acceso (15029 por defecto). Si está vacío, no se manda correo. |
| Solicitud a procesar | Parámetro `custscript_gpv_upd_request_id` del MR | Lo pasa el Suitelet en cada ejecución; en el despliegue queda vacío. |
| Quién puede usarlo | Audiencia del deployment del Suitelet | Todos los roles y empleados (`allroles` y `allemployees` en T), a propósito. |

Para reintentar una solicitud que quedó en "No se pudo iniciar", ejecutar el MR a mano con su ID en el parámetro de la solicitud: procesa solo las líneas Pendientes.

## Desarrollo

Requisitos: Node 22 y la extensión SuiteCloud de VS Code.

```bash
node __tests__/gpv_update_tran_lib.check.js         # reglas: periodos, filtros, subsidiaria
node __tests__/gpv_update_tran_email_lib.check.js   # plantilla del correo
node docs/disenos/generar-correo.js                 # regenera las vistas previas del correo
```

Validación y despliegue con la extensión SuiteCloud de VS Code (**Validate Project** y **Deploy Project**). `project.json` no se versiona: cada quien apunta a su propia autenticación.

Notas para quien edite el código:

- En `form.addButton`, NetSuite agrega `()` al `functionName`: debe ser una expresión de función, por ejemplo `(function(){window.location.href="...";})`.
- Los campos INLINE no se envían en el POST: los filtros de la pantalla de resultados viajan en campos ocultos `custpage_h_*`.
- Los valores de lista se resuelven por scriptid con `gpv_list_lib.getValueId`, no por ID interno.

## Pendientes

- Probar una solicitud cercana a 500 transacciones y el caso de lanzar una solicitud con el MR ocupado.
- Definir el menú del Suitelet (Cuentas a pagar, o Finanzas si se agregan tipos de CxC).
- Documentación técnica y manual de usuario.
