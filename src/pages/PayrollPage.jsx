import React, { useState, useMemo, useEffect, useRef } from 'react';
import axios from 'axios';
import { HiCurrencyDollar, HiSave, HiRefresh, HiExclamationCircle, HiCash, HiPrinter, HiFolderOpen, HiPencilAlt, HiDocumentDownload, HiTrash } from 'react-icons/hi';
import PageHeader from '../components/PageHeader';
// Loaded on demand — it pulls in SheetJS, which nothing else on the page needs
const WpsExportModal = React.lazy(() => import('../components/WpsExportModal'));
import useEmployees from '../hooks/useEmployees';
import useAttendance from '../hooks/useAttendance';
import usePayrollDraft from '../hooks/usePayrollDraft';
import { calculateLabourPayroll, calculateStaffPayroll } from '../utils/payrollCalculation';
import getPrevMonth from '../utils/prevMonth';
import wpsApi from '../services/wpsApi';
import { companyName } from '../utils/wpsCompanies';

import { API_BASE as API_BASE_URL } from '../services/apiBase';
import SlideOutPanel from '../components/SlideOutPanel';
import PayslipsPanel from '../components/PayslipsPanel';
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmt(n) {
  return (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Escape values going into the printed HTML documents below
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Editable cell component
function EditableCell({ value, onChange, isModified, className = '' }) {
  const [editing, setEditing] = useState(false);
  const [localValue, setLocalValue] = useState(value);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  const handleBlur = () => {
    setEditing(false);
    const numVal = parseFloat(localValue) || 0;
    if (numVal !== value) {
      onChange(numVal);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.target.blur();
    } else if (e.key === 'Escape') {
      setLocalValue(value);
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <input
        type="number"
        value={localValue}
        onChange={(e) => setLocalValue(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        autoFocus
        className={`w-20 px-1 py-0.5 text-right text-sm border border-orange-400 rounded focus:outline-none focus:ring-1 focus:ring-orange-500 ${className}`}
      />
    );
  }

  return (
    <span
      onClick={() => setEditing(true)}
      className={`cursor-pointer hover:bg-orange-50 px-1 py-0.5 rounded ${isModified ? 'bg-yellow-100 font-semibold' : ''} ${className}`}
      title="Click to edit"
    >
      {fmt(value)}
    </span>
  );
}

export default function PayrollPage() {
  // Salaries run one month behind — default to the previous month (July → June)
  const prevMonthDefault = getPrevMonth();
  const [selectedType, setSelectedType] = useState('labour');
  const [selectedMonth, setSelectedMonth] = useState(prevMonthDefault.month);
  const [selectedYear, setSelectedYear] = useState(prevMonthDefault.year);
  const [payrollResults, setPayrollResults] = useState(null);
  // Which period ("type|month|year") the rows in payrollResults belong to.
  // Save refuses when this doesn't match the selected period, so rows from one
  // month can never be written into another.
  const [resultsPeriodKey, setResultsPeriodKey] = useState(null);
  const periodKey = `${selectedType}|${selectedMonth}|${selectedYear}`;
  // Always the current period — async loads compare against it after their
  // await and drop their result if the user switched period meanwhile.
  const periodRef = useRef(periodKey);
  periodRef.current = periodKey;
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(null);

  // New state for selections and edits
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [overrides, setOverrides] = useState({}); // { employeeId: { field: value, ... } }
  const [cashEmployees, setCashEmployees] = useState(new Set()); // Track cash payment employees
  const [paymentFilter, setPaymentFilter] = useState('all'); // 'all' | 'bank' | 'cash'

  // Extra charges added under the totals row (bank transfer fee, WPS charges…).
  // Not employee pay, so never written to the payroll table: they live in
  // payroll_extras, one list per month, saved as they are edited (see
  // changeExtras). Shape: { id, label, amount, payBy: 'Bank' | 'Cash' }.
  const [extras, setExtras] = useState([]);

  // "Absent x2" marks: absent days picked here that cost a labourer TWO days'
  // pay instead of one. Shape: { [employeeId]: [day, ...] }. Kept under their
  // own localStorage key (not the draft) because the draft is cleared on save
  // and a later re-calculate must still apply them. Not counted toward the
  // 4-absence rule — see calculateLabourPayroll.
  const doubleKey = `payroll_double_days_${selectedYear}_${selectedMonth}`;
  const [doubleDays, setDoubleDays] = useState({});
  const [doublePickerDay, setDoublePickerDay] = useState(null);
  const [showDoublePanel, setShowDoublePanel] = useState(false);
  // Month-End adjustments used by the last Calculate; null when the rows on
  // screen came from a saved payroll (those are shown as stored, not recalculated)
  const [calcAdjustments, setCalcAdjustments] = useState(null);

  useEffect(() => {
    let loaded = {};
    try {
      const raw = localStorage.getItem(doubleKey);
      loaded = raw ? JSON.parse(raw) || {} : {};
    } catch {
      loaded = {};
    }
    setDoubleDays(loaded);
    setDoublePickerDay(null);
    setShowDoublePanel(Object.keys(loaded).length > 0);
  }, [doubleKey]);

  const [showPayslips, setShowPayslips] = useState(false);

  // Print dropdown
  const [showPrintMenu, setShowPrintMenu] = useState(false);
  const printMenuRef = useRef(null);
  useEffect(() => {
    const close = (e) => {
      if (printMenuRef.current && !printMenuRef.current.contains(e.target)) setShowPrintMenu(false);
    };
    if (showPrintMenu) document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [showPrintMenu]);

  // WPS bank sheet export. Each company's WPS lines (MOL codes, legal names,
  // bank accounts) are kept in the database: the office uploads a company's
  // bank file once (again when someone joins or changes bank), then each
  // month just picks the company and the modal fills it from the payroll.
  const [wpsRoster, setWpsRoster] = useState(null); // null = not loaded yet
  const [wpsLoading, setWpsLoading] = useState(false);
  const [wpsCompany, setWpsCompany] = useState(null); // compMol shown in the modal
  const [showWpsMenu, setShowWpsMenu] = useState(false);
  const wpsMenuRef = useRef(null);
  const wpsInputRef = useRef(null);
  useEffect(() => {
    const close = (e) => {
      if (wpsMenuRef.current && !wpsMenuRef.current.contains(e.target)) setShowWpsMenu(false);
    };
    if (showWpsMenu) document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [showWpsMenu]);

  const loadWpsRoster = async () => {
    setWpsLoading(true);
    try {
      const roster = await wpsApi.getRoster();
      setWpsRoster(roster);
      return roster;
    } catch (err) {
      setSaveError(`WPS: ${err.response?.data?.error || err.message}`);
      return null;
    } finally {
      setWpsLoading(false);
    }
  };

  const openWpsMenu = () => {
    const next = !showWpsMenu;
    setShowWpsMenu(next);
    if (next && wpsRoster === null && !wpsLoading) loadWpsRoster();
  };

  // One entry per company in the roster, in file order
  const wpsCompanies = useMemo(() => {
    const groups = {};
    (wpsRoster || []).forEach(r => { (groups[r.compMol] ||= []).push(r); });
    return Object.entries(groups).map(([compMol, rows]) => ({ compMol, rows }));
  }, [wpsRoster]);

  // Upload a company's bank WPS file(s): saved as that company's roster
  const handleWpsFiles = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = ''; // let the same files be picked again
    if (files.length === 0) return;
    setShowWpsMenu(false);
    let current = '';
    try {
      const { parseWpsTemplate, takeLegacyPairings } = await import('../utils/wpsExport');
      const saved = [];
      for (const file of files) {
        current = file.name;
        const rows = parseWpsTemplate(await file.arrayBuffer());
        const compMol = rows[0].compMol;
        if (!compMol || rows.some(r => r.compMol !== compMol)) {
          throw new Error('Every row must have the same COMPMOLCODE');
        }
        await wpsApi.replaceCompany(compMol, takeLegacyPairings(rows));
        saved.push(compMol);
      }
      const roster = await loadWpsRoster();
      setSaveError(null);
      setSaveSuccess(`Saved WPS list for ${files.length} ${files.length === 1 ? 'company' : 'companies'} — pick the company from WPS Excel next month, no upload needed`);
      if (roster && saved.length === 1) setWpsCompany(saved[0]);
    } catch (err) {
      setSaveError(`WPS file ${current}: ${err.response?.data?.error || err.message}`);
    }
  };

  // Saved payroll history (list of all saved months from the database)
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/payroll/history`);
      if (res.data.success) setHistory(res.data.data);
    } catch (err) {
      console.error('Error loading payroll history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const toggleHistory = () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next) fetchHistory();
  };

  const openHistoryEntry = (h) => {
    setSelectedType(h.type);
    setSelectedMonth(h.month);
    setSelectedYear(h.year);
    setShowHistory(false);
    // The auto-load effect picks the saved records up from the database
  };

  const typeName = (t) => (t === 'staff' ? 'Staff' : t === 'labour' ? 'Labour' : 'Labour + Staff');

  // Delete one whole saved payroll run (month + type) from the database
  const deleteHistoryEntry = async (h) => {
    const label = `${MONTH_NAMES[h.month]} ${h.year} ${typeName(h.type)}`;
    if (!window.confirm(`Delete saved ${label} payroll (${h.employees} employees, ${fmt(h.totalNet)} AED)? This cannot be undone.`)) return;
    try {
      const res = await axios.delete(`${API_BASE_URL}/payroll`, {
        params: { month: h.month, year: h.year, type: h.type },
      });
      if (!res.data.success) { setSaveError(res.data.error); return; }
      setSaveError(null);
      // If that run is on screen (directly or inside the All view), clear the
      // table so nobody re-saves the rows that were just deleted.
      const viewing = h.month === selectedMonth && h.year === selectedYear
        && (selectedType === h.type || selectedType === 'all');
      if (viewing) {
        setPayrollResults(null);
        setResultsPeriodKey(null);
        setSelectedIds(new Set());
        setOverrides({});
      }
      setSaveSuccess(`${res.data.message}${viewing ? ' — click Calculate Payroll to start this month again' : ''}`);
      fetchHistory();
    } catch (err) {
      setSaveError(err.response?.data?.error || err.message);
    }
  };

  const isAllView = selectedType === 'all';
  // Column count of the results table — base 14 (checkbox, #, ID, Name,
  // Designation, Cash, Paid Days, Deductions, Rate/Hr, Sal. B/F OT, OT Hrs,
  // OT Pay, Bonus, Net Salary) plus Type in the All view.
  const tableCols = 14 + (isAllView ? 1 : 0);
  const { employees, loading: empLoading, error: empError, refresh: refreshEmp } = useEmployees(isAllView ? null : selectedType);
  const { attendance, loading: attLoading, error: attError, refresh: refreshAtt } = useAttendance(selectedType, selectedMonth, selectedYear);
  const { loadDraft, saveDraft, clearDraft, hasDraft, draftTimestamp } = usePayrollDraft(selectedType, selectedYear, selectedMonth);
  const isLoading = empLoading || attLoading;

  // Clear the table whenever the period (type, month or year) changes. Month
  // changes used to keep the previous month's rows on screen, and Save then
  // wrote them into the newly picked month. Cash marks survive a type switch:
  // employee IDs are global, so marks made on the Labour tab must survive
  // switching to All before saving.
  useEffect(() => {
    setPayrollResults(null);
    setResultsPeriodKey(null);
    setSaveSuccess(null);
    setSaveError(null);
    setSelectedIds(new Set());
    setOverrides({});
    setExtras([]);
    setPaymentFilter('all');
    setCalcAdjustments(null);
  }, [selectedType, selectedMonth, selectedYear]);

  // Extra charges are stored per payroll month on the server (they used to
  // live only in the local draft, so a reload after Save lost them). Load the
  // month's list whenever the period changes; the effect above has just
  // cleared it.
  useEffect(() => {
    let cancelled = false;
    axios.get(`${API_BASE_URL}/payroll/extras`, { params: { month: selectedMonth, year: selectedYear } })
      .then(res => { if (!cancelled && res.data.success) setExtras(res.data.data || []); })
      .catch(err => console.error('Error loading extra charges:', err));
    return () => { cancelled = true; };
  }, [selectedType, selectedMonth, selectedYear]);

  // Cash marks are month-specific — reset them when the month changes
  useEffect(() => {
    setCashEmployees(new Set());
  }, [selectedMonth, selectedYear]);

  // A saved payroll row from the API, tagged with its type. The backend stores
  // salary_before_ot for labour only, so for a staff row it is worked back from
  // the saved figures (net is rounded to whole AED: can be off by up to 0.50).
  const savedRow = (r, empType) => ({
    ...r,
    empType,
    ...(empType === 'staff' ? {
      salaryBeforeOT: Math.round(((parseFloat(r.netSalary) || 0) + (parseFloat(r.deductionAmount) || 0)
        - (parseFloat(r.otPay) || 0) - (parseFloat(r.bonus) || 0)) * 100) / 100,
    } : {}),
  });

  // Fetch saved payroll for the selected period. For the All view this pulls
  // labour + staff and merges them (labour first); every row gets empType.
  const fetchSavedPayroll = async () => {
    const types = selectedType === 'all' ? ['labour', 'staff'] : [selectedType];
    const responses = await Promise.all(types.map(t =>
      axios.get(`${API_BASE_URL}/payroll`, {
        params: { month: selectedMonth, year: selectedYear, type: t }
      }).then(res => ({ res, t })).catch(() => null)
    ));
    let rows = [];
    let anySaved = false;
    for (const item of responses) {
      if (!item) continue;
      const { res, t } = item;
      if (res.data.success && res.data.data && res.data.data.length > 0) {
        if (res.data.savedFromSheet) anySaved = true;
        rows = rows.concat(res.data.data.map(r => savedRow(r, t)));
      }
    }
    return { rows, anySaved };
  };

  // Auto-load payroll if previously saved for this month/year/type
  useEffect(() => {
    if (isLoading) return;

    const key = periodKey;
    const autoLoad = async () => {
      try {
        const { rows: savedData, anySaved } = await fetchSavedPayroll();
        // User switched period while this was loading — the answer is for a
        // month that's no longer on screen, so drop it
        if (periodRef.current !== key) return;
        if (savedData.length > 0 && anySaved) {
          // Saved data exists - load directly (no recalculation)
          setPayrollResults(savedData);
          setResultsPeriodKey(key);
          setCalcAdjustments(null);

          const validIds = savedData.map(r => r.employeeId);
          setSelectedIds(new Set(validIds));
          setOverrides({});

          // Restore cash employees from saved data, KEEPING any marks the user
          // already made locally (overwriting silently threw away unsaved marks)
          const savedCashIds = savedData
            .filter(row => row.isCash || row.paymentMethod === 'Cash')
            .map(row => String(row.employeeId));
          setCashEmployees(prev => new Set([...prev, ...savedCashIds]));

          setSaveSuccess(`Loaded ${savedData.length} records from saved data`);
        }
      } catch (err) {
        // No saved data or error - that's fine, user can calculate manually
        console.log('No saved payroll data for this period');
      }
    };

    autoLoad();
  }, [selectedMonth, selectedYear, selectedType, isLoading]);

  // Auto-save draft when overrides, cash selections or extra charges change.
  // Only while the rows on screen belong to the selected period: on a month
  // switch saveDraft points at the NEW month's key before the old month's
  // edits are cleared, which used to copy one month's edits into another's draft.
  useEffect(() => {
    if (resultsPeriodKey !== periodKey) return;
    if (Object.keys(overrides).length > 0 || cashEmployees.size > 0) {
      saveDraft(overrides, selectedIds, cashEmployees);
    }
  }, [overrides, selectedIds, cashEmployees, saveDraft, resultsPeriodKey, periodKey]);

  // --- Calculate ---
  // Pure calc for the current type; labour rows get the Absent x2 marks.
  const runCalc = (adjustments, dd) => {
    if (selectedType === 'all') {
      // Combined view: run each type's calc on its own employees, labour first
      const labourEmps = employees.filter(e => e.sheetType === 'labour');
      const staffEmps = employees.filter(e => e.sheetType === 'staff');
      return [
        ...calculateLabourPayroll(labourEmps, attendance, adjustments, dd, selectedMonth).map(r => ({ ...r, empType: 'labour' })),
        ...calculateStaffPayroll(staffEmps, attendance, adjustments).map(r => ({ ...r, empType: 'staff' })),
      ];
    }
    return (selectedType === 'staff'
      ? calculateStaffPayroll(employees, attendance, adjustments)
      : calculateLabourPayroll(employees, attendance, adjustments, dd, selectedMonth)
    ).map(r => ({ ...r, empType: selectedType }));
  };

  // Tick/untick one labourer for Absent x2 on one day. Persists right away and,
  // if the rows on screen were calculated, re-runs the calc in place — overrides,
  // selection, cash marks and extras are left alone.
  const toggleDoubleDay = (employeeId, day) => {
    const id = String(employeeId);
    const days = new Set(doubleDays[id] || []);
    if (days.has(day)) days.delete(day); else days.add(day);
    const next = { ...doubleDays };
    if (days.size > 0) next[id] = [...days].sort((a, b) => a - b);
    else delete next[id];
    setDoubleDays(next);
    try {
      if (Object.keys(next).length > 0) localStorage.setItem(doubleKey, JSON.stringify(next));
      else localStorage.removeItem(doubleKey);
    } catch {
      // Private window / blocked storage: the marks still apply for this session
    }
    if (calcAdjustments && payrollResults) {
      setPayrollResults(runCalc(calcAdjustments, next));
    }
  };

  const handleCalculate = async () => {
    if (isLoading) return;
    const key = periodKey;

    // Per-month OT/bonus/deduction entries from Month-End for the SELECTED month
    let adjustments = [];
    try {
      const adjRes = await axios.get(`${API_BASE_URL}/month-end`, {
        params: { month: selectedMonth, year: selectedYear }
      });
      if (adjRes.data.success) adjustments = adjRes.data.data;
    } catch (err) {
      console.error('Error loading month-end adjustments:', err);
    }
    // Period changed while loading — these figures are for the old month
    if (periodRef.current !== key) return;

    const results = runCalc(adjustments, doubleDays);
    setCalcAdjustments(adjustments);
    setPayrollResults(results);
    setResultsPeriodKey(key);

    const validIds = results.map(r => r.employeeId);

    // Check for saved draft first (local storage)
    const draft = loadDraft();
    // Extra charges are not part of the draft any more: they come from the server
    if (draft && (Object.keys(draft.overrides || {}).length > 0 || (draft.cashEmployeeIds || []).length > 0)) {
      setOverrides(draft.overrides || {});
      const restoredIds = (draft.selectedIds || []).filter(id => validIds.includes(id));
      setSelectedIds(new Set(restoredIds.length > 0 ? restoredIds : validIds));
      const restoredCash = (draft.cashEmployeeIds || []).filter(id => validIds.map(String).includes(String(id)));
      setCashEmployees(new Set(restoredCash.map(String)));
    } else {
      // No draft - restore cash markers from previously saved payroll data
      try {
        const { rows: savedRows } = await fetchSavedPayroll();
        if (savedRows.length > 0) {
          // Restore cash employees from saved data (normalize to strings)
          const savedCashIds = savedRows
            .filter(row => row.isCash || row.paymentMethod === 'Cash')
            .map(row => String(row.employeeId));
          const validIdStrings = validIds.map(String);
          const restoredCash = savedCashIds.filter(id => validIdStrings.includes(id));
          setCashEmployees(new Set(restoredCash));
        } else {
          setCashEmployees(new Set());
        }
      } catch (err) {
        console.error('Error loading saved payroll:', err);
        setCashEmployees(new Set());
      }
      // Select all by default
      setSelectedIds(new Set(validIds));
      setOverrides({});
    }

    setSaveSuccess(null);
    setSaveError(null);
  };

  // Apply overrides to get display data
  const displayData = useMemo(() => {
    if (!payrollResults) return [];
    return payrollResults.map(row => {
      const override = overrides[row.employeeId] || {};
      return {
        ...row,
        paidDays: override.paidDays !== undefined ? override.paidDays : row.paidDays,
        deductionAmount: override.deductionAmount !== undefined ? override.deductionAmount : row.deductionAmount,
        ratePerHour: override.ratePerHour !== undefined ? override.ratePerHour : row.ratePerHour,
        salaryBeforeOT: override.salaryBeforeOT !== undefined ? override.salaryBeforeOT : row.salaryBeforeOT,
        otHours: override.otHours !== undefined ? override.otHours : row.otHours,
        otPay: override.otPay !== undefined ? override.otPay : row.otPay,
        bonus: override.bonus !== undefined ? override.bonus : row.bonus,
        netSalary: override.netSalary !== undefined ? override.netSalary : row.netSalary,
      };
    });
  }, [payrollResults, overrides]);

  // --- Absent x2 picker data ---
  const daysInSelectedMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
  const monthAbbr = MONTH_NAMES[selectedMonth].slice(0, 3);
  const labourNameById = useMemo(() => {
    const map = {};
    employees.filter(e => e.sheetType === 'labour').forEach(e => { map[String(e.employeeId)] = e.name; });
    return map;
  }, [employees]);
  // { day: [{ employeeId, name }] } — labourers marked Absent on each day
  const absentByDay = useMemo(() => {
    const byDay = {};
    attendance.forEach(a => {
      const id = String(a.employeeId);
      if (!(id in labourNameById)) return;
      for (let day = 1; day <= daysInSelectedMonth; day++) {
        if ((a.days?.[day] || '').toString().trim().toLowerCase() === 'absent') {
          (byDay[day] = byDay[day] || []).push({ employeeId: id, name: labourNameById[id] || a.name });
        }
      }
    });
    return byDay;
  }, [attendance, labourNameById, daysInSelectedMonth]);
  const firstAbsentDay = Object.keys(absentByDay).map(Number).sort((a, b) => a - b)[0] || 1;
  const pickerDay = doublePickerDay ?? firstAbsentDay;
  // Current marks grouped by day for the summary line
  const doubleMarksByDay = useMemo(() => {
    const byDay = {};
    Object.entries(doubleDays).forEach(([id, days]) => {
      days.forEach(day => {
        const stillAbsent = (absentByDay[day] || []).some(x => x.employeeId === id);
        (byDay[day] = byDay[day] || []).push({ employeeId: id, name: labourNameById[id] || `#${id}`, stillAbsent });
      });
    });
    return Object.keys(byDay).map(Number).sort((a, b) => a - b).map(day => ({ day, people: byDay[day] }));
  }, [doubleDays, absentByDay, labourNameById]);
  const doubleMarkCount = doubleMarksByDay.reduce((n, g) => n + g.people.length, 0);

  // Handle field override
  const handleOverride = (employeeId, field, value) => {
    setOverrides(prev => ({
      ...prev,
      [employeeId]: {
        ...prev[employeeId],
        [field]: value,
      }
    }));
  };

  // --- Extra charges (rows under the total) ---
  // Every change is saved to the server for the month it was made in, a moment
  // after the last keystroke, so they survive a reload and show on any computer.
  const extrasSaveTimer = useRef(null);
  const changeExtras = (fn) => {
    const next = fn(extras);
    setExtras(next);
    const month = selectedMonth;
    const year = selectedYear;
    clearTimeout(extrasSaveTimer.current);
    extrasSaveTimer.current = setTimeout(() => {
      axios.put(`${API_BASE_URL}/payroll/extras`, { month, year, items: next })
        .catch(err => setSaveError(`Extra charges not saved: ${err.response?.data?.error || err.message}`));
    }, 400);
  };

  const addExtra = () => {
    changeExtras(prev => [
      ...prev,
      { id: `x${Date.now()}${prev.length}`, label: '', amount: 0, payBy: 'Bank' },
    ]);
  };

  const updateExtra = (id, field, value) => {
    changeExtras(prev => prev.map(x => (x.id === id ? { ...x, [field]: value } : x)));
  };

  const removeExtra = (id) => {
    changeExtras(prev => prev.filter(x => x.id !== id));
  };

  const extrasTotal = useMemo(
    () => extras.reduce((sum, x) => sum + (parseFloat(x.amount) || 0), 0),
    [extras]
  );
  // The same charges split by how they are paid, so the Bank Transfer and
  // Cash totals say how much actually goes out each way.
  const extrasCash = useMemo(
    () => extras.reduce((sum, x) => sum + (x.payBy === 'Cash' ? (parseFloat(x.amount) || 0) : 0), 0),
    [extras]
  );
  const extrasBank = extrasTotal - extrasCash;

  // Check if a field has been modified
  const isFieldModified = (employeeId, field) => {
    return overrides[employeeId]?.[field] !== undefined;
  };

  // Toggle single selection
  const toggleSelection = (employeeId) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(employeeId)) {
        next.delete(employeeId);
      } else {
        next.add(employeeId);
      }
      return next;
    });
  };

  // Toggle all selection
  const toggleSelectAll = () => {
    if (selectedIds.size === displayData.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayData.map(r => r.employeeId)));
    }
  };

  // Toggle cash payment for an employee (normalize ID to string for consistent Set comparison)
  const toggleCash = (employeeId) => {
    const normalizedId = String(employeeId);
    setCashEmployees(prev => {
      const next = new Set(prev);
      if (next.has(normalizedId)) {
        next.delete(normalizedId);
      } else {
        next.add(normalizedId);
      }
      return next;
    });
  };

  // Helper to check if employee is marked as cash (handles type mismatches)
  const isCashEmployee = (employeeId) => cashEmployees.has(String(employeeId));

  // Filter display data by payment method
  const filteredDisplayData = useMemo(() => {
    if (paymentFilter === 'all') return displayData;
    if (paymentFilter === 'cash') return displayData.filter(r => isCashEmployee(r.employeeId));
    if (paymentFilter === 'bank') return displayData.filter(r => !isCashEmployee(r.employeeId));
    return displayData;
  }, [displayData, paymentFilter, cashEmployees]);

  // Count cash vs bank employees
  const paymentCounts = useMemo(() => {
    const cash = displayData.filter(r => isCashEmployee(r.employeeId)).length;
    return { cash, bank: displayData.length - cash, total: displayData.length };
  }, [displayData, cashEmployees]);

  // --- Save to Google Sheet (only selected) ---
  const handleSave = async () => {
    if (!displayData || displayData.length === 0) return;
    if (resultsPeriodKey !== periodKey) {
      setSaveError(`The rows on screen are not for ${MONTH_NAMES[selectedMonth]} ${selectedYear} — click Calculate Payroll first`);
      return;
    }

    // Capture current cash employees as a snapshot (avoid closure issues)
    const cashEmployeesSnapshot = new Set(cashEmployees);

    const dataToSave = displayData
      .filter(row => selectedIds.has(row.employeeId))
      .map(row => {
        // Check if this employee is marked as cash (normalize both to string for comparison)
        const employeeIdStr = String(row.employeeId);
        const isCash = cashEmployeesSnapshot.has(employeeIdStr);
        return {
          ...row,
          isCash,
          paymentMethod: isCash ? 'Cash' : 'Bank Transfer',
        };
      });

    if (dataToSave.length === 0) {
      setSaveError('No employees selected to save');
      return;
    }

    // Log for debugging (can remove later)
    const cashCount = dataToSave.filter(r => r.isCash).length;
    if (cashCount > 0) {
      console.log(`Saving ${cashCount} cash employees to Cash sheet`);
    }

    setSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      // Each save replaces that month+type's saved payroll with exactly the
      // ticked rows on screen (unticked people are removed). If a save already
      // exists and differs, ask first. Payroll is stored per type, so the All
      // view saves labour and staff as separate writes.
      const num = (v) => Math.round((parseFloat(v) || 0) * 100) / 100;
      const fingerprint = (r, isCash) => JSON.stringify({
        nm: (r.name || '').trim(), ds: (r.designation || '').trim(),
        pd: num(r.paidDays), da: num(r.deductionAmount), rh: num(r.ratePerHour),
        // Staff salary_before_ot is never saved, so it can't be compared
        sb: r.empType === 'staff' ? 0 : num(r.salaryBeforeOT), oh: num(r.otHours), so: num(r.sundayOtHours), op: num(r.otPay),
        bn: num(r.bonus), ns: num(r.netSalary),
        br: (r.bonusReason || '').trim(), dr: (r.deductionReason || '').trim(),
        dn: (r.deductionNote || '').trim(),
        pm: isCash ? 'Cash' : 'Bank Transfer',
      });

      const { rows: savedRows } = await fetchSavedPayroll();
      const savedMap = new Map(savedRows.map(r => [
        `${r.empType}:${r.employeeId}`,
        fingerprint(r, r.isCash || r.paymentMethod === 'Cash'),
      ]));
      const savedByType = savedRows.reduce((a, r) => {
        (a[r.empType] = a[r.empType] || []).push(r);
        return a;
      }, {});
      const sumNet = (rows) => rows.reduce((s, r) => s + (parseFloat(r.netSalary) || 0), 0);

      const batches = (selectedType === 'all'
        ? [
            ['labour', dataToSave.filter(r => r.empType === 'labour')],
            ['staff', dataToSave.filter(r => r.empType !== 'labour')],
          ]
        : [[selectedType, dataToSave]]
      ).filter(([, rows]) => rows.length > 0);

      // Work out which types actually differ from what's saved, and ask once
      // before replacing any existing save
      const toWrite = [];
      const overwriteLines = [];
      for (const [batchType, rows] of batches) {
        const saved = savedByType[batchType] || [];
        const unchanged = saved.length === rows.length
          && rows.every(r => savedMap.get(`${batchType}:${r.employeeId}`) === fingerprint(r, r.isCash));
        if (unchanged) continue;
        toWrite.push([batchType, rows]);
        if (saved.length > 0) {
          overwriteLines.push(
            `${typeName(batchType)}: saved ${saved.length} employees, ${fmt(sumNet(saved))} AED`
            + ` → on screen ${rows.length} employees, ${fmt(sumNet(rows))} AED`
          );
        }
      }

      if (toWrite.length === 0) {
        setSaveSuccess(`Nothing changed — ${MONTH_NAMES[selectedMonth]} ${selectedYear} is already saved exactly like this`);
        return;
      }
      if (overwriteLines.length > 0 && !window.confirm(
        `${MONTH_NAMES[selectedMonth]} ${selectedYear} already has a saved payroll.\n\n`
        + `${overwriteLines.join('\n')}\n\n`
        + 'Replace the saved payroll with what is on screen?'
      )) {
        setSaveSuccess('Not saved — the previous save was kept');
        return;
      }

      const messages = [];
      for (const [batchType, rows] of toWrite) {
        // 30s timeout so the button can't hang forever if the connection drops
        // (e.g. a backend redeploy mid-request) — the save itself may still
        // have gone through; reloading shows the truth.
        const res = await axios.post(`${API_BASE_URL}/payroll`, {
          month: selectedMonth,
          year: selectedYear,
          type: batchType,
          data: rows,
          partial: false,
        }, { timeout: 30000 });
        if (!res.data.success) {
          setSaveError(res.data.error);
          return;
        }
        messages.push(res.data.message);
      }
      setSaveSuccess(messages.join(' · '));
      clearDraft();
      // Bake the edits into the rows before dropping the overrides — clearing
      // them alone flipped the table back to the pre-edit numbers, and the next
      // save would then quietly overwrite the edits that were just saved.
      setPayrollResults(displayData);
      setOverrides({});
      fetchHistory();
      // Cash marks stay visible — they now match what was just saved
    } catch (err) {
      setSaveError(err.response?.data?.error || err.message);
    } finally {
      setSaving(false);
    }
  };

  // --- Print payroll sheets (browser print dialog → paper or PDF) ---
  // rows must carry a `payBy` ('Cash' | 'Bank') and optionally `empType`.
  const printSheet = (rows, subtitle, { showType = false, extraCharges = [] } = {}) => {
    if (rows.length === 0) return;

    // Only charges that actually carry a value reach paper
    const printExtras = extraCharges.filter(x => (parseFloat(x.amount) || 0) !== 0);
    const printExtrasTotal = printExtras.reduce((s, x) => s + (parseFloat(x.amount) || 0), 0);
    const printExtrasCash = printExtras.reduce((s, x) => s + (x.payBy === 'Cash' ? (parseFloat(x.amount) || 0) : 0), 0);
    const printExtrasBank = printExtrasTotal - printExtrasCash;

    const t = rows.reduce((a, r) => ({
      paidDays: a.paidDays + (r.paidDays || 0),
      deductionAmount: a.deductionAmount + (r.deductionAmount || 0),
      salaryBeforeOT: a.salaryBeforeOT + (parseFloat(r.salaryBeforeOT) || 0),
      otPay: a.otPay + (r.otPay || 0),
      bonus: a.bonus + (r.bonus || 0),
      netSalary: a.netSalary + (r.netSalary || 0),
      bank: a.bank + (r.payBy === 'Cash' ? 0 : (r.netSalary || 0)),
      cash: a.cash + (r.payBy === 'Cash' ? (r.netSalary || 0) : 0),
    }), { paidDays: 0, deductionAmount: 0, salaryBeforeOT: 0, otPay: 0, bonus: 0, netSalary: 0, bank: 0, cash: 0 });

    const bodyRows = rows.map((r, i) => {
      const remarks = [r.bonusReason && `Bonus: ${r.bonusReason}`, r.deductionNote || r.deductionReason]
        .filter(Boolean).join(' · ');
      return `<tr>
        <td>${i + 1}</td><td>${esc(r.employeeId)}</td>
        <td class="l">${esc(r.name)}</td><td class="l">${esc(r.designation)}</td>
        ${showType ? `<td>${r.empType === 'staff' ? 'Staff' : 'Labour'}</td>` : ''}
        <td>${r.payBy}</td>
        <td>${fmt(r.paidDays)}</td><td>${fmt(r.deductionAmount)}</td><td>${fmt(r.ratePerHour)}</td>
        <td>${fmt(r.salaryBeforeOT)}</td>
        <td>${fmt(r.otHours)}</td><td>${fmt(r.otPay)}</td><td>${fmt(r.bonus)}</td>
        <td class="net">${fmt(r.netSalary)}</td>
        <td class="l remarks">${esc(remarks)}</td>
      </tr>`;
    }).join('');

    const leadCols = 5 + (showType ? 1 : 0); // #, ID, Name, Designation, [Type], Pay By
    // Full width: lead cols + Paid Days, Deductions, Rate/Hr, Sal. B/F OT,
    // OT Hrs, OT Pay, Bonus, Net Salary, Remarks
    const printCols = leadCols + 9;

    const extraRows = printExtras.map(x => `<tr>
      <td colspan="${printCols - 2}" class="l">${esc(x.label || 'Extra charge')} (${x.payBy === 'Cash' ? 'Cash' : 'Bank Transfer'})</td>
      <td class="net">${fmt(parseFloat(x.amount) || 0)}</td><td></td>
    </tr>`).join('');

    const grandTotalRow = printExtras.length > 0 ? `<tr>
      <td colspan="${printCols - 2}" class="l">GRAND TOTAL</td>
      <td class="net">${fmt(t.netSalary + printExtrasTotal)}</td><td></td>
    </tr>` : '';

    const html = `<!DOCTYPE html><html><head><title>Payroll ${MONTH_NAMES[selectedMonth]} ${selectedYear} - ${esc(subtitle)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; font-size: 11px; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  .sub { color: #475569; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: right; }
  th { background: #f1f5f9; text-transform: uppercase; font-size: 9px; }
  td.l, th.l { text-align: left; }
  td.net { font-weight: bold; }
  td.remarks { font-size: 9px; color: #475569; max-width: 140px; }
  tfoot td { font-weight: bold; background: #f8fafc; }
  .summary { margin-top: 10px; display: flex; gap: 30px; font-size: 12px; }
  .sign { margin-top: 45px; display: flex; justify-content: space-between; }
  .sign div { border-top: 1px solid #64748b; width: 28%; text-align: center; padding-top: 4px; color: #475569; }
</style></head><body>
  <h1>Newell Electromechanical Works L.L.C</h1>
  <div class="sub">Payroll — ${esc(subtitle)} — ${MONTH_NAMES[selectedMonth]} ${selectedYear}
    &nbsp;·&nbsp; ${rows.length} employees &nbsp;·&nbsp; printed ${new Date().toLocaleDateString('en-GB')}</div>
  <table>
    <thead><tr>
      <th>#</th><th>ID</th><th class="l">Name</th><th class="l">Designation</th>
      ${showType ? '<th>Type</th>' : ''}
      <th>Pay By</th>
      <th>Paid Days</th><th>Deductions</th><th>Rate/Hr</th>
      <th>Sal. B/F OT</th>
      <th>OT Hrs</th><th>OT Pay</th><th>Bonus</th><th>Net Salary</th><th class="l">Remarks</th>
    </tr></thead>
    <tbody>${bodyRows}</tbody>
    <tfoot><tr>
      <td colspan="${leadCols}" class="l">TOTAL (${rows.length} employees)</td>
      <td>${fmt(t.paidDays)}</td><td>${fmt(t.deductionAmount)}</td><td></td>
      <td>${fmt(t.salaryBeforeOT)}</td>
      <td></td><td>${fmt(t.otPay)}</td><td>${fmt(t.bonus)}</td>
      <td class="net">${fmt(t.netSalary)}</td><td></td>
    </tr>${extraRows}${grandTotalRow}</tfoot>
  </table>
  <div class="summary">
    <span>Bank Transfer: <b>${fmt(t.bank + printExtrasBank)} AED</b>${printExtrasBank ? ` (incl. ${fmt(printExtrasBank)} extras)` : ''}</span>
    <span>Cash: <b>${fmt(t.cash + printExtrasCash)} AED</b>${printExtrasCash ? ` (incl. ${fmt(printExtrasCash)} extras)` : ''}</span>
    ${printExtras.length > 0 ? `<span>Extra Charges: <b>${fmt(printExtrasTotal)} AED</b></span>` : ''}
    <span>Grand Total: <b>${fmt(t.netSalary + printExtrasTotal)} AED</b></span>
  </div>
  <div class="sign"><div>Prepared by</div><div>Approved by</div><div>Received by</div></div>
  <script>window.onload = function(){ window.print(); }</script>
</body></html>`;

    const w = window.open('', '_blank');
    if (!w) { setSaveError('Popup blocked — allow popups for this site to print'); return; }
    w.document.write(html);
    w.document.close();
  };

  // --- Print a wet-signature sheet for ONE type (labour alone / staff alone) ---
  // Mirrors the signature sheet the site has always used on paper:
  // ID · Name · Designation · Deductions · Paid Days · Rate/Hr · Total B/F OT ·
  // OT Hours · OT Pay · Net Salary · Signature (blank box the worker signs).
  // Pay By / Bonus / Remarks are deliberately dropped so the box stays wide.
  const printSignatureSheet = (rows, subtitle) => {
    if (rows.length === 0) return;

    // Only labour rows persist salary_before_ot; for staff, reconstruct the
    // pre-OT gross from the saved figures (net = gross + OT + bonus - deductions).
    const bfOT = (r) => (r.salaryBeforeOT !== undefined && r.salaryBeforeOT !== null)
      ? r.salaryBeforeOT
      : (r.netSalary || 0) - (r.otPay || 0) - (r.bonus || 0) + (r.deductionAmount || 0);

    const t = rows.reduce((a, r) => ({
      deductionAmount: a.deductionAmount + (r.deductionAmount || 0),
      paidDays: a.paidDays + (r.paidDays || 0),
      salaryBeforeOT: a.salaryBeforeOT + bfOT(r),
      otHours: a.otHours + (r.otHours || 0),
      otPay: a.otPay + (r.otPay || 0),
      netSalary: a.netSalary + (r.netSalary || 0),
    }), { deductionAmount: 0, paidDays: 0, salaryBeforeOT: 0, otHours: 0, otPay: 0, netSalary: 0 });

    const bodyRows = rows.map((r, i) => `<tr>
      <td>${i + 1}</td><td>${esc(r.employeeId)}</td>
      <td class="l">${esc(r.name)}</td><td class="l">${esc(r.designation)}</td>
      <td>${fmt(r.deductionAmount)}</td><td>${fmt(r.paidDays)}</td><td>${fmt(r.ratePerHour)}</td>
      <td>${fmt(bfOT(r))}</td><td>${fmt(r.otHours)}</td><td>${fmt(r.otPay)}</td>
      <td class="net">${fmt(r.netSalary)}</td>
      <td class="sigbox"></td>
    </tr>`).join('');

    const html = `<!DOCTYPE html><html><head><title>Payroll Signature Sheet ${esc(subtitle)} - ${MONTH_NAMES[selectedMonth]} ${selectedYear}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 0; font-size: 11px; }
  h1 { font-size: 16px; margin: 0 0 2px; }
  .sub { color: #475569; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #94a3b8; padding: 4px 6px; text-align: right; }
  th { background: #f1f5f9; text-transform: uppercase; font-size: 9px; }
  td { height: 26px; }
  td.l, th.l { text-align: left; }
  td.net { font-weight: bold; }
  td.sigbox { width: 18%; }
  th.sig { width: 18%; }
  tfoot td { font-weight: bold; background: #f8fafc; }
  /* Repeat the header on every page and never split a person across pages */
  thead { display: table-header-group; }
  tfoot { display: table-row-group; }
  tr { page-break-inside: avoid; }
  .sign { margin-top: 40px; display: flex; justify-content: space-between; }
  .sign div { border-top: 1px solid #64748b; width: 28%; text-align: center; padding-top: 4px; color: #475569; }
</style></head><body>
  <h1>Newell Electromechanical Works L.L.C</h1>
  <div class="sub">Salary Payment — Signature Sheet — ${esc(subtitle)} — ${MONTH_NAMES[selectedMonth]} ${selectedYear}
    &nbsp;·&nbsp; ${rows.length} employees &nbsp;·&nbsp; printed ${new Date().toLocaleDateString('en-GB')}</div>
  <table>
    <thead><tr>
      <th>#</th><th>ID</th><th class="l">Name of Employee</th><th class="l">Designation</th>
      <th>Deductions</th><th>Paid Days</th><th>Rate/Hr</th><th>Total B/F OT</th>
      <th>OT Hours</th><th>OT Pay</th><th>Net Salary</th><th class="sig">Signature</th>
    </tr></thead>
    <tbody>${bodyRows}</tbody>
    <tfoot><tr>
      <td colspan="4" class="l">TOTAL (${rows.length} employees)</td>
      <td>${fmt(t.deductionAmount)}</td><td>${fmt(t.paidDays)}</td><td></td>
      <td>${fmt(t.salaryBeforeOT)}</td><td>${fmt(t.otHours)}</td><td>${fmt(t.otPay)}</td>
      <td class="net">${fmt(t.netSalary)}</td><td></td>
    </tr></tfoot>
  </table>
  <div class="sign"><div>Prepared by</div><div>Approved by</div><div>Paid by</div></div>
  <script>window.onload = function(){ window.print(); }</script>
</body></html>`;

    const w = window.open('', '_blank');
    if (!w) { setSaveError('Popup blocked — allow popups for this site to print'); return; }
    w.document.write(html);
    w.document.close();
  };

  // Signature sheet for one type, from the SAVED payroll of the selected month.
  // method: 'Cash' | 'Bank' | null (everyone). Cash is the normal case — bank
  // transfers don't get signed for.
  const handlePrintSignature = async (type, method = 'Cash') => {
    setShowPrintMenu(false);
    const typeLabel = type === 'staff' ? 'Staff' : 'Labour';
    try {
      const res = await axios.get(`${API_BASE_URL}/payroll`, {
        params: { month: selectedMonth, year: selectedYear, type }
      });
      let rows = (res.data.success && res.data.data) ? res.data.data : [];
      if (method) {
        rows = rows.filter(r => ((r.isCash || r.paymentMethod === 'Cash') ? 'Cash' : 'Bank') === method);
      }
      if (rows.length === 0) {
        setSaveError(method
          ? `No saved ${method.toLowerCase()} ${typeLabel.toLowerCase()} payments for ${MONTH_NAMES[selectedMonth]} ${selectedYear} — mark them as ${method} and save first`
          : `No saved ${typeLabel.toLowerCase()} payroll for ${MONTH_NAMES[selectedMonth]} ${selectedYear} — save it first`);
        return;
      }
      printSignatureSheet(rows, method ? `${typeLabel} — ${method}` : typeLabel);
    } catch (err) {
      setSaveError(err.response?.data?.error || err.message);
    }
  };

  // Signature sheet from the on-screen ticked rows — the way to print a single
  // employee (or any subset). Untick "select all", tick who you want, print.
  const handlePrintSignatureSelected = () => {
    setShowPrintMenu(false);
    const rows = filteredDisplayData.filter(r => selectedIds.has(r.employeeId));
    if (rows.length === 0) {
      setSaveError('No employees ticked — tick the rows you want on the signature sheet');
      return;
    }
    const typeLabel = selectedType === 'all' ? 'Labour + Staff'
      : selectedType === 'labour' ? 'Labour' : 'Staff';
    const filterLabel = paymentFilter === 'cash' ? ' — Cash'
      : paymentFilter === 'bank' ? ' — Bank' : '';
    printSignatureSheet(rows, `${typeLabel}${filterLabel}`);
  };

  // Print the current on-screen view (selected rows, respects Bank/Cash tab)
  const handlePrint = () => {
    const rows = filteredDisplayData
      .filter(r => selectedIds.has(r.employeeId))
      .map(r => ({ ...r, payBy: isCashEmployee(r.employeeId) ? 'Cash' : 'Bank' }));
    const label = selectedType === 'all' ? 'All (Labour + Staff)'
      : selectedType === 'labour' ? 'Labour' : 'Staff';
    printSheet(rows, label, {
      showType: selectedType === 'all',
      extraCharges: extras,
    });
  };

  // Print Labour + Staff combined from the SAVED payroll of the selected month.
  // method: 'Cash' | 'Bank' | null (everyone)
  const handlePrintAll = async (method) => {
    setShowPrintMenu(false);
    try {
      const [labRes, stRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/payroll`, { params: { month: selectedMonth, year: selectedYear, type: 'labour' } }),
        axios.get(`${API_BASE_URL}/payroll`, { params: { month: selectedMonth, year: selectedYear, type: 'staff' } }),
      ]);
      const tag = (res, empType) => (res.data.success ? res.data.data || [] : [])
        .map(r => ({ ...savedRow(r, empType), payBy: (r.isCash || r.paymentMethod === 'Cash') ? 'Cash' : 'Bank' }));
      let rows = [...tag(labRes, 'labour'), ...tag(stRes, 'staff')];
      if (method) rows = rows.filter(r => r.payBy === method);
      if (rows.length === 0) {
        setSaveError(method
          ? `No saved ${method.toLowerCase()} payments for ${MONTH_NAMES[selectedMonth]} ${selectedYear} — save the payroll first`
          : `No saved payroll for ${MONTH_NAMES[selectedMonth]} ${selectedYear} — save it first`);
        return;
      }
      const label = method === 'Cash' ? 'Cash Payments (Labour + Staff)'
        : method === 'Bank' ? 'Bank Transfers (Labour + Staff)'
        : 'All Employees (Labour + Staff)';
      // The page's extra charges (pension, transfer fee…) go on the sheet of
      // the way they are paid: Cash sheet gets the cash ones, Bank the rest.
      const extraCharges = method
        ? extras.filter(x => ((x.payBy || 'Bank') === 'Cash' ? 'Cash' : 'Bank') === method)
        : extras;
      printSheet(rows, label, { showType: true, extraCharges });
    } catch (err) {
      setSaveError(err.response?.data?.error || err.message);
    }
  };

  // --- Totals (only selected employees with overrides applied) ---
  const totals = useMemo(() => {
    if (!displayData || displayData.length === 0) return null;
    const selectedData = displayData.filter(r => selectedIds.has(r.employeeId));
    if (selectedData.length === 0) return { count: 0, paidDays: 0, deductionAmount: 0, salaryBeforeOT: 0, otPay: 0, bonus: 0, netSalary: 0, bankSalary: 0, cashSalary: 0, bankCount: 0, cashCount: 0 };

    return selectedData.reduce((acc, r) => {
      const isCash = isCashEmployee(r.employeeId);
      return {
        count: acc.count + 1,
        paidDays: acc.paidDays + (r.paidDays || 0),
        deductionAmount: acc.deductionAmount + (r.deductionAmount || 0),
        salaryBeforeOT: acc.salaryBeforeOT + (r.salaryBeforeOT || 0),
        otPay: acc.otPay + (r.otPay || 0),
        bonus: acc.bonus + (r.bonus || 0),
        netSalary: acc.netSalary + (r.netSalary || 0),
        bankSalary: acc.bankSalary + (isCash ? 0 : (r.netSalary || 0)),
        cashSalary: acc.cashSalary + (isCash ? (r.netSalary || 0) : 0),
        bankCount: acc.bankCount + (isCash ? 0 : 1),
        cashCount: acc.cashCount + (isCash ? 1 : 0),
      };
    }, { count: 0, paidDays: 0, deductionAmount: 0, salaryBeforeOT: 0, otPay: 0, bonus: 0, netSalary: 0, bankSalary: 0, cashSalary: 0, bankCount: 0, cashCount: 0 });
  }, [displayData, selectedIds, cashEmployees]);

  // --- Render ---
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <PageHeader
        title="Payroll"
        subtitle={`${MONTH_NAMES[selectedMonth]} ${selectedYear}`}
        icon={HiCurrencyDollar}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">

        {/* Type Tabs */}
        <div className="flex flex-wrap gap-4 mb-6 items-center">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-1 inline-flex gap-1">
            {[
              { value: 'labour', label: 'Labour' },
              { value: 'staff', label: 'Staff' },
              { value: 'all', label: 'All' },
            ].map(tab => (
              <button
                key={tab.value}
                onClick={() => setSelectedType(tab.value)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  selectedType === tab.value
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Payment Filter Tabs */}
          {displayData.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-1 inline-flex gap-1">
              {[
                { value: 'all', label: `All (${paymentCounts.total})` },
                { value: 'bank', label: `Bank (${paymentCounts.bank})` },
                { value: 'cash', label: `Cash (${paymentCounts.cash})` },
              ].map(tab => (
                <button
                  key={tab.value}
                  onClick={() => setPaymentFilter(tab.value)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    paymentFilter === tab.value
                      ? tab.value === 'cash' ? 'bg-yellow-400 text-yellow-900 shadow-sm' : 'bg-emerald-500 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.value === 'cash' && <HiCash className="w-4 h-4 inline mr-1" />}
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Month / Year + Actions */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-6">
          <div className="flex flex-wrap gap-4 items-center justify-between">
            <div className="flex items-center gap-3">
              <select
                value={selectedMonth}
                onChange={(e) => { setSelectedMonth(parseInt(e.target.value)); setPayrollResults(null); }}
                className="text-sm font-medium text-slate-700 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={idx} value={idx}>{name}</option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => { setSelectedYear(parseInt(e.target.value)); setPayrollResults(null); }}
                className="text-sm font-medium text-slate-700 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                {[2024, 2025, 2026, 2027].map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <button
                onClick={() => { refreshEmp(); refreshAtt(); }}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
                title="Refresh data"
              >
                <HiRefresh className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2 items-center">
              {/* Draft indicator */}
              {hasDraft && (Object.keys(overrides).length > 0 || cashEmployees.size > 0) && (
                <div className="flex items-center gap-2 text-xs text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full border border-amber-200">
                  <div className="w-2 h-2 bg-amber-500 rounded-full animate-pulse" />
                  <span>Draft saved</span>
                  <button
                    onClick={() => {
                      clearDraft();
                      setOverrides({});
                      setCashEmployees(new Set());
                      if (payrollResults) {
                        setSelectedIds(new Set(payrollResults.map(r => r.employeeId)));
                      }
                    }}
                    className="ml-1 text-amber-400 hover:text-red-500 transition-colors"
                    title="Discard draft"
                  >
                    ✕
                  </button>
                </div>
              )}
              <button
                onClick={toggleHistory}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
                  showHistory ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                }`}
                title="View all saved payrolls"
              >
                <HiFolderOpen className="w-4 h-4" />
                Saved Payrolls
              </button>
              <button
                onClick={handleCalculate}
                disabled={isLoading}
                className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors text-sm font-medium disabled:opacity-50"
              >
                {isLoading ? 'Loading...' : 'Calculate Payroll'}
              </button>
              <button
                onClick={() => setShowPayslips(true)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 transition-colors text-sm font-medium"
                title="Show this month's payslip on each person's own page"
              >
                Payslips
              </button>
              <div className="relative" ref={printMenuRef}>
                <button
                  onClick={() => setShowPrintMenu(!showPrintMenu)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700 transition-colors text-sm font-medium"
                >
                  <HiPrinter className="w-4 h-4" />
                  Print
                </button>
                {showPrintMenu && (
                  <div className="absolute right-0 mt-1 z-50 w-64 bg-white rounded-lg shadow-lg border border-slate-200 py-1">
                    {displayData.length > 0 && (() => {
                      // Exactly what handlePrint will print: current payment
                      // filter ∩ checkbox selection
                      const printCount = filteredDisplayData.filter(r => selectedIds.has(r.employeeId)).length;
                      const typeLabel = selectedType === 'all' ? 'Labour + Staff' : selectedType === 'labour' ? 'Labour' : 'Staff';
                      const filterLabel = paymentFilter === 'cash' ? ' · Cash only' : paymentFilter === 'bank' ? ' · Bank only' : '';
                      return (
                        <>
                          <button
                            onClick={() => { setShowPrintMenu(false); handlePrint(); }}
                            disabled={printCount === 0}
                            className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            This view ({typeLabel}{filterLabel}, {printCount} people)
                          </button>
                          <div className="border-t border-slate-100 my-1" />
                        </>
                      );
                    })()}
                    <div className="px-3 py-1 text-xs text-slate-400 font-medium">
                      Signature sheet
                    </div>
                    {displayData.length > 0 && (() => {
                      const n = filteredDisplayData.filter(r => selectedIds.has(r.employeeId)).length;
                      return (
                        <button
                          onClick={handlePrintSignatureSelected}
                          disabled={n === 0}
                          className="w-full text-left px-3 py-2 text-sm text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 flex items-center gap-2"
                          title="Prints exactly the rows ticked in the table below"
                        >
                          <HiPencilAlt className="w-4 h-4" />
                          Ticked rows ({n} {n === 1 ? 'person' : 'people'})
                        </button>
                      );
                    })()}
                    <div className="px-3 py-1 text-xs text-slate-400">
                      from saved {MONTH_NAMES[selectedMonth]} payroll:
                    </div>
                    <button
                      onClick={() => handlePrintSignature('labour', 'Cash')}
                      className="w-full text-left px-3 py-2 text-sm text-amber-700 hover:bg-amber-50 flex items-center gap-2"
                    >
                      <HiPencilAlt className="w-4 h-4" /> Labour — Cash only
                    </button>
                    <button
                      onClick={() => handlePrintSignature('staff', 'Cash')}
                      className="w-full text-left px-3 py-2 text-sm text-blue-700 hover:bg-blue-50 flex items-center gap-2"
                    >
                      <HiPencilAlt className="w-4 h-4" /> Staff — Cash only
                    </button>
                    <button
                      onClick={() => handlePrintSignature('labour', null)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-500 hover:bg-slate-50 pl-9"
                    >
                      Labour — everyone (cash + bank)
                    </button>
                    <button
                      onClick={() => handlePrintSignature('staff', null)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-500 hover:bg-slate-50 pl-9"
                    >
                      Staff — everyone (cash + bank)
                    </button>
                    <div className="border-t border-slate-100 my-1" />
                    <div className="px-3 py-1 text-xs text-slate-400 font-medium">
                      From saved {MONTH_NAMES[selectedMonth]} payroll — Labour + Staff
                    </div>
                    <button
                      onClick={() => handlePrintAll('Cash')}
                      className="w-full text-left px-3 py-2 text-sm text-yellow-700 hover:bg-yellow-50 flex items-center gap-2"
                    >
                      <HiCash className="w-4 h-4" /> All Cash payments
                    </button>
                    <button
                      onClick={() => handlePrintAll('Bank')}
                      className="w-full text-left px-3 py-2 text-sm text-blue-700 hover:bg-blue-50"
                    >
                      All Bank transfers
                    </button>
                    <button
                      onClick={() => handlePrintAll(null)}
                      className="w-full text-left px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      Everyone (all payments)
                    </button>
                  </div>
                )}
              </div>
              {displayData.length > 0 && (
                <div className="relative" ref={wpsMenuRef}>
                  <button
                    onClick={openWpsMenu}
                    disabled={!isAllView}
                    className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:opacity-50"
                    title={isAllView ? 'Pick the company and download its WPS bank file for this month' : 'Switch to All to export WPS'}
                  >
                    <HiDocumentDownload className="w-4 h-4" />
                    WPS Excel
                  </button>
                  {showWpsMenu && (
                    <div className="absolute right-0 mt-1 z-50 w-72 bg-white rounded-lg shadow-lg border border-slate-200 py-1">
                      <div className="px-3 py-1 text-xs text-slate-400 font-medium">
                        WPS file for {MONTH_NAMES[selectedMonth]} {selectedYear}
                      </div>
                      {wpsLoading && wpsRoster === null ? (
                        <div className="px-3 py-2 text-sm text-slate-400">Loading…</div>
                      ) : wpsCompanies.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500">
                          No WPS list saved yet. Upload last month's WPS file for each company once — after that you just pick the company.
                        </div>
                      ) : (
                        wpsCompanies.map(c => (
                          <button
                            key={c.compMol}
                            onClick={() => { setShowWpsMenu(false); setWpsCompany(c.compMol); }}
                            className="w-full text-left px-3 py-2 text-sm text-blue-700 hover:bg-blue-50"
                          >
                            <div className="font-medium">{companyName(c.compMol)}</div>
                            <div className="text-xs text-slate-400">{c.rows.length} people on the bank file</div>
                          </button>
                        ))
                      )}
                      <div className="border-t border-slate-100 my-1" />
                      <button
                        onClick={() => wpsInputRef.current?.click()}
                        className="w-full text-left px-3 py-2 text-xs text-slate-600 hover:bg-slate-50"
                        title="Pick one or both companies' WPS .xls — replaces that company's saved list (new hires, bank changes)"
                      >
                        Upload / update WPS file…
                      </button>
                    </div>
                  )}
                  <input ref={wpsInputRef} type="file" accept=".xls,.xlsx" multiple onChange={handleWpsFiles} className="hidden" />
                </div>
              )}
              {displayData.length > 0 && (
                <button
                  onClick={handleSave}
                  disabled={saving || selectedIds.size === 0}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors text-sm font-medium disabled:opacity-50"
                >
                  <HiSave className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Saved payroll history */}
        {showHistory && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 mb-6 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="font-semibold text-slate-700">Saved Payrolls</span>
              <button onClick={() => setShowHistory(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            {historyLoading ? (
              <div className="p-6 text-center text-slate-400 text-sm">Loading…</div>
            ) : history.length === 0 ? (
              <div className="p-6 text-center text-slate-500 text-sm">No saved payrolls yet — calculate and save a month first.</div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {history.map(h => {
                  const isCurrent = h.month === selectedMonth && h.year === selectedYear && h.type === selectedType;
                  return (
                    <div
                      key={`${h.year}-${h.month}-${h.type}`}
                      className={`flex items-center transition-colors ${isCurrent ? 'bg-purple-50' : 'hover:bg-slate-50'}`}
                    >
                    <button
                      onClick={() => openHistoryEntry(h)}
                      className="flex-1 min-w-0 flex flex-wrap items-center gap-x-6 gap-y-1 pl-4 pr-2 py-3 text-left"
                    >
                      <span className="font-medium text-slate-800 w-36">
                        {MONTH_NAMES[h.month]} {h.year}
                        {isCurrent && <span className="ml-2 text-xs text-purple-600">(viewing)</span>}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        h.type === 'staff' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {h.type === 'staff' ? 'Staff' : 'Labour'}
                      </span>
                      <span className="text-sm text-slate-500">{h.employees} employees</span>
                      {h.cashCount > 0 && (
                        <span className="text-xs text-yellow-600 flex items-center gap-1">
                          <HiCash className="w-3 h-3" /> {h.cashCount} cash
                        </span>
                      )}
                      {h.totalBonus > 0 && (
                        <span className="text-xs text-emerald-600">bonus {fmt(h.totalBonus)}</span>
                      )}
                      <span className="ml-auto font-bold text-orange-700">{fmt(h.totalNet)} AED</span>
                    </button>
                    <button
                      onClick={() => deleteHistoryEntry(h)}
                      title={`Delete saved ${MONTH_NAMES[h.month]} ${h.year} ${typeName(h.type)} payroll`}
                      aria-label={`Delete saved ${MONTH_NAMES[h.month]} ${h.year} ${typeName(h.type)} payroll`}
                      className="mr-3 p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex-shrink-0"
                    >
                      <HiTrash className="w-4 h-4" />
                    </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Status messages */}
        {saveError && (
          <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-red-700 text-sm">
            <HiExclamationCircle className="w-5 h-5 flex-shrink-0" />
            {saveError}
          </div>
        )}
        {saveSuccess && (
          <div className="mb-4 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-emerald-700 text-sm">
            {saveSuccess}
          </div>
        )}
        {empError && (
          <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-red-700 text-sm">
            Employees: {empError}
          </div>
        )}
        {attError && (
          <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-red-700 text-sm">
            Attendance: {attError}
          </div>
        )}

        {/* Absent x2: chosen absent days cost two days' pay instead of one */}
        {payrollResults && selectedType !== 'staff' && (
          <div className="mb-4 bg-white rounded-xl border border-red-100 shadow-sm">
            <button
              type="button"
              onClick={() => setShowDoublePanel(v => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-left"
            >
              <span className="text-sm font-semibold text-slate-700">
                Double deduction days
                {doubleMarkCount > 0 && (
                  <span className="ml-2 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-full px-2 py-0.5">
                    {doubleMarkCount} marked
                  </span>
                )}
              </span>
              <span className="text-xs text-slate-400">{showDoublePanel ? 'Hide' : 'Show'}</span>
            </button>
            {showDoublePanel && (
              <div className="px-4 pb-4 border-t border-slate-100">
                <p className="text-xs text-slate-500 mt-3">
                  Each ticked labourer loses 2 days' pay for that date instead of 1.
                  These days are not counted toward the 4-absence rule.
                </p>
                {!calcAdjustments && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">
                    These rows were loaded from the saved payroll. Click Calculate Payroll to apply changes.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <label className="text-sm text-slate-600" htmlFor="double-day">Date</label>
                  <select
                    id="double-day"
                    value={pickerDay}
                    onChange={(e) => setDoublePickerDay(parseInt(e.target.value))}
                    className="text-sm text-slate-700 border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    {Array.from({ length: daysInSelectedMonth }, (_, i) => i + 1).map(day => {
                      const n = (absentByDay[day] || []).length;
                      return (
                        <option key={day} value={day}>
                          {day} {monthAbbr}{n > 0 ? ` (${n} absent)` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
                {(absentByDay[pickerDay] || []).length === 0 ? (
                  <p className="text-sm text-slate-400 mt-3">Nobody is marked Absent on {pickerDay} {monthAbbr}.</p>
                ) : (
                  <div className="grid gap-1 mt-3 sm:grid-cols-2 lg:grid-cols-3">
                    {absentByDay[pickerDay].map(p => {
                      const checked = (doubleDays[p.employeeId] || []).includes(pickerDay);
                      return (
                        <label
                          key={p.employeeId}
                          className={`flex items-center gap-2 text-sm rounded-lg px-2 py-1.5 cursor-pointer ${checked ? 'bg-red-50 text-red-700' : 'hover:bg-slate-50 text-slate-700'}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDoubleDay(p.employeeId, pickerDay)}
                            className="w-4 h-4 rounded border-slate-300 text-red-500 focus:ring-red-500"
                          />
                          <span className="text-slate-400 text-xs">{p.employeeId}</span>
                          <span className="truncate">{p.name}</span>
                          {checked && <span className="ml-auto text-xs font-semibold">x2</span>}
                        </label>
                      );
                    })}
                  </div>
                )}
                {doubleMarksByDay.length > 0 && (
                  <div className="mt-4 space-y-1">
                    <div className="text-xs font-semibold text-slate-500 uppercase">Marked this month</div>
                    {doubleMarksByDay.map(({ day, people }) => (
                      <div key={day} className="flex flex-wrap items-center gap-1.5 text-sm">
                        <button
                          type="button"
                          onClick={() => setDoublePickerDay(day)}
                          className="font-medium text-slate-700 hover:text-orange-600"
                        >
                          {day} {monthAbbr}:
                        </button>
                        {people.map(p => (
                          <span
                            key={p.employeeId}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${p.stillAbsent ? 'bg-red-50 border-red-200 text-red-700' : 'bg-slate-50 border-slate-200 text-slate-400 line-through'}`}
                            title={p.stillAbsent ? '' : 'Not Absent on this day in Attendance, so it is ignored'}
                          >
                            {p.name}
                            <button
                              type="button"
                              onClick={() => toggleDoubleDay(p.employeeId, day)}
                              className="hover:text-red-900"
                              title="Remove"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Summary cards (only selected employees) */}
        {displayData.length > 0 && totals && (
          <div className="grid gap-4 mb-6 grid-cols-2 sm:grid-cols-5 lg:grid-cols-9">
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-3">
              <div className="text-xs text-slate-500">Employees</div>
              <div className="text-xl font-bold text-slate-800">{totals.count}</div>
            </div>
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-3">
              <div className="text-xs text-slate-500">Total Paid Days</div>
              <div className="text-xl font-bold text-slate-800">{totals.paidDays}</div>
            </div>
            <div
              className="bg-white rounded-lg border border-slate-200 shadow-sm p-3"
              title="Paid days x daily rate, before OT, bonus and deductions"
            >
              <div className="text-xs text-slate-500">Salary B/F OT &amp; Bonus</div>
              <div className="text-xl font-bold text-slate-800">{fmt(totals.salaryBeforeOT)}</div>
            </div>
            <div className="bg-white rounded-lg border border-red-100 shadow-sm p-3">
              <div className="text-xs text-red-500">Total Deductions</div>
              <div className="text-xl font-bold text-red-600">{fmt(totals.deductionAmount)}</div>
            </div>
            <div className="bg-white rounded-lg border border-emerald-100 shadow-sm p-3">
              <div className="text-xs text-emerald-500">Total OT Pay</div>
              <div className="text-xl font-bold text-emerald-600">{fmt(totals.otPay)}</div>
            </div>
            <div className="bg-white rounded-lg border border-emerald-100 shadow-sm p-3">
              <div className="text-xs text-emerald-500">Total Bonus</div>
              <div className="text-xl font-bold text-emerald-600">{fmt(totals.bonus)}</div>
            </div>
            <div className="bg-white rounded-lg border border-orange-100 shadow-sm p-3">
              <div className="text-xs text-orange-600">
                {extras.length > 0 ? 'Grand Total' : 'Total Net Salary'}
              </div>
              <div className="text-xl font-bold text-orange-700">
                {fmt(totals.netSalary + extrasTotal)}
              </div>
              {extras.length > 0 && (
                <div className="text-xs text-orange-400">incl. {fmt(extrasTotal)} extras</div>
              )}
            </div>
            {/* Bank vs Cash breakdown */}
            <div className="bg-white rounded-lg border border-blue-100 shadow-sm p-3">
              <div className="text-xs text-blue-500">Bank Transfer</div>
              <div className="text-lg font-bold text-blue-600">{fmt(totals.bankSalary + extrasBank)}</div>
              <div className="text-xs text-blue-400">
                {totals.bankCount} people{extrasBank ? ` + ${fmt(extrasBank)} extras` : ''}
              </div>
            </div>
            <div className="bg-yellow-50 rounded-lg border border-yellow-300 shadow-sm p-3">
              <div className="text-xs text-yellow-600 flex items-center gap-1">
                <HiCash className="w-3 h-3" /> Cash
              </div>
              <div className="text-lg font-bold text-yellow-700">{fmt(totals.cashSalary + extrasCash)}</div>
              <div className="text-xs text-yellow-500">
                {totals.cashCount} people{extrasCash ? ` + ${fmt(extrasCash)} extras` : ''}
              </div>
            </div>
          </div>
        )}

        {/* Results Table */}
        {displayData.length > 0 ? (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === displayData.length && displayData.length > 0}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500"
                      />
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase">#</th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase">ID</th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Name</th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-slate-600 uppercase">Designation</th>
                    {isAllView && <th className="px-3 py-3 text-center text-xs font-semibold text-slate-600 uppercase">Type</th>}
                    <th className="px-3 py-3 text-center text-xs font-semibold text-yellow-600 uppercase">Cash</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-slate-600 uppercase">Paid Days</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-red-500 uppercase">Deductions</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-slate-600 uppercase">Rate/Hr</th>
                    <th
                      className="px-3 py-3 text-right text-xs font-semibold text-slate-600 uppercase"
                      title="Salary before OT and bonus: paid days x daily rate"
                    >
                      Sal. B/F OT
                    </th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-emerald-500 uppercase">OT Hrs</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-emerald-500 uppercase">OT Pay</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-emerald-600 uppercase">Bonus</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-orange-600 uppercase">Net Salary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDisplayData.map((row, i) => {
                    const isSelected = selectedIds.has(row.employeeId);
                    const isCash = isCashEmployee(row.employeeId);
                    return (
                      <tr
                        key={row.employeeId}
                        className={`transition-colors ${isCash ? 'bg-yellow-50 hover:bg-yellow-100' : 'hover:bg-slate-50'} ${!isSelected ? 'opacity-40' : ''}`}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelection(row.employeeId)}
                            className="w-4 h-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-slate-400 text-xs">{i + 1}</td>
                        <td className="px-3 py-2.5 font-mono text-slate-500 text-xs">{row.employeeId}</td>
                        <td className="px-3 py-2.5 font-medium text-slate-800">
                          {row.name}
                          {row.endReason && (
                            <span
                              className="ml-2 text-xs px-1.5 py-0.5 rounded-full font-medium bg-violet-100 text-violet-700 align-middle"
                              title={`${row.endReason} on ${row.endDate} — days from that date onwards are not counted`}
                            >
                              {row.endReason}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">{row.designation}</td>
                        {isAllView && (
                          <td className="px-3 py-2.5 text-center">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              row.empType === 'staff' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
                            }`}>
                              {row.empType === 'staff' ? 'Staff' : 'Labour'}
                            </span>
                          </td>
                        )}
                        <td className="px-3 py-2.5 text-center">
                          <button
                            onClick={() => toggleCash(row.employeeId)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isCash
                                ? 'bg-yellow-400 text-yellow-900 shadow-sm'
                                : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                            }`}
                            title={isCash ? 'Click to change to Bank Transfer' : 'Click to mark as Cash'}
                          >
                            <HiCash className="w-4 h-4" />
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <EditableCell
                            value={row.paidDays}
                            onChange={(v) => handleOverride(row.employeeId, 'paidDays', v)}
                            isModified={isFieldModified(row.employeeId, 'paidDays')}
                            className="text-slate-700"
                          />
                        </td>
                        <td
                          className="px-3 py-2.5 text-right"
                          title={[row.deductionReason, row.deductionNote].filter(Boolean).join(' — ')}
                        >
                          <EditableCell
                            value={row.deductionAmount}
                            onChange={(v) => handleOverride(row.employeeId, 'deductionAmount', v)}
                            isModified={isFieldModified(row.employeeId, 'deductionAmount')}
                            className="text-red-600"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <EditableCell
                            value={row.ratePerHour}
                            onChange={(v) => handleOverride(row.employeeId, 'ratePerHour', v)}
                            isModified={isFieldModified(row.employeeId, 'ratePerHour')}
                            className="text-slate-600"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <EditableCell
                            value={row.salaryBeforeOT}
                            onChange={(v) => handleOverride(row.employeeId, 'salaryBeforeOT', v)}
                            isModified={isFieldModified(row.employeeId, 'salaryBeforeOT')}
                            className="text-slate-700"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <EditableCell
                            value={row.otHours}
                            onChange={(v) => handleOverride(row.employeeId, 'otHours', v)}
                            isModified={isFieldModified(row.employeeId, 'otHours')}
                            className="text-emerald-600"
                          />
                          {/* Part of the total worked on Sundays, paid ×1 not ×1.25 */}
                          {row.sundayOtHours > 0 && (
                            <div className="text-[10px] text-violet-500 whitespace-nowrap">incl. {row.sundayOtHours} Sun</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <EditableCell
                            value={row.otPay}
                            onChange={(v) => handleOverride(row.employeeId, 'otPay', v)}
                            isModified={isFieldModified(row.employeeId, 'otPay')}
                            className="text-emerald-600"
                          />
                        </td>
                        <td
                          className="px-3 py-2.5 text-right"
                          title={row.bonusReason ? `Bonus: ${row.bonusReason}` : ''}
                        >
                          <EditableCell
                            value={row.bonus}
                            onChange={(v) => handleOverride(row.employeeId, 'bonus', v)}
                            isModified={isFieldModified(row.employeeId, 'bonus')}
                            className="text-emerald-600"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <EditableCell
                            value={row.netSalary}
                            onChange={(v) => handleOverride(row.employeeId, 'netSalary', v)}
                            isModified={isFieldModified(row.employeeId, 'netSalary')}
                            className="text-orange-700 font-bold"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {/* Totals row */}
                <tfoot className="bg-slate-50 border-t-2 border-slate-300">
                  <tr>
                    <td className="px-3 py-3"></td>
                    <td colSpan={isAllView ? 5 : 4} className="px-3 py-3 font-bold text-slate-700 text-sm">TOTAL ({totals?.count || 0} selected)</td>
                    <td className="px-3 py-3 text-center text-xs text-yellow-600">{totals?.cashCount || 0} cash</td>
                    <td className="px-3 py-3 text-right font-bold text-slate-700">{totals?.paidDays || 0}</td>
                    <td className="px-3 py-3 text-right font-bold text-red-600">{fmt(totals?.deductionAmount || 0)}</td>
                    <td className="px-3 py-3"></td>
                    <td className="px-3 py-3 text-right font-bold text-slate-700">{fmt(totals?.salaryBeforeOT || 0)}</td>
                    <td className="px-3 py-3"></td>
                    <td className="px-3 py-3 text-right font-bold text-emerald-600">{fmt(totals?.otPay || 0)}</td>
                    <td className="px-3 py-3 text-right font-bold text-emerald-600">{fmt(totals?.bonus || 0)}</td>
                    <td className="px-3 py-3 text-right font-bold text-orange-700 text-base">{fmt(totals?.netSalary || 0)}</td>
                  </tr>

                  {/* Extra charges — transfer fees etc. Saved per month in payroll_extras, not with the payroll rows. */}
                  {extras.map(x => (
                    <tr key={x.id} className="bg-white">
                      <td className="px-3 py-2"></td>
                      <td colSpan={tableCols - 2} className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => removeExtra(x.id)}
                            className="text-slate-300 hover:text-red-500 transition-colors text-lg leading-none px-1"
                            title="Remove this charge"
                          >
                            &times;
                          </button>
                          {/* input-field is w-full — the wrapper sets the actual width */}
                          <div className="w-72">
                            <input
                              type="text"
                              value={x.label}
                              onChange={(e) => updateExtra(x.id, 'label', e.target.value)}
                              placeholder="Extra charge (e.g. Bank transfer fee)"
                              className="input-field text-sm"
                            />
                          </div>
                          {/* How this charge is paid: counts into the Bank Transfer or Cash total */}
                          <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs font-medium">
                            {[{ value: 'Bank', label: 'Transfer' }, { value: 'Cash', label: 'Cash' }].map(opt => {
                              const active = (x.payBy || 'Bank') === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => updateExtra(x.id, 'payBy', opt.value)}
                                  className={`px-3 py-1.5 transition-colors ${
                                    active
                                      ? opt.value === 'Cash' ? 'bg-yellow-400 text-yellow-900' : 'bg-emerald-500 text-white'
                                      : 'bg-white text-slate-500 hover:bg-slate-50'
                                  }`}
                                >
                                  {opt.value === 'Cash' && <HiCash className="w-3 h-3 inline mr-1" />}
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="w-32 inline-block">
                          <input
                            type="number"
                            step="0.01"
                            value={x.amount}
                            onChange={(e) => updateExtra(x.id, 'amount', e.target.value)}
                            onFocus={(e) => e.target.select()}
                            className="input-field text-sm text-right font-semibold"
                          />
                        </div>
                      </td>
                    </tr>
                  ))}

                  <tr className="bg-white">
                    <td className="px-3 py-2"></td>
                    <td colSpan={tableCols - 1} className="px-3 py-2">
                      <button
                        onClick={addExtra}
                        className="text-sm font-medium text-orange-600 hover:text-orange-700"
                      >
                        + Add extra charge
                      </button>
                    </td>
                  </tr>

                  {/* Grand total — only meaningful once something extra is on the sheet */}
                  {extras.length > 0 && (
                    <tr className="bg-orange-50 border-t-2 border-orange-200">
                      <td className="px-3 py-3"></td>
                      <td colSpan={tableCols - 2} className="px-3 py-3 font-bold text-slate-700 text-sm">
                        GRAND TOTAL
                        <span className="ml-2 font-normal text-slate-500 text-xs">
                          net {fmt(totals?.netSalary || 0)} + extras {fmt(extrasTotal)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-orange-700 text-base">
                        {fmt((totals?.netSalary || 0) + extrasTotal)}
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          </div>
        ) : (
          /* Pre-calculate placeholder */
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
            <div className="w-16 h-16 bg-orange-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <HiCurrencyDollar className="w-8 h-8 text-orange-500" />
            </div>
            <h3 className="text-lg font-semibold text-slate-700 mb-1">Ready to calculate</h3>
            <p className="text-slate-500 text-sm">
              {isLoading
                ? 'Fetching employee and attendance data...'
                : `${employees.length} employees and ${attendance.length} attendance records loaded. Click "Calculate Payroll" to generate.`}
            </p>
          </div>
        )}
      </main>

      <SlideOutPanel isOpen={showPayslips} onClose={() => setShowPayslips(false)} title={`Payslips · ${MONTH_NAMES[selectedMonth]} ${selectedYear}`}>
        <PayslipsPanel year={selectedYear} month={selectedMonth} monthLabel={MONTH_NAMES[selectedMonth]} />
      </SlideOutPanel>

      {wpsCompany && wpsRoster && (
        <React.Suspense fallback={null}>
          <WpsExportModal
            key={wpsCompany}
            compMol={wpsCompany}
            roster={wpsRoster}
            payrollRows={displayData}
            isCashEmployee={isCashEmployee}
            toggleCash={toggleCash}
            month={selectedMonth}
            year={selectedYear}
            monthLabel={MONTH_NAMES[selectedMonth]}
            fmt={fmt}
            onClose={() => setWpsCompany(null)}
            onPairingsSaved={(pairs) => setWpsRoster(prev => (prev || []).map(r =>
              r.molCode in pairs ? { ...r, employeeId: pairs[r.molCode] } : r
            ))}
            onExported={(msg) => { setWpsCompany(null); setSaveError(null); setSaveSuccess(msg); }}
            onError={(msg) => setSaveError(msg)}
          />
        </React.Suspense>
      )}
    </div>
  );
}
