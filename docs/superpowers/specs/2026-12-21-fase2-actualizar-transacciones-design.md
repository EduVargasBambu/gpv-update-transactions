# Diseño — Fase 2: pantalla para actualizar transacciones

> v0.2 · 21 dic 2026 · Proyecto SDF `GPV - Actualizacion Transacciones Masivo` (Account Customization, Grupo Vallas).
> Convenciones: las de `SDF NS-Slack/Gpo_Vallas_NS_to_Slack/CONVENTIONS.md` (prefijo `_gpv_`, IDs en inglés, textos de usuario en español, SuiteScript 2.1).

## 1. Por qué

Cuando ciertos roles crean o editan una transacción, el plug-in de impuestos no corre bien. Si un administrador la abre y la guarda, sale bien. La fase 1 (ya desplegada) es un Map/Reduce con IDs fijos que abre y guarda cada transacción. La fase 2 da a los usuarios una pantalla para hacerlo ellos mismos.

## 2. Objetivos

- El usuario filtra, elige transacciones y las manda a actualizar.
- Ve el avance en porcentaje y el resultado por transacción, y recibe un correo al terminar.
- Queda registro de quién pidió actualizar qué transacción (las notas del sistema no lo muestran porque guarda el Map/Reduce).

**No objetivos:** detectar si a una transacción le faltan impuestos; actualizar transacciones en periodos cerrados o bloqueados; paginar; programar ejecuciones.

**Sería un fracaso si:** una transacción se manda dos veces al mismo tiempo. (Ver o mandar transacciones de otra subsidiaria era un antiobjetivo; el 22 dic 2026 Pepe decidió que la subsidiaria se pueda elegir.)

## 3. Enfoques considerados

| Decisión | Opciones | Elegida |
|---|---|---|
| Rol del Suitelet | (a) rol del usuario; (b) Execute As Administrator + subsidiaria del empleado | **(b)**, decisión de Pepe: los roles personalizados pueden no tener permiso de buscar las transacciones ni de crear los registros. `runasrole` ADMINISTRATOR ya se usa en esta cuenta (NS-Slack). |
| Cómo recibe el MR qué guardar | (a) lista de IDs en un parámetro; (b) ID de la solicitud y lee sus líneas | **(b)**: sin límite de tamaño de parámetro, y la solicitud ya es la bitácora. |
| Porcentaje | (a) campo en el encabezado que actualiza cada `map`; (b) contar líneas procesadas | **(b)**: los `map` en paralelo chocarían al escribir el mismo encabezado. |
| Muchos resultados | (a) una lista con tope de 500; (b) paginar guardando la selección; (c) paginar y enviar por página | **(a)**: con tipo y fechas obligatorios casi nunca se alcanza. |
| Crear las líneas | (a) un guardado por línea; (b) líneas hijas en un solo guardado del padre | **(b)**: un guardado de gobernanza, todo o nada. |

**Riesgo aceptado con (b) del rol:** como Admin, la búsqueda solo respeta la subsidiaria; no las restricciones de departamento, clase, ubicación o tipo del rol. Si un rol tiene varias subsidiarias, solo ve la de su empleado.

## 4. Datos

**`customrecord_gpv_upd_request` — GPV - Solicitud de actualización**

| Campo | Tipo | Notas |
|---|---|---|
| `custrecord_gpv_ur_requester` | Empleado | Quien la pidió |
| `custrecord_gpv_ur_subsidiary` | Subsidiaria | La del empleado al pedirla |
| `custrecord_gpv_ur_tran_type` | Texto | Clave del tipo (`VendBill`, `VendPymt`) |
| `custrecord_gpv_ur_status` | Lista `customlist_gpv_ur_status` | En cola · En proceso · Terminada · Terminada con errores · No se pudo iniciar |
| `custrecord_gpv_ur_task_id` | Texto | ID de la tarea del MR |
| `custrecord_gpv_ur_total` / `_saved` / `_failed` | Entero | `_saved` y `_failed` los escribe `summarize` |
| `custrecord_gpv_ur_filters` | Área de texto | Filtros usados |

**`customrecord_gpv_upd_request_line` — GPV - Línea de solicitud** (edición en línea activada, para agregarla desde el padre)

| Campo | Tipo | Notas |
|---|---|---|
| `custrecord_gpv_ul_request` | Solicitud, **es padre** | |
| `custrecord_gpv_ul_transaction` | Transacción | |
| `custrecord_gpv_ul_status` | Lista `customlist_gpv_ul_status` | Pendiente · Actualizada · Error |
| `custrecord_gpv_ul_error` | Área de texto | Nombre y mensaje del error |

