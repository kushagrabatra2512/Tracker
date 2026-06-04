import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../supabaseClient';
import { useToast } from '../context/ToastContext';
import {
  Clock, Hash, Zap, FolderGit, CalendarDays, Award,
  Filter, RefreshCw, TrendingUp, Target, Flame, Lightbulb,
  Download, Trophy, Activity, User, BarChart2,
  LineChart as LineChartIcon, PieChart as PieChartIcon
} from 'lucide-react';
import CustomSelect from '../components/CustomSelect';
import DatePicker from '../components/DatePicker';
import {
  ResponsiveContainer, BarChart, ComposedChart, Bar, Line,
  PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Legend, ReferenceLine, LabelList
} from 'recharts';

const COLORS = ['#6366f1','#10b981','#f59e0b','#3b82f6','#ec4899','#8b5cf6','#ef4444','#06b6d4','#84cc16','#f97316'];

// Notes entries (saved from the Notes view) always have zero time, zero output, and no start time.
// They are informational records and must be excluded from every analytics computation.
const isNoteEntry = (e) =>
  parseFloat(e.time_spent || 0) === 0 &&
  (e.output_count || 0) === 0 &&
  !e.start_time;

const KPI_STYLE = {
  emerald: { icon:'bg-emerald-100 text-emerald-600', grad:'bg-gradient-to-br from-white to-emerald-50/60', ring:'ring-emerald-100' },
  amber:   { icon:'bg-amber-100 text-amber-600',     grad:'bg-gradient-to-br from-white to-amber-50/60',   ring:'ring-amber-100'   },
  indigo:  { icon:'bg-indigo-100 text-indigo-600',   grad:'bg-gradient-to-br from-white to-indigo-50/60',  ring:'ring-indigo-100'  },
  blue:    { icon:'bg-blue-100 text-blue-600',       grad:'bg-gradient-to-br from-white to-blue-50/60',    ring:'ring-blue-100'    },
  rose:    { icon:'bg-rose-100 text-rose-600',       grad:'bg-gradient-to-br from-white to-rose-50/60',    ring:'ring-rose-100'    },
  yellow:  { icon:'bg-yellow-100 text-yellow-700',   grad:'bg-gradient-to-br from-white to-yellow-50/60',  ring:'ring-yellow-100'  },
  orange:  { icon:'bg-orange-100 text-orange-600',   grad:'bg-gradient-to-br from-white to-orange-50/60',  ring:'ring-orange-100'  },
  purple:  { icon:'bg-purple-100 text-purple-600',   grad:'bg-gradient-to-br from-white to-purple-50/60',  ring:'ring-purple-100'  },
  cyan:    { icon:'bg-cyan-100 text-cyan-600',       grad:'bg-gradient-to-br from-white to-cyan-50/60',    ring:'ring-cyan-100'    },
  teal:    { icon:'bg-teal-100 text-teal-600',       grad:'bg-gradient-to-br from-white to-teal-50/60',    ring:'ring-teal-100'    },
};

const CHART_ACCENT = {
  indigo:  { bar:'from-indigo-500 to-indigo-400',  icon:'bg-indigo-50 text-indigo-500',  badge:'bg-indigo-50 text-indigo-700 border-indigo-200'  },
  emerald: { bar:'from-emerald-500 to-teal-400',   icon:'bg-emerald-50 text-emerald-500', badge:'bg-emerald-50 text-emerald-700 border-emerald-200' },
  amber:   { bar:'from-amber-500 to-yellow-400',   icon:'bg-amber-50 text-amber-500',    badge:'bg-amber-50 text-amber-700 border-amber-200'   },
  blue:    { bar:'from-blue-500 to-cyan-400',      icon:'bg-blue-50 text-blue-500',      badge:'bg-blue-50 text-blue-700 border-blue-200'      },
  purple:  { bar:'from-purple-500 to-violet-400',  icon:'bg-purple-50 text-purple-500',  badge:'bg-purple-50 text-purple-700 border-purple-200' },
  rose:    { bar:'from-rose-500 to-pink-400',      icon:'bg-rose-50 text-rose-500',      badge:'bg-rose-50 text-rose-700 border-rose-200'      },
  teal:    { bar:'from-teal-500 to-cyan-400',      icon:'bg-teal-50 text-teal-500',      badge:'bg-teal-50 text-teal-700 border-teal-200'      },
  violet:  { bar:'from-violet-600 to-purple-400',  icon:'bg-violet-50 text-violet-500',  badge:'bg-violet-50 text-violet-700 border-violet-200' },
};

const INSIGHT_COLOR = {
  indigo:  { bg:'bg-indigo-50',  border:'border-indigo-200',  bar:'bg-indigo-500', icon:'text-indigo-600',  bold:'text-indigo-700'  },
  emerald: { bg:'bg-emerald-50', border:'border-emerald-200', bar:'bg-emerald-500',icon:'text-emerald-600', bold:'text-emerald-700' },
  amber:   { bg:'bg-amber-50',   border:'border-amber-200',   bar:'bg-amber-500',  icon:'text-amber-600',   bold:'text-amber-700'   },
  blue:    { bg:'bg-blue-50',    border:'border-blue-200',    bar:'bg-blue-500',   icon:'text-blue-600',    bold:'text-blue-700'    },
  purple:  { bg:'bg-purple-50',  border:'border-purple-200',  bar:'bg-purple-500', icon:'text-purple-600',  bold:'text-purple-700'  },
  rose:    { bg:'bg-rose-50',    border:'border-rose-200',    bar:'bg-rose-500',   icon:'text-rose-600',    bold:'text-rose-700'    },
};



const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl p-3.5 shadow-xl text-xs min-w-[150px]">
      <p className="font-bold text-slate-800 pb-2 mb-2 border-b border-slate-100">{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 mt-1.5">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color || p.fill || '#6366f1' }} />
          <span className="text-slate-500 flex-1">{p.name}</span>
          <span className="font-bold text-slate-800">{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</span>
        </div>
      ))}
    </div>
  );
};

