import React from 'react';
import { normalizeTime24Wib } from '../utils/presensiBkd';

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export interface Time24WibInputProps {
  value: string;
  onChange: (nextHHMM: string) => void;
  zonaWaktu?: 'WIB' | 'WITA' | 'WIT';
  allowEmpty?: boolean;
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  defaultHour?: string;
  defaultMinute?: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * Kontrol waktu 24 jam standar Indonesia (00:00 – 23:59 WIB) yang tidak bergantung
 * pada locale OS/browser sehingga tidak pernah berubah menjadi AM/PM 12 jam.
 */
export const Time24WibInput: React.FC<Time24WibInputProps> = ({
  value,
  onChange,
  zonaWaktu = 'WIB',
  allowEmpty = false,
  compact = false,
  disabled = false,
  ariaLabel = 'Waktu 24 Jam WIB',
  defaultHour = '06',
  defaultMinute = '45',
  className = '',
  'data-testid': dataTestId
}) => {
  const normalized = value ? normalizeTime24Wib(value, '') : '';
  const hasValue = Boolean(normalized && /^\d{2}:\d{2}$/.test(normalized));
  const hourVal = hasValue ? normalized.slice(0, 2) : allowEmpty ? '' : defaultHour;
  const minVal = hasValue ? normalized.slice(3, 5) : allowEmpty ? '' : defaultMinute;

  const handleHourChange = (nextH: string) => {
    if (disabled) return;
    if (!nextH) {
      onChange('');
      return;
    }
    const safeMin = minVal || '00';
    onChange(`${nextH}:${safeMin}`);
  };

  const handleMinuteChange = (nextM: string) => {
    if (disabled) return;
    if (!nextM) {
      onChange('');
      return;
    }
    const safeHour = hourVal || defaultHour;
    onChange(`${safeHour}:${nextM}`);
  };

  return (
    <div
      data-testid={dataTestId}
      className={`flex items-center border border-slate-300 rounded-lg font-mono tabular-nums ${
        disabled
          ? 'bg-slate-100 opacity-75 cursor-not-allowed'
          : 'bg-white focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-600'
      } ${
        compact ? 'px-1.5 py-1.5 text-xs' : 'px-2.5 py-1.5 text-xs'
      } ${className}`}
    >
      <div className="flex items-center gap-0.5 flex-1 min-w-0">
        <select
          aria-label={`${ariaLabel} (Jam 24h)`}
          value={hourVal}
          disabled={disabled}
          onChange={e => handleHourChange(e.target.value)}
          className={`bg-transparent font-bold text-slate-900 focus:outline-none pr-0.5 ${
            disabled ? 'cursor-not-allowed text-slate-500' : 'cursor-pointer'
          }`}
        >
          {allowEmpty && <option value="">--</option>}
          {HOURS_24.map(h => (
            <option key={h} value={h}>
              {h}
            </option>
          ))}
        </select>
        <span className="text-slate-400 font-bold select-none">:</span>
        <select
          aria-label={`${ariaLabel} (Menit)`}
          value={minVal}
          disabled={disabled}
          onChange={e => handleMinuteChange(e.target.value)}
          className={`bg-transparent font-bold text-slate-900 focus:outline-none pl-0.5 ${
            disabled ? 'cursor-not-allowed text-slate-500' : 'cursor-pointer'
          }`}
        >
          {allowEmpty && <option value="">--</option>}
          {MINUTES_60.map(m => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <span
        className={`shrink-0 font-sans font-semibold text-slate-500 border-l border-slate-200 select-none ${
          compact ? 'pl-1.5 ml-1 text-[10px]' : 'pl-2 ml-1.5 text-[11px]'
        }`}
        title="Format Waktu Indonesia 24 Jam"
      >
        {zonaWaktu}
      </span>
    </div>
  );
};