## 5. Flujo del Suitelet (`customscript_gpv_update_tran_sl`, como Administrator)

1. **Búsqueda (GET):** Tipo de transacción (obligatorio, una opción), Fecha inicial y final (obligatorias, del día 1 del mes a hoy), Subsidiaria (del empleado, solo lectura), Proveedor (opcional). Botón **Buscar**.
2. **Resultados (POST `action=search`):** filtros en solo lectura, botón **Nueva búsqueda** (regresa con los filtros precargados) y dos subfichas:
   - **Periodo abierto:** casilla, `addMarkAllButtons()` y botón **Actualizar seleccionadas**.
   - **No disponibles:** periodo cerrado, todo bloqueado, o bloqueado para CxP (tipos de proveedor) / CxC (tipos de cliente). Solo lectura.
   - Se excluyen las transacciones que ya están en una línea Pendiente de una solicitud En cola o En proceso.
   - Si la búsqueda trae más de 500: no se muestran resultados y se pide afinar los filtros.
3. **Envío (POST `action=submit`):** el servidor vuelve a buscar los IDs marcados con las mismas reglas (subsidiaria elegida, tipo, periodo abierto, no en curso) y descarta los demás. Crea la solicitud con sus líneas hijas en un guardado, lanza el MR y redirige a la vista. Si el MR no se puede lanzar, la solicitud queda "No se pudo iniciar" y se avisa.
4. **Vista de la solicitud (GET `requestId`):** solo para el solicitante. Estado, porcentaje (líneas no Pendientes ÷ total) y tabla de líneas. Se recarga cada 10 s mientras esté En cola o En proceso.

La subsidiaria se elige en el formulario (decisión de Pepe, 22 dic 2026). Por defecto es la del empleado (`runtime.getCurrentUser().subsidiary`). Como el Suitelet corre como Administrator, cualquier usuario con acceso a la pantalla puede actualizar transacciones de cualquier subsidiaria: el control queda en quién está en la audiencia del Suitelet.

## 6. Map/Reduce (`customscript_gpv_update_tran_mr`)

- Parámetros: `custscript_gpv_upd_request_id` (lo pasa el Suitelet) y `custscript_gpv_upd_email_author` (empleado remitente, se captura en el despliegue).
- `getInputData`: pone la solicitud En proceso y regresa sus líneas Pendientes.
- `map`: abre y guarda la transacción con el tipo de la solicitud; marca **su** línea Actualizada o Error con el mensaje. Atrapa el error para que no detenga a las demás.
- `summarize`: cuenta líneas, cierra la solicitud (Terminada o Terminada con errores) y manda el correo al solicitante con totales, errores y enlace a la vista.
- La lista fija de IDs de la fase 1 desaparece: la fase 1 se hace ahora desde la pantalla.

## 7. Archivos

- `SuiteScripts/SL/gpv_update_tran_sl.js`, `SuiteScripts/MR/gpv_update_tran_mr.js`
- `SuiteScripts/Libs/gpv_update_tran_lib.js` (constantes y reglas puras) y `SuiteScripts/Libs/gpv_list_lib.js` (copiado de NS-Slack)
- `SuiteScripts/Libs/gpv_update_tran_search_lib.js` (búsquedas del Suitelet) y `SuiteScripts/Libs/gpv_update_tran_form_lib.js` (formularios del Suitelet)
- `Objects/Lists`, `Objects/Records`, `Objects/Scripts/SL`, `Objects/Scripts/MR`
- `__tests__/gpv_update_tran_lib.check.js`: prueba de las reglas puras con Node, sin dependencias

## 8. Decisiones mías (revisar)

- Tipos: Factura de proveedor y Pago a proveedor, en una constante fácil de ampliar.
- Recarga cada 10 s. Sin pantalla de "mis solicitudes": se llega por la redirección y el enlace del correo.
- Audiencia del Suitelet vacía en el XML: los roles se agregan en NetSuite.
- `task.create` sin `deploymentId`; si NetSuite no acepta, se crea un segundo despliegue.

## 9. Por verificar al desplegar

1. Que la Línea se pueda agregar desde la sublista `recmach` del padre (edición en línea activada) y que el guardado con 500 líneas no se acerque a los límites.
2. Que `runtime.getCurrentUser()` devuelva al usuario real y su subsidiaria con el Suitelet como Administrator.
3. Los campos del periodo en la búsqueda (`accountingperiod.closed`, `aplocked`, `arlocked`, `alllocked`).
4. `task.create` sin `deploymentId` con el MR ocupado.
