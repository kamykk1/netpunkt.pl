import * as React from 'react';
import * as SwitchPrimitives from '@radix-ui/react-switch';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Większy suwak ON/OFF — czytelny w panelu administracyjnym. */
export const AdminSwitch = React.forwardRef(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    ref={ref}
    className={cn(
      'peer inline-flex h-8 w-[3.25rem] shrink-0 cursor-pointer items-center rounded-full border-2 shadow-md transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-100',
      'disabled:cursor-not-allowed disabled:opacity-50',
      'data-[state=checked]:border-emerald-800 data-[state=checked]:bg-emerald-600',
      'data-[state=unchecked]:border-slate-400 data-[state=unchecked]:bg-slate-200',
      className,
    )}
    {...props}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        'pointer-events-none block h-7 w-7 rounded-full bg-white shadow-md ring-1 ring-black/10',
        'transition-transform data-[state=checked]:translate-x-[1.35rem] data-[state=unchecked]:translate-x-0.5',
      )}
    />
  </SwitchPrimitives.Root>
));
AdminSwitch.displayName = 'AdminSwitch';

/** Większy checkbox — wyraźna ramka i stan zaznaczenia. */
export const AdminCheckbox = React.forwardRef(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      'peer h-6 w-6 shrink-0 rounded-md border-2 border-slate-400 bg-white shadow-sm transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2',
      'disabled:cursor-not-allowed disabled:opacity-50',
      'data-[state=checked]:border-emerald-800 data-[state=checked]:bg-emerald-600 data-[state=checked]:text-white',
      className,
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
      <Check className="h-4 w-4 stroke-[3]" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
AdminCheckbox.displayName = 'AdminCheckbox';

/**
 * Wiersz ustawienia: etykieta + etykieta Wł./Wył. + suwak.
 */
export function AdminToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
  accent = 'default',
  className,
  children,
}) {
  const accentStyles = {
    default: checked ? 'border-slate-400 bg-slate-50' : 'border-slate-300 bg-white',
    orange: checked ? 'border-orange-400 bg-orange-50/90' : 'border-orange-200 bg-white',
    purple: checked ? 'border-purple-400 bg-purple-50/80' : 'border-purple-200 bg-white',
    sky: checked ? 'border-sky-400 bg-sky-50/90' : 'border-sky-200 bg-white',
    emerald: checked ? 'border-emerald-400 bg-emerald-50/90' : 'border-emerald-200 bg-white',
  };

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border-2 shadow-sm',
        accentStyles[accent] || accentStyles.default,
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-slate-900 font-semibold text-sm leading-snug">{label}</p>
        {description ? (
          <p className="text-slate-600 text-xs mt-1 leading-relaxed">{description}</p>
        ) : null}
        {children}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <span
          className={cn(
            'text-xs font-bold uppercase tracking-wider min-w-[2.5rem] text-right',
            checked ? 'text-emerald-800' : 'text-slate-500',
          )}
        >
          {checked ? 'Wł.' : 'Wył.'}
        </span>
        <AdminSwitch checked={checked} onCheckedChange={onCheckedChange} />
      </div>
    </div>
  );
}