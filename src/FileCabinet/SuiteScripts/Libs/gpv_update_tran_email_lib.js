/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 * @description Plantilla HTML del correo de resultado. Pura (sin N/*) para poder probarla fuera de NetSuite.
 * Tablas y estilos en línea: es lo único que respetan Outlook y Gmail.
 */
define([], () => {
  // Naranja de marca (#e07b39) oscurecido: con texto blanco no llega a 4.5:1 (WCAG AA).
  const C = { ink: '#3d3d3c', bg: '#f4f3f1', card: '#ffffff', line: '#e4e2de', muted: '#6b6a66', action: '#b4541a', ok: '#2e7d4f', warn: '#9a3412' };
  const FONT = "'Avenir Next','Nunito Sans',Arial,Helvetica,sans-serif";
  const MAX_ERRORS = 50;

  const esc = (t) => String(t === undefined || t === null ? '' : t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  const stat = (value, label, color) =>
    `<td width="33%" align="center" style="padding:16px 8px;border:1px solid ${C.line};border-radius:6px;">
      <div style="font:700 28px/1.1 ${FONT};color:${color};">${value}</div>
      <div style="font:400 12px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.5px;">${label}</div>
    </td>`;

  const errorTable = (failed) => {
    if (!failed.length) return '';
    const rows = failed
      .slice(0, MAX_ERRORS)
      .map(
        (l) => `<tr>
          <td valign="top" style="padding:8px 10px;border-top:1px solid ${C.line};font:600 13px/1.4 ${FONT};color:${C.ink};white-space:nowrap;">${esc(l.tran)}</td>
          <td valign="top" style="padding:8px 10px;border-top:1px solid ${C.line};font:400 13px/1.4 ${FONT};color:${C.ink};">${esc(l.error)}</td>
        </tr>`,
      )
      .join('');
    const more = failed.length > MAX_ERRORS ? `<p style="margin:8px 0 0;font:400 13px/1.4 ${FONT};color:${C.muted};">Y ${failed.length - MAX_ERRORS} más. Consúltalas en la solicitud.</p>` : '';
    return `<h2 style="margin:28px 0 8px;font:700 16px/1.3 ${FONT};color:${C.ink};">Transacciones con error</h2>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid ${C.line};">
        <tr>
          <th align="left" style="padding:8px 10px;background:${C.bg};font:700 12px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;">Transacción</th>
          <th align="left" style="padding:8px 10px;background:${C.bg};font:700 12px/1.4 ${FONT};color:${C.muted};text-transform:uppercase;">Error</th>
        </tr>${rows}
      </table>${more}`;
  };

  /**
   * @param {{id, saved:number, failed:{tran,error}[], filters?:string, link:string}} d
   * @returns {{subject:string, body:string}}
   */
  const build = ({ id, saved, failed, filters, link }) => {
    const total = saved + failed.length;
    const allOk = !failed.length;
    const badge = allOk
      ? { text: 'Completada', color: C.ok, intro: 'Todas las transacciones se actualizaron correctamente.' }
      : { text: 'Completada con errores', color: C.warn, intro: 'Algunas transacciones no se pudieron actualizar. Revisa el detalle abajo.' };

    const subject = allOk
      ? `Solicitud #${id} completada: ${saved} transacciones actualizadas`
      : `Solicitud #${id} con errores: ${saved} actualizadas, ${failed.length} con error`;

    const body = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${C.bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${C.card};border-radius:8px;overflow:hidden;">
      <tr><td style="background:${C.ink};padding:20px 28px;">
        <div style="font:700 13px/1.4 ${FONT};color:${C.bg};letter-spacing:1.5px;text-transform:uppercase;">Grupo Vallas</div>
        <div style="font:400 13px/1.4 ${FONT};color:#bdbcb8;">Actualización de transacciones</div>
      </td></tr>
      <tr><td style="padding:28px;">
        <span style="display:inline-block;padding:4px 10px;border-radius:12px;background:${badge.color};font:700 12px/1.4 ${FONT};color:#ffffff;">${badge.text}</span>
        <h1 style="margin:12px 0 6px;font:700 22px/1.3 ${FONT};color:${C.ink};">Tu solicitud #${esc(id)} terminó</h1>
        <p style="margin:0;font:400 15px/1.5 ${FONT};color:${C.ink};">${badge.intro}</p>
        ${filters ? `<p style="margin:8px 0 0;font:400 13px/1.5 ${FONT};color:${C.muted};">${esc(filters)}</p>` : ''}

        <table role="presentation" width="100%" cellpadding="0" cellspacing="8" style="margin-top:20px;border-collapse:separate;">
          <tr>${stat(total, 'Total', C.ink)}${stat(saved, 'Actualizadas', C.ok)}${stat(failed.length, 'Con error', failed.length ? C.warn : C.muted)}</tr>
        </table>

        ${errorTable(failed)}

        <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;">
          <tr><td style="background:${C.action};border-radius:6px;">
            <a href="${esc(link)}" style="display:inline-block;padding:12px 24px;font:700 14px/1 ${FONT};color:#ffffff;text-decoration:none;">Ver la solicitud</a>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:16px 28px;border-top:1px solid ${C.line};font:400 12px/1.5 ${FONT};color:${C.muted};">
        Correo automático de NetSuite. No respondas a este mensaje.
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
    return { subject, body };
  };

  return { build, MAX_ERRORS };
});
