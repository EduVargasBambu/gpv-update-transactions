# Actualización masiva de transacciones — Documentación técnica

> Creado el 22 dic 2026. Se actualiza al cerrar cada pieza.

> Desarrollado por **Bambú Tech Services**, Eduardo Vargas. Repositorio: `https://github.com/EduVargasBambu/gpv-update-transactions`.

## 1. Propósito

Con algunos roles personalizados (al menos Gerente de Contabilidad), el plug-in de impuestos instalado no corre bien al crear o editar una factura o un pago a proveedor. Si un administrador abre y guarda la misma transacción, se corrige. La herramienta deja que el usuario elija las transacciones afectadas y las mande a abrir y guardar con permisos de administrador, sin pedírselo a TI.

- **Fase 1 (ya desplegada):** un Map/Reduce con IDs fijos en el código, para corregir unas 30 transacciones a mano.
- **Fase 2 (este documento):** pantalla para el usuario + el mismo Map/Reduce, ahora alimentado por una solicitud. El Map/Reduce ya no tiene IDs fijos.

## 2. Arquitectura

- **Tipo de proyecto:** SDF Account Customization (un solo cliente), SuiteScript 2.1.
- **Suitelet** (pantalla) que corre como **Administrador**: busca, crea la solicitud y lanza el Map/Reduce.
- **Map/Reduce** (ejecuta como Administrador, como todo MR) que abre y guarda cada transacción y registra el resultado.
- **Solicitud + Líneas** (registros personalizados): la bitácora de quién pidió actualizar qué y con qué resultado. Las notas del sistema de la transacción no lo muestran, porque quien guarda es el Map/Reduce.
- **Reglas puras** en `gpv_update_tran_lib.js` y `gpv_update_tran_email_lib.js` (sin módulos `N/*`), probadas con Node fuera de NetSuite.

## 3. Flujo

```
Transacciones > Cuentas a pagar > GPV | Act. Transacciones
  └─ Suitelet GET: filtros (tipo, fechas, subsidiaria, proveedor)
       └─ POST action=search: búsqueda ─► pestañas "Periodo abierto" y "No disponibles"
            └─ POST action=submit: revalida ─► crea Solicitud + Líneas (1 guardado) ─► task.create(MR)
                 └─ redirect ?requestId=N: vista de avance (recarga sola cada 10 s mientras corre)

Map/Reduce
  getInputData: solicitud En proceso ─► líneas Pendientes
  map:          load + save de la transacción ─► línea Actualizada o Error (con mensaje)
  summarize:    cuenta ─► Terminada / Terminada con errores ─► correo al solicitante
```

![Menú](capturas/00-menu.png)

### Reglas

- **Tipos:** factura de proveedor (`VendBill`) y pago a proveedor (`VendPymt`), uno por búsqueda. Tipo, fecha inicial y fecha final son obligatorios; la inicial no puede ser posterior a la final.
- **Subsidiaria:** se elige en la pantalla; por defecto, la del empleado (`runtime.getCurrentUser().subsidiary`). Cualquier usuario puede elegir cualquiera (decisión del 22 dic, ver sección 7).
- **No disponibles:** periodo cerrado, bloqueado por completo, o bloqueado para CxP en tipos de CxP (y para CxC en tipos de CxC, si se agregan). No se pueden guardar ni como Administrador, así que solo se muestran.
- **Tope de 500 resultados**, sin paginación. Si la búsqueda trae más, se regresa al formulario pidiendo afinar los filtros.
- **En curso:** una transacción con una línea Pendiente en una solicitud En cola o En proceso no aparece en la búsqueda hasta que esa solicitud termine. Evita mandarla dos veces al mismo tiempo.
- **Revalidación:** al enviar, el servidor vuelve a buscar solo los IDs marcados con los mismos filtros (subsidiaria, tipo, periodo, en curso) y descarta los demás. No se confía en lo que manda el navegador.
- **Vista de la solicitud:** solo la ve su solicitante. Otro usuario recibe "No existe la solicitud o no es tuya".

