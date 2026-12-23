# Actualización masiva de transacciones — Documentación técnica

> Creado el 22 dic 2026. Última actualización: 23 dic 2026. Se actualiza al cerrar cada pieza.

> Desarrollado por **Bambú Tech Services**, Eduardo Vargas. Repositorio: `https://github.com/EduVargasBambu/gpv-update-transactions`.

### Glosario

| Término | Significado |
|---|---|
| SL / MR / UE | Suitelet, Map/Reduce y User Event (tipos de script de NetSuite) |
| CxP / CxC | Cuentas por pagar (proveedores) / cuentas por cobrar (clientes) |
| XEDIT | Contexto de edición en línea; lo usa `record.submitFields` |
| SDF | SuiteCloud Development Framework: el proyecto se despliega desde VS Code |
| Impacto en GL | Vista de NetSuite con las líneas contables de una transacción; la columna Script personalizado indica qué plug-in generó cada línea |
| Solicitud | Registro que agrupa las transacciones que un usuario mandó actualizar en un envío |
| NS-Slack | Otro proyecto SDF de Bambú para Grupo Vallas; de ahí se copió `gpv_list_lib` y el patrón de Suitelet como Administrador |

## 1. Propósito

Con algunos roles personalizados (al menos Gerente de Contabilidad), el plug-in de impuestos **NSLM | PLUG-IN | RECLASIFICACION IVA** no corre bien al crear o editar una factura o un pago a proveedor. Si un administrador abre y guarda la misma transacción, se corrige. La herramienta deja que el usuario elija las transacciones afectadas y las mande a abrir y guardar con permisos de administrador, sin pedírselo a TI.

**Síntoma y verificación.** El plug-in es de tipo *Plug-in de líneas de GL personalizadas* y agrega las líneas de reclasificación de IVA al asiento. Cuando no corre, el **Impacto en GL** de la transacción no tiene ninguna línea con NSLM | PLUG-IN | RECLASIFICACION IVA en la columna Script personalizado. Cuando corre, aparecen sus líneas; por ejemplo, en un pago, el IVA pasa de 10101201 IVA ACREDITABLE 16% PROV a 10101202 IVA ACREDITABLE PAGADO 16%.

![Impacto en GL de una factura sin líneas del plug-in: columna Script personalizado vacía](capturas/10-impacto-gl-error.png)

![Impacto en GL de un pago con dos líneas de NSLM | PLUG-IN | RECLASIFICACION IVA que reclasifican el IVA acreditable a IVA acreditable pagado](capturas/11-impacto-gl-correcto.png)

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
  getInputData: marca la solicitud En proceso ─► líneas Pendientes
  map:          load + save de la transacción ─► línea Actualizada o Error (con mensaje)
  summarize:    cuenta ─► Terminada / Terminada con errores ─► correo al solicitante
