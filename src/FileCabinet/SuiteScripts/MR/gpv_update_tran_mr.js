/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 * @NModuleScope SameAccount
 * @description Abre y guarda las transacciones de una solicitud para que el plug-in de impuestos corra con permisos de administrador.
 */
define([
  "N/record",
  "N/search",
  "N/runtime",
  "N/email",
  "N/url",
  "N/log",
  "../Libs/gpv_update_tran_lib",
  "../Libs/gpv_list_lib",
  "../Libs/gpv_update_tran_email_lib",
], (record, search, runtime, email, url, log, lib, lists, emailTpl) => {
  const {
    Request,
    Line,
    RequestStatus,
    LineStatus,
    Script,
    TRANSACTION_TYPES,
  } = lib;

  const requestId = () =>
    runtime.getCurrentScript().getParameter({ name: Script.PARAM_REQUEST_ID });
  const lineStatusId = (v) => lists.getValueId(LineStatus.LIST, v);
  const requestStatusId = (v) => lists.getValueId(RequestStatus.LIST, v);

  const setRequest = (id, values) =>
    record.submitFields({ type: Request.TYPE, id, values });

  const getInputData = () => {
    const id = requestId();
    if (!id) throw new Error("Falta el parámetro de la solicitud.");
    setRequest(id, {
      [Request.STATUS]: requestStatusId(RequestStatus.IN_PROGRESS),
    });
    const typeKey = search.lookupFields({
      type: Request.TYPE,
      id,
      columns: [Request.TRAN_TYPE],
    })[Request.TRAN_TYPE];
    const recordType = TRANSACTION_TYPES[typeKey].recordType;
    const lines = [];
    search
      .create({
        type: Line.TYPE,
        filters: [
          [Line.REQUEST, "anyof", id],
          "AND",
          [Line.STATUS, "anyof", lineStatusId(LineStatus.PENDING)],
        ],
        columns: [Line.TRANSACTION],
      })
      .run()
      .each((r) => {
        lines.push({
          lineId: r.id,
          tranId: r.getValue(Line.TRANSACTION),
          recordType,
        });
        return true;
      });
    return lines;
  };

  const map = (context) => {
    const { lineId, tranId, recordType } = JSON.parse(context.value);
    try {
      // load + save completo (no submitFields): corre como EDIT y se disparan los User Event del plug-in.
      record.load({ type: recordType, id: tranId }).save();
      record.submitFields({
        type: Line.TYPE,
        id: lineId,
        values: {
          [Line.STATUS]: lineStatusId(LineStatus.SAVED),
          [Line.ERROR]: "",
        },
      });
    } catch (e) {
      record.submitFields({
        type: Line.TYPE,
        id: lineId,
        values: {
          [Line.STATUS]: lineStatusId(LineStatus.ERROR),
          [Line.ERROR]: `${e.name}: ${e.message}`.slice(0, 3900),
        },
      });
    }
  };

  const sendEmail = (id, req, saved, failedLines) => {
    const author = runtime
      .getCurrentScript()
      .getParameter({ name: Script.PARAM_EMAIL_AUTHOR });
    if (!author) {
      log.audit({
        title: "Correo no enviado",
        details: "Falta el empleado remitente en el despliegue.",
      });
      return;
    }
    const link =
      `https://${url.resolveDomain({ hostType: url.HostType.APPLICATION })}` +
      url.resolveScript({
        scriptId: Script.SUITELET,
        deploymentId: Script.SUITELET_DEPLOY,
        params: { requestId: id },
      });
    const { subject, body } = emailTpl.build({
      id,
      saved,
      failed: failedLines,
      filters: req.filters,
      link,
    });
    email.send({ author, recipients: [req.requester], subject, body });
  };

  const summarize = (summary) => {
    const id = requestId();
    if (summary.inputSummary.error) {
      log.error({ title: "getInputData", details: summary.inputSummary.error });
      if (id)
        setRequest(id, {
          [Request.STATUS]: requestStatusId(RequestStatus.DONE_ERRORS),
        });
      return;
    }
    summary.mapSummary.errors.iterator().each((key, error) => {
      log.error({ title: `map ${key}`, details: error });
      return true;
    });

    let saved = 0;
    const failedLines = [];
    search
      .create({
        type: Line.TYPE,
        filters: [[Line.REQUEST, "anyof", id]],
        columns: [Line.STATUS, Line.TRANSACTION, Line.ERROR],
      })
      .run()
      .each((r) => {
        const status = r.getValue(Line.STATUS);
        if (status === lineStatusId(LineStatus.SAVED)) saved += 1;
        else
          failedLines.push({
            tran: r.getText(Line.TRANSACTION),
            error: r.getValue(Line.ERROR) || "No se procesó",
          });
        return true;
      });

    const status = failedLines.length
      ? RequestStatus.DONE_ERRORS
      : RequestStatus.DONE;
    setRequest(id, {
      [Request.STATUS]: requestStatusId(status),
      [Request.SAVED]: saved,
      [Request.FAILED]: failedLines.length,
    });
    log.audit({
      title: `Solicitud ${id}`,
      details: `Actualizadas: ${saved}, con error: ${failedLines.length}`,
    });

    const req = search.lookupFields({
      type: Request.TYPE,
      id,
      columns: [Request.REQUESTER, Request.FILTERS],
    });
    const requester =
      req[Request.REQUESTER][0] && req[Request.REQUESTER][0].value;
    if (requester)
      sendEmail(id, { requester, filters: req[Request.FILTERS] }, saved, failedLines);
  };

  return { getInputData, map, summarize };
});
