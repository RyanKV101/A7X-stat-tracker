export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      account_suspensions: {
        Row: {
          created_at: string;
          created_by: string | null;
          reason: string;
          until: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          reason: string;
          until?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          reason?: string;
          until?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      achievements: {
        Row: {
          active: boolean;
          category: Database["public"]["Enums"]["achievement_category"];
          created_at: string;
          id: string;
          position: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          category: Database["public"]["Enums"]["achievement_category"];
          created_at?: string;
          id: string;
          position: number;
        };
        Update: {
          active?: boolean;
          category?: Database["public"]["Enums"]["achievement_category"];
          created_at?: string;
          id?: string;
          position?: number;
        };
        Relationships: [];
      };
      albums: {
        Row: {
          album_type: Database["public"]["Enums"]["album_type"];
          cover_url: string | null;
          created_at: string;
          id: number;
          panel_edited_at: string | null;
          release_date: string | null;
          release_year: number;
          slug: string;
          spotify_uri: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          album_type?: Database["public"]["Enums"]["album_type"];
          cover_url?: string | null;
          created_at?: string;
          id?: never;
          panel_edited_at?: string | null;
          release_date?: string | null;
          release_year: number;
          slug: string;
          spotify_uri?: string | null;
          title: string;
        };
        Update: {
          album_type?: Database["public"]["Enums"]["album_type"];
          cover_url?: string | null;
          created_at?: string;
          id?: never;
          panel_edited_at?: string | null;
          release_date?: string | null;
          release_year?: number;
          slug?: string;
          spotify_uri?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      cron_runs: {
        Row: {
          error: string | null;
          finished_at: string | null;
          id: number;
          job: string;
          started_at: string;
          status: string;
          summary: Json | null;
        };
        Insert: {
          error?: string | null;
          finished_at?: string | null;
          id?: never;
          job: string;
          started_at?: string;
          status?: string;
          summary?: Json | null;
        };
        Update: {
          error?: string | null;
          finished_at?: string | null;
          id?: never;
          job?: string;
          started_at?: string;
          status?: string;
          summary?: Json | null;
        };
        Relationships: [];
      };
      dev_audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          id: number;
          target_user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          target_user_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          id?: never;
          target_user_id?: string | null;
        };
        Relationships: [];
      };
      dev_users: {
        Row: {
          granted_at: string;
          granted_by: string | null;
          note: string | null;
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          granted_by?: string | null;
          note?: string | null;
          role?: Database["public"]["Enums"]["staff_role"];
          user_id: string;
        };
        Update: {
          granted_at?: string;
          granted_by?: string | null;
          note?: string | null;
          role?: Database["public"]["Enums"]["staff_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      follows: {
        Row: {
          created_at: string;
          follower_id: string;
          following_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          follower_id: string;
          following_id: string;
        };
        Update: {
          created_at?: string;
          follower_id?: string;
          following_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "follows_follower_id_fkey";
            columns: ["follower_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follows_following_id_fkey";
            columns: ["following_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      lastfm_connections: {
        Row: {
          created_at: string;
          last_synced_at: string | null;
          plays_imported: number;
          session_key: string;
          sync_error: string | null;
          sync_next_page: number | null;
          sync_total_pages: number | null;
          sync_window_to: string | null;
          synced_until: string | null;
          user_id: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          last_synced_at?: string | null;
          plays_imported?: number;
          session_key: string;
          sync_error?: string | null;
          sync_next_page?: number | null;
          sync_total_pages?: number | null;
          sync_window_to?: string | null;
          synced_until?: string | null;
          user_id: string;
          username: string;
        };
        Update: {
          created_at?: string;
          last_synced_at?: string | null;
          plays_imported?: number;
          session_key?: string;
          sync_error?: string | null;
          sync_next_page?: number | null;
          sync_total_pages?: number | null;
          sync_window_to?: string | null;
          synced_until?: string | null;
          user_id?: string;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lastfm_connections_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listenbrainz_connections: {
        Row: {
          created_at: string;
          export_id: number | null;
          export_month: string | null;
          export_progress: string | null;
          export_status: string | null;
          last_synced_at: string | null;
          plays_imported: number;
          sync_cursor: number | null;
          sync_done: number;
          sync_error: string | null;
          sync_mode: string | null;
          sync_total: number | null;
          sync_window_from: string | null;
          sync_window_to: string | null;
          synced_until: string | null;
          token: string;
          user_id: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          export_id?: number | null;
          export_month?: string | null;
          export_progress?: string | null;
          export_status?: string | null;
          last_synced_at?: string | null;
          plays_imported?: number;
          sync_cursor?: number | null;
          sync_done?: number;
          sync_error?: string | null;
          sync_mode?: string | null;
          sync_total?: number | null;
          sync_window_from?: string | null;
          sync_window_to?: string | null;
          synced_until?: string | null;
          token: string;
          user_id: string;
          username: string;
        };
        Update: {
          created_at?: string;
          export_id?: number | null;
          export_month?: string | null;
          export_progress?: string | null;
          export_status?: string | null;
          last_synced_at?: string | null;
          plays_imported?: number;
          sync_cursor?: number | null;
          sync_done?: number;
          sync_error?: string | null;
          sync_mode?: string | null;
          sync_total?: number | null;
          sync_window_from?: string | null;
          sync_window_to?: string | null;
          synced_until?: string | null;
          token?: string;
          user_id?: string;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listenbrainz_connections_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      listener_title_tiers: {
        Row: {
          emblem: Database["public"]["Enums"]["listener_title_emblem"];
          id: number;
          level: number;
          min_half_year: number;
          min_lifetime: number;
          min_month: number;
          min_year: number;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          emblem: Database["public"]["Enums"]["listener_title_emblem"];
          id?: number;
          level: number;
          min_half_year: number;
          min_lifetime: number;
          min_month: number;
          min_year: number;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          emblem?: Database["public"]["Enums"]["listener_title_emblem"];
          id?: number;
          level?: number;
          min_half_year?: number;
          min_lifetime?: number;
          min_month?: number;
          min_year?: number;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      listening_imports: {
        Row: {
          export_end_date: string;
          id: number;
          plays_imported: number;
          uploaded_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          export_end_date: string;
          id?: never;
          plays_imported?: number;
          uploaded_at?: string;
          user_id: string;
        };
        Update: {
          export_end_date?: string;
          id?: never;
          plays_imported?: number;
          uploaded_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "listening_imports_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      plays: {
        Row: {
          created_at: string;
          id: number;
          is_estimate: boolean;
          ms_played: number;
          played_at: string;
          skipped: boolean | null;
          song_id: number;
          source: Database["public"]["Enums"]["play_source"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          is_estimate?: boolean;
          ms_played: number;
          played_at: string;
          skipped?: boolean | null;
          song_id: number;
          source: Database["public"]["Enums"]["play_source"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          is_estimate?: boolean;
          ms_played?: number;
          played_at?: string;
          skipped?: boolean | null;
          song_id?: number;
          source?: Database["public"]["Enums"]["play_source"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plays_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plays_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_tags: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: number;
          label: string;
          position: number;
          profile_id: string;
          style: Database["public"]["Enums"]["profile_tag_style"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: never;
          label: string;
          position: number;
          profile_id: string;
          style?: Database["public"]["Enums"]["profile_tag_style"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: never;
          label?: string;
          position?: number;
          profile_id?: string;
          style?: Database["public"]["Enums"]["profile_tag_style"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_tags_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_title_overrides: {
        Row: {
          label: string | null;
          profile_id: string;
          set_by: string | null;
          tier: number;
          tier_id: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          label?: string | null;
          profile_id: string;
          set_by?: string | null;
          tier?: number;
          tier_id?: number;
          updated_at?: string;
        };
        Update: {
          label?: string | null;
          profile_id?: string;
          set_by?: string | null;
          tier?: number;
          tier_id?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_title_overrides_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          avatar_url: string | null;
          banner_path: string | null;
          banner_url: string | null;
          bio: string | null;
          created_at: string;
          id: string;
          listening_visibility: Database["public"]["Enums"]["stats_visibility"];
          nickname: string | null;
          quiz_visibility: Database["public"]["Enums"]["stats_visibility"];
          updated_at: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          avatar_url?: string | null;
          banner_path?: string | null;
          banner_url?: string | null;
          bio?: string | null;
          created_at?: string;
          id: string;
          listening_visibility?: Database["public"]["Enums"]["stats_visibility"];
          nickname?: string | null;
          quiz_visibility?: Database["public"]["Enums"]["stats_visibility"];
          updated_at?: string;
          username: string;
        };
        Update: {
          avatar_path?: string | null;
          avatar_url?: string | null;
          banner_path?: string | null;
          banner_url?: string | null;
          bio?: string | null;
          created_at?: string;
          id?: string;
          listening_visibility?: Database["public"]["Enums"]["stats_visibility"];
          nickname?: string | null;
          quiz_visibility?: Database["public"]["Enums"]["stats_visibility"];
          updated_at?: string;
          username?: string;
        };
        Relationships: [];
      };
      quiz_attempts: {
        Row: {
          answered_at: string;
          correct: boolean;
          difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          id: number;
          question_id: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string;
          correct: boolean;
          difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          id?: never;
          question_id?: number | null;
          user_id: string;
        };
        Update: {
          answered_at?: string;
          correct?: boolean;
          difficulty?: Database["public"]["Enums"]["quiz_difficulty"];
          id?: never;
          question_id?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "quiz_questions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quiz_attempts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quiz_questions: {
        Row: {
          answers: string[];
          category: Database["public"]["Enums"]["quiz_category"];
          correct_answer: string;
          created_at: string;
          difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          explanation: string | null;
          id: number;
          is_active: boolean;
          panel_edited_at: string | null;
          question: string;
          slug: string;
          source: string | null;
        };
        ComputedFields: never;
        Insert: {
          answers: string[];
          category: Database["public"]["Enums"]["quiz_category"];
          correct_answer: string;
          created_at?: string;
          difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          explanation?: string | null;
          id?: never;
          is_active?: boolean;
          panel_edited_at?: string | null;
          question: string;
          slug: string;
          source?: string | null;
        };
        Update: {
          answers?: string[];
          category?: Database["public"]["Enums"]["quiz_category"];
          correct_answer?: string;
          created_at?: string;
          difficulty?: Database["public"]["Enums"]["quiz_difficulty"];
          explanation?: string | null;
          id?: never;
          is_active?: boolean;
          panel_edited_at?: string | null;
          question?: string;
          slug?: string;
          source?: string | null;
        };
        Relationships: [];
      };
      site_settings: {
        Row: {
          anniversaries_enabled: boolean;
          announcement_enabled: boolean;
          announcement_text: string | null;
          id: boolean;
          signups_enabled: boolean;
          spotify_uploads_enabled: boolean;
          updated_at: string;
        };
        Insert: {
          anniversaries_enabled?: boolean;
          announcement_enabled?: boolean;
          announcement_text?: string | null;
          id?: boolean;
          signups_enabled?: boolean;
          spotify_uploads_enabled?: boolean;
          updated_at?: string;
        };
        Update: {
          anniversaries_enabled?: boolean;
          announcement_enabled?: boolean;
          announcement_text?: string | null;
          id?: boolean;
          signups_enabled?: boolean;
          spotify_uploads_enabled?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      songs: {
        Row: {
          album_id: number;
          backstory: string | null;
          created_at: string;
          disc_number: number;
          duration_ms: number;
          id: number;
          panel_edited_at: string | null;
          release_year: number;
          slug: string;
          spotify_uri: string | null;
          title: string;
          track_number: number;
        };
        ComputedFields: never;
        Insert: {
          album_id: number;
          backstory?: string | null;
          created_at?: string;
          disc_number?: number;
          duration_ms: number;
          id?: never;
          panel_edited_at?: string | null;
          release_year: number;
          slug?: string;
          spotify_uri?: string | null;
          title: string;
          track_number: number;
        };
        Update: {
          album_id?: number;
          backstory?: string | null;
          created_at?: string;
          disc_number?: number;
          duration_ms?: number;
          id?: never;
          panel_edited_at?: string | null;
          release_year?: number;
          slug?: string;
          spotify_uri?: string | null;
          title?: string;
          track_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "songs_album_id_fkey";
            columns: ["album_id"];
            isOneToOne: false;
            referencedRelation: "albums";
            referencedColumns: ["id"];
          },
        ];
      };
      spotify_export_requests: {
        Row: {
          requested_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          requested_at?: string;
          user_id: string;
        };
        Update: {
          requested_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "spotify_export_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_achievements: {
        Row: {
          achievement_id: string;
          earned_at: string;
          seen_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          achievement_id: string;
          earned_at?: string;
          seen_at?: string | null;
          user_id: string;
        };
        Update: {
          achievement_id?: string;
          earned_at?: string;
          seen_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_achievements_achievement_id_fkey";
            columns: ["achievement_id"];
            isOneToOne: false;
            referencedRelation: "achievements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_achievements_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      listening_coverage: {
        Row: {
          listenbrainz_from: string | null;
          spotify_until: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      listening_plays: {
        Row: {
          id: number | null;
          is_estimate: boolean | null;
          ms_played: number | null;
          played_at: string | null;
          skipped: boolean | null;
          song_id: number | null;
          source: Database["public"]["Enums"]["play_source"] | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "plays_song_id_fkey";
            columns: ["song_id"];
            isOneToOne: false;
            referencedRelation: "songs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plays_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      achievement_album_run: { Args: { p_user_id: string }; Returns: boolean };
      achievement_quiz_best_streak: { Args: { p_user_id: string }; Returns: number };
      achievement_team_friend: { Args: { p_user_id: string }; Returns: boolean };
      achievements_reset_completion: { Args: Record<PropertyKey, never>; Returns: unknown };
      album_values: {
        Args: {
          p_album_type: Database["public"]["Enums"]["album_type"];
          p_cover_url: string;
          p_release_year: number;
          p_title: string;
        };
        Returns: Json;
      };
      can_view_stats: {
        Args: { p_kind: string; p_user_id: string };
        Returns: boolean;
      };
      claim_achievements: {
        Args: { p_egg?: string; p_scope?: string };
        Returns: {
          achievement_id: string;
          earned_at: string;
        }[];
      };
      content_text_check: {
        Args: { p_max: number; p_name: string; p_text: string };
        Returns: undefined;
      };
      dev_add_profile_tag: {
        Args: {
          p_label: string;
          p_profile_id: string;
          p_style?: Database["public"]["Enums"]["profile_tag_style"];
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: number;
          label: string;
          position: number;
          profile_id: string;
          style: Database["public"]["Enums"]["profile_tag_style"];
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "profile_tags";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      dev_assert: { Args: Record<PropertyKey, never>; Returns: string };
      dev_audit_log_filters: { Args: Record<PropertyKey, never>; Returns: Json };
      dev_audit_log_page: {
        Args: {
          p_action?: string;
          p_actor?: string;
          p_before?: number;
          p_limit?: number;
          p_user?: string;
        };
        Returns: {
          action: string;
          actor_id: string;
          actor_username: string;
          created_at: string;
          details: Json;
          id: number;
          target_user_id: string;
          target_username: string;
        }[];
      };
      dev_check_target: {
        Args: { p_actor: string; p_target: string };
        Returns: undefined;
      };
      dev_clear_listener_title: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
      dev_create_quiz_question: {
        Args: {
          p_answers: string[];
          p_category: Database["public"]["Enums"]["quiz_category"];
          p_correct: string;
          p_difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          p_explanation: string;
          p_question: string;
          p_slug: string;
          p_source: string;
        };
        Returns: number;
      };
      dev_create_release: {
        Args: { p_album: Json; p_songs: Json };
        Returns: number;
      };
      dev_dashboard: { Args: Record<PropertyKey, never>; Returns: Json };
      dev_delete_plays: {
        Args: {
          p_redo?: boolean;
          p_source: Database["public"]["Enums"]["play_source"];
          p_user_id: string;
        };
        Returns: number;
      };
      dev_diff: { Args: { p_new: Json; p_old: Json }; Returns: Json };
      dev_end_sessions: { Args: { p_user_id: string }; Returns: number };
      dev_fix_listenbrainz: {
        Args: { p_action: string; p_user_id: string };
        Returns: undefined;
      };
      dev_grant_role: {
        Args: {
          p_role: Database["public"]["Enums"]["staff_role"];
          p_user_id: string;
        };
        Returns: undefined;
      };
      dev_lift_suspension: { Args: { p_user_id: string }; Returns: undefined };
      dev_delete_achievement: { Args: { p_id: string }; Returns: number };
      dev_list_achievements: {
        Args: Record<PropertyKey, never>;
        Returns: {
          active: boolean;
          category: Database["public"]["Enums"]["achievement_category"];
          earned_count: number;
          id: string;
          position: number;
        }[];
      };
      dev_list_quiz_questions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          answers: string[];
          category: Database["public"]["Enums"]["quiz_category"];
          correct_answer: string;
          created_at: string;
          difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          explanation: string | null;
          id: number;
          is_active: boolean;
          panel_edited_at: string | null;
          question: string;
          slug: string;
          source: string | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "quiz_questions";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      dev_list_staff: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar_path: string;
          granted_at: string;
          granted_by_username: string;
          nickname: string;
          role: Database["public"]["Enums"]["staff_role"];
          user_id: string;
          username: string;
        }[];
      };
      dev_list_unverified: {
        Args: { p_limit?: number; p_offset?: number };
        Returns: {
          confirmation_sent_at: string;
          created_at: string;
          email: string;
          id: string;
          released: boolean;
          total_matches: number;
          username: string;
        }[];
      };
      dev_lock_profile: { Args: { p_profile_id: string }; Returns: undefined };
      dev_lock_user: {
        Args: { p_actor: string; p_allow_self: boolean; p_user_id: string };
        Returns: unknown;
        SetofOptions: {
          from: "*";
          to: "users";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      dev_log: {
        Args: {
          p_action: string;
          p_actor: string;
          p_details: Json;
          p_target_user: string;
        };
        Returns: undefined;
      };
      dev_log_action: {
        Args: { p_action: string; p_details: Json; p_target_user: string };
        Returns: undefined;
      };
      dev_prepare_account_delete: {
        Args: { p_confirm: string; p_user_id: string };
        Returns: string;
      };
      dev_release_username: { Args: { p_user_id: string }; Returns: string };
      dev_remove_profile_image: {
        Args: { p_kind: string; p_user_id: string };
        Returns: string;
      };
      dev_remove_profile_tag: {
        Args: { p_tag_id: number };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: number;
          label: string;
          position: number;
          profile_id: string;
          style: Database["public"]["Enums"]["profile_tag_style"];
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "profile_tags";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      dev_reorder_profile_tags: {
        Args: { p_profile_id: string; p_tag_ids: number[] };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: number;
          label: string;
          position: number;
          profile_id: string;
          style: Database["public"]["Enums"]["profile_tag_style"];
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "profile_tags";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      dev_revoke_role: { Args: { p_user_id: string }; Returns: undefined };
      dev_save_listener_titles: { Args: { p_tiers: Json }; Returns: Json };
      dev_search_profiles: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          avatar_path: string;
          id: string;
          nickname: string;
          role: Database["public"]["Enums"]["staff_role"];
          suspended: boolean;
          tag_count: number;
          total_matches: number;
          username: string;
          verified: boolean;
        }[];
      };
      dev_set_achievement_active: { Args: { p_active: boolean; p_id: string }; Returns: boolean };
      dev_set_feature: {
        Args: { p_enabled: boolean; p_feature: string };
        Returns: boolean;
      };
      dev_set_listener_title: {
        Args: { p_label: string; p_tier: number; p_user_id: string };
        Returns: boolean;
      };
      dev_set_special_title: {
        Args: { p_label: string; p_tier_id: number; p_user_id: string };
        Returns: boolean;
      };
      dev_set_quiz_question_active: {
        Args: { p_active: boolean; p_id: number };
        Returns: boolean;
      };
      dev_sign_out_everywhere: { Args: { p_user_id: string }; Returns: number };
      dev_suspend_user: {
        Args: { p_reason: string; p_until: string; p_user_id: string };
        Returns: string;
      };
      dev_update_album: {
        Args: {
          p_album_type: Database["public"]["Enums"]["album_type"];
          p_cover_url: string;
          p_id: number;
          p_release_date: string;
          p_release_year: number;
          p_title: string;
        };
        Returns: boolean;
      };
      dev_update_announcement: {
        Args: { p_enabled: boolean; p_text: string };
        Returns: boolean;
      };
      dev_update_profile: {
        Args: {
          p_bio: string;
          p_nickname: string;
          p_user_id: string;
          p_username: string;
        };
        Returns: boolean;
      };
      dev_update_profile_tag: {
        Args: {
          p_label: string;
          p_style: Database["public"]["Enums"]["profile_tag_style"];
          p_tag_id: number;
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: number;
          label: string;
          position: number;
          profile_id: string;
          style: Database["public"]["Enums"]["profile_tag_style"];
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "profile_tags";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      dev_update_quiz_question: {
        Args: {
          p_answers: string[];
          p_category: Database["public"]["Enums"]["quiz_category"];
          p_correct: string;
          p_difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          p_explanation: string;
          p_id: number;
          p_question: string;
          p_source: string;
        };
        Returns: boolean;
      };
      dev_update_song: {
        Args: {
          p_backstory: string;
          p_disc: number;
          p_duration_ms: number;
          p_id: number;
          p_release_year: number;
          p_title: string;
          p_track: number;
        };
        Returns: boolean;
      };
      dev_user_details: { Args: { p_user_id: string }; Returns: Json };
      email_registered: { Args: { p_email: string }; Returns: boolean };
      feature_enabled: { Args: { p_feature: string }; Returns: boolean };
      is_dev: { Args: Record<PropertyKey, never>; Returns: boolean };
      listener_title_minutes: { Args: { p_user_id: string }; Returns: number };
      listening_fun_facts: {
        Args: { p_since?: string; p_user_id: string };
        Returns: {
          first_played_at: string;
          first_song_id: number;
          has_skip_data: boolean;
          hour_plays: number[];
          longest_streak_days: number;
          replay_day: string;
          replay_plays: number;
          replay_song_id: number;
          skipped_count: number;
          skipped_song_id: number;
          skipped_song_plays: number;
          streak_end: string;
          streak_start: string;
          weekday_plays: number[];
        }[];
      };
      listening_song_totals: {
        Args: { p_since?: string; p_user_id: string };
        Returns: {
          estimated_ms: number;
          first_played_at: string;
          last_played_at: string;
          ms_played: number;
          plays: number;
          song_id: number;
        }[];
      };
      normalize_content_text: { Args: { p_text: string }; Returns: string };
      normalize_profile_tag_label: {
        Args: { p_label: string };
        Returns: string;
      };
      profile_is_hidden: { Args: { p_user_id: string }; Returns: boolean };
      profile_achievements: {
        Args: { p_user_id: string };
        Returns: {
          achievement_id: string;
          category: Database["public"]["Enums"]["achievement_category"];
          earned_at: string;
        }[];
      };
      quiz_question_values: {
        Args: {
          p_answers: string[];
          p_correct: string;
          p_explanation: string;
          p_id: number;
          p_question: string;
          p_source: string;
        };
        Returns: Json;
      };
      quiz_stats: {
        Args: { p_user_id: string };
        Returns: {
          best_streak: number;
          current_streak: number;
          easy_answered: number;
          easy_correct: number;
          hard_answered: number;
          hard_correct: number;
          last_answered_at: string;
          medium_answered: number;
          medium_correct: number;
          total_answered: number;
          total_correct: number;
        }[];
      };
      search_profiles: {
        Args: { p_limit?: number; p_offset?: number; p_query: string };
        Returns: {
          avatar_path: string;
          id: string;
          nickname: string;
          total_matches: number;
          username: string;
        }[];
      };
      session_status: { Args: Record<PropertyKey, never>; Returns: Json };
      song_values: {
        Args: {
          p_disc: number;
          p_duration_ms: number;
          p_release_year: number;
          p_title: string;
          p_track: number;
        };
        Returns: Json;
      };
      staff_assert: {
        Args: { p_roles: Database["public"]["Enums"]["staff_role"][] };
        Returns: string;
      };
      staff_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["staff_role"];
      };
    };
    Enums: {
      achievement_category: "quiz" | "listening" | "eggs" | "social" | "completion";
      album_type: "studio" | "live" | "ep" | "single" | "compilation";
      listener_title_emblem:
        "iron" | "bone" | "blood" | "crimson" | "bronze" | "gold" | "hellfire" | "royal";
      play_source: "spotify_file" | "lastfm" | "listenbrainz";
      profile_tag_style: "gold" | "crimson" | "bone" | "outline" | "glow";
      quiz_category: "songs" | "albums" | "members" | "history" | "fun_facts";
      quiz_difficulty: "easy" | "medium" | "hard";
      staff_role: "owner" | "dev" | "head_mod" | "mod";
      stats_visibility: "everyone" | "followers" | "only_me";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      achievement_category: ["quiz", "listening", "eggs", "social", "completion"],
      album_type: ["studio", "live", "ep", "single", "compilation"],
      listener_title_emblem: [
        "iron",
        "bone",
        "blood",
        "crimson",
        "bronze",
        "gold",
        "hellfire",
        "royal",
      ],
      play_source: ["spotify_file", "lastfm", "listenbrainz"],
      profile_tag_style: ["gold", "crimson", "bone", "outline", "glow"],
      quiz_category: ["songs", "albums", "members", "history", "fun_facts"],
      quiz_difficulty: ["easy", "medium", "hard"],
      staff_role: ["owner", "dev", "head_mod", "mod"],
      stats_visibility: ["everyone", "followers", "only_me"],
    },
  },
} as const;
