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
      albums: {
        Row: {
          album_type: Database["public"]["Enums"]["album_type"];
          cover_url: string | null;
          created_at: string;
          id: number;
          release_year: number;
          slug: string;
          spotify_uri: string | null;
          title: string;
        };
        Insert: {
          album_type?: Database["public"]["Enums"]["album_type"];
          cover_url?: string | null;
          created_at?: string;
          id?: never;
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
          release_year?: number;
          slug?: string;
          spotify_uri?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      dev_audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: Json;
          id: number;
          target_user_id: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: Json;
          id?: never;
          target_user_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: Json;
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
      listening_imports: {
        Row: {
          export_end_date: string;
          id: number;
          plays_imported: number;
          uploaded_at: string;
          user_id: string;
        };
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
          updated_at: string;
        };
        Insert: {
          label?: string | null;
          profile_id: string;
          set_by?: string | null;
          tier: number;
          updated_at?: string;
        };
        Update: {
          label?: string | null;
          profile_id?: string;
          set_by?: string | null;
          tier?: number;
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
          question: string;
          slug: string;
          source: string | null;
        };
        Insert: {
          answers: string[];
          category: Database["public"]["Enums"]["quiz_category"];
          correct_answer: string;
          created_at?: string;
          difficulty: Database["public"]["Enums"]["quiz_difficulty"];
          explanation?: string | null;
          id?: never;
          is_active?: boolean;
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
          question?: string;
          slug?: string;
          source?: string | null;
        };
        Relationships: [];
      };
      songs: {
        Row: {
          album_id: number;
          created_at: string;
          disc_number: number;
          duration_ms: number;
          id: number;
          release_year: number;
          spotify_uri: string | null;
          title: string;
          track_number: number;
        };
        Insert: {
          album_id: number;
          created_at?: string;
          disc_number?: number;
          duration_ms: number;
          id?: never;
          release_year: number;
          spotify_uri?: string | null;
          title: string;
          track_number: number;
        };
        Update: {
          album_id?: number;
          created_at?: string;
          disc_number?: number;
          duration_ms?: number;
          id?: never;
          release_year?: number;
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
    };
    Views: {
      listening_coverage: {
        Row: {
          listenbrainz_from: string | null;
          spotify_until: string | null;
          user_id: string | null;
        };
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
      can_view_stats: {
        Args: { p_kind: string; p_user_id: string };
        Returns: boolean;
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
      };
      dev_clear_listener_title: { Args: { p_user_id: string }; Returns: undefined };
      dev_delete_plays: {
        Args: {
          p_redo?: boolean;
          p_source: Database["public"]["Enums"]["play_source"];
          p_user_id: string;
        };
        Returns: number;
      };
      dev_fix_listenbrainz: {
        Args: { p_action: string; p_user_id: string };
        Returns: undefined;
      };
      dev_grant_role: {
        Args: { p_role: Database["public"]["Enums"]["staff_role"]; p_user_id: string };
        Returns: undefined;
      };
      dev_lift_suspension: { Args: { p_user_id: string }; Returns: undefined };
      dev_list_staff: {
        Args: never;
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
      dev_revoke_role: { Args: { p_user_id: string }; Returns: undefined };
      dev_search_profiles: {
        Args: { p_limit?: number; p_query: string };
        Returns: {
          avatar_path: string;
          id: string;
          nickname: string;
          role: Database["public"]["Enums"]["staff_role"] | null;
          suspended: boolean;
          tag_count: number;
          total_matches: number;
          username: string;
          verified: boolean;
        }[];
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
      };
      dev_set_listener_title: {
        Args: { p_label: string | null; p_tier: number; p_user_id: string };
        Returns: boolean;
      };
      dev_sign_out_everywhere: { Args: { p_user_id: string }; Returns: number };
      dev_suspend_user: {
        Args: { p_reason: string; p_until: string | null; p_user_id: string };
        Returns: string;
      };
      dev_update_profile: {
        Args: {
          p_bio: string | null;
          p_nickname: string | null;
          p_user_id: string;
          p_username: string;
        };
        Returns: boolean;
      };
      dev_user_details: { Args: { p_user_id: string }; Returns: Json };
      email_registered: { Args: { p_email: string }; Returns: boolean };
      is_dev: { Args: never; Returns: boolean };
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
      listener_title_minutes: { Args: { p_user_id: string }; Returns: number };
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
      profile_is_hidden: { Args: { p_user_id: string }; Returns: boolean };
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
      session_status: { Args: never; Returns: Json };
      staff_role: { Args: never; Returns: Database["public"]["Enums"]["staff_role"] | null };
    };
    Enums: {
      album_type: "studio" | "live" | "ep" | "single" | "compilation";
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
      album_type: ["studio", "live", "ep", "single", "compilation"],
      play_source: ["spotify_file", "lastfm", "listenbrainz"],
      profile_tag_style: ["gold", "crimson", "bone", "outline", "glow"],
      quiz_category: ["songs", "albums", "members", "history", "fun_facts"],
      quiz_difficulty: ["easy", "medium", "hard"],
      staff_role: ["owner", "dev", "head_mod", "mod"],
      stats_visibility: ["everyone", "followers", "only_me"],
    },
  },
} as const;
