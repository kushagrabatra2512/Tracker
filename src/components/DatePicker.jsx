import { useState } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '../lib/utils';

export default function DatePicker({
  value,
  onChange,
  placeholder = 'Pick a date',
  disabled = false,
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  
  // Parse date value (expects YYYY-MM-DD)
  const [currentDate, setCurrentDate] = useState(() => {
    if (value) {
      const parts = value.split('-');
      if (parts.length === 3) {
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      }
    }
    return new Date();
  });

  const handleOpenChange = (open) => {
    setIsOpen(open);
    if (open && value) {
      const parts = value.split('-');
      if (parts.length === 3) {
        setCurrentDate(new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
      }
    }
  };

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Calendar logic helpers
  const getDaysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
  const getFirstDayOfMonth = (y, m) => new Date(y, m, 1).getDay(); // 0 is Sunday, 1 is Monday...

  const daysInMonth = getDaysInMonth(year, month);
  const firstDay = getFirstDayOfMonth(year, month);

  // Re-map Sunday=0 to Monday=0 if desired, or keep standard (Sunday=0)
  // Let's use standard grid with Sunday starting week
  const weekDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  const days = [];
  // Prefill empty blocks for days before first day of month
  for (let i = 0; i < firstDay; i++) {
    days.push(null);
  }
  // Fill month days
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(new Date(year, month, i));
  }

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleSelectDay = (day) => {
    if (!day) return;
    const yStr = day.getFullYear();
    const mStr = String(day.getMonth() + 1).padStart(2, '0');
    const dStr = String(day.getDate()).padStart(2, '0');
    const dateStr = `${yStr}-${mStr}-${dStr}`;
    
    if (onChange) {
      onChange({ target: { value: dateStr } });
    }
    setIsOpen(false);
  };

  const handleClear = () => {
    if (onChange) {
      onChange({ target: { value: '' } });
    }
    setIsOpen(false);
  };

  const handleToday = () => {
    const today = new Date();
    const yStr = today.getFullYear();
    const mStr = String(today.getMonth() + 1).padStart(2, '0');
    const dStr = String(today.getDate()).padStart(2, '0');
    const dateStr = `${yStr}-${mStr}-${dStr}`;
    
    if (onChange) {
      onChange({ target: { value: dateStr } });
    }
    setIsOpen(false);
  };

  // Format selected date label
  const formatLabel = () => {
    if (!value) return placeholder;
    const parts = value.split('-');
    if (parts.length === 3) {
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return d.toLocaleDateString('default', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    return value;
  };

  return (
    <PopoverPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverPrimitive.Trigger
        disabled={disabled}
        className={cn(
          "w-full flex items-center justify-between border rounded-xl px-3.5 py-2.5 text-sm outline-none transition bg-white text-slate-700 font-medium",
          "hover:bg-slate-50/50 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 border-slate-200",
          "disabled:bg-slate-50 disabled:text-slate-400 disabled:border-slate-100 disabled:cursor-not-allowed",
          className
        )}
      >
        <span className={cn("truncate", !value && "text-slate-400 font-normal")}>
          {formatLabel()}
        </span>
        <div className="flex items-center gap-1">
          {value && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="p-0.5 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
        </div>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={6}
          className={cn(
            "z-[9999] w-72 bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 animate-slide-in"
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <span className="text-sm font-bold text-slate-800">
              {months[month]} {year}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-700 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-700 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 uppercase mb-2">
            {weekDays.map(day => (
              <span key={day}>{day}</span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {days.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} />;
              
              const isSelected = value && 
                day.getFullYear() === currentDate.getFullYear() &&
                day.getMonth() === currentDate.getMonth() &&
                day.getDate() === Number(value.split('-')[2]);

              const isToday = () => {
                const today = new Date();
                return day.getFullYear() === today.getFullYear() &&
                  day.getMonth() === today.getMonth() &&
                  day.getDate() === today.getDate();
              };

              return (
                <button
                  key={day.getTime()}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={cn(
                    "h-8 w-8 text-xs font-semibold rounded-lg flex items-center justify-center transition",
                    isToday() && !isSelected && "text-indigo-600 bg-indigo-50 border border-indigo-100",
                    isSelected
                      ? "bg-indigo-600 text-white font-bold hover:bg-indigo-700 shadow-md shadow-indigo-100"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-800"
                  )}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>

          {/* Footer buttons */}
          <div className="flex items-center justify-between border-t border-slate-100 mt-4 pt-3 text-[11px] font-bold">
            <button
              type="button"
              onClick={handleClear}
              className="text-slate-500 hover:text-slate-700 transition px-2 py-1 hover:bg-slate-50 rounded-lg"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="text-indigo-600 hover:text-indigo-800 transition px-2 py-1 hover:bg-indigo-50 rounded-lg"
            >
              Today
            </button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
