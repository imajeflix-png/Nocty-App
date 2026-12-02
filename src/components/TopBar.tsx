import React from 'react';
import { AudioWaveform, Search, Settings, WifiOff } from 'lucide-react';
import { useNetworkMode } from '../context/NetworkModeContext';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';

export const TopBar: React.FC = () => {
  const { mode: networkMode, acceptNormalMode } = useNetworkMode();
  const { activeView, setActiveView } = usePlayer();
  const { availableUpdate } = useSettings();

  return (
    <header className="h-16 sm:h-[78px] sm:pt-4 shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 bg-transparent select-none">
      {/* Left: Clean Apple-Style Nocty Logo */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => setActiveView('home')}
          className="flex items-center gap-2 text-left rounded-full py-1 px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <AudioWaveform className="w-[18px] h-[18px] text-white shrink-0" strokeWidth={2.2} />
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            Nocty
          </span>
        </button>
      </div>

      {/* Right: Optional Lite Mode status + Search (mobile quick jump) + Glass Settings Gear Icon */}
      <div className="flex items-center justify-end gap-2 shrink-0">
        {networkMode === 'lite' && (
          <button
            type="button"
            onClick={acceptNormalMode}
            title="Mode Ringan Aktif — klik untuk kembali ke Mode Normal"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium bg-[#2A200C] hover:bg-[#382B10] border border-amber-300/35 text-amber-200 transition-colors whitespace-nowrap shrink-0"
          >
            <WifiOff className="w-3 h-3 shrink-0" strokeWidth={2} />
            <span className="hidden sm:inline">Mode Ringan</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveView('explore')}
          aria-label="Cari Lagu & Eksplorasi"
          title="Cari Lagu"
          className={`lg:hidden w-10 h-10 rounded-full flex items-center justify-center transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] shrink-0 ${
            activeView === 'explore'
              ? 'bg-white text-[#0B0B0D] border border-white/40 shadow-lg'
              : 'ios-liquid-glass text-white/85 hover:text-white'
          }`}
        >
          <Search className="w-[17px] h-[17px]" strokeWidth={1.95} />
        </button>

        <button
          type="button"
          onClick={() => setActiveView(activeView === 'settings' ? 'home' : 'settings')}
          aria-pressed={activeView === 'settings'}
          aria-label={availableUpdate ? 'Pengaturan Nocty (pembaruan tersedia)' : 'Pengaturan Nocty'}
          title={availableUpdate ? `Update v${availableUpdate.version} tersedia` : 'Pengaturan'}
          className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] shrink-0 ${
            activeView === 'settings'
              ? 'bg-white text-[#0B0B0D] border border-white/40 shadow-lg'
              : 'ios-liquid-glass text-white/85 hover:text-white'
          }`}
        >
          <Settings className="w-[18px] h-[18px]" strokeWidth={1.9} />
          {availableUpdate && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#34C759] ring-2 ring-[#F4F6FA] dark:ring-[#141417]"
            />
          )}
        </button>
      </div>
    </header>
  );
};
