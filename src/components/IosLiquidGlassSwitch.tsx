import React from 'react';
import { triggerHaptic } from '../utils/haptics';

interface IosLiquidGlassSwitchTrackProps {
  checked: boolean;
  size?: 'default' | 'compact';
}

/**
 * Lightweight 60fps Apple iOS Switch capsule (#34C759 when active, solid neutral track when off).
 * Animates ONLY GPU-composited transform (thumb translateX) and track color.
 */
export const IosLiquidGlassSwitchTrack: React.FC<IosLiquidGlassSwitchTrackProps> = ({
  checked,
  size = 'default',
}) => {
  const isCompact = size === 'compact';

  const trackSizeClass = isCompact ? 'w-[42px] h-[26px]' : 'w-[51px] h-[31px]';
  const thumbSizeClass = isCompact ? 'w-[22px] h-[22px]' : 'w-[27px] h-[27px]';
  const thumbTranslateClass = checked
    ? isCompact
      ? 'translate-x-[16px]'
      : 'translate-x-[20px]'
    : 'translate-x-0';

  return (
    <span
      aria-hidden="true"
      data-ios-switch-track={checked ? 'on' : 'off'}
      className={`${trackSizeClass} rounded-full p-[2px] relative inline-flex items-center shrink-0 overflow-hidden transition-colors duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        checked
          ? 'bg-[#34C759] ring-1 ring-inset ring-white/25'
          : 'bg-[#787880]/30 dark:bg-white/[0.16] ring-1 ring-inset ring-black/10 dark:ring-white/[0.14]'
      }`}
    >
      <span
        data-ios-switch-thumb=""
        className={`${thumbSizeClass} rounded-full bg-white relative z-10 shadow-[0_2px_6px_rgba(0,0,0,0.28),0_1px_1px_rgba(0,0,0,0.16)] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${thumbTranslateClass}`}
      />
    </span>
  );
};

interface IosLiquidGlassSwitchProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  disabled?: boolean;
  size?: 'default' | 'compact';
  disableAutoHaptic?: boolean;
}

export const IosLiquidGlassSwitch: React.FC<IosLiquidGlassSwitchProps> = ({
  checked,
  onToggle,
  label,
  disabled = false,
  size = 'default',
  disableAutoHaptic = false,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => {
      if (!disableAutoHaptic) {
        triggerHaptic(12);
      }
      onToggle();
    }}
    className="inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-45 cursor-pointer"
  >
    <IosLiquidGlassSwitchTrack checked={checked} size={size} />
  </button>
);
