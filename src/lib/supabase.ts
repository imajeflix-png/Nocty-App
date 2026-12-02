import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://alwazmztlnnibcollkej.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_mvtI2R1_82OL5sm8EMqR7Q_o5FuZXVd';
export const NOCTY_MEDIA_BUCKET = 'nocty-media';

export type ProfileBgType = 'cover' | 'mv' | 'photo' | 'video' | 'gradient';

export interface SupabaseProfileRow {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  mood_tags: string[] | null;
  bg_type: ProfileBgType | null;
  bg_media_url: string | null;
  updated_at?: string | null;
}

export interface SupabaseTwinRoomRow {
  id?: string;
  room_code: string;
  name?: string | null;
  host_id: string;
  is_public?: boolean | null;
  current_track?: Record<string, unknown> | null;
  is_playing?: boolean | null;
  position_sec?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface SupabaseTwinMessageRow {
  id: string;
  room_code: string;
  user_id: string;
  sender_name: string;
  sender_avatar?: string | null;
  message_type: 'text' | 'music' | 'lyrics' | 'picture' | 'reaction' | 'pulse' | 'system';
  content: string;
  media_url?: string | null;
  track_data?: Record<string, unknown> | null;
  created_at: string;
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});
