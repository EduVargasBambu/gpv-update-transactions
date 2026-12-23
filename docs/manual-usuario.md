# Manual de usuario · Actualización masiva de transacciones

> Grupo Vallas · NetSuite · Versión del 23 dic 2026

## 1. Para qué sirve

Con algunos roles, al crear o editar una **factura de proveedor** o un **pago a proveedor**, el IVA no se reclasifica. Antes había que pedirle a TI que abriera y guardara cada transacción. Con esta herramienta lo haces tú: eliges las transacciones y el sistema las abre y las guarda por ti.

**Cómo saber si una transacción lo necesita:** abre la transacción y entra a **Impacto en GL**. Si en la columna **Script personalizado** no aparece ninguna línea de **NSLM | PLUG-IN | RECLASIFICACION IVA**, el IVA no se reclasificó.

![Impacto en GL sin líneas del plug-in: la columna Script personalizado está vacía](capturas/10-impacto-gl-error.png)

Cuando está bien, aparecen las líneas del plug-in. Por ejemplo, en un pago, el IVA pasa de *IVA acreditable 16% PROV* a *IVA acreditable pagado 16%*:

![Impacto en GL correcto: dos líneas de NSLM | PLUG-IN | RECLASIFICACION IVA](capturas/11-impacto-gl-correcto.png)

## 2. Entrar

Menú **Transacciones > Cuentas a pagar > GPV | Act. Transacciones**.

![Menú Transacciones > Cuentas a pagar con la opción GPV | Act. Transacciones](capturas/00-menu.png)

## 3. Buscar

![Pantalla de búsqueda con los filtros](capturas/01-busqueda.png)

| Filtro | ¿Obligatorio? | Notas |
|---|---|---|
| Tipo de transacción | Sí | Factura de proveedor o Pago a proveedor. Uno por búsqueda. |
| Fecha inicial y Fecha final | Sí | Fecha de la transacción. Vienen con el mes en curso (del día 1 a hoy). La inicial no puede ser posterior a la final. |
| Subsidiaria | Viene llena | Viene con la tuya; puedes elegir otra. |
| Proveedor | No | Para acotar a un solo proveedor. |

Da clic en **Buscar**. Si la búsqueda trae más de 500 transacciones, la pantalla te pide afinar los filtros: usa un rango de fechas más corto o elige un proveedor.

## 4. Elegir y mandar

Los resultados salen en dos pestañas:

- **Periodo abierto:** las que se pueden actualizar. Marca las que quieras (o usa **Marcar todo**) y da clic en **Actualizar seleccionadas**.
- **No disponibles:** su periodo contable está cerrado o bloqueado. No se pueden actualizar desde aquí; si alguna lo necesita, habla con Contabilidad para abrir el periodo.

![Pestaña Periodo abierto con casillas para marcar](capturas/02-resultados-abiertos.png)

![Pestaña No disponibles; en este ejemplo está vacía](capturas/03-no-disponibles.png)

Para cambiar los filtros, usa **Nueva búsqueda**.

## 5. Seguir el avance

Al mandar, se abre la pantalla de tu **solicitud**, con su número, el avance y el estado de cada transacción. Se recarga sola cada 10 segundos; también puedes dar clic en **Actualizar**, que solo recarga el avance; no vuelve a mandar las transacciones. Puedes cerrarla: el proceso sigue aunque no la tengas abierta.

![Solicitud en proceso: 50% de avance, 2 de 4 transacciones](capturas/04-solicitud-en-proceso.png)

![Solicitud terminada: todas las transacciones Actualizadas](capturas/05-solicitud-terminada.png)

| Estado de la solicitud | Qué significa |
|---|---|
| En cola | Se registró y está por empezar. |
| En proceso | Se están guardando las transacciones. |
| Terminada | Todas se actualizaron. |
| Terminada con errores | Algunas no se pudieron actualizar; el motivo está en la columna Error. |
| No se pudo iniciar | Había otra actualización en curso. Ver sección 7. |

| Estado de cada transacción | Qué significa |
|---|---|
| Pendiente | Todavía no se procesa. |
| Actualizada | Ya se guardó; el IVA debe aparecer reclasificado. |
| Error | No se pudo guardar; el motivo está en la columna Error (ver sección 7). |

Al terminar te llega un **correo** con el resumen y un enlace a la solicitud.

![Correo con el resumen de la solicitud: total, actualizadas y con error](capturas/06-correo.png)

## 6. Comprobar

Abre una o dos de las transacciones actualizadas y revisa su **Impacto en GL**: ya deben aparecer las líneas de NSLM | PLUG-IN | RECLASIFICACION IVA (sección 1).

## 7. Preguntas frecuentes

**No aparece mi transacción en la búsqueda.**
- Revisa el tipo, las fechas, la subsidiaria y el proveedor.
- Puede estar en otra solicitud que todavía no termina: aparecerá cuando termine.
- Si su periodo está cerrado o bloqueado, aparece en la pestaña **No disponibles**, no en Periodo abierto.

**Mi solicitud dice "No se pudo iniciar".**
Alguien más estaba actualizando transacciones en ese momento. Espera unos minutos y haz una **Nueva búsqueda**: tus transacciones vuelven a aparecer y las puedes mandar otra vez.

**Una transacción quedó en Error.**
Lee el mensaje en la columna Error (también viene en el correo). Normalmente es un dato que le falta a la transacción. Corrígelo y mándala en una nueva búsqueda. Si no entiendes el mensaje, mándaselo a TI.

> **Nota:** si corriges la transacción y la guardas tú, el IVA tampoco se reclasifica, porque tu rol es justo el que tiene el problema. Después de corregirla, búscala en esta herramienta y mándala otra vez.

**Cerré la pantalla y quiero ver mi solicitud.**
Usa el enlace del correo. Si todavía no llega, es que la solicitud no ha terminado.

**¿Cambia algo en mi transacción?**
No capturas ni cambias ningún dato. El sistema solo la abre y la guarda, como lo haría un administrador, para que se reclasifique el IVA.