```

![Menú Transacciones > Cuentas a pagar con el vínculo "GPV | Act. Transacciones"](capturas/00-menu.png)

![Pantalla de búsqueda con los filtros tipo, fechas, subsidiaria y proveedor](capturas/01-busqueda.png)

![Resultados: pestaña "Periodo abierto" con casillas para marcar transacciones](capturas/02-resultados-abiertos.png)

![Resultados: pestaña "No disponibles" con transacciones de periodos cerrados o bloqueados](capturas/03-no-disponibles.png)

### Reglas

- **Tipos:** factura de proveedor (`VendBill`) y pago a proveedor (`VendPymt`), uno por búsqueda. Tipo, fecha inicial y fecha final son obligatorios; la inicial no puede ser posterior a la final.
- **Subsidiaria:** se elige en la pantalla; por defecto, la del empleado (`runtime.getCurrentUser().subsidiary`). Cualquier usuario puede elegir cualquiera (decisión del 22 dic 2026, ver sección 7).
- **Proveedor:** opcional; filtra por `entity`. Las fechas filtran por `trandate` (fecha de la transacción).
- **No disponibles:** periodo cerrado, bloqueado por completo, o bloqueado para CxP en tipos de CxP (y para CxC en tipos de CxC, si se agregan). No se pueden guardar ni como Administrador, así que solo se muestran.
- **Tope de 500 resultados**, sin paginación. Si la búsqueda trae más, se regresa al formulario pidiendo afinar los filtros.
- **En curso:** una transacción con una línea Pendiente en una solicitud En cola o En proceso no aparece en la búsqueda hasta que esa solicitud termine. Evita mandarla dos veces al mismo tiempo.
- **Revalidación:** al enviar, el servidor vuelve a buscar solo los IDs marcados (`internalid`) con la misma subsidiaria y tipo, y vuelve a aplicar las reglas de periodo y de en curso; descarta los que ya no cumplen. Las fechas y el proveedor no se revalidan. No se confía en lo que manda el navegador.
- **Vista de la solicitud:** solo la ve su solicitante. Otro usuario recibe "No existe la solicitud o no es tuya".

### Si una transacción no aparece

1. El tipo, las fechas (`trandate`), la subsidiaria o el proveedor no coinciden.
2. Ya está en una solicitud En cola o En proceso: aparece cuando esa termine.
3. Su periodo está cerrado o bloqueado: sí aparece, pero en la pestaña **No disponibles**.
4. La búsqueda pasó de 500 resultados: la pantalla regresa al formulario y pide afinar filtros.

### Estados

| Solicitud (`customlist_gpv_ur_status`) | Cuándo |
|---|---|
| En cola | La crea el Suitelet |
| En proceso | Al empezar `getInputData` |
| Terminada | `summarize`, sin líneas con error |
| Terminada con errores | `summarize`, con al menos una línea en Error o sin procesar; también si falla `getInputData` |
| No se pudo iniciar | `task.create` falló; la causa usual es que el MR ya está corriendo otra solicitud (ver sección 5.1) |

| Línea (`customlist_gpv_ul_status`) | Cuándo |
|---|---|
| Pendiente | Al crear la solicitud |
| Actualizada | `map` guardó la transacción |
| Error | `map` atrapó el error; el mensaje queda en la línea |

El **avance** de la pantalla es líneas no Pendientes ÷ total: las líneas en Error también cuentan como avanzadas. Se calcula al vuelo, en lugar de guardar un porcentaje en la solicitud, para que los `map` en paralelo no choquen escribiendo el mismo registro. Los campos Total, Actualizadas y Con error de la solicitud los escribe solo `summarize`, al final.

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
| `customscript_gpv_update_tran_sl` Suitelet | `customdeploy_gpv_update_tran_sl` | Ejecutar como **Administrador**; audiencia: todos los roles y empleados; vínculo en Transacciones > Cuentas a pagar ("GPV \| Act. Transacciones"), que no está en el XML y se agrega a mano (sección 5) |
| `customscript_gpv_update_tran_mr` Map/Reduce | `customdeploy_gpv_update_tran_mr` | No programado; límite de simultaneidad 1; búfer 1; nivel de registro Depurar (en PROD conviene Auditoría) |

Los dos scripts se llaman igual en NetSuite ("GPV - Actualizar transacciones"); se distinguen por el scriptid y el tipo.

![Despliegue del Suitelet: ejecutar como Administrador, audiencia en todos los roles y empleados, sin restringir subsidiarias](capturas/08-despliegue-sl.png)

### Parámetros del Map/Reduce

| Parámetro | Tipo | Uso |
|---|---|---|
| `custscript_gpv_upd_request_id` Solicitud | Texto | Lo pasa el Suitelet en `task.create` para cada ejecución. En el despliegue queda vacío. |
| `custscript_gpv_upd_email_author` Remitente del correo | Empleado | Valor por defecto 15029 (empleado genérico "Mesa D Ayuda"). Es solo el nombre con el que sale el correo; no necesita acceso a NetSuite para enviarlo. Si está vacío, no se manda correo y solo se registra en el log. |

![Despliegue del Map/Reduce: no programado, parámetros Solicitud y Remitente del correo](capturas/09-despliegue-mr.png)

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

`createRequest` crea la solicitud en modo dinámico, agrega una línea Pendiente por transacción con `selectNewLine`/`commitLine` sobre la sublista `recmach` y guarda una sola vez (todo o nada). Luego lanza el MR **sin `deploymentId`**, para que NetSuite tome un despliegue libre. Hoy hay **un solo despliegue con simultaneidad 1**: si otra solicitud está corriendo, `task.create` falla, la solicitud queda "No se pudo iniciar" y la pantalla lo avisa. Para permitir solicitudes simultáneas, crear más despliegues del MR; cada despliegue nuevo necesita su propio valor en Remitente del correo.

### 4.3 Map/Reduce

- La transacción se guarda con `record.load(...).save()`, **no** con `record.submitFields`. `submitFields` corre como edición en línea (XEDIT) y el plug-in (de líneas de GL personalizadas) NSLM | PLUG-IN | RECLASIFICACION IVA puede no dispararse. No se ha comprobado si XEDIT lo dispara; `load` + `save` reproduce lo que hace un administrador a mano, que es lo que se sabe que funciona.
- Las líneas sí se actualizan con `submitFields`: es un registro propio, solo cambian dos campos y no hay plug-in que disparar.
- Un error en una transacción se atrapa dentro de `map` y queda en su línea (`nombre: mensaje`, máximo 3900 caracteres). No detiene a las demás.
- Si el MR se interrumpe (gobernanza, caída), las líneas no procesadas siguen Pendientes y `summarize` cierra la solicitud como Terminada con errores.
- Reintento: ejecutar el MR a mano con el ID en el parámetro Solicitud procesa solo las líneas que sigan Pendientes (ver sección 5.1). Las que quedaron en Error no se reintentan; hay que mandarlas en una solicitud nueva.

### 4.4 Pantalla de avance

![Solicitud en proceso](capturas/04-solicitud-en-proceso.png)

Muestra estado, avance, filtros y una fila por transacción con enlace, estado y error. Mientras la solicitud está En cola o En proceso, se recarga sola cada 10 s; además tiene el botón **Actualizar** para recargar al momento. Para volver a una solicitud después de cerrar la pestaña, el usuario usa el enlace del correo; un administrador también la encuentra en la lista del registro GPV - Solicitud de actualización.

![Solicitud terminada con todas sus líneas Actualizadas](capturas/05-solicitud-terminada.png)

### 4.5 Correo

`email_lib.build({ id, saved, failed, filters, link })` regresa `{ subject, body }`. El cuerpo es HTML con tablas y estilos en línea (lo único que respetan Outlook y Gmail), con la paleta de Grupo Vallas; el naranja de marca está oscurecido (`#b4541a`) para que el texto blanco del botón pase el contraste WCAG AA. Lista hasta 50 errores; si hay más, indica cuántos faltan. El enlace a la solicitud se arma con `url.resolveDomain` + `url.resolveScript`.