### Estados

| Solicitud (`customlist_gpv_ur_status`) | Cuándo |
|---|---|
| En cola | La crea el Suitelet |
| En proceso | Al empezar `getInputData` |
| Terminada | `summarize`, sin líneas con error |
| Terminada con errores | `summarize`, con al menos una línea en Error o sin procesar; también si falla `getInputData` |
| No se pudo iniciar | `task.create` falló (por ejemplo, el MR ya está corriendo) |

| Línea (`customlist_gpv_ul_status`) | Cuándo |
|---|---|
| Pendiente | Al crear la solicitud |
| Actualizada | `map` guardó la transacción |
| Error | `map` atrapó el error; el mensaje queda en la línea |

El **avance** de la pantalla es líneas no Pendientes ÷ total. Se calcula al vuelo, en lugar de guardar un porcentaje en la solicitud, para que los `map` en paralelo no choquen escribiendo el mismo registro.

## 4. Objetos SDF

### Registros personalizados

| Registro | Campos | Notas |
|---|---|---|
| `customrecord_gpv_upd_request` GPV - Solicitud de actualización | Solicitante, Subsidiaria, Tipo de transacción, Estado, ID de tarea, Total, Actualizadas, Con error, Filtros | Tipo guarda la clave (`VendBill`/`VendPymt`) |
| `customrecord_gpv_upd_request_line` GPV - Línea de solicitud | Solicitud (padre), Transacción, Estado, Error | `isparent` en Solicitud y edición en línea activada: las líneas se crean desde la sublista `recmachcustrecord_gpv_ul_request` del padre en un solo guardado |

![Registro de la solicitud con sus líneas](capturas/07-registro-solicitud.png)

### Listas

`customlist_gpv_ur_status` (estado de la solicitud) y `customlist_gpv_ul_status` (estado de la línea). El código resuelve cada valor por su scriptid (`val_gpv_*`) con `gpv_list_lib.getValueId`, nunca por ID interno.

### Scripts

| Script | Deployment | Configuración |
|---|---|---|
| `customscript_gpv_update_tran_sl` Suitelet | `customdeploy_gpv_update_tran_sl` | Ejecutar como **Administrador**; audiencia: todos los roles y empleados; vínculo en Transacciones > Cuentas a pagar ("GPV \| Act. Transacciones") |
| `customscript_gpv_update_tran_mr` Map/Reduce | `customdeploy_gpv_update_tran_mr` | No programado; límite de simultaneidad 1; búfer 1 |

![Despliegue del Suitelet](capturas/08-despliegue-sl.png)

### Parámetros del Map/Reduce

| Parámetro | Tipo | Uso |
|---|---|---|
| `custscript_gpv_upd_request_id` Solicitud | Texto | Lo pasa el Suitelet en `task.create` para cada ejecución. En el despliegue queda vacío. |
| `custscript_gpv_upd_email_author` Remitente del correo | Empleado | Valor por defecto 15029 (Mesa D Ayuda, sin acceso). Si está vacío, no se manda correo y solo se registra en el log. |

![Despliegue del Map/Reduce](capturas/09-despliegue-mr.png)

### Archivos

| Archivo | Responsabilidad |
|---|---|
| `SL/gpv_update_tran_sl.js` | Rutas GET/POST, validación de filtros, revalidación, creación de la solicitud y lanzamiento del MR |
| `MR/gpv_update_tran_mr.js` | Abrir y guardar, marcar líneas, cerrar la solicitud y mandar el correo |
| `Libs/gpv_update_tran_lib.js` | Constantes (IDs de objetos, tipos, tope), reglas de periodo, separación de resultados, validación de filtros, subsidiaria, porcentaje |
| `Libs/gpv_update_tran_search_lib.js` | Búsqueda de transacciones (con columnas del periodo), transacciones en curso, solicitud y líneas |
| `Libs/gpv_update_tran_form_lib.js` | Formularios: búsqueda, resultados y vista de la solicitud |
| `Libs/gpv_update_tran_email_lib.js` | Plantilla HTML del correo (asunto y cuerpo) |
| `Libs/gpv_list_lib.js` | ID interno de un valor de lista por su scriptid (copiado de NS-Slack) |

