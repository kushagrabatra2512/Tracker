import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../supabaseClient';
import { useToast } from '../context/ToastContext';
import {
  Clock, Hash, Zap, Target, RefreshCw, TrendingUp,
  Download, Trophy, BarChart2, Star, Award, CheckCircle, XCircle,
  ChevronDown, Calendar
} from 'lucide-react';
import CustomSelect from '../components/CustomSelect';
import DatePicker from '../components/DatePicker';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line,
  PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Area, AreaChart,
  Legend, LabelList
} from 'recharts';

// ─── Helpers ───────────────────────────────────────────────────────────────────
const isNoteEntry = (e) =>
  parseFloat(e.time_spent || 0) === 0 && (e.output_count || 0) === 0 && !e.start_time;

const toHHMM = (dec) => {
  const t = Math.round((dec || 0) * 60);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

const DIFF_WEIGHT = { 1: 1.00, 2: 1.15, 3: 1.30, 4: 1.50, 5: 1.75 };

const getDiffWeight = (diffLevel) => DIFF_WEIGHT[diffLevel] || 1.00;

const Stars = ({ level }) => (
  <span className="flex items-center gap-0.5">
    {[1,2,3,4,5].map(i => (
      <Star key={i} className={`w-3 h-3 ${i <= (level||0) ? 'text-amber-400 fill-amber-400' : 'text-slate-200 fill-slate-200'}`} />
    ))}
  </span>
);

const COLORS = ['#6366f1','#10b981','#f59e0b','#3b82f6','#ec4899','#8b5cf6','#ef4444','#06b6d4','#84cc16','#f97316'];

const AX = { stroke: '#cbd5e1', fontSize: 11, axisLine: false, tickLine: false, tick: { fill: '#94a3b8', fontSize: 11, fontWeight: 500 } };
const GRID = { strokeDasharray: '2 4', stroke: '#f1f5f9', vertical: false };

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl p-3.5 shadow-xl text-xs min-w-[140px]">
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

const ChartCard = ({ title, subtitle, badge, full, accent = 'indigo', icon: CardIcon, children, extra }) => {
  const barClasses = { indigo: 'from-indigo-500 to-indigo-400', emerald: 'from-emerald-500 to-teal-400', amber: 'from-amber-500 to-yellow-400', blue: 'from-blue-500 to-cyan-400', purple: 'from-purple-500 to-violet-400', rose: 'from-rose-500 to-pink-400', teal: 'from-teal-500 to-cyan-400' };
  const iconClasses = { indigo: 'bg-indigo-50 text-indigo-500', emerald: 'bg-emerald-50 text-emerald-500', amber: 'bg-amber-50 text-amber-500', blue: 'bg-blue-50 text-blue-500', purple: 'bg-purple-50 text-purple-500', rose: 'bg-rose-50 text-rose-500', teal: 'bg-teal-50 text-teal-500' };
  const badgeClasses = { indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200', emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200', amber: 'bg-amber-50 text-amber-700 border-amber-200', blue: 'bg-blue-50 text-blue-700 border-blue-200', purple: 'bg-purple-50 text-purple-700 border-purple-200', rose: 'bg-rose-50 text-rose-700 border-rose-200', teal: 'bg-teal-50 text-teal-700 border-teal-200' };
  return (
    <div className={`bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${full ? 'lg:col-span-2' : ''}`}>
      <div className={`h-1 bg-gradient-to-r ${barClasses[accent] || barClasses.indigo}`} />
      <div className="p-5 pt-4">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-2.5">
            {CardIcon && (
              <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${iconClasses[accent] || iconClasses.indigo}`}>
                <CardIcon className="w-3.5 h-3.5" />
              </div>
            )}
            <div>
              <h3 className="text-sm font-bold text-slate-800">{title}</h3>
              {subtitle && <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {extra}
            {badge && <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${badgeClasses[accent] || badgeClasses.indigo}`}>{badge}</span>}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
};

const KPICard = ({ label, value, sub, icon: Icon, color = 'indigo', trend }) => {
  const colors = {
    indigo:  { bg: 'from-white to-indigo-50/60',  icon: 'bg-indigo-100 text-indigo-600',   ring: 'ring-indigo-100' },
    emerald: { bg: 'from-white to-emerald-50/60', icon: 'bg-emerald-100 text-emerald-600', ring: 'ring-emerald-100' },
    amber:   { bg: 'from-white to-amber-50/60',   icon: 'bg-amber-100 text-amber-600',     ring: 'ring-amber-100'   },
    purple:  { bg: 'from-white to-purple-50/60',  icon: 'bg-purple-100 text-purple-600',   ring: 'ring-purple-100' },
  };
  const c = colors[color] || colors.indigo;
  return (
    <div className={`bg-gradient-to-br ${c.bg} border border-slate-100 rounded-3xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200`}>
      <div className="flex items-center gap-3 mb-3">
        <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ring-2 ${c.ring} ${c.icon}`}>
          <Icon className="w-5 h-5" />
        </div>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-tight">{label}</span>
      </div>
      <div className="text-2xl font-extrabold text-slate-800 tracking-tight">{value}</div>
      <div className="flex items-center justify-between mt-1.5">
        <span className="text-[11px] text-slate-400 font-medium">{sub}</span>
        {trend !== undefined && trend !== null && (
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${trend >= 0 ? 'text-emerald-600 bg-emerald-50' : 'text-rose-600 bg-rose-50'}`}>
            {trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}%
          </span>
        )}
      </div>
    </div>
  );
};

