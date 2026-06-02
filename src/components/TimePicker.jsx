import { useState, useRef } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Clock, Search } from 'lucide-react';
import { cn } from '../lib/utils';

function parseTimeInput(raw) {
  if (!raw) return null;
  const s = raw.trim().toUpperCase();

  // HH:MM 24h  e.g. "16:00", "9:05"
  const m1 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m1) {
    const h = parseInt(m1[1], 10);
    const m = parseInt(m1[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59)
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // HHMM compact  e.g. "1600", "905"
  const m2 = s.match(/^(\d{3,4})$/);
  if (m2) {
    const padded = m2[1].padStart(4, '0');
    const h = parseInt(padded.slice(0, 2), 10);
    const m = parseInt(padded.slice(2), 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59)
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  // H:MM AM/PM or H AM/PM  e.g. "4:30 PM", "4 PM"
  const m3 = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
  if (m3) {
    let h = parseInt(m3[1], 10);
    const m = m3[2] ? parseInt(m3[2], 10) : 0;
    const ampm = m3[3];
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59)
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  return null;
}

export default function TimePicker({
  value,
  onChange,
  placeholder = '--:--',
  disabled = false,
  className = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [inputText, setInputText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const hourRef = useRef(null);
  const minuteRef = useRef(null);

  const timeVal = value || '';
  const [selectedHour, selectedMinute] = timeVal.split(':');

  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  const minutes = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

  const filteredHours = hours.filter(h => h.includes(search));
  const filteredMinutes = minutes.filter(m => m.includes(search));

  const formatTime12h = (timeStr) => {
    if (!timeStr) return '';
    try {
      const [hStr, mStr] = timeStr.split(':');
      if (hStr === undefined || mStr === undefined) return '';
      const h = Number(hStr);
      const mNum = Number(mStr);
      const ampm = h >= 12 ? 'PM' : 'AM';
      const hour12 = h % 12 || 12;
      return `${hour12}:${String(mNum).padStart(2, '0')} ${ampm}`;
    } catch {
      return timeStr;
    }
  };

  const handleSelectHour = (h) => {
    const min = selectedMinute || '00';
    onChange?.({ target: { value: `${h}:${min}` } });
  };

  const handleSelectMinute = (m) => {
    const hr = selectedHour || '12';
    onChange?.({ target: { value: `${hr}:${m}` } });
    setIsOpen(false);
  };

  const handleOpenChange = (open) => {
    setIsOpen(open);
    if (open) {
      setTimeout(() => {
        hourRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'center', behavior: 'auto' });
        minuteRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'center', behavior: 'auto' });
      }, 60);
    } else {
      setSearch('');
    }
  };

  const handleInputFocus = () => {
    setIsFocused(true);
    setInputText(value || '');
  };

  const handleInputBlur = () => {
    setIsFocused(false);
    if (inputText.trim()) {
      const parsed = parseTimeInput(inputText);
      if (parsed) {
        onChange?.({ target: { value: parsed } });
      }
      // Reset display regardless — the value state controls what shows
    }
    setInputText('');
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.target.blur();
    }
  };

  const displayValue = isFocused
    ? inputText
    : value
    ? formatTime12h(value)
    : '';

  return (
    <div className={cn('relative flex items-center w-full', className)}>
      {/* Direct text input */}
      <input
        type="text"
        disabled={disabled}
        value={displayValue}
        placeholder={placeholder}
        onChange={(e) => setInputText(e.target.value)}
        onFocus={handleInputFocus}
        onBlur={handleInputBlur}
        onKeyDown={handleInputKeyDown}
        className={cn(
          'w-full border rounded-xl px-3 py-2.5 pr-9 text-xs outline-none transition font-semibold text-slate-700',
          'border-slate-200 bg-white hover:bg-slate-50/50',
          'focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 focus:bg-white',
          'disabled:bg-slate-50 disabled:text-slate-400 disabled:border-slate-100 disabled:cursor-not-allowed',
          !value && !isFocused && 'text-slate-400 font-normal'
        )}
      />

      {/* Clock icon opens popover */}
      <PopoverPrimitive.Root open={isOpen} onOpenChange={handleOpenChange}>
        <PopoverPrimitive.Trigger
          type="button"
          disabled={disabled}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-500 transition disabled:opacity-40"
          tabIndex={-1}
        >
          <Clock className="w-4 h-4" />
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="start"
            sideOffset={6}
            className="z-[9999] w-48 bg-white border border-slate-200 rounded-2xl shadow-2xl p-3 animate-slide-in flex flex-col gap-2.5"
          >
            {/* Search Field */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5" />
              <input
                type="text"
                placeholder="Search time..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-slate-200 rounded-lg pl-7 pr-2.5 py-1.5 text-[11px] outline-none focus:border-indigo-500 transition text-slate-600 bg-slate-50/50 focus:bg-white"
              />
            </div>

            {/* Grid Selector */}
            <div className="flex gap-2 justify-center">
              {/* Hours Column */}
              <div className="flex flex-col gap-1 w-1/2">
                <span className="text-[9px] font-bold text-slate-400 text-center uppercase tracking-wider">Hour</span>
                <div
                  ref={hourRef}
                  className="overflow-y-auto h-40 border border-slate-150 rounded-lg py-1 flex flex-col gap-0.5 scrollbar-thin bg-slate-50/30"
                >
                  {filteredHours.map((h) => {
                    const isSelected = h === selectedHour;
                    return (
                      <button
                        key={h}
                        type="button"
                        data-selected={isSelected}
                        onClick={() => handleSelectHour(h)}
                        className={cn(
                          'py-1 text-[11px] font-semibold text-center transition mx-1 rounded-md',
                          isSelected
                            ? 'bg-indigo-600 text-white font-bold shadow-sm shadow-indigo-100'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        )}
                      >
                        {h}
                      </button>
                    );
                  })}
                  {filteredHours.length === 0 && (
                    <span className="text-[10px] text-slate-400 text-center italic mt-2">None</span>
                  )}
                </div>
              </div>

              {/* Minutes Column */}
              <div className="flex flex-col gap-1 w-1/2">
                <span className="text-[9px] font-bold text-slate-400 text-center uppercase tracking-wider">Minute</span>
                <div
                  ref={minuteRef}
                  className="overflow-y-auto h-40 border border-slate-150 rounded-lg py-1 flex flex-col gap-0.5 scrollbar-thin bg-slate-50/30"
                >
                  {filteredMinutes.map((m) => {
                    const isSelected = m === selectedMinute;
                    return (
                      <button
                        key={m}
                        type="button"
                        data-selected={isSelected}
                        onClick={() => handleSelectMinute(m)}
                        className={cn(
                          'py-1 text-[11px] font-semibold text-center transition mx-1 rounded-md',
                          isSelected
                            ? 'bg-indigo-600 text-white font-bold shadow-sm shadow-indigo-100'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        )}
                      >
                        {m}
                      </button>
                    );
                  })}
                  {filteredMinutes.length === 0 && (
                    <span className="text-[10px] text-slate-400 text-center italic mt-2">None</span>
                  )}
                </div>
              </div>
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </div>
  );
}