### 4.1 Búsqueda

`search_lib.findTransactions(typeKey, subsidiary, extraFilters)`:

1. Búsqueda de transacción con `mainline = T`, tipo, subsidiaria y los filtros extra (`trandate within`, `entity anyof` o, al revalidar, `internalid anyof`). Trae las columnas `closed`, `alllocked`, `aplocked` y `arlocked` del periodo contable (join `accountingperiod`).
2. Pide 501 filas; si llegan 501, regresa `tooMany`.
3. Quita las que están en una solicitud en curso y separa en `open` / `unavailable` con `lib.splitRows`.

### 4.2 Envío

`createRequest` crea la solicitud en modo dinámico, agrega una línea Pendiente por transacción con `selectNewLine`/`commitLine` sobre la sublista `recmach` y guarda una sola vez (todo o nada). Luego lanza el MR **sin `deploymentId`**, para que NetSuite tome un despliegue libre. Si `task.create` falla, la solicitud queda "No se pudo iniciar" y la pantalla lo avisa.

### 4.3 Map/Reduce

- La transacción se guarda con `record.load(...).save()`, **no** con `record.submitFields`. `submitFields` corre como edición en línea (XEDIT) y los User Event del plug-in pueden no dispararse.
- Las líneas sí se actualizan con `submitFields`: es un registro propio, solo cambian dos campos y no hay plug-in que disparar.
- Un error en una transacción se atrapa dentro de `map` y queda en su línea (`nombre: mensaje`, máximo 3900 caracteres). No detiene a las demás.
- Reintento: ejecutar el MR a mano con el ID en el parámetro Solicitud procesa solo las líneas que sigan Pendientes. Las que quedaron en Error no se reintentan; hay que mandarlas en una solicitud nueva.

### 4.4 Pantalla de avance

![Solicitud en proceso](capturas/04-solicitud-en-proceso.png)

Muestra estado, avance, filtros y una fila por transacción con enlace, estado y error. Mientras la solicitud está En cola o En proceso, se recarga sola cada 10 s; además tiene el botón **Actualizar** para recargar al momento.

### 4.5 Correo

`email_lib.build({ id, saved, failed, filters, link })` regresa `{ subject, body }`. El cuerpo es HTML con tablas y estilos en línea (lo único que respetan Outlook y Gmail), con la paleta de Grupo Vallas; el naranja de marca está oscurecido (`#b4541a`) para que el texto blanco del botón pase el contraste WCAG AA. Lista hasta 50 errores; si hay más, indica cuántos faltan. El enlace a la solicitud se arma con `url.resolveDomain` + `url.resolveScript`.

![Correo recibido](capturas/06-correo.png)

Vistas previas: `docs/disenos/`, regenerables con `node docs/disenos/generar-correo.js`.

## 5. Puesta en marcha (sandbox o PROD)

1. **Desplegar** con la extensión SuiteCloud de VS Code (**Validate Project** y **Deploy Project**). `project.json` no se versiona: apuntar a la autenticación del ambiente.
2. **Remitente:** confirmar que el empleado 15029 exista con ese ID en el ambiente. Abrir el despliegue del MR y verificar que **Remitente del correo** muestre al empleado; si no, capturarlo a mano.
3. **Vínculo de menú:** en el despliegue del Suitelet, pestaña Vínculos: Transacciones > Cuentas a pagar, etiqueta "GPV | Act. Transacciones". No está en el XML: hay que ponerlo en cada ambiente.
4. **Prueba de humo:** buscar facturas de un mes, mandar 2 o 3, ver el avance hasta Terminada y recibir el correo.
5. **Avisar** que el MR ya no tiene los IDs fijos de la fase 1.

