# CLAUDE.md

Proyecto SDF (Account Customization, SuiteScript 2.1) de Grupo Vallas: un Suitelet y un Map/Reduce que abren y guardan como Administrador facturas y pagos a proveedor para que corra el plug-in de impuestos.

Antes de tocar código, lee:
- `README.md`: qué resuelve, flujo, reglas, estructura, configuración y notas de NetSuite.
- `docs/documentacion-tecnica.md`: objetos SDF, detalle por pantalla, decisiones, pendientes y riesgos.
- `docs/superpowers/specs/2026-12-21-fase2-actualizar-transacciones-design.md`: diseño original.

## Cómo trabajar aquí

- Responde en español.
- Pruebas: `node __tests__/gpv_update_tran_lib.check.js` y `node __tests__/gpv_update_tran_email_lib.check.js` (Node 22, sin dependencias).
- Validate y Deploy se hacen con la extensión SuiteCloud de VS Code; `project.json` no se versiona.
- No cambies scriptid de objetos ya desplegados.
- Al terminar una sesión con avances, **actualiza la bitácora de abajo** (fecha, qué se hizo, qué sigue).

## Bitácora

### 2026-12-21
- Diseño de la fase 2 (spec en `docs/superpowers/specs/`).

### 2026-12-22
- Implementada la fase 2 (commit `4bb4f2c`): Suitelet, Map/Reduce, registros, listas, librerías, correo y pruebas.
- README completo; se decidió que el Suitelet quede abierto a todos los roles (riesgo aceptado).
- Escrita `docs/documentacion-tecnica.md` con 10 capturas en `docs/capturas/`.

### 2026-12-23
- Se desactivó el plugin `claude-mem` (daba errores "hook failed" por falta de Bun).
- Se creó este `CLAUDE.md`; commit y push de `docs/` y `CLAUDE.md`.
- Prueba del lector (`doc-coauthoring`) sobre la documentación técnica y correcciones: glosario, nombre del plug-in (NSLM | PLUG-IN | RECLASIFICACION IVA), sección 5.1 Operación y soporte, prerrequisitos, causas de "no aparece", riesgo real del guardado y capturas faltantes.

- Manual de usuario en `docs/manual-usuario.md` con prueba del lector (punto de vista de CxP); el usuario lo pasa a PDF.
- El correo dice "Terminada" en lugar de "Completada", igual que la pantalla (falta Deploy).

## Siguiente paso

1. Deploy Project para publicar el cambio del correo y volver a tomar la captura 06.
2. Pruebas pendientes: solicitud cercana a 500 transacciones y lanzar con el MR ocupado.
3. Definir el menú del Suitelet y confirmar que Deploy Project no quite el vínculo de menú.
