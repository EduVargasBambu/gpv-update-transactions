/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 * @description Pantalla para que el usuario elija transacciones de su subsidiaria y las mande a abrir y guardar (MR).
 * Corre como Administrator: la subsidiaria se elige en el formulario; por defecto, la del empleado.
 */
define([
  'N/record',
  'N/runtime',
  'N/task',
  'N/redirect',
  'N/format',
  'N/log',
  '../Libs/gpv_update_tran_lib',
  '../Libs/gpv_list_lib',
  '../Libs/gpv_update_tran_search_lib',
  '../Libs/gpv_update_tran_form_lib',
], (record, runtime, task, redirect, format, log, lib, lists, searches, forms) => {
  const { Request, Line, RequestStatus, LineStatus, Script, TRANSACTION_TYPES, MAX_RESULTS } = lib;

  const toDate = (s) => (s ? format.parse({ value: s, type: format.Type.DATE }) : null);
  const readFilters = (p, user, prefix = 'custpage_') => ({
    typeKey: p[`${prefix}type`],
    start: p[`${prefix}start`],
    end: p[`${prefix}end`],
    vendor: p[`${prefix}vendor`] || '',
    subsidiary: lib.resolveSubsidiary(p[`${prefix}subsidiary`], user),
  });
  const searchForm = (f, user, errorText) => forms.buildSearchForm(f, f.subsidiary, errorText);

  const resultsPage = (f, user, warningText) => {
    const errors = lib.validateFilters({ typeKey: f.typeKey, startDate: toDate(f.start), endDate: toDate(f.end) });
    if (errors.length) return searchForm(f, user, errors.join(' '));
    const extra = [['trandate', 'within', f.start, f.end]];
    if (f.vendor) extra.push(['entity', 'anyof', f.vendor]);
    const found = searches.findTransactions(f.typeKey, f.subsidiary, extra);
    if (found.tooMany) {
      return searchForm(f, user, `La búsqueda trae más de ${MAX_RESULTS} transacciones. Afina los filtros (por ejemplo, un rango de fechas más corto o un proveedor).`);
    }
    return forms.buildResultsForm(f, f.subsidiary, found, warningText);
  };

  const selectedIds = (req) => {
    const ids = [];
    const count = req.getLineCount({ group: 'custpage_open' });
    for (let line = 0; line < count; line += 1) {
      if (req.getSublistValue({ group: 'custpage_open', name: 'custpage_select', line }) === 'T') {
        ids.push(req.getSublistValue({ group: 'custpage_open', name: 'custpage_id', line }));
      }
    }
    return ids.slice(0, MAX_RESULTS);
  };

  const createRequest = (f, user, rows) => {
    const statusId = (v) => lists.getValueId(RequestStatus.LIST, v);
    const req = record.create({ type: Request.TYPE, isDynamic: true });
    req.setValue({ fieldId: Request.REQUESTER, value: user.id });
    req.setValue({ fieldId: Request.SUBSIDIARY, value: f.subsidiary });
    req.setValue({ fieldId: Request.TRAN_TYPE, value: f.typeKey });
    req.setValue({ fieldId: Request.STATUS, value: statusId(RequestStatus.QUEUED) });
    req.setValue({ fieldId: Request.TOTAL, value: rows.length });
    req.setValue({
      fieldId: Request.FILTERS,
      value: `Tipo: ${TRANSACTION_TYPES[f.typeKey].label} · Fechas: ${f.start} a ${f.end}${f.vendor ? ` · Proveedor ID: ${f.vendor}` : ''}`,
    });
    const pendingId = lists.getValueId(LineStatus.LIST, LineStatus.PENDING);
    rows.forEach((r) => {
      req.selectNewLine({ sublistId: Line.SUBLIST });
      req.setCurrentSublistValue({ sublistId: Line.SUBLIST, fieldId: Line.TRANSACTION, value: r.id });
      req.setCurrentSublistValue({ sublistId: Line.SUBLIST, fieldId: Line.STATUS, value: pendingId });
      req.commitLine({ sublistId: Line.SUBLIST });
    });
    const requestId = req.save();

    try {
      // shortcut: sin deploymentId NetSuite toma un despliegue libre; si falla con el MR ocupado, agregar despliegues.
      const taskId = task.create({ taskType: task.TaskType.MAP_REDUCE, scriptId: Script.MAP_REDUCE, params: { [Script.PARAM_REQUEST_ID]: requestId } }).submit();
      record.submitFields({ type: Request.TYPE, id: requestId, values: { [Request.TASK_ID]: taskId } });
    } catch (e) {
      log.error({ title: `No se pudo iniciar la solicitud ${requestId}`, details: e });
      record.submitFields({ type: Request.TYPE, id: requestId, values: { [Request.STATUS]: statusId(RequestStatus.NOT_STARTED) } });
    }
    return requestId;
  };

  /** Returns { page } to render or { requestId } to redirect to. */
  const submit = (req, user) => {
    const f = readFilters(req.parameters, user, 'custpage_h_');
    if (!TRANSACTION_TYPES[f.typeKey]) return { page: searchForm(f, user, 'Elige un tipo de transacción.') };
    const ids = selectedIds(req);
    if (!ids.length) return { page: resultsPage(f, user, 'No seleccionaste transacciones.') };
    // Revalidate on the server: same subsidiary, type, open period and not in a running request.
    const { open } = searches.findTransactions(f.typeKey, f.subsidiary, [['internalid', 'anyof', ids]]);
    if (!open.length) return { page: resultsPage(f, user, 'Ninguna de las transacciones seleccionadas se puede actualizar.') };
    return { requestId: createRequest(f, user, open) };
  };

  const requestPage = (id, user) => {
    const request = searches.getRequest(id);
    const mine = request && request.requester === String(user.id);
    return forms.buildRequestForm(id, mine ? request : null, mine ? searches.getRequestLines(id) : []);
  };

  const onRequest = ({ request, response }) => {
    const user = runtime.getCurrentUser();
    if (request.method === 'GET') {
      if (request.parameters.requestId) return response.writePage(requestPage(request.parameters.requestId, user));
      return response.writePage(searchForm(readFilters(request.parameters, user), user));
    }
    if (request.parameters.custpage_action === 'submit') {
      const result = submit(request, user);
      if (result.page) return response.writePage(result.page);
      return redirect.toSuitelet({ scriptId: Script.SUITELET, deploymentId: Script.SUITELET_DEPLOY, parameters: { requestId: result.requestId } });
    }
    return response.writePage(resultsPage(readFilters(request.parameters, user), user));
  };

  return { onRequest };
});