## 6. Desarrollo

```bash
node __tests__/gpv_update_tran_lib.check.js         # periodos, separación, filtros, subsidiaria, porcentaje
node __tests__/gpv_update_tran_email_lib.check.js   # asunto, escapado y tope de errores del correo
node docs/disenos/generar-correo.js                 # vistas previas del correo
```

Trampas de NetSuite que ya costaron tiempo:

- **Botones sin Client Script:** `form.addButton` agrega `()` al `functionName`. Debe ser una expresión de función: `(function(){window.location.href="...";})`. Con una URL suelta da `TypeError: "..." is not a function`.
- **Campos INLINE no se envían** en el POST. Los filtros de la pantalla de resultados viajan en campos ocultos `custpage_h_*`.
- **Límites de nombres en SDF:** lista ≤ 30 caracteres, `recordname` de registro ≤ 40.
- Los scriptid de valores de lista regresan en mayúsculas desde NetSuite; `gpv_list_lib` lo resuelve.

## 7. Decisiones

| Decisión |
|---|
| El MR recibe el **ID de la solicitud**, no la lista de IDs de transacciones: sin límite de tamaño del parámetro, y la solicitud ya es la bitácora |
| Suitelet como **Administrador**: los roles personalizados pueden no tener permiso de buscar transacciones ni de crear los registros. Mismo patrón que NS-Slack |
| **Subsidiaria elegible por cualquier usuario** y audiencia en todos los roles (22 dic). Antes estaba fija a la del empleado; se abrió a propósito |
| Tipo **único** y fechas **obligatorias**, con **tope de 500 sin paginación**: con esos filtros casi nunca se alcanza, y paginar obligaba a guardar la selección entre páginas |
| Líneas como **registros hijos creados en un solo guardado** del padre (`recmach`): un guardado de gobernanza, todo o nada |
| Periodos cerrados o bloqueados se **muestran aparte** en lugar de mandarlos: darían error aun como Administrador |
| **Avance calculado** de las líneas, no guardado en la solicitud, para evitar choques entre `map` en paralelo |
| `load` + `save` completo para la transacción; `submitFields` solo para los registros propios |
| Plantilla del correo en **código** (librería), no como plantilla de correo de NetSuite: solo la edita el equipo de desarrollo, no depende de IDs por ambiente y se prueba fuera de NetSuite |
| Término de cara al usuario: **"Actualizada"**, no "Guardada". Los scriptid internos (`val_gpv_ul_saved`, `custrecord_gpv_ur_saved`) se quedaron igual para no romper lo desplegado |
| `task.create` **sin `deploymentId`**; si falla, la solicitud queda "No se pudo iniciar" en lugar de reintentar sola |

## 8. Pendientes y riesgos

- **Riesgo aceptado (22 dic):** el Suitelet ejecuta como Administrador con audiencia en todos los roles y subsidiaria elegible. Cualquier usuario puede abrir y guardar facturas y pagos a proveedor de cualquier subsidiaria (solo en periodos abiertos). No puede editar datos: solo dispara un guardado sin cambios.
- **Sin probar:** una solicitud cercana a 500 transacciones (gobernanza del guardado con 500 líneas) y lanzar una solicitud con el MR ocupado ("No se pudo iniciar").
- **Sin caso real con error:** el comportamiento con errores solo está probado con simulaciones y en la vista previa del correo.
- El campo **Tipo de transacción** de la solicitud muestra la clave interna (`VendBill`) en el registro.
- El **vínculo de menú** no está en el XML del despliegue: revisar que un Deploy Project no lo quite.
- Agregar tipos de CxC (facturas o pagos de cliente): basta con sumarlos a `TRANSACTION_TYPES` con `ledger: 'AR'`; la regla de periodo ya lo contempla.
