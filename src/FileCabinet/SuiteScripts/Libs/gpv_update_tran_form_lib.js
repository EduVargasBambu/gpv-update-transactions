/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 * @description Formularios del Suitelet de actualización: búsqueda, resultados y vista de la solicitud.
 */
define(['N/ui/serverWidget', 'N/ui/message', 'N/url', 'N/format', './gpv_update_tran_lib'], (serverWidget, message, url, format, lib) => {
  const { Script, TRANSACTION_TYPES } = lib;
  const TITLE = 'GPV - Actualizar transacciones';
  const { INLINE, HIDDEN } = serverWidget.FieldDisplayType;

  const suiteletUrl = (params) => url.resolveScript({ scriptId: Script.SUITELET, deploymentId: Script.SUITELET_DEPLOY, params });
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const fromDate = (d) => format.format({ value: d, type: format.Type.DATE });
  const recordLink = (recordType, id, text) =>
    recordType ? `<a href="${url.resolveRecord({ recordType, recordId: id })}" target="_blank">${escapeHtml(text)}</a>` : escapeHtml(text);

  const hiddenField = (form, id, value) => {
    const f = form.addField({ id, type: serverWidget.FieldType.TEXT, label: id });
    f.updateDisplayType({ displayType: HIDDEN });
    f.defaultValue = value || '';
  };

  const newForm = (title, msg) => {
    const form = serverWidget.createForm({ title });
    if (msg) form.addPageInitMessage(msg);
    return form;
  };

  const addFilterFields = (form, f, subsidiary, readOnly) => {
    const type = form.addField({ id: 'custpage_type', type: serverWidget.FieldType.SELECT, label: 'Tipo de transacción' });
    type.addSelectOption({ value: '', text: '' });
    Object.keys(TRANSACTION_TYPES).forEach((k) => type.addSelectOption({ value: k, text: TRANSACTION_TYPES[k].label }));
    const today = new Date();
    const start = form.addField({ id: 'custpage_start', type: serverWidget.FieldType.DATE, label: 'Fecha inicial' });
    const end = form.addField({ id: 'custpage_end', type: serverWidget.FieldType.DATE, label: 'Fecha final' });
    const sub = form.addField({ id: 'custpage_subsidiary', type: serverWidget.FieldType.SELECT, label: 'Subsidiaria', source: 'subsidiary' });
    const vendor = form.addField({ id: 'custpage_vendor', type: serverWidget.FieldType.SELECT, label: 'Proveedor', source: 'vendor' });

    type.defaultValue = f.typeKey || '';
    start.defaultValue = f.start || fromDate(new Date(today.getFullYear(), today.getMonth(), 1));
    end.defaultValue = f.end || fromDate(today);
    sub.defaultValue = String(subsidiary);
    vendor.defaultValue = f.vendor || '';
    if (readOnly) {
      [type, start, end, sub, vendor].forEach((fld) => fld.updateDisplayType({ displayType: INLINE }));
      // Inline fields are not posted back: carry the values in hidden fields.
      hiddenField(form, 'custpage_h_type', f.typeKey);
      hiddenField(form, 'custpage_h_start', f.start);
      hiddenField(form, 'custpage_h_end', f.end);
      hiddenField(form, 'custpage_h_vendor', f.vendor);
      hiddenField(form, 'custpage_h_subsidiary', subsidiary);
    } else {
      [type, start, end, sub].forEach((fld) => (fld.isMandatory = true));
    }
  };

  const addNewSearchButton = (form, f) =>
    form.addButton({
      id: 'custpage_new_search',
      label: 'Nueva búsqueda',
      // NetSuite appends "()" to functionName, so it must be a function expression.
      functionName: `(function(){window.location.href=${JSON.stringify(
        suiteletUrl({
          custpage_type: f.typeKey || '',
          custpage_start: f.start || '',
          custpage_end: f.end || '',
          custpage_vendor: f.vendor || '',
          custpage_subsidiary: f.subsidiary || '',
        }),
      )};})`,
    });

  const addRowsSublist = (form, { id, label, tab, rows, recordType, selectable }) => {
    const sub = form.addSublist({ id, type: serverWidget.SublistType.LIST, label, tab });
    if (selectable) {
      sub.addField({ id: 'custpage_select', type: serverWidget.FieldType.CHECKBOX, label: 'Actualizar' });
      sub.addField({ id: 'custpage_id', type: serverWidget.FieldType.TEXT, label: 'ID' }).updateDisplayType({ displayType: HIDDEN });
    }
    [['custpage_tranid', 'Número'], ['custpage_date', 'Fecha'], ['custpage_entity', 'Proveedor'], ['custpage_amount', 'Monto'], ['custpage_period', 'Periodo']].forEach(([fid, fl]) =>
      sub.addField({ id: fid, type: serverWidget.FieldType.TEXT, label: fl }),
    );
    rows.forEach((r, line) => {
      const values = {
        custpage_id: selectable ? r.id : '',
        custpage_tranid: recordLink(recordType, r.id, r.tranid),
        custpage_date: r.date,
        custpage_entity: escapeHtml(r.entity || ''),
        custpage_amount: r.amount,
        custpage_period: escapeHtml(r.periodName || ''),
      };
      Object.entries(values).forEach(([fid, value]) => {
        if (value !== '' && value !== null && value !== undefined) sub.setSublistValue({ id: fid, line, value: String(value) });
      });
    });
    if (selectable && rows.length) sub.addMarkAllButtons();
  };

  /** Filters form. `errorText` shows an error banner. */
  const buildSearchForm = (f, subsidiary, errorText) => {
    const form = newForm(TITLE, errorText && { type: message.Type.ERROR, title: 'Revisa la búsqueda', message: errorText });
    hiddenField(form, 'custpage_action', 'search');
    addFilterFields(form, f, subsidiary, false);
    form.addSubmitButton({ label: 'Buscar' });
    return form;
  };

  /** Results form with the two tabs. `warningText` shows a warning banner. */
  const buildResultsForm = (f, subsidiary, { open, unavailable }, warningText) => {
    const form = newForm(TITLE, warningText && { type: message.Type.WARNING, title: 'Atención', message: warningText });
    hiddenField(form, 'custpage_action', 'submit');
    addFilterFields(form, f, subsidiary, true);
    const recordType = TRANSACTION_TYPES[f.typeKey].recordType;
    form.addTab({ id: 'custpage_tab_open', label: `Periodo abierto (${open.length})` });
    form.addTab({ id: 'custpage_tab_unavailable', label: `No disponibles (${unavailable.length})` });
    addRowsSublist(form, { id: 'custpage_open', label: 'Periodo abierto', tab: 'custpage_tab_open', rows: open, recordType, selectable: true });
    addRowsSublist(form, {
      id: 'custpage_unavailable',
      label: 'Periodo cerrado o bloqueado: no se pueden actualizar',
      tab: 'custpage_tab_unavailable',
      rows: unavailable,
      recordType,
      selectable: false,
    });
    if (open.length) form.addSubmitButton({ label: 'Actualizar seleccionadas' });
    addNewSearchButton(form, f);
    return form;
  };

  /** Request view. `request` is null when it doesn't exist or isn't the user's. */
  const buildRequestForm = (id, request, lines) => {
    if (!request) {
      const form = newForm(TITLE, { type: message.Type.ERROR, title: 'Sin acceso', message: 'No existe la solicitud o no es tuya.' });
      addNewSearchButton(form, {});
      return form;
    }
    const form = newForm(
      `${TITLE} · Solicitud #${id}`,
      request.notStarted && { type: message.Type.WARNING, title: 'No se pudo iniciar', message: 'Hay otra actualización en curso. Intenta de nuevo en unos minutos con una nueva búsqueda.' },
    );
    const processed = lines.filter((l) => l.processed).length;
    const info = (fid, label, value) => {
      const fld = form.addField({ id: fid, type: serverWidget.FieldType.TEXT, label });
      fld.updateDisplayType({ displayType: INLINE });
      fld.defaultValue = value;
    };
    info('custpage_status', 'Estado', request.statusText);
    info('custpage_progress', 'Avance', `${lib.percent(processed, lines.length)}% (${processed} de ${lines.length})`);
    info('custpage_filters', 'Filtros', request.filters);

    const recordType = TRANSACTION_TYPES[request.typeKey] && TRANSACTION_TYPES[request.typeKey].recordType;
    const sub = form.addSublist({ id: 'custpage_lines', type: serverWidget.SublistType.STATICLIST, label: 'Transacciones' });
    sub.addField({ id: 'custpage_tran', type: serverWidget.FieldType.TEXT, label: 'Transacción' });
    sub.addField({ id: 'custpage_line_status', type: serverWidget.FieldType.TEXT, label: 'Estado' });
    sub.addField({ id: 'custpage_error', type: serverWidget.FieldType.TEXTAREA, label: 'Error' });
    lines.forEach((l, line) => {
      sub.setSublistValue({ id: 'custpage_tran', line, value: recordLink(recordType, l.tranId, l.tran || l.tranId) });
      if (l.status) sub.setSublistValue({ id: 'custpage_line_status', line, value: l.status });
      if (l.error) sub.setSublistValue({ id: 'custpage_error', line, value: l.error });
    });

    if (request.running) {
      const reload = form.addField({ id: 'custpage_reload', type: serverWidget.FieldType.INLINEHTML, label: 'reload' });
      reload.defaultValue = '<script>setTimeout(function(){window.location.reload();},10000);</script>';
    }
    form.addButton({ id: 'custpage_refresh', label: 'Actualizar', functionName: '(function(){window.location.reload();})' });
    addNewSearchButton(form, {});
    return form;
  };

  return { buildSearchForm, buildResultsForm, buildRequestForm };
});
