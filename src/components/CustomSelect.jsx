import * as SelectPrimitive from '@radix-ui/react-select';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '../lib/utils';

export default function CustomSelect({
  value,
  onChange,
  options = [], // Array of { value, label }
  placeholder = 'Select...',
  disabled = false,
  className = '',
  dropdownClassName = ''
}) {
  const handleValueChange = (val) => {
    if (onChange) {
      const originalValue = val === '__EMPTY__' ? '' : val;
      onChange({ target: { value: originalValue } });
    }
  };

  // Radix select requires string values for items and crashes on empty strings.
  // We map empty strings/null/undefined to a custom '__EMPTY__' token.
  const stringValue = value !== undefined && value !== null && value !== '' ? String(value) : '__EMPTY__';

  return (
    <SelectPrimitive.Root
      value={stringValue}
      onValueChange={handleValueChange}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        className={cn(
          "w-full flex items-center justify-between border rounded-xl px-3.5 py-2.5 text-sm outline-none transition bg-white text-slate-700 font-medium",
          "hover:bg-slate-50/50 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 border-slate-200",
          "disabled:bg-slate-50 disabled:text-slate-400 disabled:border-slate-100 disabled:cursor-not-allowed",
          className
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          className={cn(
            "z-[9999] min-w-[8rem] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-950 shadow-xl py-1.5 max-h-60",
            "data-[state=open]:animate-slide-in data-[state=closed]:animate-fade-out",
            dropdownClassName
          )}
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.length === 0 ? (
              <div className="px-3.5 py-2 text-xs text-slate-400 italic">No options available</div>
            ) : (
              options.map((opt) => {
                const itemValue = opt.value !== undefined && opt.value !== null && opt.value !== '' ? String(opt.value) : '__EMPTY__';
                return (
                  <SelectPrimitive.Item
                    key={itemValue}
                    value={itemValue}
                    className={cn(
                      "relative flex w-full cursor-default select-none items-center rounded-lg py-1.5 pl-8 pr-3 text-xs outline-none transition duration-75",
                      "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                      "data-[highlighted]:bg-indigo-50 data-[highlighted]:text-indigo-700 text-slate-600 font-medium",
                      "data-[state=checked]:font-bold data-[state=checked]:text-indigo-700"
                    )}
                  >
                    <span className="absolute left-2.5 flex h-3.5 w-3.5 items-center justify-center">
                      <SelectPrimitive.ItemIndicator>
                        <Check className="h-3.5 w-3.5 text-indigo-600" />
                      </SelectPrimitive.ItemIndicator>
                    </span>
                    <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                  </SelectPrimitive.Item>
                );
              })
            )}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
