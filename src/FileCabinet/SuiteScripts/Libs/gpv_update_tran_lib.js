/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 * @description IDs and pure rules for the transaction re-save tool. No N/* modules, so it runs in Node.
 */
define([], () => {
  const MAX_RESULTS = 500;

  /** Supported types. key = search type code; ledger decides which partial period lock applies. */
  const TRANSACTION_TYPES = {
    VendBill: { label: 'Factura de proveedor', recordType: 'vendorbill', ledger: 'AP' },
    VendPymt: { label: 'Pago a proveedor', recordType: 'vendorpayment', ledger: 'AP' },
  };

  const Request = {
    TYPE: 'customrecord_gpv_upd_request',
    REQUESTER: 'custrecord_gpv_ur_requester',
    SUBSIDIARY: 'custrecord_gpv_ur_subsidiary',
    TRAN_TYPE: 'custrecord_gpv_ur_tran_type',
    STATUS: 'custrecord_gpv_ur_status',
    TASK_ID: 'custrecord_gpv_ur_task_id',
    TOTAL: 'custrecord_gpv_ur_total',
    SAVED: 'custrecord_gpv_ur_saved',
    FAILED: 'custrecord_gpv_ur_failed',
    FILTERS: 'custrecord_gpv_ur_filters',
  };

  const Line = {
    TYPE: 'customrecord_gpv_upd_request_line',
    REQUEST: 'custrecord_gpv_ul_request',
    TRANSACTION: 'custrecord_gpv_ul_transaction',
    STATUS: 'custrecord_gpv_ul_status',
    ERROR: 'custrecord_gpv_ul_error',
    SUBLIST: 'recmachcustrecord_gpv_ul_request',
  };

  const RequestStatus = {
    LIST: 'customlist_gpv_ur_status',
    QUEUED: 'val_gpv_ur_queued',
    IN_PROGRESS: 'val_gpv_ur_in_progress',
    DONE: 'val_gpv_ur_done',
    DONE_ERRORS: 'val_gpv_ur_done_errors',
    NOT_STARTED: 'val_gpv_ur_not_started',
  };

  const LineStatus = {
    LIST: 'customlist_gpv_ul_status',
    PENDING: 'val_gpv_ul_pending',
    SAVED: 'val_gpv_ul_saved',
    ERROR: 'val_gpv_ul_error',
  };

  const Script = {
    SUITELET: 'customscript_gpv_update_tran_sl',
    SUITELET_DEPLOY: 'customdeploy_gpv_update_tran_sl',
    MAP_REDUCE: 'customscript_gpv_update_tran_mr',
    PARAM_REQUEST_ID: 'custscript_gpv_upd_request_id',
    PARAM_EMAIL_AUTHOR: 'custscript_gpv_upd_email_author',
  };

  // Search checkbox values may come as boolean or 'T'/'F'.
  const isTrue = (v) => v === true || v === 'T';

  /**
   * A transaction can't be saved when its period is closed, fully locked, or locked for its ledger.
   * @param {{closed:*, allLocked:*, apLocked:*, arLocked:*}} period
   * @param {'AP'|'AR'} ledger
   */
  const isPeriodBlocked = (period, ledger) =>
    isTrue(period.closed) ||
    isTrue(period.allLocked) ||
    (ledger === 'AP' && isTrue(period.apLocked)) ||
    (ledger === 'AR' && isTrue(period.arLocked));

  /**
   * Splits search rows into selectable and unavailable, dropping those already in a running request.
   * @param {Array<{id:string, period:object}>} rows
   * @param {string} typeKey
   * @param {Set<string>} busyIds
   */
  const splitRows = (rows, typeKey, busyIds) => {
    const { ledger } = TRANSACTION_TYPES[typeKey];
    const open = [];
    const unavailable = [];
    rows.forEach((row) => {
      if (busyIds.has(String(row.id))) return;
      (isPeriodBlocked(row.period, ledger) ? unavailable : open).push(row);
    });
    return { open, unavailable };
  };

  /** @returns {string[]} validation errors for the search filters, in Spanish. */
  const validateFilters = ({ typeKey, startDate, endDate }) => {
    const errors = [];
    if (!TRANSACTION_TYPES[typeKey]) errors.push('Elige un tipo de transacción.');
    if (!startDate || !endDate) errors.push('Captura la fecha inicial y la final.');
    else if (startDate > endDate) errors.push('La fecha inicial debe ser anterior o igual a la final.');
    return errors;
  };

  /** Percentage of processed lines, 0-100. */
  const percent = (processed, total) => (total ? Math.round((processed / total) * 100) : 0);

  /** Subsidiary to use: the one chosen on the form, or the user's own when none was chosen. */
  const resolveSubsidiary = (requested, user) => String(requested || user.subsidiary);

  return {
    MAX_RESULTS,
    TRANSACTION_TYPES,
    Request,
    Line,
    RequestStatus,
    LineStatus,
    Script,
    isTrue,
    isPeriodBlocked,
    splitRows,
    validateFilters,
    percent,
    resolveSubsidiary,
  };
});