![Correo recibido](capturas/06-correo.png)

Vistas previas: `docs/disenos/`, regenerables con `node docs/disenos/generar-correo.js`.

## 5. Puesta en marcha (sandbox o PROD)

**Prerrequisitos:** cuenta OneWorld con periodos contables; el plug-in NSLM | PLUG-IN | RECLASIFICACION IVA instalado; Node 22 para las pruebas; autenticación SuiteCloud del ambiente (en VS Code, **Set Up Account**, que genera `project.json`). El MR de la fase 1 es el mismo `customscript_gpv_update_tran_mr`: el deploy lo reemplaza.

1. **Desplegar** con la extensión SuiteCloud de VS Code (**Validate Project** y **Deploy Project**). `project.json` no se versiona. La audiencia del Suitelet (todos los roles y empleados) viene en el XML.
2. **Remitente:** confirmar que el empleado 15029 exista con ese ID en el ambiente. Abrir el despliegue del MR y verificar que **Remitente del correo** muestre al empleado; si no existe, elegir otro empleado sin acceso. Si se deja vacío, no se manda correo.
3. **Vínculo de menú:** en el despliegue del Suitelet, pestaña Vínculos: Transacciones > Cuentas a pagar, etiqueta "GPV | Act. Transacciones". No está en el XML: hay que ponerlo en cada ambiente y revisarlo después de cada Deploy Project; si desapareció, volver a agregarlo.
4. **Prueba de humo:** buscar facturas de un mes, mandar 2 o 3, ver el avance hasta Terminada, recibir el correo y abrir el Impacto en GL de una de ellas para confirmar que ya tiene las líneas del plug-in (sección 1).
5. **Avisar** a los usuarios de Contabilidad y a TI de Grupo Vallas que el MR ya no tiene los IDs fijos de la fase 1 y que la corrección ahora se pide desde la pantalla.

### 5.1 Operación y soporte

**Solicitud en "No se pudo iniciar".** Causa usual: el MR estaba corriendo otra solicitud. Dos salidas:

