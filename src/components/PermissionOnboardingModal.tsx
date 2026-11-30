import React, { useEffect, useState } from 'react';
import {
  AudioWaveform,
  BatteryCharging,
  Bell,
  Check,
  ExternalLink,
  FileAudio,
  Layers,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { useModalTransition } from '../hooks/useModalTransition';
import { triggerHaptic } from '../utils/haptics';
import {
  isNativeAndroidRuntime,
  openNativeOverlaySettings,
} from '../utils/noctyNativeBridge';

const ONBOARDING_STORAGE_KEY = 'nocty_native_permissions_onboarded_v1';

type StepStatus = 'idle' | 'active' | 'done';

export const PermissionOnboardingModal: React.FC = () => {
  const {
    permissions,
    requestNotificationAccess,
    requestBackgroundAudioAccess,
    requestStorageAccess,
    syncBrowserPermissions,
  } = useSettings();
  const { pushToast, ambientPalette, currentTrack } = usePlayer();

  const [isOpen, setIsOpen] = useState(false);
  const modalTransition = useModalTransition(isOpen);
  const [isRunning, setIsRunning] = useState(false);
  const [stepIndex, setStepIndex] = useState<number>(-1);
  const [statuses, setStatuses] = useState<[StepStatus, StepStatus, StepStatus, StepStatus]>([
    'idle',
    'idle',
    'idle',
    'idle',
  ]);

  useEffect(() => {
    if (!isNativeAndroidRuntime()) return;
    try {
      const done = localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
      if (!done) {
        setIsOpen(true);
      }
    } catch {
      setIsOpen(false);
    }
  }, []);

  if (!modalTransition.shouldRender) return null;

  const { primary, secondary } = ambientPalette;

  const markCompleted = () => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Ignore storage write error
    }
  };

  const handleDismiss = () => {
    triggerHaptic(10);
    markCompleted();
    setIsOpen(false);
  };

  const setStepStatus = (idx: number, status: StepStatus) => {
    setStatuses((prev) => {
      const next = [...prev] as [StepStatus, StepStatus, StepStatus, StepStatus];
      next[idx] = status;
      return next;
    });
  };

  const handleAllowAll = async () => {
    if (isRunning) return;
    triggerHaptic(14);
    setIsRunning(true);

    try {
      // 1. Notifikasi & Kontrol Layar Kunci (POST_NOTIFICATIONS)
      setStepIndex(0);
      setStepStatus(0, 'active');
      await requestNotificationAccess({ openSettingsIfDenied: false });
      setStepStatus(0, 'done');

      // 2. Audio Latar Belakang & Abaikan Optimasi Baterai
      setStepIndex(1);
      setStepStatus(1, 'active');
      await requestBackgroundAudioAccess();
      setStepStatus(1, 'done');

      // 3. Akses Musik Lokal & Galeri (READ_MEDIA_AUDIO / READ_EXTERNAL_STORAGE)
      setStepIndex(2);
      setStepStatus(2, 'active');
      await requestStorageAccess({ openSettingsIfDenied: false });
      setStepStatus(2, 'done');

      // 4. Dynamic Island Mengambang di Atas Aplikasi Lain (SYSTEM_ALERT_WINDOW)
      setStepIndex(3);
      setStepStatus(3, 'active');
      if (permissions.overlay !== 'granted') {
        await openNativeOverlaySettings();
      }
      setStepStatus(3, 'done');

      await syncBrowserPermissions();
      markCompleted();
      pushToast('Izin Nocty Android telah dikonfigurasi', 'success');
      window.setTimeout(() => {
        setIsOpen(false);
      }, 380);
    } finally {
      setIsRunning(false);
      setStepIndex(-1);
    }
  };

  const permissionItems = [
    {
      title: 'Notifikasi & Kontrol Layar Kunci',
      desc: 'Menampilkan kontrol putar, sampul album, dan judul lagu di panel notifikasi & lock screen.',
      code: 'POST_NOTIFICATIONS',
      icon: Bell,
    },
    {
      title: 'Audio Latar Belakang & Baterai',
      desc: 'Abaikan optimasi baterai agar musik tetap hidup saat layar mati atau membuka aplikasi lain.',
      code: 'BACKGROUND_AUDIO',
      icon: BatteryCharging,
    },
    {
      title: 'Akses Musik Lokal & Galeri',
      desc: 'Memutar file MP3 tersimpan serta menyimpan poster Slip Nocty & Weekly Aura 9:16.',
      code: 'READ_MEDIA_AUDIO',
      icon: FileAudio,
    },
    {
      title: 'Dynamic Island Mengambang (Opsional)',
      desc: 'Tampilkan kapsul lagu & lirik berjalan di atas aplikasi lain saat mendengarkan musik.',
      code: 'SYSTEM_ALERT_WINDOW',
      icon: Layers,
      optionalOverlayButton: true,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Onboarding Perizinan Nocty Android"
      className={`fixed inset-0 z-[85] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-md ${modalTransition.backdropClass}`}
    >
      <div className="relative w-full max-w-md">
        {currentTrack && (
          <div
            aria-hidden="true"
            className="ambient-aura-layer pointer-events-none absolute -inset-3 rounded-[34px] opacity-25 blur-2xl"
            style={{
              background: `radial-gradient(circle at 25% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.8), transparent 74%)`,
            }}
          />
        )}
        <div
          className={`tahoe-modal-glass relative w-full max-h-[80dvh] flex flex-col overflow-hidden rounded-[24px] border border-white/80 dark:border-white/30 p-4 sm:p-6 gap-3.5 ${modalTransition.panelClass}`}
        >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-[14px] bg-[#08080A] border border-white/15 flex items-center justify-center shrink-0 shadow-lg">
              <AudioWaveform className="w-5 h-5 text-white" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/60">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" strokeWidth={2} />
                <span>Pengaturan Awal Android</span>
              </div>
              <h2 className="font-display text-[17px] sm:text-lg font-bold text-white leading-tight mt-0.5">
                Izin Aplikasi Nocty
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={isRunning}
            onClick={handleDismiss}
            aria-label="Tutup onboarding perizinan"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 flex items-center justify-center text-white/75 hover:text-white transition-colors shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>

        <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto space-y-3 pr-0.5">
        <p className="text-[12.5px] sm:text-[13px] text-white/70 leading-relaxed">
          Izinkan akses sistem Android di bawah ini agar pemutaran audio latar belakang, kontrol
          layar kunci, dan Dynamic Island berjalan optimal tanpa terhenti.
        </p>

        {/* Sequential 4-Permission List */}
        <div className="space-y-2">
          {permissionItems.map((item, idx) => {
            const Icon = item.icon;
            const st = statuses[idx];
            const isCurrent = stepIndex === idx;

            return (
              <div
                key={item.code}
                className={`rounded-2xl p-3.5 border transition-colors ${
                  isCurrent
                    ? 'bg-white/[0.12] border-white/30'
                    : st === 'done'
                      ? 'bg-emerald-500/[0.08] border-emerald-400/25'
                      : 'bg-white/[0.05] border-white/[0.10]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/[0.12] flex items-center justify-center shrink-0 text-white/90 mt-0.5">
                    {st === 'active' ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" strokeWidth={2.1} />
                    ) : st === 'done' ? (
                      <Check className="w-4 h-4 text-emerald-300" strokeWidth={2.3} />
                    ) : (
                      <Icon className="w-4 h-4" strokeWidth={1.9} />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-[13px] font-semibold text-white">
                        {idx + 1}. {item.title}
                      </p>
                    </div>
                    <p className="text-[11px] text-white/60 leading-relaxed mt-0.5">
                      {item.desc}
                    </p>

                    {item.optionalOverlayButton && (
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => void openNativeOverlaySettings()}
                        className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.14] text-[11px] font-medium text-white/90 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" strokeWidth={2} />
                        <span>Buka Pengaturan Overlay Sistem</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-1.5 pt-1 shrink-0">
          <button
            type="button"
            disabled={isRunning}
            onClick={() => void handleAllowAll()}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:py-3 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 disabled:opacity-60 text-[13.5px] sm:text-sm font-semibold transition-all shadow-[0_8px_28px_rgba(255,255,255,0.2)]"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.2} />
                <span>Memproses Izin Sistem...</span>
              </>
            ) : (
              <span>Izinkan Semua</span>
            )}
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={handleDismiss}
            className="w-full py-2 rounded-full text-xs font-medium text-white/60 hover:text-white hover:bg-white/[0.06] transition-colors disabled:opacity-40"
          >
            Nanti Saja (Atur di Pengaturan)
          </button>
        </div>
        </div>
      </div>
    </div>
  );
};
