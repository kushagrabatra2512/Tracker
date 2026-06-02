import { useState, useEffect, useCallback, useRef, Fragment } from 'react';
import { supabase } from '../supabaseClient';
import { useToast } from '../context/ToastContext';
import { 
  Plus, 
  Search, 
  FileSpreadsheet, 
  FileText as FileIcon, 
  Edit2, 
  Trash2, 
  Calendar, 
  RefreshCw,
  X,
  AlertCircle,
  Clock,
  Lightbulb,
  StickyNote,
  CheckCircle2,
  AlertTriangle,
  Info,
  Zap
} from 'lucide-react';
import ConfirmationModal from '../components/ConfirmationModal';
import CustomSelect from '../components/CustomSelect';
import DatePicker from '../components/DatePicker';
import TimePicker from '../components/TimePicker';
import * as XLSX from 'xlsx';

const generateTempId = () => {
  return 'new_' + Math.random().toString(36).substr(2, 9);
};

// Returns today's date as YYYY-MM-DD in the user's local timezone.
// Using toISOString() would return UTC, giving the wrong date for users
// east of UTC when it's past midnight locally but still the previous day in UTC.
const getLocalToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};



export default function TaskHistoryView() {
  const [entries, setEntries] = useState([]);
  const [processes, setProcesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToast } = useToast();

  // Audit Date State
  const [auditDate, setAuditDate] = useState(getLocalToday);

  // Live timer for countdowns and timeline marker
  const [nowTime, setNowTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTime(new Date());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProcess, setFilterProcess] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Add / Edit Modal State (Worksheet)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [formDate, setFormDate] = useState(getLocalToday);
  const [worksheetRows, setWorksheetRows] = useState([]);

  // Inline Process Creator state
  const [isInlineAddingProcess, setIsInlineAddingProcess] = useState(false);
  const [inlineProcessName, setInlineProcessName] = useState('');
  const [inlineProcessLoading, setInlineProcessLoading] = useState(false);
  const [inlineExcludeAnalytics, setInlineExcludeAnalytics] = useState(false);

  // Delete State
  const [deletingEntry, setDeletingEntry] = useState(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // Tracks the DB IDs of task entries loaded into the worksheet.
  // Used by save to delete exactly those entries, leaving note-only entries untouched.
  const worksheetOriginalIdsRef = useRef([]);

  // Returns list of process names excluded from analytics (hardcoded + user-defined)
  const getExcludedNames = () => {
    const hardcoded = ['meeting', 'break', 'on boarding', 'onboarding'];
    try {
      const user = JSON.parse(localStorage.getItem('pa_excluded_process_names') || '[]');
      return [...hardcoded, ...user];
    } catch { return hardcoded; }
  };

  // Returns true if this process should be excluded from analytics (simplified row in worksheet)
  const isNonProductiveRow = (processId) => {
    if (!processId) return false;
    const proc = processes.find(p => p.id === processId);
    if (!proc) return false;
    return getExcludedNames().includes(proc.process_name.toLowerCase().trim());
  };

  // Pure note-only entries (no time, no output, no start_time) — created from the Notes view.
  // Must be excluded from audit calculations, coverage checks, and the Task Entries table.
  const isNoteEntry = (e) =>
    parseFloat(e.time_spent || 0) === 0 &&
    (e.output_count || 0) === 0 &&
    !e.start_time;

  // Returns the effective shift {start, end} for a given date by consulting the schedule history
  // stored in pa_shift_schedule. Falls back to the current global shift if no entry matches.
  const getShiftForDate = (date) => {
    try {
      const schedule = JSON.parse(localStorage.getItem('pa_shift_schedule') || '[]');
      const applicable = schedule
        .filter(s => s.effectiveDate <= date)
        .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
      if (applicable.length > 0) {
        return { start: applicable[0].shiftStart, end: applicable[0].shiftEnd };
      }
    } catch { /* ignore parse errors */ }
    return {
      start: localStorage.getItem('pa_shift_start') || '13:00',
      end: localStorage.getItem('pa_shift_end') || '22:00'
    };
  };

  const formatTime12h = (timeStr) => {
    if (!timeStr) return '';
    try {
      const [h, m] = timeStr.split(':').map(Number);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const hour12 = h % 12 || 12;
      const minStr = m.toString().padStart(2, '0');
      return `${hour12}:${minStr} ${ampm}`;
    } catch {
      return timeStr;
    }
  };

  const handleInlineAddProcess = async () => {
    if (!inlineProcessName.trim()) {
      addToast("Process name cannot be empty", "warning");
      return;
    }
    setInlineProcessLoading(true);
    try {
      const { data, error } = await supabase
        .from('processes')
        .insert({ process_name: inlineProcessName.trim() })
        .select();

      if (error) throw error;
      
      const newProc = data?.[0];
      if (newProc) {
        // Save analytics exclusion preference in localStorage
        if (inlineExcludeAnalytics) {
          try {
            const current = JSON.parse(localStorage.getItem('pa_excluded_process_names') || '[]');
            const name = newProc.process_name.trim().toLowerCase();
            if (!current.includes(name)) {
              localStorage.setItem('pa_excluded_process_names', JSON.stringify([...current, name]));
            }
          } catch {
            // Ignore parse errors or local storage access errors
          }
        }
        setProcesses(prev => [...prev, newProc].sort((a, b) => a.process_name.localeCompare(b.process_name)));
        addToast(`Process "${newProc.process_name}" added!`, "success");
      }
      setIsInlineAddingProcess(false);
      setInlineProcessName('');
      setInlineExcludeAnalytics(false);
    } catch (err) {
      console.error("Inline process error:", err);
      addToast(err.message || "Failed to add process", "error");
    } finally {
      setInlineProcessLoading(false);
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch user's processes for dropdown
      const { data: procData, error: procErr } = await supabase
        .from('processes')
        .select('*')
        .order('process_name', { ascending: true });
        
      if (procErr) throw procErr;
      setProcesses(procData || []);

      // 2. Fetch task entries joined with process name
      const { data: entryData, error: entryErr } = await supabase
        .from('task_entries')
        .select(`
          *,
          processes (
            process_name
          )
        `)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false });

      if (entryErr) throw entryErr;
      
      // Flatten the join results
      const formatted = (entryData || []).map(e => ({
        ...e,
        process_name: e.processes?.process_name || 'Deleted Process'
      }));
      
      setEntries(formatted);
    } catch (err) {
      console.error("Error loading task history data:", err);
      addToast(err.message || "Failed to load data", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        fetchData();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchData]);

  // Filter computation — note-only entries are always excluded from the task table
  const filteredEntries = entries.filter((entry) => {
    if (isNoteEntry(entry)) return false;

    // Search filter
    const matchesSearch =
      (entry.work_done || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.remarks && entry.remarks.toLowerCase().includes(searchQuery.toLowerCase()));

    // Process filter
    const matchesProcess = filterProcess === '' || entry.process_id === filterProcess;

    // Date range filter — string comparison is exact and timezone-safe for ISO dates
    const matchesStart = startDate === '' || entry.date >= startDate;
    const matchesEnd = endDate === '' || entry.date <= endDate;

    return matchesSearch && matchesProcess && matchesStart && matchesEnd;
  });

  // Group entries by date preserving the existing sort order
  const groupedEntries = (() => {
    const groups = [];
    const indexMap = {};
    filteredEntries.forEach(entry => {
      if (indexMap[entry.date] === undefined) {
        indexMap[entry.date] = groups.length;
        groups.push({ date: entry.date, entries: [] });
      }
      groups[indexMap[entry.date]].entries.push(entry);
    });
    return groups;
  })();

  const isWeekend = (dateStr) => {
    if (!dateStr) return false;
    const parts = dateStr.split('-');
    if (parts.length !== 3) return false;
    const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const day = dateObj.getDay();
    return day === 0 || day === 6;
  };

  const loadWorksheet = (date) => {
    const dayEntries = entries.filter(e => e.date === date);
    // Exclude pure note-only entries (time=0, output=0, no start_time) — those belong to the
    // Notes view and must never be edited or deleted through the task worksheet.
    const taskEntries = dayEntries.filter(e =>
      parseFloat(e.time_spent || 0) > 0 || (e.output_count || 0) > 0 || !!e.start_time
    );
    worksheetOriginalIdsRef.current = taskEntries.map(e => e.id);

    let rows;
    if (taskEntries.length > 0) {
      const sorted = [...taskEntries].sort((a, b) => {
        if (!a.start_time) return 1;
        if (!b.start_time) return -1;
        return a.start_time.localeCompare(b.start_time);
      });
      rows = sorted.map(e => ({
        id: e.id,
        process_id: e.process_id,
        work_done: e.work_done,
        start_time: e.start_time || '',
        end_time: e.end_time || '',
        output_count: e.output_count,
        remarks: e.remarks || '',
        journal_category: e.journal_category || 'Remark',
        time_spent: e.time_spent
      }));
    } else {
      if (isWeekend(date)) {
        rows = [{
          id: generateTempId(),
          process_id: processes[0]?.id || '',
          work_done: 'Weekend Holiday (Off-day)',
          start_time: '',
          end_time: '',
          output_count: 0,
          remarks: '',
          journal_category: 'Remark',
          time_spent: 0
        }];
      } else {
        const dateShift = getShiftForDate(date);
        rows = [{
          id: generateTempId(),
          process_id: processes[0]?.id || '',
          work_done: '',
          start_time: dateShift.start,
          end_time: '',
          output_count: 0,
          remarks: '',
          journal_category: 'Remark',
          time_spent: 0
        }];
      }
    }
    setWorksheetRows(rows);
  };

  const handleOpenAdd = () => {
    const today = getLocalToday();
    setFormDate(today);
    loadWorksheet(today);
    setIsInlineAddingProcess(false);
    setInlineProcessName('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (entry) => {
    setFormDate(entry.date);
    loadWorksheet(entry.date);
    setIsInlineAddingProcess(false);
    setInlineProcessName('');
    setIsModalOpen(true);
  };



  const handleOpenAddForGap = (gapStart, gapEnd, date) => {
    // 1. Load the existing worksheet rows and update the ref
    loadWorksheet(date);

    // 2. Set dates/open modal
    setFormDate(date);
    setIsInlineAddingProcess(false);
    setInlineProcessName('');

    // 3. Calculate gap duration and time spent
    const [sh, sm] = gapStart.split(':').map(Number);
    const [eh, em] = gapEnd.split(':').map(Number);
    let diffMin = (eh * 60 + em) - (sh * 60 + sm);
    if (diffMin < 0) diffMin += 1440;
    const timeSpent = parseFloat((diffMin / 60).toFixed(1));

    // 4. Append the new row representing the gap to worksheetRows
    setWorksheetRows(prev => {
      const isDefaultRow = prev.length === 1 && prev[0].end_time === '' && prev[0].work_done === '';
      const baseRows = isDefaultRow ? [] : prev;
      return [
        ...baseRows,
        {
          id: generateTempId(),
          process_id: processes[0]?.id || '',
          work_done: '',
          start_time: gapStart,
          end_time: gapEnd,
          output_count: 0,
          remarks: '',
          journal_category: 'Remark',
          time_spent: timeSpent
        }
      ];
    });

    setIsModalOpen(true);
  };

  const handleAddRow = () => {
    let defaultStart = '';
    if (worksheetRows.length > 0) {
      defaultStart = worksheetRows[worksheetRows.length - 1].end_time || '';
    } else {
      const dateShift = getShiftForDate(formDate);
      defaultStart = dateShift.start;
    }
    setWorksheetRows(prev => [
      ...prev,
      {
        id: generateTempId(),
        process_id: processes[0]?.id || '',
        work_done: '',
        start_time: defaultStart,
        end_time: '',
        output_count: 0,
        remarks: '',
        journal_category: 'Remark',
        time_spent: 0
      }
    ]);
  };

  const handleDeleteRow = (rowId) => {
    setWorksheetRows(prev => prev.filter(r => r.id !== rowId));
  };

  const handleClearWorksheet = () => {
    if (window.confirm("Are you sure you want to clear all rows in this worksheet?")) {
      const dateShift = getShiftForDate(formDate);
      const defaultRow = isWeekend(formDate)
        ? {
            id: generateTempId(),
            process_id: processes[0]?.id || '',
            work_done: 'Weekend Holiday (Off-day)',
            start_time: '',
            end_time: '',
            output_count: 0,
            remarks: '',
            journal_category: 'Remark',
            time_spent: 0
          }
        : {
            id: generateTempId(),
            process_id: processes[0]?.id || '',
            work_done: '',
            start_time: dateShift.start,
            end_time: '',
            output_count: 0,
            remarks: '',
            journal_category: 'Remark',
            time_spent: 0
          };
      setWorksheetRows([defaultRow]);
      addToast("Worksheet cleared", "info");
    }
  };

  const handleUpdateRowField = (rowId, field, value) => {
    setWorksheetRows(prev => {
      const idx = prev.findIndex(r => r.id === rowId);
      if (idx === -1) return prev;

      const newRows = prev.map(r => ({ ...r }));
      const row = newRows[idx];
      row[field] = value;

      // When process changes to an excluded process, auto-fill work_done and clear output
      if (field === 'process_id') {
        const proc = processes.find(p => p.id === value);
        if (proc && isNonProductiveRow(value)) {
          row.work_done = proc.process_name;
          row.output_count = 0;
          row.remarks = '';
        }
      }

      if (field === 'start_time' || field === 'end_time') {
        if (row.start_time && row.end_time) {
          const [sh, sm] = row.start_time.split(':').map(Number);
          const [eh, em] = row.end_time.split(':').map(Number);
          let diffMin = (eh * 60 + em) - (sh * 60 + sm);
          if (diffMin < 0) diffMin += 1440;
          row.time_spent = parseFloat((diffMin / 60).toFixed(1));
        } else {
          row.time_spent = 0;
        }
      }

      if (field === 'end_time' && value) {
        if (idx < newRows.length - 1) {
          const nextRow = newRows[idx + 1];
          nextRow.start_time = value;
          if (nextRow.start_time && nextRow.end_time) {
            const [sh, sm] = nextRow.start_time.split(':').map(Number);
            const [eh, em] = nextRow.end_time.split(':').map(Number);
            let diffMin = (eh * 60 + em) - (sh * 60 + sm);
            if (diffMin < 0) diffMin += 1440;
            nextRow.time_spent = parseFloat((diffMin / 60).toFixed(1));
          } else {
            nextRow.time_spent = 0;
          }
        } else {
          const dateShift = getShiftForDate(formDate);
          if (value !== dateShift.end) {
            newRows.push({
              id: generateTempId(),
              process_id: processes[0]?.id || '',
              work_done: '',
              start_time: value,
              end_time: '',
              output_count: 0,
              remarks: '',
              journal_category: 'Remark',
              time_spent: 0
            });
          }
        }
      }

      return newRows;
    });
  };

  const getTimelineGaps = (targetDate) => {
    if (isWeekend(targetDate)) {
      return [];
    }

    const timeToMin = (t) => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + m;
    };

    // Filter entries for target date, excluding pure note-only entries
    const dayEntries = entries.filter(e => e.date === targetDate && !isNoteEntry(e));

    // Determine the effective shift window for this date using three-tier priority:
    // 1. Explicit pa_shift_schedule entry — most accurate, always wins
    // 2. Past dates with no explicit entry — derive window from the logged entries so
    //    days with a different historical shift never produce false coverage gaps
    // 3. Today / future, or a past day with no entries — use the current configured shift
    let sStart, sEnd;
    let hasExplicitSchedule = false;
    try {
      const schedule = JSON.parse(localStorage.getItem('pa_shift_schedule') || '[]');
      const applicable = schedule
        .filter(s => s.effectiveDate <= targetDate)
        .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
      if (applicable.length > 0) {
        sStart = applicable[0].shiftStart;
        sEnd = applicable[0].shiftEnd;
        hasExplicitSchedule = true;
      }
    } catch { /* ignore */ }

    // For past dates: if all PRODUCTIVE (non-break/meeting) logged entries start more
    // than 2 hours after the explicit schedule start, the schedule's effectiveDate is
    // likely misconfigured (e.g. saved as Jun 1 instead of Jun 2 when the shift changed).
    // Fall back to deriving from entries so historical audits don't show false gaps.
    // We exclude non-productive entries (breaks, meetings) from this check because
    // users often log padding breaks at the shift boundary.
    if (hasExplicitSchedule) {
      const checkToday = getLocalToday();
      if (targetDate < checkToday) {
        const productiveWithTimes = dayEntries.filter(e =>
          e.start_time && e.end_time && !isNonProductiveRow(e.process_id)
        );
        if (productiveWithTimes.length > 0) {
          const scheduledStartMin = timeToMin(sStart);
          const relativeStarts = productiveWithTimes.map(e =>
            (timeToMin(e.start_time) - scheduledStartMin + 1440) % 1440
          );
          if (Math.min(...relativeStarts) > 120) {
            hasExplicitSchedule = false;
          }
        }
      }
    }

    if (!hasExplicitSchedule) {
      const today = getLocalToday();
      const withTimes = dayEntries.filter(e => e.start_time && e.end_time);
      if (targetDate < today && withTimes.length > 0) {
        // Past date: derive shift from the actual logged span (handles overnight correctly)
        const starts = withTimes.map(e => timeToMin(e.start_time));
        sStart = withTimes[starts.indexOf(Math.min(...starts))].start_time;
        const baseMin = timeToMin(sStart);
        sEnd = withTimes[0].end_time;
        let maxNorm = -1;
        withTimes.forEach(e => {
          const norm = (timeToMin(e.end_time) - baseMin + 1440) % 1440;
          if (norm > maxNorm) { maxNorm = norm; sEnd = e.end_time; }
        });
      } else {
        // Today / future, or past day with no entries: use current configured shift
        sStart = localStorage.getItem('pa_shift_start') || '13:00';
        sEnd = localStorage.getItem('pa_shift_end') || '22:00';
      }
    }

    const sMin = timeToMin(sStart);
    const parseLocalDate = (dateStr, timeStr) => {
      const [year, month, day] = dateStr.split('-').map(Number);
      const [hours, minutes] = timeStr.split(':').map(Number);
      return new Date(year, month - 1, day, hours, minutes, 0, 0);
    };

    const shiftStartDate = parseLocalDate(targetDate, sStart);
    let shiftEndDate = parseLocalDate(targetDate, sEnd);
    if (shiftEndDate < shiftStartDate) {
      shiftEndDate.setDate(shiftEndDate.getDate() + 1);
    }

    let shiftDuration = Math.round((shiftEndDate - shiftStartDate) / 60000);
    if (shiftDuration === 0) {
      shiftDuration = 1440; // 24 hours shift
      shiftEndDate.setDate(shiftEndDate.getDate() + 1);
    }

    const now = new Date();
    let auditDuration = shiftDuration;
    if (now < shiftStartDate) {
      // Current time is before the shift start — nothing to audit
      return [];
    } else if (now >= shiftStartDate && now <= shiftEndDate) {
      // Current time is during the shift — only audit elapsed portion
      auditDuration = Math.floor((now - shiftStartDate) / 60000);
    } else {
      // Current time is past the shift end — audit full shift
      auditDuration = shiftDuration;
    }

    // Create an array representing busy state for each minute of the shift
    const shiftBusy = new Array(auditDuration).fill(false);

    dayEntries.forEach(e => {
      if (e.start_time && e.end_time) {
        const tStart = timeToMin(e.start_time);
        const tEnd = timeToMin(e.end_time);
        const duration = (tEnd - tStart + 1440) % 1440;

        for (let i = 0; i < duration; i++) {
          const taskMin = (tStart + i) % 1440;
          const shiftIdx = (taskMin - sMin + 1440) % 1440;
          if (shiftIdx < auditDuration) {
            shiftBusy[shiftIdx] = true;
          }
        }
      }
    });

    // Scan shiftBusy to find gaps
    const gaps = [];
    let inGap = false;
    let gapStartIdx = 0;

    for (let i = 0; i < auditDuration; i++) {
      if (!shiftBusy[i]) {
        if (!inGap) {
          inGap = true;
          gapStartIdx = i;
        }
      } else {
        if (inGap) {
          inGap = false;
          gaps.push({ startIdx: gapStartIdx, endIdx: i });
        }
      }
    }
    if (inGap) {
      gaps.push({ startIdx: gapStartIdx, endIdx: auditDuration });
    }

    const minToTime = (normMin) => {
      const absoluteMin = (normMin + sMin) % 1440;
      const h = Math.floor(absoluteMin / 60);
      const m = absoluteMin % 60;
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    return gaps.map(g => {
      const startStr = minToTime(g.startIdx);
      const endStr = minToTime(g.endIdx);
      const durationMin = g.endIdx - g.startIdx;
      return {
        start: startStr,
        end: endStr,
        durationMin,
        durationHours: (durationMin / 60).toFixed(1)
      };
    });
  };





  const handleSaveWorksheet = async (e) => {
    e.preventDefault();

    // 1. Filter out completely empty rows
    const validRows = worksheetRows.filter(row => {
      const hasDesc = row.work_done && row.work_done.trim();
      const hasTimes = row.start_time || row.end_time;
      const hasOutput = parseInt(row.output_count, 10) > 0;
      const hasRemarks = row.remarks && row.remarks.trim();
      return hasDesc || hasTimes || hasOutput || hasRemarks;
    });

    // 2. Validate valid rows
    for (let i = 0; i < validRows.length; i++) {
      const row = validRows[i];
      const rowNonProductive = isNonProductiveRow(row.process_id);

      if (!row.process_id) {
        addToast(`Please select a process for row ${i + 1}`, "warning");
        return;
      }
      if (!rowNonProductive && (!row.work_done || !row.work_done.trim())) {
        addToast(`Please enter a work description for row ${i + 1}`, "warning");
        return;
      }
      if ((row.start_time && !row.end_time) || (!row.start_time && row.end_time)) {
        addToast(`Please fill both Start and End time for row ${i + 1}, or clear both`, "warning");
        return;
      }
    }

    setModalLoading(true);

    const payloads = validRows.map(row => {
      const rowProc = processes.find(p => p.id === row.process_id);
      const rowNonProductive = isNonProductiveRow(row.process_id);
      return {
        date: formDate,
        process_id: row.process_id,
        work_done: rowNonProductive ? (rowProc ? rowProc.process_name : row.work_done.trim()) : row.work_done.trim(),
        time_spent: parseFloat(row.time_spent) || 0,
        output_count: rowNonProductive ? 0 : (parseInt(row.output_count, 10) || 0),
        remarks: row.remarks.trim() || null,
        start_time: row.start_time || null,
        end_time: row.end_time || null,
        journal_category: row.remarks.trim() ? row.journal_category : 'Remark'
      };
    });

    try {
      // Delete only the specific entries that were originally loaded into this worksheet.
      // Using date-wide DELETE would also wipe note-only entries from the Notes view.
      const originalIds = worksheetOriginalIdsRef.current;
      if (originalIds.length > 0) {
        const { error: delError } = await supabase
          .from('task_entries')
          .delete()
          .in('id', originalIds);
        if (delError) throw delError;
      }

      if (payloads.length > 0) {
        const { error: insError } = await supabase
          .from('task_entries')
          .insert(payloads);

        if (insError) throw insError;
      }

      addToast("Daily activity worksheet saved successfully!", "success");
      setIsModalOpen(false);
      fetchData();
    } catch (err) {
      console.error("Save worksheet error:", err);
      addToast(err.message || "Failed to save daily worksheet", "error");
    } finally {
      setModalLoading(false);
    }
  };

  const handleDeleteTrigger = (entry) => {
    setDeletingEntry(entry);
    setIsDeleteOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!deletingEntry) return;

    try {
      const { error } = await supabase
        .from('task_entries')
        .delete()
        .eq('id', deletingEntry.id);

      if (error) throw error;

      addToast("Task entry deleted successfully", "success");
      setIsDeleteOpen(false);
      setDeletingEntry(null);
      fetchData();
    } catch (err) {
      addToast(err.message || "Failed to delete task", "error");
    }
  };

  // CSV Export
  const exportToCSV = () => {
    if (filteredEntries.length === 0) {
      addToast("No data available to export", "warning");
      return;
    }

    const headers = ['Date', 'Process Name', 'Work Description', 'Time Spent (Hours)', 'Output Count', 'Remarks/Learning'];
    const rows = filteredEntries.map(e => [
      e.date,
      e.process_name,
      e.work_done.replace(/"/g, '""'),
      e.time_spent,
      e.output_count,
      (e.remarks || '').replace(/"/g, '""')
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(val => `"${val}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `performance_report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    addToast("CSV Exported successfully!", "success");
  };

  // Excel Export using SheetJS
  const exportToExcel = () => {
    if (filteredEntries.length === 0) {
      addToast("No data available to export", "warning");
      return;
    }

    const exportData = filteredEntries.map(e => ({
      'Date': e.date,
      'Process Name': e.process_name,
      'Work Description': e.work_done,
      'Time Spent (Hours)': e.time_spent,
      'Output Count': e.output_count,
      'Remarks/Learning': e.remarks || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    
    // Auto-fit columns
    const maxLens = {};
    exportData.forEach(row => {
      Object.keys(row).forEach(key => {
        const val = String(row[key]);
        maxLens[key] = Math.max(maxLens[key] || 10, val.length);
      });
    });
    worksheet['!cols'] = Object.keys(maxLens).map(key => ({ wch: Math.min(maxLens[key] + 2, 50) }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Task History");
    
    XLSX.writeFile(workbook, `performance_report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    addToast("Excel report downloaded!", "success");
  };

  return (
    <div className="flex-1 p-6 lg:p-10 bg-slate-50 min-h-screen">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-800 tracking-tight">Daily Task Entries</h2>
          <p className="text-sm text-slate-500 mt-1">Log, review, and analyze your day-to-day office output logs.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 mr-2">
            <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Audit Date:</span>
            <DatePicker
              value={auditDate}
              onChange={(e) => setAuditDate(e.target.value)}
              className="py-1.5 px-3 text-xs rounded-xl w-36 shadow-sm border-slate-200"
            />
          </div>
          {processes.length > 0 && (
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-indigo-100 transition"
            >
              <Plus className="w-5 h-5" />
              <span>Record Activity</span>
            </button>
          )}
          <button
            onClick={fetchData}
            className="p-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 transition"
            title="Refresh logs"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </div>

      {processes.length === 0 && !loading && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 text-sm text-amber-800 flex items-start gap-3.5 mb-8">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-bold text-amber-950">Process Configuration Required</h4>
            <p className="mt-1">
              You must set up at least one process under the <strong>Process Master</strong> tab before you can record task entries.
            </p>
          </div>
        </div>
      )}


      {/* Filters Panel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 mb-6 shadow-sm shadow-slate-100/50">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Search work / remarks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:border-indigo-500 transition"
            />
          </div>

          {/* Process Filter */}
          <div className="w-full">
            <CustomSelect
              value={filterProcess}
              onChange={(e) => setFilterProcess(e.target.value)}
              placeholder="All Processes"
              options={[
                { value: '', label: 'All Processes' },
                ...processes.map(p => ({ value: p.id, label: p.process_name }))
              ]}
            />
          </div>

          {/* Start Date */}
          <DatePicker
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            placeholder="Start Date"
          />

          {/* End Date */}
          <DatePicker
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            placeholder="End Date"
          />
        </div>

        {/* Clear Filters & Exporters */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mt-4 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2">
            {(searchQuery || filterProcess || startDate || endDate) && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setFilterProcess('');
                  setStartDate('');
                  setEndDate('');
                }}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition"
              >
                Clear all filters
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={exportToCSV}
              disabled={filteredEntries.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold text-xs rounded-xl transition disabled:opacity-50"
            >
              <FileIcon className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
            <button
              onClick={exportToExcel}
              disabled={filteredEntries.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 border border-indigo-100 text-indigo-700 hover:bg-indigo-100 font-semibold text-xs rounded-xl transition disabled:opacity-50"
            >
              <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>
      </div>

      {/* Daily Shift Timeline Audit Section */}
      {!loading && (
        (() => {
          const shift = getShiftForDate(auditDate);
          const parseLocalDate = (dateStr, timeStr) => {
            const [year, month, day] = dateStr.split('-').map(Number);
            const [hours, minutes] = timeStr.split(':').map(Number);
            return new Date(year, month - 1, day, hours, minutes, 0, 0);
          };

          const shiftStartDate = parseLocalDate(auditDate, shift.start);
          let shiftEndDate = parseLocalDate(auditDate, shift.end);
          if (shiftEndDate < shiftStartDate) {
            shiftEndDate.setDate(shiftEndDate.getDate() + 1);
          }

          // Gaps list
          const gaps = getTimelineGaps(auditDate);

          // Before Shift / During Shift / After Shift
          const nowD = nowTime;
          const beforeShift = nowD < shiftStartDate;

          return (
            <div className="mb-6">
              {/* Status Alert Banners */}
              {isWeekend(auditDate) ? (
                <div className="flex items-center gap-2.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-2xl p-4 shadow-sm">
                  <Info className="w-5 h-5 text-indigo-600 shrink-0" />
                  <span>Weekend Holiday: Shift coverage audit is exempt for Saturdays and Sundays.</span>
                </div>
              ) : beforeShift ? (
                <div className="flex items-center gap-2.5 text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-2xl p-4 shadow-sm">
                  <Clock className="w-5 h-5 text-indigo-500 shrink-0" />
                  <span>Your shift hasn&apos;t started yet. It begins at <strong>{formatTime12h(shift.start)}</strong> today. Please remember to log your activity slots.</span>
                </div>
              ) : gaps.length === 0 ? (
                <div className="flex items-center gap-2.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-2xl p-4 shadow-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>Perfect Coverage: Your shift is completely accounted for with no unlogged gaps!</span>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Warning banner as reminder */}
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-800 flex items-start gap-3.5 shadow-sm shadow-rose-100/50">
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-extrabold text-rose-950">Shift Coverage Gaps</h4>
                      <p className="mt-1 font-medium leading-relaxed">
                        Reminder: You have unlogged gaps in your shift. Please record your activities to complete your shift timeline.
                      </p>
                    </div>
                  </div>

                  {/* List of gaps */}
                  <div className="space-y-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Unlogged Time Slots</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {gaps.map((gap, idx) => {
                        const isError = gap.durationMin >= 60;
                        return (
                          <div 
                            key={idx} 
                            className={`border rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition duration-200 ${
                              isError 
                                ? 'border-rose-200 bg-rose-50/20 hover:border-rose-300 shadow-sm shadow-rose-50/30' 
                                : 'border-slate-200 bg-slate-50/20 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isError ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500'}`}>
                                  {isError ? (
                                    <AlertTriangle className="w-4 h-4" />
                                  ) : (
                                    <Info className="w-4 h-4" />
                                  )}
                                </div>
                                <div>
                                  <span className="text-xs font-bold text-slate-800 block">
                                    {formatTime12h(gap.start)} - {formatTime12h(gap.end)}
                                  </span>
                                  <span className="block text-[10px] text-slate-400 font-semibold mt-0.5">
                                    Duration: {gap.durationHours} hr{gap.durationHours === '1.0' ? '' : 's'} ({gap.durationMin} mins)
                                  </span>
                                </div>
                              </div>
                              {isError && (
                                <span className="inline-flex px-2 py-0.5 text-[9px] font-extrabold text-rose-700 bg-rose-50 border border-rose-100 rounded-md uppercase tracking-wider">
                                  Missing
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              // eslint-disable-next-line react-hooks/refs
                              onClick={() => handleOpenAddForGap(gap.start, gap.end, auditDate)}
                              className={`w-full py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border shadow-sm ${
                                isError
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600 hover:border-rose-700 shadow-rose-100'
                                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Log this slot</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
          <span className="text-slate-400 font-medium text-sm mt-4">Loading activity logs...</span>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center max-w-xl mx-auto mt-10">
          <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 mx-auto mb-4 border border-slate-100">
            <Search className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No records found</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-xs mx-auto">
            Try adjusting your search criteria or process filters.
          </p>
          {processes.length > 0 && (
            <button
              onClick={handleOpenAdd}
              className="mt-6 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-xl shadow-md transition"
            >
              Record First Entry
            </button>
          )}
        </div>
      ) : (
        /* History Table Card — grouped by date */
        <div className="bg-white border border-slate-200 rounded-3xl shadow-sm shadow-slate-100/50 overflow-hidden">

          {/* ── Desktop Table ── */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="pl-10 pr-4 py-3.5">Process</th>
                  <th className="px-4 py-3.5">Work Description</th>
                  <th className="px-4 py-3.5 text-right">Time</th>
                  <th className="px-4 py-3.5 text-right">Output</th>
                  <th className="px-4 py-3.5">Notes</th>
                  <th className="px-4 py-3.5 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {groupedEntries.map((group) => {
                  const dayTotalHours  = group.entries.reduce((s, e) => s + parseFloat(e.time_spent || 0), 0);
                  const dayTotalOutput = group.entries.reduce((s, e) => s + (e.output_count || 0), 0);
                  const dateObj = new Date(group.date + 'T00:00:00');
                  const fullDate = dateObj.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
                  return (
                    <Fragment key={group.date}>
                      {/* ── Date Group Header ── */}
                      <tr className="border-t-2 border-indigo-100 bg-gradient-to-r from-indigo-50/60 to-slate-50/40">
                        <td colSpan={6} className="px-5 py-2.5">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span className="text-xs font-extrabold text-slate-800">{fullDate}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-600 rounded-md border border-slate-200">
                                  {group.entries.length} {group.entries.length === 1 ? 'task' : 'tasks'}
                                </span>
                                {dayTotalHours > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 rounded-md border border-indigo-100">
                                    <Clock className="w-3 h-3" />{dayTotalHours.toFixed(1)}h
                                  </span>
                                )}
                                {dayTotalOutput > 0 && (
                                  <span className="inline-flex px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 rounded-md border border-emerald-100">
                                    {dayTotalOutput.toLocaleString()} output
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={() => handleOpenEdit(group.entries[0])}
                              className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold text-indigo-600 bg-white border border-indigo-200 rounded-lg hover:bg-indigo-50 transition shrink-0"
                              title="Edit this day's worksheet"
                            >
                              <Edit2 className="w-3 h-3" />
                              Edit Day
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* ── Entry Rows ── */}
                      {group.entries.map((entry, idx) => (
                        <tr
                          key={entry.id}
                          className={`hover:bg-slate-50/60 transition ${idx < group.entries.length - 1 ? 'border-b border-slate-50' : ''}`}
                        >
                          <td className="pl-10 pr-4 py-3 whitespace-nowrap">
                            <span className="inline-flex px-2 py-0.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                              {entry.process_name}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-[220px] truncate text-slate-600" title={entry.work_done || ''}>
                            {entry.work_done || <span className="text-slate-300 italic text-xs">—</span>}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-sm text-slate-700 whitespace-nowrap">
                            <div>{entry.time_spent}h</div>
                            {entry.start_time && entry.end_time && (
                              <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                                {formatTime12h(entry.start_time)} – {formatTime12h(entry.end_time)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-sm text-slate-700 whitespace-nowrap">
                            {entry.output_count.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 max-w-[180px] text-slate-500">
                            {entry.remarks ? (
                              <div className="flex flex-col gap-1">
                                <span className="truncate text-xs">{entry.remarks}</span>
                                <span className={`self-start inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold rounded-md uppercase border ${
                                  entry.journal_category === 'Learning'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                                    : entry.journal_category === 'Error'
                                    ? 'bg-rose-50 text-rose-700 border-rose-100'
                                    : 'bg-indigo-50 text-indigo-700 border-indigo-100'
                                }`}>
                                  {entry.journal_category === 'Learning' ? (
                                    <><Lightbulb className="w-2.5 h-2.5" /><span>Learning</span></>
                                  ) : entry.journal_category === 'Error' ? (
                                    <><AlertCircle className="w-2.5 h-2.5" /><span>Error</span></>
                                  ) : (
                                    <><StickyNote className="w-2.5 h-2.5" /><span>Remark</span></>
                                  )}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-300 italic text-xs">None</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleOpenEdit(entry)}
                                className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-lg transition"
                                title="Edit log"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteTrigger(entry)}
                                className="p-1.5 hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded-lg transition"
                                title="Delete log"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ── Mobile Card View ── */}
          <div className="md:hidden">
            {groupedEntries.map((group) => {
              const dayTotalHours  = group.entries.reduce((s, e) => s + parseFloat(e.time_spent || 0), 0);
              const dayTotalOutput = group.entries.reduce((s, e) => s + (e.output_count || 0), 0);
              const dateObj = new Date(group.date + 'T00:00:00');
              return (
                <div key={group.date}>
                  {/* Date Section Header */}
                  <div className="px-4 py-2.5 bg-gradient-to-r from-indigo-50/70 to-slate-50/50 border-t-2 border-indigo-100 border-b border-indigo-100/50 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="text-xs font-extrabold text-slate-800 truncate">
                        {dateObj.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {dayTotalHours > 0 && (
                        <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded-md">{dayTotalHours.toFixed(1)}h</span>
                      )}
                      {dayTotalOutput > 0 && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md">{dayTotalOutput} out</span>
                      )}
                    </div>
                  </div>

                  {/* Entry Cards */}
                  <div className="divide-y divide-slate-100">
                    {group.entries.map((entry) => (
                      <div key={entry.id} className="p-4 space-y-2.5">
                        {/* Process + Actions */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex px-2 py-0.5 text-[10px] font-semibold rounded-md bg-indigo-50 text-indigo-700 border border-indigo-100 truncate max-w-[200px]">
                            {entry.process_name}
                          </span>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              onClick={() => handleOpenEdit(entry)}
                              className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-lg transition"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteTrigger(entry)}
                              className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Work description */}
                        {entry.work_done && (
                          <p className="text-sm text-slate-700 leading-snug line-clamp-2">{entry.work_done}</p>
                        )}

                        {/* Metrics */}
                        <div className="flex items-center gap-3 text-xs">
                          <span className="flex items-center gap-1 text-slate-600 font-medium">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {entry.time_spent}h
                            {entry.start_time && entry.end_time && (
                              <span className="text-slate-400 ml-0.5">
                                ({formatTime12h(entry.start_time)} – {formatTime12h(entry.end_time)})
                              </span>
                            )}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 font-medium">{entry.output_count} output</span>
                        </div>

                        {/* Remarks */}
                        {entry.remarks && (
                          <div className="bg-slate-50 rounded-lg p-2.5 text-xs text-slate-500 leading-relaxed">
                            <span className="line-clamp-2">{entry.remarks}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/50 flex justify-between items-center">
            <span className="text-xs text-slate-500 font-medium">
              Showing <strong className="text-slate-700">{filteredEntries.length}</strong> entries across <strong className="text-slate-700">{groupedEntries.length}</strong> days
            </span>
          </div>
        </div>
      )}

      {/* Add / Edit Task Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="relative bg-white rounded-3xl max-w-6xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-zoom-in flex flex-col my-8 max-h-[90vh]">
            {/* Modal Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-6 py-6 border-b border-slate-100 gap-4 shrink-0 bg-gradient-to-r from-indigo-50/50 via-slate-50/50 to-blue-50/30">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-gradient-to-br from-indigo-600 to-indigo-700 text-white rounded-2xl shadow-lg shadow-indigo-200/40">
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 leading-tight">
                    Record Daily Activity Worksheet
                  </h3>
                  <p className="text-sm text-slate-500 mt-1">Manage and record multiple task logs for the day in a single grid.</p>
                </div>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-2 hover:bg-slate-100 transition self-start sm:self-center hover:scale-105 active:scale-95 duration-150"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Controls Bar (Date + Add Process) */}
            <div className="px-6 py-5 border-b border-slate-100 bg-gradient-to-r from-white via-slate-50/30 to-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3 bg-white px-4 py-3 rounded-xl border border-slate-200 hover:border-indigo-300 transition-colors shadow-sm hover:shadow-md duration-200">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Date:</span>
                  <DatePicker
                    value={formDate}
                    onChange={(e) => {
                      const newDate = e.target.value;
                      setFormDate(newDate);
                      loadWorksheet(newDate);
                    }}
                    className="py-1 px-2.5 text-xs rounded-lg w-36"
                  />
                </div>
                {isWeekend(formDate) && (
                  <span className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-indigo-700 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-full shadow-sm hover:shadow-md transition-shadow">
                    <Info className="w-4 h-4" />
                    Weekend Holiday (Default)
                  </span>
                )}
              </div>

              {/* Add Process inline inside Worksheet header */}
              <div className="flex items-center gap-2">
                {isInlineAddingProcess ? (
                  <div className="flex flex-col gap-2 bg-white px-3 py-2.5 rounded-xl border border-indigo-200 shadow-md min-w-[280px]">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                      <input
                        type="text"
                        placeholder="New process name..."
                        value={inlineProcessName}
                        onChange={(e) => setInlineProcessName(e.target.value)}
                        className="border-0 outline-none focus:ring-0 px-2 py-1 text-xs text-slate-700 bg-transparent placeholder-slate-400 flex-1 focus:text-indigo-600 transition-colors"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={handleInlineAddProcess}
                        disabled={inlineProcessLoading}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-sm transition duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {inlineProcessLoading ? 'Saving...' : 'Add'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsInlineAddingProcess(false);
                          setInlineProcessName('');
                          setInlineExcludeAnalytics(false);
                        }}
                        className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {/* Analytics toggle */}
                    <label className="flex items-center gap-2 cursor-pointer px-1 pb-0.5">
                      <input
                        type="checkbox"
                        checked={inlineExcludeAnalytics}
                        onChange={(e) => setInlineExcludeAnalytics(e.target.checked)}
                        className="w-3.5 h-3.5 accent-indigo-600 cursor-pointer"
                      />
                      <span className="text-[11px] text-slate-500 font-medium">Exclude from analytics (like Meeting, Break)</span>
                    </label>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsInlineAddingProcess(true)}
                    className="flex items-center gap-2 px-4 py-2.5 border-2 border-indigo-200 text-indigo-600 hover:bg-indigo-50 hover:border-indigo-300 font-bold text-xs rounded-xl transition-all duration-200 bg-white hover:shadow-md active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Custom Process</span>
                  </button>
                )}
              </div>
            </div>

            {/* Worksheet Table Container */}
            <form onSubmit={handleSaveWorksheet} className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-auto p-6 bg-slate-50/30 space-y-4">
                <div className="space-y-4">
                  {worksheetRows.map((row, idx) => (
                    <div
                      key={row.id}
                      className="bg-white border border-slate-200 hover:border-indigo-300 rounded-2xl p-5 shadow-sm transition-all duration-200 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/10"
                    >
                      {/* Card Header */}
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                        <div className="flex items-center gap-2">
                          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                            {idx + 1}
                          </span>
                          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                            Task Segment
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(row.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition active:scale-95"
                          title="Remove Segment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Card Body Grid */}
                      <div className={`grid grid-cols-1 gap-4 ${isNonProductiveRow(row.process_id) ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-4'}`}>
                        {/* Time Interval */}
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            Time Interval
                          </label>
                          <div className="flex items-center gap-2">
                            <TimePicker
                              value={row.start_time || ''}
                              onChange={(e) => handleUpdateRowField(row.id, 'start_time', e.target.value)}
                              placeholder="Start"
                            />
                            <span className="text-slate-300 font-bold">→</span>
                            <TimePicker
                              value={row.end_time || ''}
                              onChange={(e) => handleUpdateRowField(row.id, 'end_time', e.target.value)}
                              placeholder="End"
                            />
                          </div>
                          {row.time_spent > 0 && (
                            <span className="inline-block text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100/50 mt-1">
                              {row.time_spent} hr{row.time_spent === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>

                        {/* Process Select */}
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            Process
                          </label>
                          <CustomSelect
                            value={row.process_id || ''}
                            onChange={(e) => handleUpdateRowField(row.id, 'process_id', e.target.value)}
                            placeholder="Select Process"
                            options={processes.map(p => ({ value: p.id, label: p.process_name }))}
                          />
                        </div>

                        {/* Output Count — hidden for Meeting/Break */}
                        {!isNonProductiveRow(row.process_id) && (
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Output Count
                            </label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={row.output_count}
                              onChange={(e) => handleUpdateRowField(row.id, 'output_count', e.target.value)}
                              className="w-full border border-slate-200 hover:border-indigo-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-slate-700 bg-slate-50 focus:bg-white transition"
                              placeholder="0"
                            />
                          </div>
                        )}

                        {/* Note Type Select — hidden for Meeting/Break */}
                        {!isNonProductiveRow(row.process_id) && (
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Note Type
                            </label>
                            <CustomSelect
                              disabled={!row.remarks || !row.remarks.trim()}
                              value={row.journal_category || 'Remark'}
                              onChange={(e) => handleUpdateRowField(row.id, 'journal_category', e.target.value)}
                              placeholder="General Note"
                              options={[
                                { value: 'Remark', label: 'General Note' },
                                { value: 'Learning', label: 'Key Learning' },
                                { value: 'Error', label: 'Error Resolved' }
                              ]}
                            />
                          </div>
                        )}
                      </div>

                      {/* Textareas — hidden for Meeting/Break */}
                      {!isNonProductiveRow(row.process_id) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-100">
                          {/* Work Description */}
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Work Description
                            </label>
                            <textarea
                              required
                              placeholder="Describe what work was completed..."
                              rows={2}
                              value={row.work_done || ''}
                              onChange={(e) => handleUpdateRowField(row.id, 'work_done', e.target.value)}
                              className="w-full border border-slate-200 hover:border-indigo-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-700 placeholder-slate-400 resize-none leading-relaxed bg-slate-50 focus:bg-white transition"
                            />
                          </div>

                          {/* Learning Notes / Remarks */}
                          <div className="space-y-1.5">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                              Learning Notes &amp; Remarks
                            </label>
                            <textarea
                              placeholder="Add any learnings, insights, or remarks..."
                              rows={2}
                              value={row.remarks || ''}
                              onChange={(e) => handleUpdateRowField(row.id, 'remarks', e.target.value)}
                              className="w-full border border-slate-200 hover:border-indigo-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 focus:outline-none rounded-xl px-3.5 py-2.5 text-xs font-medium text-slate-700 placeholder-slate-400 resize-none leading-relaxed bg-slate-50 focus:bg-white transition"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Actions Button under Worksheet */}
                <div className="mt-6 flex flex-col sm:flex-row items-center gap-3">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-indigo-300 text-indigo-600 hover:text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50/50 font-bold text-sm rounded-xl transition duration-150 bg-white"
                  >
                    <Plus className="w-5 h-5" />
                    <span>Add Next Row / Task Segment</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearWorksheet}
                    className="flex items-center justify-center gap-2 px-4 py-3 border border-rose-200 text-rose-600 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-300 font-bold text-sm rounded-xl transition duration-150 bg-white shrink-0"
                  >
                    <Trash2 className="w-5 h-5" />
                    <span>Clear Worksheet</span>
                  </button>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex flex-col sm:flex-row items-center justify-between px-6 py-5 bg-gradient-to-r from-white via-slate-50/30 to-white border-t border-slate-100 shrink-0 gap-4">
                {(() => {
                  const totalHrs = worksheetRows.reduce((s, r) => s + (parseFloat(r.time_spent) || 0), 0);
                  const breakHrs = worksheetRows
                    .filter(r => isNonProductiveRow(r.process_id))
                    .reduce((s, r) => s + (parseFloat(r.time_spent) || 0), 0);
                  const netHrs = totalHrs - breakHrs;
                  return (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-slate-600">
                      <span>
                        <span className="text-indigo-600 font-bold">{worksheetRows.length}</span> segment{worksheetRows.length === 1 ? '' : 's'}
                      </span>
                      {totalHrs > 0 && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>Total: <span className="text-slate-800 font-bold">{totalHrs.toFixed(1)}h</span></span>
                          {breakHrs > 0 && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span>Non-Work: <span className="text-amber-600 font-bold">{breakHrs.toFixed(1)}h</span></span>
                              <span className="text-slate-300">·</span>
                              <span>Net Work: <span className="text-emerald-600 font-bold">{netHrs.toFixed(1)}h</span></span>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 sm:flex-none px-5 py-2.5 text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 border-2 border-slate-200 hover:border-slate-300 rounded-xl transition-all duration-200 active:scale-95"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={modalLoading}
                    className="flex-1 sm:flex-none px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 rounded-xl shadow-lg shadow-indigo-200/50 transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {modalLoading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Saving Daily Log...</span>
                      </div>
                    ) : (
                      'Save Worksheet'
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={isDeleteOpen}
        title="Delete Task Entry"
        description="Are you sure you want to delete this activity log? This cannot be undone."
        onConfirm={handleDeleteConfirm}
        onCancel={() => setIsDeleteOpen(false)}
      />
    </div>
  );
}
