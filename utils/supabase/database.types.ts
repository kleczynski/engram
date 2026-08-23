export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      chunks: {
        Row: {
          chunk_hash: string
          created_at: string | null
          embedding: string | null
          id: string
          ordinal: number
          page_id: string
          text: string
        }
        Insert: {
          chunk_hash: string
          created_at?: string | null
          embedding?: string | null
          id?: string
          ordinal: number
          page_id: string
          text: string
        }
        Update: {
          chunk_hash?: string
          created_at?: string | null
          embedding?: string | null
          id?: string
          ordinal?: number
          page_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "chunks_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      edges: {
        Row: {
          confidence: number | null
          created_at: string | null
          edge_type: string
          id: string
          owner_id: string | null
          source_page_id: string | null
          target_page_id: string | null
        }
        Insert: {
          confidence?: number | null
          created_at?: string | null
          edge_type: string
          id?: string
          owner_id?: string | null
          source_page_id?: string | null
          target_page_id?: string | null
        }
        Update: {
          confidence?: number | null
          created_at?: string | null
          edge_type?: string
          id?: string
          owner_id?: string | null
          source_page_id?: string | null
          target_page_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "edges_source_page_id_fkey"
            columns: ["source_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edges_target_page_id_fkey"
            columns: ["target_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      link_suggestions: {
        Row: {
          confidence: number | null
          created_at: string | null
          from_page_id: string | null
          id: string
          reason: string | null
          status: string | null
          to_page_id: string | null
        }
        Insert: {
          confidence?: number | null
          created_at?: string | null
          from_page_id?: string | null
          id?: string
          reason?: string | null
          status?: string | null
          to_page_id?: string | null
        }
        Update: {
          confidence?: number | null
          created_at?: string | null
          from_page_id?: string | null
          id?: string
          reason?: string | null
          status?: string | null
          to_page_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "link_suggestions_from_page_id_fkey"
            columns: ["from_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "link_suggestions_to_page_id_fkey"
            columns: ["to_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      pages: {
        Row: {
          body: string | null
          content_hash: string | null
          created_at: string | null
          depth: number | null
          excerpt: string | null
          hub_score: number | null
          id: string
          kind: string
          last_edited_time: string | null
          last_synced_at: string | null
          lucid_url: string | null
          notion_id: string
          notion_url: string | null
          owner_id: string | null
          parent_notion_id: string | null
          relation_hash: string | null
          source: string
          status: string | null
          title: string
        }
        Insert: {
          body?: string | null
          content_hash?: string | null
          created_at?: string | null
          depth?: number | null
          excerpt?: string | null
          hub_score?: number | null
          id?: string
          kind?: string
          last_edited_time?: string | null
          last_synced_at?: string | null
          lucid_url?: string | null
          notion_id: string
          notion_url?: string | null
          owner_id?: string | null
          parent_notion_id?: string | null
          relation_hash?: string | null
          source?: string
          status?: string | null
          title: string
        }
        Update: {
          body?: string | null
          content_hash?: string | null
          created_at?: string | null
          depth?: number | null
          excerpt?: string | null
          hub_score?: number | null
          id?: string
          kind?: string
          last_edited_time?: string | null
          last_synced_at?: string | null
          lucid_url?: string | null
          notion_id?: string
          notion_url?: string | null
          owner_id?: string | null
          parent_notion_id?: string | null
          relation_hash?: string | null
          source?: string
          status?: string | null
          title?: string
        }
        Relationships: []
      }
      proposals: {
        Row: {
          confidence: number | null
          created_at: string | null
          id: string
          owner_id: string | null
          payload: Json | null
          reasoning: string | null
          source_agent: string
          source_page_id: string | null
          status: string
          target_page_id: string | null
          type: string
        }
        Insert: {
          confidence?: number | null
          created_at?: string | null
          id?: string
          owner_id?: string | null
          payload?: Json | null
          reasoning?: string | null
          source_agent: string
          source_page_id?: string | null
          status?: string
          target_page_id?: string | null
          type: string
        }
        Update: {
          confidence?: number | null
          created_at?: string | null
          id?: string
          owner_id?: string | null
          payload?: Json | null
          reasoning?: string | null
          source_agent?: string
          source_page_id?: string | null
          status?: string
          target_page_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposals_source_page_id_fkey"
            columns: ["source_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_target_page_id_fkey"
            columns: ["target_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      rejected_links: {
        Row: {
          from_page_id: string
          rejected_at: string | null
          to_page_id: string
        }
        Insert: {
          from_page_id: string
          rejected_at?: string | null
          to_page_id: string
        }
        Update: {
          from_page_id?: string
          rejected_at?: string | null
          to_page_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rejected_links_from_page_id_fkey"
            columns: ["from_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rejected_links_to_page_id_fkey"
            columns: ["to_page_id"]
            isOneToOne: false
            referencedRelation: "pages"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_log: {
        Row: {
          id: string
          pages_added: number | null
          pages_changed: number | null
          synced_at: string | null
        }
        Insert: {
          id?: string
          pages_added?: number | null
          pages_changed?: number | null
          synced_at?: string | null
        }
        Update: {
          id?: string
          pages_added?: number | null
          pages_changed?: number | null
          synced_at?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      match_unlinked_page_neighbors: {
        Args: {
          target_page_id: string
          match_count?: number
          similarity_threshold?: number
        }
        Returns: {
          excerpt: string | null
          kind: string
          page_id: string
          similarity: number
          title: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never
