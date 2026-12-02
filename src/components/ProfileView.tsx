import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Disc3,
  Film,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { useTwin } from '../context/TwinContext';
import { Glass } from '../lib/liquid-glass';
import type { ProfileBgType } from '../lib/supabase';
import { triggerHaptic } from '../utils/haptics';
import { safeStringArray } from '../utils/safeArray';
import { computeListeningStreak } from '../utils/weeklyAuraUtils';
import {
  PROFILE_VELVET_OPTICS,
  useAdaptiveImageLuminance,
} from './NoctyGlass';

const BG_MODE_CHIPS: Array<{
  id: ProfileBgType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'cover', label: 'Cover Lagu', icon: Disc3 },
  { id: 'mv', label: 'MV Artis', icon: Film },
  { id: 'photo', label: 'Upload Foto', icon: ImageIcon },
  { id: 'video', label: 'Upload Video', icon: Video },
  { id: 'gradient', label: 'Gradasi Bergerak', icon: Sparkles },
];

export const ProfileView: React.FC = () => {
  const { user, profile, updateSupabaseProfile, uploadMediaToNoctyBucket } = useAuth();
  const { userProfile, updateUserProfile } = useSettings();
  const {
    currentTrack,
    ambientVideoId,
    featuredTracks,
    indonesiaTrending,
    listeningHistory,
    ambientPalette,
    setActiveView,
    pushToast,
  } = usePlayer();
  const { uniqueTwinFriendsCount } = useTwin();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [draftName, setDraftName] = useState(userProfile.displayName);
  const [draftUsername, setDraftUsername] = useState(userProfile.username);
  const [draftBio, setDraftBio] = useState(userProfile.bio);
  const [draftAvatar, setDraftAvatar] = useState(userProfile.avatarUrl);
  const [draftTagsText, setDraftTagsText] = useState(
    safeStringArray(userProfile.personaTags).join(', ')
  );
  const [draftBgType, setDraftBgType] = useState<ProfileBgType>(
    userProfile.bgType || 'gradient'
  );
  const [draftBgMediaUrl, setDraftBgMediaUrl] = useState(userProfile.bgMediaUrl || '');

  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [bgImageError, setBgImageError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingBg, setIsUploadingBg] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const bgPhotoInputRef = useRef<HTMLInputElement>(null);
  const bgVideoInputRef = useRef<HTMLInputElement>(null);

  const effectiveBgType: ProfileBgType =
    profile?.bg_type || userProfile.bgType || 'gradient';
  const effectiveBgMediaUrl =
    profile?.bg_media_url ?? userProfile.bgMediaUrl ?? '';
  const effectiveAvatarUrl =
    (!avatarLoadError && (profile?.avatar_url ?? userProfile.avatarUrl)) || '';
  const effectiveDisplayName =
    profile?.display_name || userProfile.displayName || 'Pendengar Nocty';
  const effectiveUsername =
    profile?.username || userProfile.username || 'pendengar_nocty';
  const effectiveBio =
    profile?.bio ?? userProfile.bio ?? '';
  const effectiveTags = safeStringArray(
    profile?.mood_tags ?? userProfile.personaTags
  );

  const fallbackCoverUrl =
    currentTrack?.coverUrl ||
    indonesiaTrending[0]?.coverUrl ||
    featuredTracks[0]?.coverUrl ||
    '';

  const activeCoverForBg =
    effectiveBgType === 'photo' && effectiveBgMediaUrl
      ? effectiveBgMediaUrl
      : effectiveBgType === 'cover' || effectiveBgType === 'mv'
        ? fallbackCoverUrl
        : '';

  const isBrightBackdrop = useAdaptiveImageLuminance(
    !bgImageError ? activeCoverForBg : null
  );

  const totalMinutes = useMemo(() => {
    const secs = listeningHistory.reduce(
      (acc, entry) => acc + Math.max(0, entry.durationListened || 0),
      0
    );
    return Math.max(0, Math.round(secs / 60));
  }, [listeningHistory]);

  const streakStats = useMemo(
    () => computeListeningStreak(listeningHistory),
    [listeningHistory]
  );

  const { primary, secondary } = ambientPalette;
  const mvVideoId = ambientVideoId || currentTrack?.videoId || null;

  const openEditModal = () => {
    triggerHaptic(10);
    setDraftName(effectiveDisplayName);
    setDraftUsername(effectiveUsername);
    setDraftBio(effectiveBio);
    setDraftAvatar(profile?.avatar_url || userProfile.avatarUrl || '');
    setDraftTagsText(effectiveTags.join(', '));
    setDraftBgType(effectiveBgType);
    setDraftBgMediaUrl(effectiveBgMediaUrl);
    setFormError(null);
    setIsEditOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user?.id) return;

    setIsUploadingAvatar(true);
    setFormError(null);
    try {
      const ext = file.type.includes('png') ? 'png' : file.type.includes('webp') ? 'webp' : 'jpg';
      const path = `profiles/${user.id}/avatar.${ext}`;
      const res = await uploadMediaToNoctyBucket(path, file, 'image');
      if (res.error || !res.url) {
        setFormError(res.error || 'Gagal mengunggah avatar');
        return;
      }
      setDraftAvatar(res.url);
      setAvatarLoadError(false);
      pushToast('Avatar diunggah, ketuk Simpan Profil', 'info');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleBgMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user?.id) return;

    setIsUploadingBg(true);
    setFormError(null);
    try {
      const path =
        kind === 'image'
          ? `profiles/${user.id}/bg-photo`
          : `profiles/${user.id}/bg-video`;
      const res = await uploadMediaToNoctyBucket(path, file, kind);
      if (res.error || !res.url) {
        setFormError(res.error || 'Gagal mengunggah latar belakang');
        return;
      }
      const nextType: ProfileBgType = kind === 'image' ? 'photo' : 'video';
      setDraftBgType(nextType);
      setDraftBgMediaUrl(res.url);
      setBgImageError(false);
      pushToast(
        kind === 'image'
          ? 'Foto latar berhasil diunggah'
          : 'Video latar berhasil diunggah',
        'success'
      );
    } finally {
      setIsUploadingBg(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError(null);
    setIsSaving(true);

    try {
      const parsedTags = draftTagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => (s.startsWith('@') ? s : `@${s.toLowerCase().replace(/\s+/g, '-')}`))
        .slice(0, 6);

      const finalTags =
        parsedTags.length > 0 ? parsedTags : ['@sang-burung-hantu', '@pecinta-lirik'];

      if (user) {
        const res = await updateSupabaseProfile({
          display_name: draftName,
          username: draftUsername,
          bio: draftBio,
          avatar_url: draftAvatar || null,
          mood_tags: finalTags,
          bg_type: draftBgType,
          bg_media_url: draftBgMediaUrl || null,
        });
        if (res.error) {
          setFormError(res.error);
          return;
        }
      } else {
        updateUserProfile({
          displayName: draftName,
          username: draftUsername,
          bio: draftBio,
          avatarUrl: draftAvatar,
          personaTags: finalTags,
          bgType: draftBgType,
          bgMediaUrl: draftBgMediaUrl,
        });
      }

      setAvatarLoadError(false);
      setBgImageError(false);
      setIsEditOpen(false);
      triggerHaptic(14);
      pushToast('Profil berhasil diperbarui', 'success');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="on-artwork relative -mx-4 sm:-mx-7 -mt-3 sm:-mt-7 min-h-[calc(100dvh-76px)] pb-32 lg:pb-16 overflow-hidden rounded-t-[28px] lg:rounded-t-[24px] bg-[#07070B] text-white flex flex-col justify-between">
      {/* 5 Dynamic Full-Bleed Background Modes */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {effectiveBgType === 'video' && effectiveBgMediaUrl ? (
          <video
            key={effectiveBgMediaUrl}
            src={effectiveBgMediaUrl}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover scale-105"
          />
        ) : effectiveBgType === 'photo' && effectiveBgMediaUrl && !bgImageError ? (
          <img
            src={effectiveBgMediaUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBgImageError(true)}
            className="w-full h-full object-cover scale-105"
          />
        ) : effectiveBgType === 'mv' && mvVideoId ? (
          <>
            {fallbackCoverUrl && (
              <img
                src={fallbackCoverUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover scale-110 blur-xl opacity-70"
              />
            )}
            <iframe
              title="Latar MV Artis"
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                mvVideoId
              )}?autoplay=1&mute=1&controls=0&loop=1&playlist=${encodeURIComponent(
                mvVideoId
              )}&playsinline=1&modestbranding=1&rel=0`}
              allow="autoplay; encrypted-media"
              className="absolute inset-0 w-full h-full scale-[1.45] opacity-80 pointer-events-none"
            />
          </>
        ) : effectiveBgType === 'cover' && fallbackCoverUrl && !bgImageError ? (
          <img
            src={fallbackCoverUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBgImageError(true)}
            className="w-full h-full object-cover scale-110 saturate-125"
          />
        ) : (
          /* Default: Dark Animated Iridescent Mesh Gradient */
          <div className="absolute inset-0 bg-[#07070C]">
            <div
              className="animate-nocty-mesh absolute -inset-16 opacity-80 blur-3xl"
              style={{
                background: `
                  radial-gradient(circle at 22% 24%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.72) 0%, transparent 55%),
                  radial-gradient(circle at 80% 30%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.65) 0%, transparent 52%),
                  radial-gradient(circle at 50% 82%, rgba(99, 102, 241, 0.42) 0%, transparent 58%)
                `,
              }}
            />
          </div>
        )}

        {/* Base Vignette + Adaptive Luminance Veil */}
        <div
          className="absolute inset-0 transition-colors duration-500"
          style={{
            background: isBrightBackdrop
              ? 'linear-gradient(180deg, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.48) 55%, rgba(0,0,0,0.72) 100%)'
              : 'linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.22) 50%, rgba(0,0,0,0.58) 100%)',
          }}
        />
      </div>

      {/* Top Bar Controls */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-7 pt-5">
        <span className="nocty-tier2-glass px-3.5 py-1.5 rounded-full text-xs font-semibold text-white/90 tracking-tight truncate max-w-[180px]">
          Kamu
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setActiveView('recap');
            }}
            className="nocty-tier2-glass min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Recap</span>
          </button>

          <button
            type="button"
            onClick={openEditModal}
            className="nocty-tier2-glass min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Edit Profil</span>
          </button>
        </div>
      </div>

      {/* Centered Frosted Velvet Liquid Glass Profile Card */}
      <div className="relative z-10 px-4 sm:px-7 my-auto py-8 flex items-center justify-center">
        <div className="w-full max-w-md">
          <Glass
            optics={PROFILE_VELVET_OPTICS}
            radius={32}
            style={{
              display: 'block',
              width: '100%',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
            }}
            className="rounded-[32px] overflow-hidden shadow-[0_28px_68px_rgba(0,0,0,0.52)]"
          >
            {/* Adaptive Luminance Dimming Overlay when backdrop photo/cover is bright */}
            {isBrightBackdrop && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[32px]"
                style={{ backgroundColor: 'rgba(0, 0, 0, 0.32)' }}
              />
            )}

            <div className="relative z-10 p-6 sm:p-7 space-y-6 text-center">
              {/* Avatar + Pure White Typography Identity */}
              <div className="flex flex-col items-center space-y-3">
                <div className="w-24 h-24 rounded-[28px] overflow-hidden border border-white/30 bg-white/10 shadow-[0_14px_34px_rgba(0,0,0,0.4)] flex items-center justify-center">
                  {effectiveAvatarUrl ? (
                    <img
                      src={effectiveAvatarUrl}
                      alt={effectiveDisplayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarLoadError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-2xl font-bold text-white">
                      {effectiveDisplayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="space-y-1 max-w-full">
                  <h1 className="font-display text-[26px] sm:text-[28px] font-bold leading-tight text-white tracking-tight truncate">
                    {effectiveDisplayName}
                  </h1>
                  <p className="text-[13px] font-medium text-white/70 truncate">
                    @{effectiveUsername}
                  </p>
                </div>

                {effectiveBio && (
                  <p className="text-[13.5px] text-white/70 leading-relaxed max-w-xs mx-auto">
                    {effectiveBio}
                  </p>
                )}
              </div>

              {/* Clean Hairline-Separated Stats Row (NO colored inner boxes) */}
              <div className="grid grid-cols-3 divide-x divide-white/15 border-y border-white/15 py-3.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setActiveView('recap');
                  }}
                  className="px-2 text-center active:scale-95 transition-transform cursor-pointer"
                >
                  <p className="font-mono-tabular text-2xl font-bold text-white leading-none">
                    {totalMinutes}
                  </p>
                  <p className="text-[11px] font-medium text-white/70 mt-1.5">
                    Menit Dengar
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setActiveView('twin');
                  }}
                  className="px-2 text-center active:scale-95 transition-transform cursor-pointer"
                >
                  <p className="font-mono-tabular text-2xl font-bold text-white leading-none">
                    {uniqueTwinFriendsCount}
                  </p>
                  <p className="text-[11px] font-medium text-white/70 mt-1.5">
                    Teman Twin
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setActiveView('recap');
                  }}
                  className="px-2 text-center active:scale-95 transition-transform cursor-pointer"
                >
                  <p className="font-mono-tabular text-2xl font-bold text-white leading-none">
                    {streakStats.streakDays}
                    <span className="text-xs font-semibold text-white/70 ml-0.5">hr</span>
                  </p>
                  <p className="text-[11px] font-medium text-white/70 mt-1.5">
                    Streak Harian
                  </p>
                </button>
              </div>

              {/* Mood & Persona Tags (Pure white/70 text, clean borderless pills without colored fill) */}
              {effectiveTags.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
                  {effectiveTags.map((tag) => (
                    <span
                      key={tag}
                      className="text-xs font-medium text-white/70 whitespace-nowrap"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </Glass>
        </div>
      </div>

      <div className="h-4" aria-hidden="true" />

      {/* Hidden Direct Upload Inputs */}
      <input
        ref={bgPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handleBgMediaUpload(e, 'image')}
        className="hidden"
      />
      <input
        ref={bgVideoInputRef}
        type="file"
        accept="video/*"
        onChange={(e) => handleBgMediaUpload(e, 'video')}
        className="hidden"
      />

      {/* Edit Profile Modal */}
      {isEditOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Profil Pengguna"
          onClick={() => setIsEditOpen(false)}
          className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4"
        >
          <form
            onSubmit={handleSaveProfile}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[86dvh] rounded-[28px] bg-[#141418]/95 border border-white/20 p-5 flex flex-col gap-4 overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between shrink-0">
              <h2 className="font-display text-base font-bold text-white">Edit Profil</h2>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                aria-label="Tutup edit profil"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-500/20 border border-rose-400/40 px-3.5 py-2 text-xs text-rose-100 shrink-0"
              >
                {formError}
              </div>
            )}

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto space-y-3.5 pr-0.5">
              {/* Avatar picker */}
              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white/10 border border-white/20 shrink-0 flex items-center justify-center">
                  {draftAvatar ? (
                    <img
                      src={draftAvatar}
                      alt="Pratinjau avatar"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-6 h-6 text-white/50" />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={avatarFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={() => avatarFileInputRef.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {isUploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{isUploadingAvatar ? 'Mengunggah...' : 'Unggah Foto'}</span>
                  </button>
                  {currentTrack?.coverUrl && (
                    <button
                      type="button"
                      onClick={() => setDraftAvatar(currentTrack.coverUrl)}
                      className="min-h-[38px] px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-medium text-white cursor-pointer"
                    >
                      Pakai Sampul Lagu
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-name-input" className="text-xs font-semibold text-white/70 block">
                  Nama Tampilan
                </label>
                <input
                  id="profile-name-input"
                  type="text"
                  required
                  maxLength={32}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-black/35 border border-white/15 text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-username-input" className="text-xs font-semibold text-white/70 block">
                  Username Unik
                </label>
                <input
                  id="profile-username-input"
                  type="text"
                  required
                  maxLength={28}
                  value={draftUsername}
                  onChange={(e) =>
                    setDraftUsername(e.target.value.replace(/^@+/, '').toLowerCase())
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-black/35 border border-white/15 text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-bio-input" className="text-xs font-semibold text-white/70 block">
                  Bio Singkat
                </label>
                <textarea
                  id="profile-bio-input"
                  rows={2}
                  maxLength={160}
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  className="w-full p-3 rounded-xl bg-black/35 border border-white/15 text-sm text-white focus:outline-none focus:border-white/40 resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-tags-input" className="text-xs font-semibold text-white/70 block">
                  Mood Tags (pisahkan dengan koma)
                </label>
                <input
                  id="profile-tags-input"
                  type="text"
                  value={draftTagsText}
                  onChange={(e) => setDraftTagsText(e.target.value)}
                  placeholder="@sang-burung-hantu, @lofi, @indie"
                  className="w-full h-11 px-3.5 rounded-xl bg-black/35 border border-white/15 text-sm text-white focus:outline-none focus:border-white/40"
                />
              </div>

              {/* 5 Dynamic Background Options */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/70">
                    Latar Belakang Profil
                  </span>
                  {isUploadingBg && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-white/70">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Mengunggah...</span>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BG_MODE_CHIPS.map((chip) => {
                    const Icon = chip.icon;
                    const active = draftBgType === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          if (chip.id === 'photo') {
                            bgPhotoInputRef.current?.click();
                          } else if (chip.id === 'video') {
                            bgVideoInputRef.current?.click();
                          } else {
                            setDraftBgType(chip.id);
                          }
                        }}
                        className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#0B0B0D] border-white'
                            : 'bg-white/[0.08] text-white/85 border-white/15 hover:bg-white/[0.14]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="flex-1 min-h-[44px] rounded-full bg-white/10 hover:bg-white/16 text-xs font-semibold text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving || isUploadingAvatar || isUploadingBg}
                className="flex-1 min-h-[44px] rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Profil</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
