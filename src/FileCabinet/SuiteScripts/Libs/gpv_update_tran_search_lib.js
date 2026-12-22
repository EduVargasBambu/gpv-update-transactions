/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 * @description Búsquedas del Suitelet de actualización: transacciones, transacciones en curso, solicitud y sus líneas.
 */
define(['N/search', './gpv_update_tran_lib', './gpv_list_lib'], (search, lib, lists) => {
  const { Request, Line, RequestStatus, LineStatus, MAX_RESULTS } = lib;

  const requestStatusId = (v) => lists.getValueId(RequestStatus.LIST, v);
  const lineStatusId = (v) => lists.getValueId(LineStatus.LIST, v);

  /** Transactions of the subsidiary and type, plus extra filters. Returns up to MAX_RESULTS + 1 rows. */
  const searchTransactions = (typeKey, subsidiary, extraFilters) => {
    const filters = [
      ['mainline', 'is', 'T'],
      'AND',
      ['type', 'anyof', typeKey],
      'AND',
      ['subsidiary', 'anyof', subsidiary],
    ];
    extraFilters.forEach((f) => filters.push('AND', f));
    const period = (name) => search.createColumn({ name, join: 'accountingperiod' });
    return search
      .create({
        type: search.Type.TRANSACTION,
        filters,
        columns: ['tranid', 'trandate', 'entity', 'amount', 'postingperiod', period('closed'), period('alllocked'), period('aplocked'), period('arlocked')],
      })
      .run()
      .getRange({ start: 0, end: MAX_RESULTS + 1 })
      .map((r) => ({
        id: String(r.id),
        tranid: r.getValue('tranid') || String(r.id),
        date: r.getValue('trandate'),
        entity: r.getText('entity'),
        amount: r.getValue('amount'),
        periodName: r.getText('postingperiod'),
        period: {
          closed: r.getValue(period('closed')),
          allLocked: r.getValue(period('alllocked')),
          apLocked: r.getValue(period('aplocked')),
          arLocked: r.getValue(period('arlocked')),
        },
      }));
  };

  /** IDs already waiting in a queued or running request. */
  const busyIds = (ids) => {
    const busy = new Set();
    if (!ids.length) return busy;
    search
      .create({
        type: Line.TYPE,
        filters: [
          [Line.TRANSACTION, 'anyof', ids],
          'AND',
          [Line.STATUS, 'anyof', lineStatusId(LineStatus.PENDING)],
          'AND',
          [`${Line.REQUEST}.${Request.STATUS}`, 'anyof', [requestStatusId(RequestStatus.QUEUED), requestStatusId(RequestStatus.IN_PROGRESS)]],
        ],
        columns: [Line.TRANSACTION],
      })
      .run()
      .each((r) => {
        busy.add(String(r.getValue(Line.TRANSACTION)));
        return true;
      });
    return busy;
  };

  /** Searches and splits into { open, unavailable }, dropping transactions already in a running request. */
  const findTransactions = (typeKey, subsidiary, extraFilters) => {
    const rows = searchTransactions(typeKey, subsidiary, extraFilters);
    if (rows.length > MAX_RESULTS) return { tooMany: true, open: [], unavailable: [] };
    return { tooMany: false, ...lib.splitRows(rows, typeKey, busyIds(rows.map((r) => r.id))) };
  };

  /** Request header, or null when it doesn't exist. */
  const getRequest = (id) => {
    let r;
    try {
      r = search.lookupFields({ type: Request.TYPE, id, columns: [Request.REQUESTER, Request.STATUS, Request.TRAN_TYPE, Request.FILTERS] });
    } catch (e) {
      return null;
    }
    const first = (v) => (v && v[0]) || {};
    const statusValue = String(first(r[Request.STATUS]).value || '');
    return {
      requester: String(first(r[Request.REQUESTER]).value || ''),
      statusText: first(r[Request.STATUS]).text || '',
      running: [requestStatusId(RequestStatus.QUEUED), requestStatusId(RequestStatus.IN_PROGRESS)].includes(statusValue),
      notStarted: statusValue === requestStatusId(RequestStatus.NOT_STARTED),
      typeKey: r[Request.TRAN_TYPE],
      filters: r[Request.FILTERS] || '',
    };
  };

  /** Lines of a request, with `processed` = not Pending. */
  const getRequestLines = (id) => {
    const pendingId = lineStatusId(LineStatus.PENDING);
    const lines = [];
    search
      .create({ type: Line.TYPE, filters: [[Line.REQUEST, 'anyof', id]], columns: [Line.TRANSACTION, Line.STATUS, Line.ERROR] })
      .run()
      .each((r) => {
        lines.push({
          tranId: r.getValue(Line.TRANSACTION),
          tran: r.getText(Line.TRANSACTION),
          status: r.getText(Line.STATUS),
          error: r.getValue(Line.ERROR),
          processed: r.getValue(Line.STATUS) !== pendingId,
        });
        return true;
      });
    return lines;
  };

  return { findTransactions, getRequest, getRequestLines };
});