const ChartCard = ({ title, subtitle, badge, full, accent = 'indigo', icon: CardIcon, children }) => {
  const a = CHART_ACCENT[accent] || CHART_ACCENT.indigo;
  return (
    <div className={`bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${full ? 'lg:col-span-2' : ''}`}>
      <div className={`h-1 bg-gradient-to-r ${a.bar}`} />
      <div className="p-5 pt-4">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-2.5">
            {CardIcon && (
              <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${a.icon}`}>
                <CardIcon className="w-3.5 h-3.5" />
              </div>
            )}
            <div>
              <h3 className="text-sm font-bold text-slate-800">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{subtitle}</p>}
            </div>
          </div>
          {badge && (
            <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${a.badge}`}>{badge}</span>
          )}
        </div>
        {children}
      </div>
    </div>
  );
};

const SectionDivider = ({ label, accent = 'indigo', description }) => {
  const colors = {
    indigo: 'from-indigo-600 to-indigo-400', emerald: 'from-emerald-600 to-emerald-400',
    amber: 'from-amber-600 to-amber-400',    blue: 'from-blue-600 to-blue-400',
    purple: 'from-purple-600 to-purple-400', rose: 'from-rose-600 to-rose-400',
    teal: 'from-teal-600 to-teal-400',       violet: 'from-violet-600 to-violet-400',
  };
  return (
    <div className="lg:col-span-2 flex items-start gap-3 py-3">
      <div className={`w-1.5 h-6 bg-gradient-to-b ${colors[accent] || colors.indigo} rounded-full shrink-0 mt-0.5`} />
      <div className="flex-1">
        <h4 className="text-sm font-extrabold text-slate-700 tracking-tight">{label}</h4>
        {description && <p className="text-[11px] text-slate-400 mt-0.5">{description}</p>}
      </div>
      <div className="flex-1 h-px bg-gradient-to-r from-slate-200 to-transparent self-center ml-2" />
    </div>
  );
};

const AX = { stroke: '#cbd5e1', fontSize: 11, axisLine: false, tickLine: false, tick: { fill: '#94a3b8', fontSize: 11, fontWeight: 500 } };
const GRID = { strokeDasharray: '2 4', stroke: '#f1f5f9', vertical: false };

