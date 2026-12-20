// Types for the Supabase schema in supabase/migrations.
// Hand-written to match `supabase gen types` output; once the local stack runs,
// replace this file with `npm run db:types`.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string; updated_at: string };

export type Database = {
  public: {
    Tables: {
      program: {
        Row: {
          code: string;
          name: string;
          disciplines: Database['public']['Enums']['discipline'][];
          sort_order: number;
          /** False = placeholder, hide from picklists. */
          available: boolean;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      program_level: {
        Row: { program_code: string; code: string; name: string; sort_order: number };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      event_type: {
        Row: {
          code: string;
          name: string;
          short_name: string;
          disciplines: Database['public']['Enums']['discipline'][];
          sort_order: number;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      event_rating: {
        Row: {
          id: string;
          family_id: string;
          athlete_id: string;
          entry_id: string;
          event_code: string;
          /** 4 blue (best) .. 1 red */
          rating: number;
          coach_id: string | null;
          notes: string | null;
        } & Timestamps;
        Insert: never; // write through rpc('save_practice_entry')
        Update: never;
        Relationships: [];
      };
      family: {
        Row: { id: string; created_at: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      family_member: {
        Row: {
          family_id: string;
          user_id: string;
          role: Database['public']['Enums']['family_role'];
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      athlete: {
        Row: {
          id: string;
          family_id: string;
          first_name: string;
          birth_year: number;
          discipline: Database['public']['Enums']['discipline'];
          program_code: string | null;
          level_code: string | null;
          club_name: string | null;
          club_city: string | null;
          /** What coaches rate for this athlete: overall color, event colors, or both. */
          show_overall: boolean;
          show_events: boolean;
          /** event_type codes this athlete's coaches don't rate (e.g. conditioning). */
          hidden_events: string[];
          rating_style: 'colors' | 'faces';
        } & Timestamps;
        Insert: {
          id?: string;
          family_id: string;
          first_name: string;
          birth_year: number;
          discipline: Database['public']['Enums']['discipline'];
          program_code?: string | null;
          level_code?: string | null;
          club_name?: string | null;
          club_city?: string | null;
          show_overall?: boolean;
          show_events?: boolean;
          hidden_events?: string[];
          rating_style?: 'colors' | 'faces';
        };
        Update: Partial<Database['public']['Tables']['athlete']['Insert']>;
        Relationships: [];
      };
      coach: {
        Row: {
          id: string;
          family_id: string;
          athlete_id: string;
          display_name: string;
          active: boolean;
          /** The coach's own account, once they accept an invite (v1.2). Set only by invite. */
          user_id: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          family_id: string;
          athlete_id: string;
          display_name: string;
          active?: boolean;
        };
        Update: Partial<Database['public']['Tables']['coach']['Insert']>;
        Relationships: [];
      };
      coach_invite: {
        Row: {
          code: string;
          family_id: string;
          athlete_id: string;
          coach_id: string;
          created_by: string | null;
          created_at: string;
          expires_at: string;
          accepted_by: string | null;
          accepted_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      push_token: {
        Row: {
          token: string;
          user_id: string;
          platform: 'ios' | 'android' | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      practice_slot: {
        Row: {
          id: string;
          family_id: string;
          athlete_id: string;
          /** 0 = Sunday, as Date#getDay */
          weekday: number;
          /** 'HH:MM:SS' */
          start_time: string;
          end_time: string;
          /** IANA name, e.g. 'America/Los_Angeles' */
          time_zone: string;
        } & Timestamps;
        Insert: {
          id?: string;
          family_id: string;
          athlete_id: string;
          weekday: number;
          start_time: string;
          end_time: string;
          time_zone: string;
        };
        Update: Partial<Database['public']['Tables']['practice_slot']['Insert']>;
        Relationships: [];
      };
      practice_entry: {
        Row: {
          id: string;
          family_id: string;
          athlete_id: string;
          /** 'YYYY-MM-DD' */
          practice_date: string;
          slot_id: string | null;
          participation: Database['public']['Enums']['participation'] | null;
          sentiment: Database['public']['Enums']['sentiment'] | null;
          /** 4 blue (best), 3 green, 2 yellow, 1 red. See src/domain/rating.ts */
          rating: number | null;
          coach_id: string | null;
          notes: string | null;
          status: Database['public']['Enums']['entry_status'];
          created_by: string | null;
          finalized_at: string | null;
        } & Timestamps;
        Insert: {
          /** Generate on the phone so offline saves sync idempotently. */
          id?: string;
          family_id: string;
          athlete_id: string;
          practice_date: string;
          slot_id?: string | null;
          participation?: Database['public']['Enums']['participation'] | null;
          sentiment?: Database['public']['Enums']['sentiment'] | null;
          rating?: number | null;
          coach_id?: string | null;
          notes?: string | null;
          status?: Database['public']['Enums']['entry_status'];
        };
        Update: Partial<Database['public']['Tables']['practice_entry']['Insert']>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_family: { Args: Record<PropertyKey, never>; Returns: string };
      create_coach_invite: { Args: { p_coach_id: string }; Returns: string };
      accept_coach_invite: {
        Args: { p_code: string };
        Returns: { athlete_id: string; athlete_name: string; coach_name: string }[];
      };
      unlink_coach: { Args: { p_coach_id: string }; Returns: undefined };
      register_push_token: { Args: { p_token: string; p_platform: string }; Returns: undefined };
      coach_rate_practice: {
        Args: {
          p_athlete_id: string;
          /** 'YYYY-MM-DD' */
          p_practice_date: string;
          p_slot_id: string | null;
          p_new_entry_id: string | null;
          p_participation: Database['public']['Enums']['participation'] | null;
          p_sentiment: Database['public']['Enums']['sentiment'] | null;
          p_rating: number | null;
          p_notes: string | null;
          /** This coach's colors: [{ event_code, rating, notes }] */
          p_events: Json;
        };
        Returns: string;
      };
      save_practice_entry: {
        Args: {
          p_id: string;
          p_family_id: string;
          p_athlete_id: string;
          /** 'YYYY-MM-DD' */
          p_practice_date: string;
          p_slot_id: string | null;
          p_participation: Database['public']['Enums']['participation'];
          p_sentiment: Database['public']['Enums']['sentiment'] | null;
          p_rating: number | null;
          p_coach_id: string | null;
          p_notes: string | null;
          p_status: Database['public']['Enums']['entry_status'];
          /** [{ event_code, rating, coach_id, notes }] */
          p_events: Json;
        };
        Returns: string;
      };
      create_athlete_profile: {
        Args: {
          p_family_id: string;
          p_first_name: string;
          p_birth_year: number;
          p_discipline: Database['public']['Enums']['discipline'];
          p_program_code: string | null;
          p_level_code: string | null;
          p_club_name: string | null;
          p_club_city: string | null;
          p_coach_names: string[];
          /** [{ weekday, start_time: 'HH:MM', end_time: 'HH:MM', time_zone }] */
          p_slots: Json;
        };
        Returns: string;
      };
    };
    Enums: {
      discipline: 'WAG' | 'MAG';
      family_role: 'owner' | 'guardian' | 'athlete';
      participation: 'full' | 'limited' | 'absent';
      sentiment:
        | 'maximum_effort'
        | 'focused'
        | 'supportive'
        | 'unfocused'
        | 'disruptive'
        | 'injured'
        | 'not_applicable';
      entry_status: 'draft' | 'final';
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database['public'];
export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row'];
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update'];
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T];