// ─── Date Range Helpers ────────────────────────────────────────────────────────
const getLocalToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

const getDateRange = (preset) => {
  const today = new Date();
  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

  if (preset === 'today') {
    const s = fmt(today);
    return { start: s, end: s };
  }
  if (preset === 'week') {
    const mon = new Date(today);
    mon.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    return { start: fmt(mon), end: fmt(today) };
  }
  if (preset === 'month') {
    const s = new Date(today.getFullYear(), today.getMonth(), 1);
    return { start: fmt(s), end: fmt(today) };
  }
  if (preset === 'lastmonth') {
    const s = new Date(today.getFullYear(), today.getMonth()-1, 1);
    const e = new Date(today.getFullYear(), today.getMonth(), 0);
    return { start: fmt(s), end: fmt(e) };
  }
  return { start: '', end: '' };
};

// ─── Component ────────────────────────────────────────────────────────────────
export default function DashboardView() {
  const [entries, setEntries]   = useState([]);
  const [processes, setProcesses] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const reportRef = useRef(null);
  const { addToast } = useToast();

  // Filter state
  const [preset, setPreset] = useState('month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd]     = useState('');
  const [showCustom, setShowCustom]   = useState(false);
  // Trend range for productivity trend chart
  const [trendDays, setTrendDays] = useState(30);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: procData, error: pErr } = await supabase.from('processes').select('*');
      if (pErr) throw pErr;
      setProcesses(procData || []);

      const { data: entryData, error: eErr } = await supabase
        .from('task_entries')
        .select('*, processes(process_name, benchmark_output_per_hour, difficulty_level)');
      if (eErr) throw eErr;
      setEntries((entryData || []).map(e => ({
        ...e,
        process_name: e.processes?.process_name || 'Deleted Process',
        benchmark_output_per_hour: e.processes?.benchmark_output_per_hour ?? null,
        difficulty_level: e.processes?.difficulty_level ?? 3,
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

  // ─── Filter computation ────────────────────────────────────────────────────
  const getExcluded = () => {
    const h = ['meeting', 'break', 'on boarding', 'onboarding', 'sop overview'];
    try { return [...h, ...JSON.parse(localStorage.getItem('pa_excluded_process_names') || '[]')]; }
    catch { return h; }
  };

  const productiveEntries = entries.filter(e => !isNoteEntry(e));

  const { start: filterStart, end: filterEnd } = preset === 'custom'
    ? { start: customStart, end: customEnd }
    : getDateRange(preset);

  const filteredEntries = productiveEntries.filter(e => {
    if (filterStart && e.date < filterStart) return false;
    if (filterEnd   && e.date > filterEnd)   return false;
    return true;
  });

  const analyticsEntries = filteredEntries.filter(
    e => !getExcluded().includes((e.process_name || '').toLowerCase().trim())
  );

  // Previous period for trends
  const getPrevEntries = () => {
    if (!filterStart || !filterEnd) return [];
    const s = new Date(filterStart), e = new Date(filterEnd);
    const days = Math.round((e - s) / 86400000) + 1;
    const ps = new Date(s); ps.setDate(ps.getDate() - days);
    const pe = new Date(e); pe.setDate(pe.getDate() - days);
    const fmtDate = d => d.toISOString().split('T')[0];
    return productiveEntries.filter(en => {
      const n = (en.process_name || '').toLowerCase().trim();
      if (getExcluded().includes(n)) return false;
      return en.date >= fmtDate(ps) && en.date <= fmtDate(pe);
    });
  };

  const prevEntries = getPrevEntries();

  // ─── KPIs ──────────────────────────────────────────────────────────────────
  const totalHours  = analyticsEntries.reduce((s, e) => s + parseFloat(e.time_spent || 0), 0);
  const totalOutput = analyticsEntries.reduce((s, e) => s + (e.output_count || 0), 0);
  const avgProductivity = totalHours > 0 ? totalOutput / totalHours : 0;
  const uniqueDates = [...new Set(analyticsEntries.map(e => e.date))];
  const daysWorked  = uniqueDates.length;

  const prevTotalHours  = prevEntries.reduce((s, e) => s + parseFloat(e.time_spent || 0), 0);
  const prevTotalOutput = prevEntries.reduce((s, e) => s + (e.output_count || 0), 0);
  const prevAvgProd = prevTotalHours > 0 ? prevTotalOutput / prevTotalHours : 0;

  const trendPct = (curr, prev) => {
    if (!prev || prev === 0) return null;
    return Math.round(((curr - prev) / prev) * 100);
  };

  // ─── Process analytics ─────────────────────────────────────────────────────
  const processByName = (() => {
    const m = {};
    analyticsEntries.forEach(e => {
      const n = e.process_name;
      if (!m[n]) m[n] = {
        name: n,
        hours: 0, output: 0,
        benchmark: e.benchmark_output_per_hour,
        diffLevel: e.difficulty_level || 3,
      };
      m[n].hours  += parseFloat(e.time_spent || 0);
      m[n].output += e.output_count || 0;
      // Update benchmark/diff if available from any entry
      if (e.benchmark_output_per_hour != null) m[n].benchmark = e.benchmark_output_per_hour;
      if (e.difficulty_level) m[n].diffLevel = e.difficulty_level;
    });

    return Object.values(m).map(p => ({
      ...p,
      productivity: p.hours > 0 ? p.output / p.hours : 0,
      weightedProductivity: p.hours > 0 ? (p.output / p.hours) * getDiffWeight(p.diffLevel) : 0,
      achievementPct: p.benchmark && p.hours > 0
        ? Math.round(((p.output / p.hours) / p.benchmark) * 100)
        : null,
    }));
  })();

  // Best performing = highest weighted productivity
  const bestProcessData = [...processByName].sort((a, b) => b.weightedProductivity - a.weightedProductivity)[0];

  // Top 3 by weighted productivity
  const top3Processes = [...processByName]
    .sort((a, b) => b.weightedProductivity - a.weightedProductivity)
    .slice(0, 3);

  // Benchmark summary
  const processesWithBenchmark = processByName.filter(p => p.benchmark != null);
  const processesAboveBenchmark = processesWithBenchmark.filter(p => p.achievementPct != null && p.achievementPct >= 100);
  const avgAchievement = processesWithBenchmark.length > 0
    ? Math.round(processesWithBenchmark.filter(p => p.achievementPct != null).reduce((s, p) => s + p.achievementPct, 0) / processesWithBenchmark.filter(p => p.achievementPct != null).length)
    : null;
  const bestAchievement  = processesWithBenchmark.length > 0 ? [...processesWithBenchmark].sort((a,b) => (b.achievementPct||0) - (a.achievementPct||0))[0] : null;
  const worstAchievement = processesWithBenchmark.length > 0 ? [...processesWithBenchmark].sort((a,b) => (a.achievementPct||0) - (b.achievementPct||0))[0] : null;

  // Process contribution data (no weight)
  const totalOutputAll = processByName.reduce((s, p) => s + p.output, 0);
  const totalHoursAll  = processByName.reduce((s, p) => s + p.hours, 0);
  const contributionData = [...processByName]
    .sort((a, b) => b.output - a.output)
    .map((p, i) => ({
      name: p.name.length > 12 ? p.name.substring(0,12)+'…' : p.name,
      fullName: p.name,
      outputPct: totalOutputAll > 0 ? Math.round((p.output / totalOutputAll) * 100) : 0,
      hoursPct:  totalHoursAll  > 0 ? Math.round((p.hours  / totalHoursAll)  * 100) : 0,
      color: COLORS[i % COLORS.length],
    }));

  // Productivity vs Benchmark bars
  const benchmarkChartData = processByName
    .filter(p => p.benchmark != null)
    .sort((a, b) => b.productivity - a.productivity)
    .map(p => ({
      name: p.name.length > 14 ? p.name.substring(0, 14)+'…' : p.name,
      fullName: p.name,
      you: parseFloat(p.productivity.toFixed(1)),
      benchmark: p.benchmark,
      achievement: p.achievementPct,
    }));

  // ─── Productivity Trend (weighted) ─────────────────────────────────────────
  const trendData = (() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - trendDays + 1);
    const cutoffStr = cutoff.toISOString().split('T')[0];

    const m = {};
    analyticsEntries.forEach(e => {
      if (e.date < cutoffStr) return;
      if (!m[e.date]) m[e.date] = { date: e.date, hours: 0, output: 0, weightedOutput: 0 };
      const w = getDiffWeight(e.difficulty_level || 3);
      const hrs = parseFloat(e.time_spent || 0);
      m[e.date].hours  += hrs;
      m[e.date].output += e.output_count || 0;
      m[e.date].weightedOutput += (e.output_count || 0) * w;
    });

    return Object.values(m)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(d => ({
        ...d,
        label: new Date(d.date + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        weightedProductivity: d.hours > 0 ? parseFloat((d.weightedOutput / d.hours).toFixed(1)) : 0,
      }));
  })();

  // ─── Calendar Heatmap ──────────────────────────────────────────────────────
  const calendarData = (() => {
    const m = {};
    analyticsEntries.forEach(e => {
      if (!m[e.date]) m[e.date] = { hours: 0, output: 0, weightedOutput: 0 };
      const w = getDiffWeight(e.difficulty_level || 3);
      m[e.date].hours  += parseFloat(e.time_spent || 0);
      m[e.date].output += e.output_count || 0;
      m[e.date].weightedOutput += (e.output_count || 0) * w;
    });

    return Object.entries(m).map(([date, d]) => {
      const prod = d.hours > 0 ? d.output / d.hours : 0;
      const wprod = d.hours > 0 ? d.weightedOutput / d.hours : 0;
      // benchmark: average benchmark across processes with entries that day
      const dayProcessEntries = analyticsEntries.filter(e => e.date === date && e.benchmark_output_per_hour != null);
      const avgBench = dayProcessEntries.length > 0
        ? dayProcessEntries.reduce((s, e) => s + e.benchmark_output_per_hour, 0) / dayProcessEntries.length
        : null;
      const achievement = avgBench && prod > 0 ? Math.round((prod / avgBench) * 100) : null;
      return { date, ...d, prod, wprod, achievement };
    });
  })();

  const getHeatColor = (wprod, avgWprod) => {
    if (!wprod || wprod === 0) return '#f1f5f9';
    if (!avgWprod || avgWprod === 0) return '#86efac';
    const ratio = (wprod / avgWprod) * 100;
    if (ratio >= 120) return '#14532d';
    if (ratio >= 90)  return '#16a34a';
    if (ratio >= 70)  return '#ca8a04';
    return '#dc2626';
  };

  const avgWprod = calendarData.length > 0
    ? calendarData.reduce((s, d) => s + d.wprod, 0) / calendarData.length
    : 0;

  // Build calendar month grid
  const calendarMonth = (() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay  = new Date(year, month+1, 0);
    const startDow = (firstDay.getDay() + 6) % 7; // Mon=0
    const days = [];
    for (let i = 0; i < startDow; i++) days.push(null);
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const pad = n => String(n).padStart(2,'0');
      const dateStr = `${year}-${pad(month+1)}-${pad(d)}`;
      const found = calendarData.find(c => c.date === dateStr);
      days.push({ day: d, date: dateStr, data: found || null });
    }
    return { days, monthLabel: firstDay.toLocaleString('default', { month: 'long', year: 'numeric' }) };
  })();

  // ─── Contribution toggle ───────────────────────────────────────────────────
  const [contribMode, setContribMode] = useState('output');

  // ─── PDF export ────────────────────────────────────────────────────────────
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
      const mg = 20, hdrH = 90;
      pdf.setFillColor(67, 56, 202); pdf.rect(0, 0, pageW, hdrH, 'F');
      pdf.setTextColor(255, 255, 255); pdf.setFontSize(18); pdf.setFont('helvetica', 'bold');
      pdf.text('Performance Analytics Report', pageW / 2, 28, { align: 'center' });
      pdf.setFontSize(10); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(199, 210, 254);
      pdf.text(`Generated: ${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`, pageW / 2, 46, { align: 'center' });
      pdf.setFontSize(9); pdf.setTextColor(165, 180, 252);
      pdf.text(`Total Output: ${totalOutput.toLocaleString()}  ·  Hours: ${toHHMM(totalHours)}  ·  Avg: ${avgProductivity.toFixed(1)}/hr  ·  Days: ${daysWorked}`, pageW / 2, 62, { align: 'center' });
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
      pdf.save(`analytics-report-${new Date().toISOString().split('T')[0]}.pdf`);
      addToast('Report downloaded!', 'success');
    } catch (err) {
      addToast('PDF export failed.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="flex-1 min-h-screen" style={{ background: 'linear-gradient(145deg,#f0f4ff 0%,#f8fafc 40%,#fafbff 70%,#f0fdf8 100%)' }}>
      <div className="p-6 lg:p-10">

        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-1.5 h-7 bg-gradient-to-b from-indigo-600 to-indigo-400 rounded-full" />
              <h2 className="text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">Performance Analytics</h2>
            </div>
            <p className="text-sm text-slate-500 ml-3.5">Benchmarking, productivity insights, and process performance.</p>
          </div>
          <div className="flex items-center gap-2 self-start">
            <button
              onClick={exportToPDF}
              disabled={isExporting || loading || analyticsEntries.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-700 hover:to-indigo-600 disabled:opacity-40 text-white text-sm font-semibold rounded-xl shadow-md shadow-indigo-200 transition-all"
            >
              <Download className="w-4 h-4" />
              {isExporting ? 'Exporting…' : 'Export PDF'}
            </button>
            <button onClick={fetchData} className="p-2.5 bg-white border border-slate-200 text-slate-500 rounded-xl hover:bg-slate-50 transition shadow-sm" title="Refresh">
              <RefreshCw className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── Time Filter ─────────────────────────────────────────────────── */}
        <div className="bg-white/80 backdrop-blur-sm border border-slate-200/80 rounded-2xl p-4 mb-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { key: 'today', label: 'Today' },
                { key: 'week',  label: 'This Week' },
                { key: 'month', label: 'This Month' },
                { key: 'lastmonth', label: 'Last Month' },
                { key: 'all',   label: 'All Time' },
              ].map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => { setPreset(key); setShowCustom(false); }}
                  className={`px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
                    preset === key
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() => { setPreset('custom'); setShowCustom(true); }}
                className={`px-4 py-2 text-sm font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
                  preset === 'custom'
                    ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Custom Range
              </button>
            </div>
            {(preset === 'custom' || showCustom) && (
              <div className="flex items-center gap-2">
                <DatePicker value={customStart} onChange={e => setCustomStart(e.target.value)} placeholder="Start" />
                <span className="text-slate-400 font-bold">→</span>
                <DatePicker value={customEnd} onChange={e => setCustomEnd(e.target.value)} placeholder="End" />
              </div>
            )}
          </div>
        </div>

        {/* ── Loading skeleton ─────────────────────────────────────────────── */}
        {loading ? (
          <div className="space-y-6 animate-pulse">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="bg-white rounded-3xl p-5 border border-slate-100">
                  <div className="w-10 h-10 bg-slate-100 rounded-2xl mb-3" />
                  <div className="h-2 bg-slate-100 rounded-full w-16 mb-2" />
                  <div className="h-6 bg-slate-100 rounded-full w-24" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="bg-white rounded-3xl p-5 border border-slate-100 h-64" />
              ))}
            </div>
          </div>

        ) : analyticsEntries.length === 0 ? (
          <div className="bg-white border border-slate-100 rounded-3xl p-16 text-center max-w-xl mx-auto mt-10 shadow-sm">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-2xl flex items-center justify-center text-indigo-500 mx-auto mb-5">
              <TrendingUp className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">No data for this period</h3>
            <p className="text-sm text-slate-500 mt-2 max-w-xs mx-auto">Record task entries to see analytics. Try selecting a wider date range.</p>
          </div>

        ) : (
          <div ref={reportRef} className="space-y-6">

            {/* ══ ROW 1: 4 KPI Cards ════════════════════════════════════════ */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Card 1: Total Output */}
              <KPICard
                label="Total Output"
                value={totalOutput.toLocaleString()}
                sub="units produced"
                icon={Hash}
                color="emerald"
                trend={trendPct(totalOutput, prevTotalOutput)}
              />

              {/* Card 2: Total Hours */}
              <KPICard
                label="Hours Worked"
                value={toHHMM(totalHours)}
                sub={`${daysWorked} active days`}
                icon={Clock}
                color="indigo"
                trend={trendPct(totalHours, prevTotalHours)}
              />

              {/* Card 3: Average Productivity */}
              <KPICard
                label="Avg Productivity"
                value={`${avgProductivity.toFixed(1)}/hr`}
                sub="output per hour"
                icon={Zap}
                color="amber"
                trend={trendPct(avgProductivity, prevAvgProd)}
              />

              {/* Card 4: Best Performing Process */}
              <div className="bg-gradient-to-br from-white to-purple-50/60 border border-slate-100 rounded-3xl p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ring-2 ring-purple-100 bg-purple-100 text-purple-600">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Best Process</span>
                </div>
                {bestProcessData ? (
                  <>
                    <div className="text-sm font-extrabold text-slate-800 truncate" title={bestProcessData.name}>
                      {bestProcessData.name}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      <span className="text-[11px] text-slate-500 font-medium">{bestProcessData.productivity.toFixed(1)}/hr</span>
                      <Stars level={bestProcessData.diffLevel} />
                    </div>
                    <div className="text-[11px] font-bold text-purple-700 mt-1 bg-purple-50 px-2 py-0.5 rounded-lg inline-block">
                      Weighted: {bestProcessData.weightedProductivity.toFixed(1)}
                    </div>
                  </>
                ) : (
                  <div className="text-sm text-slate-400 italic">No data</div>
                )}
              </div>
            </div>

            {/* ══ ROW 2: Benchmark + Contribution ══════════════════════════ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

              {/* Productivity vs Benchmark */}
              <ChartCard
                title="Productivity vs Benchmark"
                subtitle="Your output/hr vs target — horizontal comparison per process."
                accent="indigo"
                icon={Target}
                badge={benchmarkChartData.length > 0 ? `${benchmarkChartData.length} processes` : 'No benchmarks set'}
              >
                {benchmarkChartData.length === 0 ? (
                  <div className="h-[240px] flex flex-col items-center justify-center gap-3 text-center">
                    <Target className="w-8 h-8 text-slate-200" />
                    <div>
                      <p className="text-sm font-semibold text-slate-400">No benchmarks configured</p>
                      <p className="text-xs text-slate-300 mt-1">Set benchmark output/hr in Process Master to enable this chart.</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ height: Math.max(200, benchmarkChartData.length * 60) }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={benchmarkChartData} layout="vertical" margin={{ top: 5, right: 60, left: 8, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="2 4" stroke="#f1f5f9" horizontal={false} />
                          <XAxis type="number" {...AX} />
                          <YAxis dataKey="name" type="category" {...AX} width={120} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }} />
                          <Tooltip content={({ active, payload, label }) => {
                            if (!active || !payload?.length) return null;
                            const d = benchmarkChartData.find(x => x.name === label);
                            return (
                              <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xl text-xs">
                                <p className="font-bold text-slate-800 mb-2">{d?.fullName || label}</p>
                                <p className="text-indigo-600">You: <strong>{payload[0]?.value}/hr</strong></p>
                                {payload[1] && <p className="text-slate-500">Benchmark: <strong>{payload[1]?.value}/hr</strong></p>}
                                {d?.achievement != null && <p className={`font-bold mt-1 ${d.achievement >= 100 ? 'text-emerald-600' : 'text-amber-600'}`}>Achievement: {d.achievement}%</p>}
                              </div>
                            );
                          }} />
                          <Legend />
                          <Bar dataKey="you" name="Your Output/hr" fill="#6366f1" radius={[0,6,6,0]} maxBarSize={22}>
                            <LabelList dataKey="you" position="right" style={{ fontSize: 11, fontWeight: 700, fill: '#6366f1' }} formatter={v => `${v}/hr`} />
                          </Bar>
                          <Bar dataKey="benchmark" name="Benchmark/hr" fill="#e2e8f0" radius={[0,6,6,0]} maxBarSize={22} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    {/* Achievement pills */}
                    <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
                      {benchmarkChartData.map(d => (
                        <div key={d.name} className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold ${d.achievement != null && d.achievement >= 100 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                          <span className="truncate max-w-[80px]">{d.fullName}</span>
                          {d.achievement != null && <span className="font-bold">{d.achievement}%</span>}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </ChartCard>

              {/* Process Contribution */}
              <ChartCard
                title="Process Contribution"
                subtitle="How each process contributes to your total output or hours."
                accent="blue"
                icon={BarChart2}
                extra={
                  <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
                    <button onClick={() => setContribMode('output')} className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${contribMode==='output' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>Output</button>
                    <button onClick={() => setContribMode('hours')}  className={`px-2.5 py-1 text-xs font-bold rounded-md transition ${contribMode==='hours'  ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>Hours</button>
                  </div>
                }
              >
                {contributionData.length === 0 ? (
                  <div className="h-[240px] flex items-center justify-center text-xs text-slate-400 italic">No process data</div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-start gap-4" style={{ minHeight: 240 }}>
                    <div className="w-full sm:w-1/2 h-[200px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={contributionData}
                            cx="50%" cy="50%"
                            innerRadius={55} outerRadius={85}
                            dataKey={contribMode === 'output' ? 'outputPct' : 'hoursPct'}
                            paddingAngle={2}
                          >
                            {contributionData.map((d, i) => (
                              <Cell key={i} fill={d.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(v, n, p) => [`${v}%`, p.payload.fullName]}
                            contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="w-full sm:w-1/2 flex flex-col gap-1.5 max-h-[220px] overflow-y-auto">
                      {contributionData.map((d, i) => (
                        <div key={d.name} className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-100">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                            <span className="truncate font-medium text-slate-700 max-w-[90px]">{d.fullName}</span>
                          </div>
                          <span className="font-bold text-slate-800 shrink-0">
                            {contribMode === 'output' ? `${d.outputPct}%` : `${d.hoursPct}%`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </ChartCard>
            </div>

            {/* ══ ROW 3: Productivity Trend + Calendar Heatmap ══════════════ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

              {/* Productivity Trend (weighted) */}
              <ChartCard
                title="Productivity Trend"
                subtitle="Daily weighted productivity over time (accounts for task difficulty)."
                accent="emerald"
                icon={TrendingUp}
                extra={
                  <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
                    {[
                      { days: 7, label: '7D' },
                      { days: 30, label: '30D' },
                      { days: 90, label: '90D' },
                      { days: 180, label: '6M' },
                      { days: 365, label: '1Y' },
                    ].map(({ days, label }) => (
                      <button
                        key={days}
                        onClick={() => setTrendDays(days)}
                        className={`px-2 py-1 text-[11px] font-bold rounded-md transition ${trendDays===days ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                }
              >
                {trendData.length < 2 ? (
                  <div className="h-[240px] flex items-center justify-center text-xs text-slate-400 italic">Not enough data for this range.</div>
                ) : (
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="wpGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#10b981" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...GRID} />
                        <XAxis dataKey="label" {...AX} />
                        <YAxis {...AX} />
                        <Tooltip content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null;
                          return (
                            <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xl text-xs">
                              <p className="font-bold text-slate-700 mb-1">{label}</p>
                              <p className="text-emerald-600 font-bold">Weighted Prod: {payload[0]?.value}/hr</p>
                            </div>
                          );
                        }} />
                        <Area
                          type="monotone" dataKey="weightedProductivity" stroke="#10b981" strokeWidth={2.5}
                          fill="url(#wpGrad)" name="Weighted Productivity"
                          dot={trendData.length <= 30 ? { r: 3.5, fill: '#10b981', stroke: '#fff', strokeWidth: 2 } : false}
                          activeDot={{ r: 5, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </ChartCard>

              {/* Calendar Heatmap */}
              <ChartCard
                title="Calendar Heatmap"
                subtitle="Daily productivity colored by weighted output vs your average."
                accent="teal"
                icon={Calendar}
                badge={calendarMonth.monthLabel}
              >
                {/* Legend */}
                <div className="flex items-center gap-3 mb-3 text-[10px] font-semibold flex-wrap">
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded" style={{background:'#14532d'}} /><span className="text-slate-500">120%+</span></div>
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded" style={{background:'#16a34a'}} /><span className="text-slate-500">90-120%</span></div>
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded" style={{background:'#ca8a04'}} /><span className="text-slate-500">70-90%</span></div>
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded" style={{background:'#dc2626'}} /><span className="text-slate-500">&lt;70%</span></div>
                  <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-slate-200" /><span className="text-slate-500">No data</span></div>
                </div>

                {/* DOW headers */}
                <div className="grid grid-cols-7 gap-1 mb-1">
                  {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => (
                    <div key={d} className="text-center text-[9px] font-bold text-slate-400 uppercase">{d}</div>
                  ))}
                </div>

                {/* Day cells */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarMonth.days.map((cell, i) => {
                    if (!cell) return <div key={`empty-${i}`} />;
                    const color = cell.data ? getHeatColor(cell.data.wprod, avgWprod) : '#f1f5f9';
                    const isToday = cell.date === getLocalToday();
                    return (
                      <div
                        key={cell.date}
                        className="relative group cursor-default"
                        title={cell.data
                          ? `${cell.date}\nOutput: ${cell.data.output}\nHours: ${toHHMM(cell.data.hours)}\nProd: ${cell.data.prod.toFixed(1)}/hr${cell.data.achievement != null ? `\nAchievement: ${cell.data.achievement}%` : ''}`
                          : cell.date}
                      >
                        <div
                          className={`aspect-square rounded-lg flex items-center justify-center text-[10px] font-bold transition-transform hover:scale-110 ${isToday ? 'ring-2 ring-indigo-500 ring-offset-1' : ''}`}
                          style={{ backgroundColor: color, color: color === '#f1f5f9' ? '#cbd5e1' : '#fff' }}
                        >
                          {cell.day}
                        </div>
                        {/* Tooltip */}
                        {cell.data && (
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-50 pointer-events-none">
                            <div className="bg-slate-800 text-white text-[10px] rounded-xl p-2.5 shadow-xl whitespace-nowrap">
                              <p className="font-bold mb-1">{cell.date}</p>
                              <p>Output: {cell.data.output}</p>
                              <p>Hours: {toHHMM(cell.data.hours)}</p>
                              <p>Prod: {cell.data.prod.toFixed(1)}/hr</p>
                              {cell.data.achievement != null && <p>Achievement: {cell.data.achievement}%</p>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </ChartCard>
            </div>

            {/* ══ ROW 4: Top 3 + Benchmark Summary ════════════════════════ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

              {/* Top 3 Processes */}
              <ChartCard
                title="Top 3 Processes"
                subtitle="Ranked by weighted productivity (adjusts for difficulty level)."
                accent="amber"
                icon={Award}
              >
                {top3Processes.length === 0 ? (
                  <div className="h-40 flex items-center justify-center text-xs text-slate-400 italic">No process data</div>
                ) : (
                  <div className="space-y-3 mt-1">
                    {top3Processes.map((p, i) => {
                      const medals = ['🥇', '🥈', '🥉'];
                      return (
                        <div key={p.name} className="flex items-center gap-3 bg-slate-50 rounded-2xl px-4 py-3 border border-slate-100 hover:border-amber-200 transition-colors">
                          <span className="text-xl shrink-0">{medals[i]}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-slate-800 truncate">{p.name}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <Stars level={p.diffLevel} />
                              <span className="text-[10px] text-slate-400">{p.productivity.toFixed(1)}/hr raw</span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-base font-extrabold text-amber-600">{p.weightedProductivity.toFixed(1)}</div>
                            <div className="text-[10px] text-slate-400">weighted</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ChartCard>

              {/* Benchmark Summary */}
              <ChartCard
                title="Benchmark Summary"
                subtitle="How your performance compares against configured process targets."
                accent="indigo"
                icon={Target}
              >
                {processesWithBenchmark.length === 0 ? (
                  <div className="h-40 flex flex-col items-center justify-center gap-3 text-center">
                    <Target className="w-8 h-8 text-slate-200" />
                    <div>
                      <p className="text-sm font-semibold text-slate-400">No benchmarks configured</p>
                      <p className="text-xs text-slate-300 mt-1">Add benchmark output/hr to your processes to unlock this panel.</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 mt-1">
                    {/* Summary stats */}
                    <div className="grid grid-cols-3 gap-3">
                      <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 text-center">
                        <div className="text-xl font-extrabold text-slate-800">
                          {processesAboveBenchmark.length}
                          <span className="text-slate-400 font-semibold text-base">/{processesWithBenchmark.length}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold mt-0.5">Above Target</div>
                      </div>
                      <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 text-center">
                        <div className={`text-xl font-extrabold ${avgAchievement != null && avgAchievement >= 100 ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {avgAchievement != null ? `${avgAchievement}%` : '—'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold mt-0.5">Avg Achievement</div>
                      </div>
                      <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 text-center">
                        <div className="text-xl font-extrabold text-slate-800">
                          {processesWithBenchmark.filter(p => p.achievementPct != null).length}
                        </div>
                        <div className="text-[10px] text-slate-400 font-semibold mt-0.5">With Data</div>
                      </div>
                    </div>

                    {/* Best & Worst */}
                    <div className="space-y-2">
                      {bestAchievement?.achievementPct != null && (
                        <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5">
                          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <span className="text-xs font-bold text-emerald-800 truncate block">{bestAchievement.name}</span>
                            <span className="text-[10px] text-emerald-600">Best Achievement</span>
                          </div>
                          <span className="text-sm font-extrabold text-emerald-700 shrink-0">{bestAchievement.achievementPct}%</span>
                        </div>
                      )}
                      {worstAchievement?.achievementPct != null && worstAchievement.name !== bestAchievement?.name && (
                        <div className="flex items-center gap-3 bg-rose-50 border border-rose-100 rounded-xl px-3 py-2.5">
                          <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <span className="text-xs font-bold text-rose-800 truncate block">{worstAchievement.name}</span>
                            <span className="text-[10px] text-rose-500">Needs Improvement</span>
                          </div>
                          <span className="text-sm font-extrabold text-rose-700 shrink-0">{worstAchievement.achievementPct}%</span>
                        </div>
                      )}
                    </div>

                    {/* Per-process achievement bars */}
                    <div className="space-y-2">
                      {processesWithBenchmark
                        .filter(p => p.achievementPct != null)
                        .sort((a,b) => b.achievementPct - a.achievementPct)
                        .map(p => (
                          <div key={p.name}>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-semibold text-slate-700 truncate max-w-[150px]">{p.name}</span>
                              <span className={`font-bold ${p.achievementPct >= 100 ? 'text-emerald-600' : 'text-amber-600'}`}>{p.achievementPct}%</span>
                            </div>
                            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${p.achievementPct >= 100 ? 'bg-emerald-500' : p.achievementPct >= 70 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                style={{ width: `${Math.min(100, p.achievementPct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </ChartCard>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