export default function DashboardView() {
  const [entries,     setEntries]     = useState([]);
  const [processes,   setProcesses]   = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const reportRef = useRef(null);
  const { addToast } = useToast();

  const shiftStart = localStorage.getItem('pa_shift_start') || '13:00';
  const shiftEnd   = localStorage.getItem('pa_shift_end')   || '22:00';

  const [startDate,       setStartDate]       = useState('');
  const [endDate,         setEndDate]         = useState('');
  const [selectedMonth,   setSelectedMonth]   = useState('');
  const [selectedProcess, setSelectedProcess] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: procData, error: pErr } = await supabase.from('processes').select('*');
      if (pErr) throw pErr;
      setProcesses(procData || []);
      const { data: entryData, error: eErr } = await supabase
        .from('task_entries')
        .select('*, processes(process_name)');
      if (eErr) throw eErr;
      setEntries((entryData || []).map(e => ({
        ...e,
        process_name: e.processes?.process_name || 'Deleted Process',
      })));
    } catch (err) {
      addToast(err.message || 'Failed to load dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) fetchData(); });
    return () => { active = false; };
  }, [fetchData]);

  const fmt12h = (t) => {
    if (!t) return '';
    try { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; }
    catch { return t; }
  };
  const fmtDate = (d) => {
    try { return new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
    catch { return d; }
  };
  const fmtFullDate = (d) => {
    try { return new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch { return d; }
  };

  // Strip notes entries from every analytics computation
  const productiveEntries = entries.filter(e => !isNoteEntry(e));

  const getAvailableMonths = () =>
    [...new Set(productiveEntries.map(e => e.date.substring(0, 7)))].sort((a, b) => b.localeCompare(a));

  const filteredEntries = productiveEntries.filter(e => {
    if (selectedProcess && e.process_id !== selectedProcess) return false;
    if (selectedMonth  && e.date.substring(0, 7) !== selectedMonth) return false;
    if (startDate && e.date < startDate) return false;
    if (endDate   && e.date > endDate)   return false;
    return true;
  });

  const getExcluded = () => {
    const h = ['meeting', 'break', 'on boarding', 'onboarding', 'sop overview'];
    try { return [...h, ...JSON.parse(localStorage.getItem('pa_excluded_process_names') || '[]')]; }
    catch { return h; }
  };
  const analyticsEntries = filteredEntries.filter(
    e => !getExcluded().includes((e.process_name || '').toLowerCase().trim())
  );

  // ── Core KPIs ────────────────────────────────────────────────────────────────
  const totalHours       = analyticsEntries.reduce((s, e) => s + parseFloat(e.time_spent || 0), 0);
  const totalOutput      = analyticsEntries.reduce((s, e) => s + (e.output_count || 0), 0);
  const avgOutputPerHour = totalHours > 0 ? totalOutput / totalHours : 0;
  const totalTasks       = analyticsEntries.length;
  const uniqueDates      = [...new Set(analyticsEntries.map(e => e.date))];
  const daysWorked       = uniqueDates.length;
  const avgHoursPerDay   = daysWorked > 0 ? totalHours / daysWorked : 0;

  const bestProcess = (() => {
    if (!analyticsEntries.length) return 'None';
    const c = {};
    analyticsEntries.forEach(e => { c[e.process_name] = (c[e.process_name] || 0) + (e.output_count || 0); });
    return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || 'None';
  })();

  const bestDayOutput = (() => {
    const d = {};
    analyticsEntries.forEach(e => { d[e.date] = (d[e.date] || 0) + (e.output_count || 0); });
    return Object.values(d).length ? Math.max(...Object.values(d)) : 0;
  })();

  const currentStreak = (() => {
    const ds = new Set(productiveEntries.map(e => e.date));
    let s = 0;
    const t = new Date();
    for (let i = 0; i < 365; i++) {
      const d = new Date(t);
      d.setDate(d.getDate() - i);
      if (ds.has(d.toISOString().split('T')[0])) s++;
      else if (i > 0) break;
    }
    return s;
  })();

  const dataFromDate = analyticsEntries.length ? [...uniqueDates].sort()[0] : null;
  const dataToDate   = analyticsEntries.length ? [...uniqueDates].sort().reverse()[0] : null;

  const shiftMetrics = (() => {
    let aligned = 0, total = 0;
    try {
      const [ssh, ssm] = shiftStart.split(':').map(Number);
      const [esh, esm] = shiftEnd.split(':').map(Number);
      const sMin = ssh * 60 + ssm;
      const eDur = (esh * 60 + esm - sMin + 1440) % 1440;
      analyticsEntries.forEach(e => {
        if (!e.start_time || !e.end_time) return;
        const [sh, sm] = e.start_time.split(':').map(Number);
        const [eh, em] = e.end_time.split(':').map(Number);
        const tS = sh * 60 + sm, tD = (eh * 60 + em - tS + 1440) % 1440;
        const nS = (tS - sMin + 1440) % 1440, nE = nS + tD;
        const hrs = parseFloat(e.time_spent) || 0;
        total += hrs;
        if (nE <= eDur) { aligned += hrs; }
        else { const ov = Math.min(nE, eDur) - Math.max(nS, 0); if (ov > 0) aligned += hrs * (ov / tD); }
      });
    } catch {}
    return { score: total > 0 ? Math.round((aligned / total) * 100) : null };
  })();

  // ── Chart Data ───────────────────────────────────────────────────────────────
  const trendData = (() => {
    const m = {};
    analyticsEntries.forEach(e => {
      if (!m[e.date]) m[e.date] = { date: e.date, label: fmtDate(e.date), hours: 0, output: 0 };
      m[e.date].hours  += parseFloat(e.time_spent || 0);
      m[e.date].output += e.output_count || 0;
    });
    return Object.values(m).sort((a, b) => a.date.localeCompare(b.date));
  })();

  const avgOutputPerDay = trendData.length ? totalOutput / trendData.length : 0;
  const avgHours        = trendData.length ? totalHours  / trendData.length : 0;

  const processChartData = (() => {
    const m = {};
    analyticsEntries.forEach(e => {
      if (!m[e.process_name]) m[e.process_name] = { process: e.process_name, hours: 0, output: 0, count: 0 };
      m[e.process_name].hours  += parseFloat(e.time_spent || 0);
      m[e.process_name].output += e.output_count || 0;
      m[e.process_name].count  += 1;
    });
    return Object.values(m);
  })();

  const processOutputSorted    = [...processChartData].sort((a, b) => b.output - a.output);
  const processHoursSorted     = [...processChartData].sort((a, b) => b.hours - a.hours);
  const processEfficiencyData  = processChartData
    .map(p => ({ process: p.process, efficiency: p.hours > 0 ? parseFloat((p.output / p.hours).toFixed(1)) : 0 }))
    .filter(p => p.efficiency > 0)
    .sort((a, b) => b.efficiency - a.efficiency);

  const cumulativeData = (() => {
    let c = 0;
    return trendData.map(d => { c += d.output; return { label: d.label, total: c }; });
  })();

  const topDays = (() => {
    const m = {};
    analyticsEntries.forEach(e => {
      if (!m[e.date]) m[e.date] = { date: fmtDate(e.date), output: 0 };
      m[e.date].output += e.output_count || 0;
    });
    return Object.values(m).sort((a, b) => b.output - a.output).slice(0, 5);
  })();

  const weeklyTotals = (() => {
    const wm = {};
    analyticsEntries.forEach(e => {
      const d   = new Date(e.date + 'T00:00:00');
      const mon = new Date(d);
      mon.setDate(d.getDate() - d.getDay());
      const wk = mon.toISOString().split('T')[0];
      if (!wm[wk]) wm[wk] = { week: fmtDate(wk), weekKey: wk, output: 0, hours: 0 };
      wm[wk].output += e.output_count || 0;
      wm[wk].hours  += parseFloat(e.time_spent || 0);
    });
    // Sort by ISO date key — NOT by the formatted label string (which sorts incorrectly across months)
    return Object.values(wm).sort((a, b) => a.weekKey.localeCompare(b.weekKey));
  })();

  const weeklyAvg    = weeklyTotals.length ? weeklyTotals.reduce((s, w) => s + w.output, 0) / weeklyTotals.length : 0;
  const weeklyMaxOut = weeklyTotals.length ? Math.max(...weeklyTotals.map(w => w.output)) : 0;

  const hourlyData = (() => {
    const b = Array.from({ length: 24 }, (_, i) => ({
      hourLabel: i === 0 ? '12 AM' : i === 12 ? '12 PM' : i > 12 ? `${i - 12} PM` : `${i} AM`,
      output: 0,
    }));
    analyticsEntries.forEach(e => {
      if (!e.start_time) return;
      const h = parseInt(e.start_time.split(':')[0], 10);
      if (!isNaN(h) && h >= 0 && h < 24) b[h].output += e.output_count || 0;
    });
    return b.filter(h => h.output > 0);
  })();

  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d  = new Date();
    d.setDate(d.getDate() - (6 - i));
    const ds = d.toISOString().split('T')[0];
    const hrs = productiveEntries.filter(e => e.date === ds).reduce((s, e) => s + (parseFloat(e.time_spent) || 0), 0);
    return {
      dateStr: ds,
      dayLabel: d.toLocaleDateString(undefined, { weekday: 'short' }),
      hours: hrs,
    };
  });

  const radarData = [
    { metric: 'Output Rate',  value: Math.min(100, Math.round((avgOutputPerHour / 20) * 100)) },
    { metric: 'Consistency',  value: Math.min(100, Math.round((currentStreak / 7) * 100)) },
    { metric: 'Shift Align',  value: shiftMetrics.score || 0 },
    { metric: 'Versatility',  value: Math.min(100, Math.round((processChartData.length / 5) * 100)) },
    { metric: 'Task Volume',  value: Math.min(100, Math.round((totalTasks / 50) * 100)) },
    { metric: 'Daily Hours',  value: Math.min(100, Math.round((avgHoursPerDay / 8) * 100)) },
  ];

  // ── Insights ─────────────────────────────────────────────────────────────────
  const insightsList = (() => {
    const ins = [];
    if (processOutputSorted.length)
      ins.push({ color: 'indigo', icon: Trophy, text: `**${processOutputSorted[0].process}** is your top-performing process with **${processOutputSorted[0].output.toLocaleString()} units** delivered.` });
    if (shiftMetrics.score !== null && shiftMetrics.score > 0)
      ins.push({
        color: shiftMetrics.score >= 80 ? 'emerald' : 'amber',
        icon: Target,
        text: shiftMetrics.score >= 80
          ? `**${shiftMetrics.score}%** of your work hours align with your shift (${fmt12h(shiftStart)} – ${fmt12h(shiftEnd)}). Great discipline!`
          : `**${shiftMetrics.score}%** of your work hours align with your shift (${fmt12h(shiftStart)} – ${fmt12h(shiftEnd)}). Try to log more tasks within your shift window.`
      });
    if (currentStreak >= 2)
      ins.push({ color: 'amber', icon: Flame, text: `You're on a **${currentStreak}-day active streak** — consistency is the mark of a top performer!` });
    if (processEfficiencyData.length)
      ins.push({ color: 'blue', icon: Zap, text: `**${processEfficiencyData[0].process}** is your most efficient process at **${processEfficiencyData[0].efficiency} units/hr**.` });
    if (totalOutput > 0)
      ins.push({ color: 'purple', icon: TrendingUp, text: `Total of **${totalOutput.toLocaleString()} output units** delivered across **${daysWorked} working days** — outstanding commitment!` });
    if (!ins.length)
      ins.push({ color: 'indigo', icon: Lightbulb, text: 'Log task entries with start/end times to unlock personalised productivity insights.' });
    return ins;
  })();


  // ── PDF Export ────────────────────────────────────────────────────────────────
  const exportToPDF = async () => {
    setIsExporting(true);
    try {
      const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'), import('html2canvas'),
      ]);
      const canvas = await html2canvas(reportRef.current, { scale: 1.5, useCORS: true, logging: false, backgroundColor: '#f8fafc' });
      const pdf    = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const pageW  = pdf.internal.pageSize.getWidth();
      const pageH  = pdf.internal.pageSize.getHeight();
      const mg = 20, hdrH = 104;
      pdf.setFillColor(67, 56, 202); pdf.rect(0, 0, pageW, hdrH, 'F');
      pdf.setTextColor(255, 255, 255); pdf.setFontSize(20); pdf.setFont('helvetica', 'bold');
      pdf.text('Performance Analytics Report', pageW / 2, 26, { align: 'center' });
      pdf.setFontSize(13); pdf.setTextColor(224, 231, 255);
      pdf.text('Kushagra Batra', pageW / 2, 44, { align: 'center' });
      const now     = new Date();
      const dateStr = now.toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      pdf.setFontSize(9); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(199, 210, 254);
      pdf.text(`Generated: ${dateStr}  ·  ${timeStr}`, pageW / 2, 60, { align: 'center' });
      const fromStr = dataFromDate ? fmtFullDate(dataFromDate) : 'N/A';
      const toStr   = dataToDate   ? fmtFullDate(dataToDate)   : 'N/A';
      const period  = selectedMonth
        ? new Date(selectedMonth + '-01').toLocaleString('default', { month: 'long', year: 'numeric' })
        : startDate && endDate ? `${startDate} → ${endDate}` : `${fromStr} → ${toStr}`;
      pdf.text(`Data Period: ${period}`, pageW / 2, 74, { align: 'center' });
      pdf.setFontSize(8.5); pdf.setTextColor(165, 180, 252);
      pdf.text(`${totalHours.toFixed(1)} hrs  ·  ${totalOutput.toLocaleString()} units  ·  ${daysWorked} days  ·  ${totalTasks} tasks`, pageW / 2, 88, { align: 'center' });
      const imgW = canvas.width, imgH = canvas.height;
      const cntW = pageW - mg * 2, scale = cntW / imgW;
      const fp = pageH - hdrH - 12 - mg, np = pageH - mg * 2;
      let srcY = 0, first = true;
      while (srcY < imgH) {
        const avail  = Math.round((first ? fp : np) / scale);
        const sliceH = Math.min(avail, imgH - srcY);
        const tmp    = document.createElement('canvas');
        tmp.width = imgW; tmp.height = sliceH;
        const ctx = tmp.getContext('2d');
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, imgW, sliceH);
        ctx.drawImage(canvas, 0, srcY, imgW, sliceH, 0, 0, imgW, sliceH);
        pdf.addImage(tmp.toDataURL('image/png'), 'PNG', mg, first ? hdrH + 12 : mg, cntW, sliceH * scale);
        srcY += sliceH; first = false;
        if (srcY < imgH) pdf.addPage();
      }
      pdf.save(`analytics-report-Kushagra-${now.toISOString().split('T')[0]}.pdf`);
      addToast('Report downloaded successfully!', 'success');
    } catch (err) {
      console.error('PDF error:', err);
      addToast('PDF export failed. Please try again.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="flex-1 min-h-screen" style={{ background: 'linear-gradient(145deg,#f0f4ff 0%,#f8fafc 40%,#fafbff 70%,#f0fdf8 100%)' }}>
      <div className="p-6 lg:p-10">

        {/* ── Header ─────────────────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-1.5 h-7 bg-gradient-to-b from-indigo-600 to-indigo-400 rounded-full" />
              <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">Performance Analytics</h2>
            </div>
            <p className="text-sm text-slate-500 ml-3.5">Process-wise productivity insights, output trends, and daily performance overview.</p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap self-start">
            <button
              onClick={exportToPDF}
              disabled={isExporting || loading || entries.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-700 hover:to-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-xl shadow-md shadow-indigo-200 transition-all"
            >
              <Download className="w-4 h-4" />
              {isExporting ? 'Exporting…' : 'Download PDF'}
            </button>
            <button
              onClick={fetchData}
              className="p-2.5 bg-white border border-slate-200 text-slate-500 rounded-xl hover:bg-slate-50 transition shadow-sm"
              title="Refresh"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── Filters ────────────────────────────────────────────────────────── */}
        <div className="bg-white/80 backdrop-blur-sm border border-slate-200/80 rounded-2xl p-5 mb-8 shadow-sm">
          <div className="flex items-center gap-2 text-slate-700 font-bold text-sm mb-4">
            <div className="w-6 h-6 bg-indigo-50 rounded-lg flex items-center justify-center">
              <Filter className="w-3.5 h-3.5 text-indigo-600" />
            </div>
            <span>Filter Dashboard</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">By Month</label>
              <CustomSelect
                value={selectedMonth}
                onChange={e => { setSelectedMonth(e.target.value); if (e.target.value) { setStartDate(''); setEndDate(''); } }}
                placeholder="All Months"
                options={[{ value: '', label: 'All Months' }, ...getAvailableMonths().map(m => {
                  const [y, mo] = m.split('-');
                  return { value: m, label: new Date(y, mo - 1).toLocaleString('default', { month: 'long', year: 'numeric' }) };
                })]}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">By Process</label>
              <CustomSelect
                value={selectedProcess}
                onChange={e => setSelectedProcess(e.target.value)}
                placeholder="All Processes"
                options={[{ value: '', label: 'All Processes' }, ...processes.map(p => ({ value: p.id, label: p.process_name }))]}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Start Date</label>
              <DatePicker value={startDate} onChange={e => { setStartDate(e.target.value); setSelectedMonth(''); }} placeholder="Start Date" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">End Date</label>
              <DatePicker value={endDate} onChange={e => { setEndDate(e.target.value); setSelectedMonth(''); }} placeholder="End Date" />
            </div>
          </div>
          {(selectedMonth || selectedProcess || startDate || endDate) && (
            <div className="flex justify-end mt-3">
              <button
                onClick={() => { setSelectedMonth(''); setSelectedProcess(''); setStartDate(''); setEndDate(''); }}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>

        {/* ── Loading ─────────────────────────────────────────────────────────── */}
        {loading ? (
          <div className="space-y-6 animate-pulse">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="bg-white rounded-3xl p-5 border border-slate-100 flex items-center gap-3">
                  <div className="w-11 h-11 bg-slate-100 rounded-2xl shrink-0" />
                  <div className="flex-1"><div className="h-2 bg-slate-100 rounded-full w-16 mb-2" /><div className="h-5 bg-slate-100 rounded-full w-20" /></div>
                </div>
              ))}
            </div>
          </div>

        ) : productiveEntries.length === 0 ? (
          <div className="bg-white border border-slate-100 rounded-3xl p-16 text-center max-w-xl mx-auto mt-10 shadow-sm">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-2xl flex items-center justify-center text-indigo-500 mx-auto mb-5">
              <TrendingUp className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">No data logged yet</h3>
            <p className="text-sm text-slate-500 mt-2 max-w-xs mx-auto leading-relaxed">
              Record task entries to see your process-wise analytics and performance insights here.
            </p>
          </div>

        ) : (
          <div ref={reportRef} className="space-y-6">

            {/* ══ 10 KPI Cards ═══════════════════════════════════════════════ */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                { label: 'Total Output',     sublabel: 'Units produced',        value: `${totalOutput.toLocaleString()} units`,     icon: Hash,        color: 'emerald' },
                { label: 'Output / Hour',    sublabel: 'Efficiency rate',        value: `${avgOutputPerHour.toFixed(1)}/hr`,          icon: Zap,         color: 'amber'   },
                { label: 'Hours Worked',     sublabel: 'Total time invested',    value: `${totalHours.toFixed(1)} hrs`,               icon: Clock,       color: 'indigo'  },
                { label: 'Days Active',      sublabel: 'Days you showed up',     value: `${daysWorked} days`,                         icon: CalendarDays,color: 'blue'    },
                { label: 'Top Process',      sublabel: 'Highest output process', value: bestProcess,                                  icon: Award,       color: 'rose',   truncate: true },
                { label: 'Best Day',         sublabel: 'Peak single-day output', value: `${bestDayOutput} units`,                     icon: Trophy,      color: 'yellow'  },
                { label: 'Active Streak',    sublabel: 'Consecutive days',       value: `${currentStreak} days`,                      icon: Flame,       color: 'orange'  },
                { label: 'Tasks Logged',     sublabel: 'Total task entries',     value: `${totalTasks} tasks`,                        icon: FolderGit,   color: 'purple'  },
                { label: 'Avg Hours / Day',  sublabel: 'Daily work commitment',  value: `${avgHoursPerDay.toFixed(1)} hrs`,            icon: Activity,    color: 'cyan'    },
                { label: 'Shift Alignment',  sublabel: 'On-shift work ratio',    value: shiftMetrics.score !== null ? `${shiftMetrics.score}%` : 'N/A', icon: Target, color: 'teal' },
              ].map(({ label, sublabel, value, icon: Icon, color, truncate }) => {
                const s = KPI_STYLE[color] || KPI_STYLE.indigo;
                return (
                  <div key={label} className={`${s.grad} border border-slate-100 rounded-3xl p-4 lg:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200`}>
                    <div className="flex items-center gap-3 mb-2">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ring-2 ${s.ring} ${s.icon}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-tight">{label}</span>
                    </div>
                    <div className={`font-extrabold text-slate-800 ${truncate ? 'text-sm truncate' : 'text-xl'}`} title={truncate ? value : undefined}>
                      {value}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 font-medium">{sublabel}</div>
                  </div>
                );
              })}
            </div>


            {/* ── Identity Banner ─────────────────────────────────────────────── */}
            <div className="relative overflow-hidden bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 rounded-2xl p-5 shadow-lg shadow-indigo-200/50 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, white 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
              <div className="relative flex items-center gap-3.5">
                <div className="w-11 h-11 bg-white/20 rounded-xl flex items-center justify-center shrink-0 ring-2 ring-white/20">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-indigo-200 uppercase tracking-wider">Report Prepared For</p>
                  <p className="text-xl font-extrabold tracking-tight">Kushagra Batra</p>
                </div>
              </div>
              <div className="relative text-right text-xs space-y-1">
                <p className="font-bold text-white text-sm">{new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
                <p className="text-indigo-200">{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>
                {dataFromDate && dataToDate && <p className="text-indigo-300">Data: {fmtFullDate(dataFromDate)} → {fmtFullDate(dataToDate)}</p>}
              </div>
            </div>

            {/* ── Insights + 7-Day Activity ────────────────────────────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* 7-Day Activity */}
              <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-6 h-6 bg-indigo-50 rounded-lg flex items-center justify-center"><CalendarDays className="w-3.5 h-3.5 text-indigo-600" /></div>
                  <h3 className="text-sm font-bold text-slate-800">Last 7 Days Activity</h3>
                </div>
                <p className="text-xs text-slate-400 mb-5 ml-8">Hours logged each day this week.</p>
                <div className="flex items-end justify-between gap-1.5">
                  {last7Days.map(d => {
                    const pct = Math.min(1, d.hours / 8);
                    return (
                      <div key={d.dateStr} className="flex flex-col items-center flex-1 gap-1">
                        <span className="text-[9px] font-bold text-slate-500">{d.hours > 0 ? `${d.hours.toFixed(1)}h` : ''}</span>
                        <div className="w-full relative" style={{ height: 60 }}>
                          <div className="absolute bottom-0 left-0 right-0 bg-slate-100 rounded-lg" style={{ height: 60, borderRadius: 8 }} />
                          <div
                            className={`absolute bottom-0 left-0 right-0 rounded-lg transition-all duration-500 ${d.hours === 0 ? '' : 'bg-gradient-to-t from-indigo-700 to-indigo-400'}`}
                            style={{ height: d.hours === 0 ? 0 : `${Math.max(6, pct * 60)}px`, borderRadius: 8 }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">{d.dayLabel}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Insights */}
              <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm hover:shadow-md transition-shadow lg:col-span-2">
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-6 h-6 bg-indigo-50 rounded-lg flex items-center justify-center"><Lightbulb className="w-3.5 h-3.5 text-indigo-600" /></div>
                  <h3 className="text-sm font-bold text-slate-800">Key Performance Insights</h3>
                </div>
                <p className="text-xs text-slate-400 mb-4 ml-8">Personalised highlights from your task data.</p>
                <div className="space-y-2.5">
                  {insightsList.map((ins, i) => {
                    const c   = INSIGHT_COLOR[ins.color] || INSIGHT_COLOR.indigo;
                    const IIcon = ins.icon;
                    return (
                      <div key={i} className={`flex gap-3 items-start rounded-2xl border ${c.border} overflow-hidden`}>
                        <div className={`w-1 self-stretch ${c.bar} shrink-0`} />
                        <div className={`flex gap-3 items-start px-3.5 py-3 ${c.bg} flex-1`}>
                          <span className={`shrink-0 mt-0.5 ${c.icon}`}><IIcon className="w-4 h-4" /></span>
                          <p className="text-xs text-slate-700 leading-relaxed font-medium">
                            {ins.text.split('**').map((p, j) =>
                              j % 2 === 1
                                ? <strong key={j} className={`font-bold ${c.bold}`}>{p}</strong>
                                : p
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ══ CHARTS ═════════════════════════════════════════════════════ */}
            {analyticsEntries.length === 0 ? (
              <div className="bg-white border border-slate-100 rounded-3xl p-10 text-center text-slate-500 text-sm font-medium shadow-sm">
                No productive entries match the current filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                {/* ── Section 1: Process Performance ────────────────────────── */}
                <SectionDivider
                  label="Process Performance"
                  accent="indigo"
                  description="How much work was done and how efficiently — broken down by each process."
                />

                {/* Chart 1: Output by Process — full width horizontal bar */}
                <ChartCard
                  title="Total Output by Process"
                  subtitle="Total units produced per process — longer bar means more work delivered."
                  accent="indigo"
                  icon={BarChart2}
                  badge={`${processOutputSorted.length} processes`}
                  full
                >
                  <div style={{ height: Math.max(200, processOutputSorted.length * 52) }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={processOutputSorted}
                        layout="vertical"
                        margin={{ top: 5, right: 60, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="2 4" stroke="#f1f5f9" horizontal={false} />
                        <XAxis type="number" {...AX} />
                        <YAxis
                          dataKey="process"
                          type="category"
                          {...AX}
                          width={160}
                          tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                        />
                        <Tooltip content={<CustomTooltip />} />
                        <Bar dataKey="output" name="Output Units" radius={[0, 6, 6, 0]} maxBarSize={36}>
                          {processOutputSorted.map((_, i) => (
                            <Cell key={i} fill={COLORS[i % COLORS.length]} />
                          ))}
                          <LabelList
                            dataKey="output"
                            position="right"
                            style={{ fontSize: 11, fontWeight: 700, fill: '#475569' }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                {/* Chart 2: Time Allocation — donut */}
                <ChartCard
                  title="Time Spent per Process"
                  subtitle="How your total hours are divided across processes."
                  accent="blue"
                  icon={PieChartIcon}
                >
                  <div className="flex flex-col sm:flex-row items-center gap-4" style={{ minHeight: 260 }}>
                    <div className="w-full sm:w-1/2 h-[220px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={processHoursSorted}
                            cx="50%" cy="50%"
                            innerRadius={62} outerRadius={95}
                            paddingAngle={3}
                            dataKey="hours"
                            nameKey="process"
                            strokeWidth={0}
                          >
                            {processHoursSorted.map((_, i) => (
                              <Cell key={i} fill={COLORS[i % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const d = payload[0];
                              return (
                                <div className="bg-white/95 border border-slate-200 rounded-2xl p-3 shadow-xl text-xs">
                                  <p className="font-bold text-slate-800 mb-1">{d.name}</p>
                                  <p className="text-slate-600">{(d.value || 0).toFixed(1)} hrs</p>
                                  <p className="text-slate-400">{totalHours > 0 ? ((d.value / totalHours) * 100).toFixed(0) : 0}% of total</p>
                                </div>
                              );
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="w-full sm:w-1/2 flex flex-col gap-1.5 max-h-[220px] overflow-y-auto">
                      {processHoursSorted.map((p, i) => (
                        <div key={p.process} className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                            <span className="truncate font-medium text-slate-700 max-w-[110px]">{p.process}</span>
                          </div>
                          <span className="font-bold text-slate-800 shrink-0 ml-1">{p.hours.toFixed(1)}h</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </ChartCard>

                {/* Chart 3: Process Efficiency — horizontal bar */}
                <ChartCard
                  title="Efficiency by Process"
                  subtitle="Output units produced per hour worked — higher bar means more efficient."
                  accent="amber"
                  icon={Zap}
                >
                  {processEfficiencyData.length === 0 ? (
                    <div className="h-[240px] flex items-center justify-center text-xs text-slate-400 italic text-center px-4">
                      Add start and end times to your task entries to see efficiency data.
                    </div>
                  ) : (
                    <div style={{ height: Math.max(200, processEfficiencyData.length * 52) }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={processEfficiencyData}
                          layout="vertical"
                          margin={{ top: 5, right: 55, left: 10, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="2 4" stroke="#f1f5f9" horizontal={false} />
                          <XAxis type="number" {...AX} />
                          <YAxis
                            dataKey="process"
                            type="category"
                            {...AX}
                            width={160}
                            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                          />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="efficiency" name="Units / Hour" radius={[0, 6, 6, 0]} maxBarSize={36}>
                            {processEfficiencyData.map((_, i) => (
                              <Cell key={i} fill={COLORS[i % COLORS.length]} />
                            ))}
                            <LabelList
                              dataKey="efficiency"
                              position="right"
                              style={{ fontSize: 11, fontWeight: 700, fill: '#475569' }}
                              formatter={v => `${v}/hr`}
                            />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartCard>

                {/* ── Section 2: Output Trends ────────────────────────────────── */}
                <SectionDivider
                  label="Output Trends Over Time"
                  accent="emerald"
                  description="Day-by-day and week-by-week view of your output — shows your growth pattern."
                />

                {/* Chart 4: Daily Output Trend */}
                <ChartCard
                  title="Daily Output"
                  subtitle="Units produced each day. The dashed line shows your average."
                  accent="emerald"
                  icon={LineChartIcon}
                  badge={`Avg: ${avgOutputPerDay.toFixed(0)}/day`}
                >
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gO" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0}    />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...GRID} />
                        <XAxis dataKey="label" {...AX} />
                        <YAxis {...AX} />
                        <Tooltip content={<CustomTooltip />} />
                        <ReferenceLine y={avgOutputPerDay} stroke="#10b981" strokeDasharray="4 4" strokeOpacity={0.5} />
                        <Area
                          type="monotone" dataKey="output" stroke="#10b981" strokeWidth={2.5}
                          fill="url(#gO)" name="Output Units"
                          dot={trendData.length <= 30 ? { r: 3.5, fill: '#10b981', stroke: '#fff', strokeWidth: 2 } : false}
                          activeDot={{ r: 6, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                {/* Chart 5: Daily Hours */}
                <ChartCard
                  title="Daily Hours Worked"
                  subtitle="Hours logged per working day. The dashed line shows your average."
                  accent="indigo"
                  icon={Clock}
                  badge={`Avg: ${avgHoursPerDay.toFixed(1)}h/day`}
                >
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gH" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#6366f1" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#6366f1" stopOpacity={0}    />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...GRID} />
                        <XAxis dataKey="label" {...AX} />
                        <YAxis {...AX} />
                        <Tooltip content={<CustomTooltip />} />
                        <ReferenceLine y={avgHours} stroke="#6366f1" strokeDasharray="4 4" strokeOpacity={0.4} />
                        <Area
                          type="monotone" dataKey="hours" stroke="#6366f1" strokeWidth={2.5}
                          fill="url(#gH)" name="Hours"
                          dot={trendData.length <= 30 ? { r: 3.5, fill: '#6366f1', stroke: '#fff', strokeWidth: 2 } : false}
                          activeDot={{ r: 6, fill: '#6366f1', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                {/* Chart 6: Weekly Output Summary — full width */}
                <ChartCard
                  title="Weekly Output Summary"
                  subtitle="Units produced each week — bars show totals, the amber line tracks your trend. Gold bar = personal best week."
                  accent="blue"
                  icon={BarChart2}
                  badge={weeklyTotals.length >= 2 ? `${weeklyTotals.length} weeks` : undefined}
                  full
                >
                  {weeklyTotals.length < 2 ? (
                    <div className="h-[260px] flex items-center justify-center text-xs text-slate-400 italic">
                      Log entries across at least 2 different weeks to see the weekly summary.
                    </div>
                  ) : (
                    <>
                      <div className="h-[260px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={weeklyTotals} margin={{ top: 22, right: 30, left: -10, bottom: 0 }}>
                            <defs>
                              <linearGradient id="weekBarGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%"   stopColor="#3b82f6" stopOpacity={1}    />
                                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.85} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid {...GRID} />
                            <XAxis dataKey="week" {...AX} />
                            <YAxis {...AX} />
                            <Tooltip content={<CustomTooltip />} />
                            <ReferenceLine
                              y={weeklyAvg}
                              stroke="#94a3b8"
                              strokeDasharray="5 3"
                              strokeWidth={1.5}
                              label={{ value: `Avg ${Math.round(weeklyAvg)}`, position: 'insideTopRight', fontSize: 10, fill: '#64748b', fontWeight: 700, dy: -4 }}
                            />
                            <Bar dataKey="output" name="Weekly Output" radius={[6, 6, 0, 0]} maxBarSize={56}>
                              {weeklyTotals.map((w, i) => (
                                <Cell
                                  key={i}
                                  fill={w.output === weeklyMaxOut ? '#f59e0b' : 'url(#weekBarGrad)'}
                                  fillOpacity={w.output === weeklyMaxOut ? 1 : 0.7 + (i / weeklyTotals.length) * 0.3}
                                />
                              ))}
                              <LabelList
                                dataKey="output"
                                position="top"
                                style={{ fontSize: 11, fontWeight: 700, fill: '#475569' }}
                              />
                            </Bar>
                            <Line
                              type="monotone"
                              dataKey="output"
                              stroke="#f59e0b"
                              strokeWidth={2}
                              dot={{ r: 4, fill: '#f59e0b', stroke: '#fff', strokeWidth: 2 }}
                              activeDot={{ r: 6, fill: '#f59e0b', stroke: '#fff', strokeWidth: 2 }}
                              name="Trend"
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>

                      {/* Weekly stats footer */}
                      <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100">
                        <div className="text-center">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Weekly Avg</p>
                          <p className="text-lg font-extrabold text-slate-700">{Math.round(weeklyAvg).toLocaleString()}</p>
                          <p className="text-[10px] text-slate-400">units / week</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Best Week</p>
                          <p className="text-lg font-extrabold text-amber-500">{weeklyMaxOut.toLocaleString()}</p>
                          <p className="text-[10px] text-slate-400">
                            {weeklyTotals.find(w => w.output === weeklyMaxOut)?.week}
                          </p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Latest vs Prev</p>
                          {(() => {
                            const last = weeklyTotals[weeklyTotals.length - 1];
                            const prev = weeklyTotals[weeklyTotals.length - 2];
                            const delta = prev ? last.output - prev.output : 0;
                            const pct   = prev && prev.output > 0 ? ((delta / prev.output) * 100).toFixed(0) : null;
                            return (
                              <>
                                <p className="text-lg font-extrabold text-slate-700">{last.output.toLocaleString()}</p>
                                {pct !== null ? (
                                  <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full mt-0.5 ${delta >= 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                                    {delta >= 0 ? '▲' : '▼'} {Math.abs(Number(pct))}% vs prev
                                  </span>
                                ) : (
                                  <p className="text-[10px] text-slate-400">first week</p>
                                )}
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    </>
                  )}
                </ChartCard>

                {/* ── Section 3: Performance Highlights ───────────────────────── */}
                <SectionDivider
                  label="Performance Highlights"
                  accent="amber"
                  description="Your best days and peak working hours — celebrating top moments."
                />

                {/* Chart 7: Top 5 Best Days */}
                <ChartCard
                  title="Top 5 Best Performing Days"
                  subtitle="Your highest-output days — ranked from best to fifth best."
                  accent="amber"
                  icon={Trophy}
                >
                  {topDays.length === 0 ? (
                    <div className="h-[260px] flex items-center justify-center text-xs text-slate-400 italic">No data yet.</div>
                  ) : (
                    <div className="h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={topDays} layout="vertical" margin={{ top: 5, right: 64, left: 10, bottom: 5 }}>
                          <defs>
                            {['#f59e0b','#94a3b8','#b45309','#6366f1','#10b981'].map((c, i) => (
                              <linearGradient key={i} id={`topDay${i}`} x1="0" y1="0" x2="1" y2="0">
                                <stop offset="0%"   stopColor={c} stopOpacity={0.9} />
                                <stop offset="100%" stopColor={c} stopOpacity={0.6} />
                              </linearGradient>
                            ))}
                          </defs>
                          <CartesianGrid strokeDasharray="2 4" stroke="#f1f5f9" horizontal={false} />
                          <XAxis type="number" {...AX} />
                          <YAxis dataKey="date" type="category" {...AX} width={54} />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="output" name="Output Units" radius={[0, 6, 6, 0]} maxBarSize={34}>
                            {topDays.map((_, i) => (
                              <Cell key={i} fill={`url(#topDay${i})`} />
                            ))}
                            <LabelList
                              dataKey="output"
                              position="right"
                              style={{ fontSize: 11, fontWeight: 700, fill: '#475569' }}
                            />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                  {topDays.length > 0 && (
                    <div className="flex items-center justify-center gap-3 mt-2 flex-wrap">
                      {['#f59e0b','#94a3b8','#b45309','#6366f1','#10b981'].slice(0, topDays.length).map((c, i) => (
                        <div key={i} className="flex items-center gap-1 text-[10px] font-bold text-slate-500">
                          <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: c }} />
                          <span>#{i + 1}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </ChartCard>

                {/* Chart 8: Peak Productivity Hours */}
                <ChartCard
                  title="Peak Productivity Hours"
                  subtitle="Which hours of the day you produce the most — golden bar = your peak hour."
                  accent="purple"
                  icon={Zap}
                  badge={hourlyData.length > 0 ? `${hourlyData.length} active hours` : undefined}
                >
                  {hourlyData.length === 0 ? (
                    <div className="h-[260px] flex items-center justify-center text-xs text-slate-400 italic text-center px-4">
                      Add start and end times to your task entries to unlock this chart.
                    </div>
                  ) : (
                    <div className="h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={hourlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <defs>
                            <linearGradient id="hourBarGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%"   stopColor="#8b5cf6" stopOpacity={1}    />
                              <stop offset="100%" stopColor="#6366f1" stopOpacity={0.75} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid {...GRID} />
                          <XAxis dataKey="hourLabel" {...AX} />
                          <YAxis {...AX} />
                          <Tooltip content={<CustomTooltip />} />
                          <Bar dataKey="output" name="Output at This Hour" radius={[5, 5, 0, 0]} maxBarSize={44}>
                            {hourlyData.map((h, i) => {
                              const isPeak = h.output === Math.max(...hourlyData.map(x => x.output));
                              return <Cell key={i} fill={isPeak ? '#f59e0b' : 'url(#hourBarGrad)'} fillOpacity={isPeak ? 1 : 0.75} />;
                            })}
                            <LabelList
                              dataKey="output"
                              position="top"
                              style={{ fontSize: 10, fontWeight: 700, fill: '#64748b' }}
                            />
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartCard>

                {/* ── Section 4: Overall Picture ───────────────────────────────── */}
                <SectionDivider
                  label="Big Picture"
                  accent="violet"
                  description="Your cumulative achievement and overall performance profile across all dimensions."
                />

                {/* Chart 9: Cumulative Growth */}
                <ChartCard
                  title="Total Output Growth"
                  subtitle="Running total of all output units — this line should always go up!"
                  accent="emerald"
                  icon={TrendingUp}
                  badge={`${totalOutput.toLocaleString()} total`}
                >
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={cumulativeData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gC" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#10b981" stopOpacity={0.4}  />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...GRID} />
                        <XAxis dataKey="label" {...AX} />
                        <YAxis {...AX} />
                        <Tooltip content={<CustomTooltip />} />
                        <Area
                          type="monotone" dataKey="total" stroke="#10b981" strokeWidth={3}
                          fill="url(#gC)" name="Total Output So Far"
                          dot={cumulativeData.length <= 20 ? { r: 3.5, fill: '#10b981', stroke: '#fff', strokeWidth: 2 } : false}
                          activeDot={{ r: 6, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                {/* Chart 10: Performance Radar */}
                <ChartCard
                  title="Performance Profile"
                  subtitle="Your six key performance dimensions — all scored 0 to 100. Shows your all-round strengths."
                  accent="indigo"
                  icon={Target}
                >
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData} margin={{ top: 10, right: 30, left: 30, bottom: 10 }}>
                        <PolarGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                        <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: '#64748b', fontWeight: 600 }} />
                        <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 9, fill: '#94a3b8' }} tickCount={4} axisLine={false} />
                        <Radar name="Score" dataKey="value" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} strokeWidth={2.5} />
                        <Tooltip content={<CustomTooltip />} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  {/* Legend for radar */}
                  <div className="grid grid-cols-3 gap-1.5 mt-3">
                    {radarData.map((r, i) => (
                      <div key={r.metric} className="flex items-center gap-1.5 text-[10px] text-slate-500 font-medium">
                        <div className="w-2 h-2 rounded-full bg-indigo-400 shrink-0" />
                        <span className="truncate">{r.metric}: <strong className="text-slate-700">{r.value}</strong></span>
                      </div>
                    ))}
                  </div>
                </ChartCard>

              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