- **Más simple:** esperar a que termine la otra y hacer una búsqueda nueva. Las transacciones de la solicitud fallida ya no están bloqueadas, porque ese estado no cuenta como en curso.
- **Reprocesar la misma solicitud:** Personalización > Scripts > Despliegues de script > `customdeploy_gpv_update_tran_mr`, editar, capturar el ID de la solicitud en el parámetro **Solicitud**, **Guardar y ejecutar**, y al terminar vaciar el parámetro. `getInputData` acepta la solicitud en cualquier estado: la marca En proceso y toma solo las líneas Pendientes.

**Línea en Error.** El mensaje está en la línea y en el correo. Corregir la causa (por ejemplo, un dato obligatorio que falta en la transacción) y mandar la transacción en una solicitud nueva.

**Logs.** Personalización > Scripts > Estado de scripts Map/Reduce para ver la ejecución, y la pestaña Registro de ejecución del script para los `log` de cada etapa.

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

### 6.1 Extender a otros tipos

Para agregar tipos de CxC (facturas o pagos de cliente): sumarlos a `TRANSACTION_TYPES` en `Libs/gpv_update_tran_lib.js`, por ejemplo `CustInvc: { label: 'Factura de cliente', recordType: 'invoice', ledger: 'AR' }` (la regla de periodo ya contempla `AR`). Además: cambiar la etiqueta y la fuente del filtro "Proveedor" (`source: 'vendor'`) y la columna "Proveedor" en `form_lib`, revisar los textos del correo, mover el menú (hoy en Cuentas a pagar) y ampliar las pruebas.

## 7. Decisiones

| Decisión |
|---|
| El MR recibe el **ID de la solicitud**, no la lista de IDs de transacciones: sin límite de tamaño del parámetro, y la solicitud ya es la bitácora |
| Suitelet como **Administrador**: los roles personalizados pueden no tener permiso de buscar transacciones ni de crear los registros. Mismo patrón que NS-Slack |
| **Subsidiaria elegible por cualquier usuario** y audiencia en todos los roles (22 dic 2026). Antes estaba fija a la del empleado; se abrió a propósito |
| Tipo **único** y fechas **obligatorias**, con **tope de 500 sin paginación**: con esos filtros casi nunca se alcanza, y paginar obligaba a guardar la selección entre páginas |
| Líneas como **registros hijos creados en un solo guardado** del padre (`recmach`): un guardado de gobernanza, todo o nada |
| Periodos cerrados o bloqueados se **muestran aparte** en lugar de mandarlos: darían error aun como Administrador |
| **Avance calculado** de las líneas, no guardado en la solicitud, para evitar choques entre `map` en paralelo |
| `load` + `save` completo para la transacción; `submitFields` solo para los registros propios |
| Plantilla del correo en **código** (librería), no como plantilla de correo de NetSuite: solo la edita el equipo de desarrollo, no depende de IDs por ambiente y se prueba fuera de NetSuite |
| Término de cara al usuario: **"Actualizada"**, no "Guardada". Los scriptid internos (`val_gpv_ul_saved`, `custrecord_gpv_ur_saved`) se quedaron igual para no romper lo desplegado |
| `task.create` **sin `deploymentId`**; si falla, la solicitud queda "No se pudo iniciar" en lugar de reintentar sola |

## 8. Pendientes y riesgos

- **Riesgo aceptado (22 dic 2026), definición de desarrollo:** se abrió a todos los roles para que cualquier usuario afectado pueda corregir sus transacciones sin pedírselo a TI. El Suitelet ejecuta como Administrador con audiencia en todos los roles y subsidiaria elegible. Cualquier usuario puede abrir y guardar facturas y pagos a proveedor de cualquier subsidiaria (solo en periodos abiertos). No puede capturar datos, pero el guardado dispara el plug-in de impuestos, otros User Event y flujos de trabajo, que pueden recalcular impuestos o importes. Además, cualquier usuario puede ver en la búsqueda número, fecha, proveedor y monto de facturas y pagos de cualquier subsidiaria.
- **Sin probar:** una solicitud cercana a 500 transacciones (gobernanza del guardado con 500 líneas) y lanzar una solicitud con el MR ocupado ("No se pudo iniciar").
- **Sin caso real con error:** el comportamiento con errores solo está probado con simulaciones y en la vista previa del correo.
- El campo **Tipo de transacción** de la solicitud muestra la clave interna (`VendBill`) en el registro.
- El **vínculo de menú** no está en el XML del despliegue (ver sección 5, paso 3).
