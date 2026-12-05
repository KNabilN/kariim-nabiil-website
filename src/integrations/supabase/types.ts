export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      chapter_resources: {
        Row: {
          chapter_id: string
          created_at: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          lesson_id: string | null
          title: string
        }
        Insert: {
          chapter_id: string
          created_at?: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          lesson_id?: string | null
          title: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          lesson_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_resources_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "course_chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapter_resources_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      course_chapters: {
        Row: {
          course_id: string | null
          created_at: string
          description: string | null
          id: string
          is_published: boolean
          order_index: number
          title: string
          youtube_url: string | null
        }
        Insert: {
          course_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          order_index?: number
          title: string
          youtube_url?: string | null
        }
        Update: {
          course_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          order_index?: number
          title?: string
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_chapters_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_lessons: {
        Row: {
          chapter_id: string
          created_at: string
          description: string | null
          id: string
          is_preview: boolean
          is_published: boolean
          order_index: number
          title: string
          updated_at: string
          video_url: string | null
        }
        Insert: {
          chapter_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_preview?: boolean
          is_published?: boolean
          order_index?: number
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          chapter_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_preview?: boolean
          is_published?: boolean
          order_index?: number
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_lessons_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "course_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      course_certificates: {
        Row: {
          certificate_code: string
          course_id: string
          course_title: string
          id: string
          issued_at: string
          student_id: string
          student_name: string
        }
        Insert: {
          certificate_code: string
          course_id: string
          course_title: string
          id?: string
          issued_at?: string
          student_id: string
          student_name: string
        }
        Update: {
          certificate_code?: string
          course_id?: string
          course_title?: string
          id?: string
          issued_at?: string
          student_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_certificates_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_certificates_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      course_feedback: {
        Row: {
          comment: string | null
          course_id: string
          course_title: string
          created_at: string
          id: string
          rating: number
          stage: string
          student_email: string
          student_id: string
          student_name: string
        }
        Insert: {
          comment?: string | null
          course_id: string
          course_title: string
          created_at?: string
          id?: string
          rating: number
          stage: string
          student_email: string
          student_id: string
          student_name: string
        }
        Update: {
          comment?: string | null
          course_id?: string
          course_title?: string
          created_at?: string
          id?: string
          rating?: number
          stage?: string
          student_email?: string
          student_id?: string
          student_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_feedback_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_feedback_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      course_questions: {
        Row: {
          id: string
          student_id: string
          course_id: string
          lesson_id: string | null
          student_name: string
          student_email: string
          course_title: string
          lesson_title: string | null
          question: string
          status: string
          created_at: string
        }
        Insert: {
          id?: string
          student_id: string
          course_id: string
          lesson_id?: string | null
          student_name: string
          student_email: string
          course_title: string
          lesson_title?: string | null
          question: string
          status?: string
          created_at?: string
        }
        Update: {
          id?: string
          student_id?: string
          course_id?: string
          lesson_id?: string | null
          student_name?: string
          student_email?: string
          course_title?: string
          lesson_title?: string | null
          question?: string
          status?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_questions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_questions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      course_student_access: {
        Row: {
          course_id: string
          granted_at: string | null
          id: string
          student_id: string
        }
        Insert: {
          course_id: string
          granted_at?: string | null
          id?: string
          student_id: string
        }
        Update: {
          course_id?: string
          granted_at?: string | null
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_student_access_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_student_access_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      course_students: {
        Row: {
          added_by: string
          created_at: string
          email: string
          full_name: string
          id: string
          is_active: boolean
        }
        Insert: {
          added_by?: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          is_active?: boolean
        }
        Update: {
          added_by?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      lesson_progress: {
        Row: {
          completed_at: string
          course_id: string
          id: string
          lesson_id: string
          student_id: string
        }
        Insert: {
          completed_at?: string
          course_id: string
          id?: string
          lesson_id: string
          student_id: string
        }
        Update: {
          completed_at?: string
          course_id?: string
          id?: string
          lesson_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "course_lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          attempt_no: number
          content_version: string
          course_id: string
          id: string
          quiz_id: string
          started_at: string
          student_id: string
        }
        Insert: {
          attempt_no: number
          content_version: string
          course_id: string
          id?: string
          quiz_id: string
          started_at?: string
          student_id: string
        }
        Update: {
          attempt_no?: number
          content_version?: string
          course_id?: string
          id?: string
          quiz_id?: string
          started_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quiz_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_question_answers: {
        Row: {
          answered_correctly: boolean
          attempt_count: number
          attempt_id: string
          first_attempt_correct: boolean
          first_submitted_option_id: string
          id: string
          last_submitted_option_id: string
          question_id: string
          updated_at: string
        }
        Insert: {
          answered_correctly?: boolean
          attempt_count?: number
          attempt_id: string
          first_attempt_correct: boolean
          first_submitted_option_id: string
          id?: string
          last_submitted_option_id: string
          question_id: string
          updated_at?: string
        }
        Update: {
          answered_correctly?: boolean
          attempt_count?: number
          attempt_id?: string
          first_attempt_correct?: boolean
          first_submitted_option_id?: string
          id?: string
          last_submitted_option_id?: string
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_question_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "quiz_attempts"
            referencedColumns: ["id"]
          },
        ]
      }
      student_access_tokens: {
        Row: {
          created_at: string
          device_fingerprint: string
          expires_at: string
          id: string
          last_used_at: string | null
          revoked_at: string | null
          student_id: string
          token_hash: string
        }
        Insert: {
          created_at?: string
          device_fingerprint: string
          expires_at: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          student_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          device_fingerprint?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          student_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_access_tokens_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_rpc_requests: {
        Row: {
          client_request_id: string
          created_at: string
          id: string
          operation: string
          request_digest: string
          response: Json
          student_id: string
        }
        Insert: {
          client_request_id: string
          created_at?: string
          id?: string
          operation: string
          request_digest: string
          response: Json
          student_id: string
        }
        Update: {
          client_request_id?: string
          created_at?: string
          id?: string
          operation?: string
          request_digest?: string
          response?: Json
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_rpc_requests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          company_name: string | null
          course_id: string | null
          course_title: string | null
          created_at: string
          discount_code: string | null
          discount_requested: string | null
          email: string
          id: string
          intent: string
          interest_type: string | null
          job_title: string | null
          linkedin: string | null
          meeting_details: string | null
          name: string
          status: string
          whatsapp: string
        }
        Insert: {
          company_name?: string | null
          course_id?: string | null
          course_title?: string | null
          created_at?: string
          discount_code?: string | null
          discount_requested?: string | null
          email: string
          id?: string
          intent: string
          interest_type?: string | null
          job_title?: string | null
          linkedin?: string | null
          meeting_details?: string | null
          name: string
          status?: string
          whatsapp: string
        }
        Update: {
          company_name?: string | null
          course_id?: string | null
          course_title?: string | null
          created_at?: string
          discount_code?: string | null
          discount_requested?: string | null
          email?: string
          id?: string
          intent?: string
          interest_type?: string | null
          job_title?: string | null
          linkedin?: string | null
          meeting_details?: string | null
          name?: string
          status?: string
          whatsapp?: string
        }
        Relationships: []
      }
      paid_courses: {
        Row: {
          created_at: string | null
          currency: string | null
          id: string
          is_active: boolean | null
          price: number | null
          slug: string | null
          title: string
        }
        Insert: {
          created_at?: string | null
          currency?: string | null
          id?: string
          is_active?: boolean | null
          price?: number | null
          slug?: string | null
          title: string
        }
        Update: {
          created_at?: string | null
          currency?: string | null
          id?: string
          is_active?: boolean | null
          price?: number | null
          slug?: string | null
          title?: string
        }
        Relationships: []
      }
      payment_submissions: {
        Row: {
          amount: number | null
          course_id: string | null
          created_at: string
          currency: string | null
          discount_code: string | null
          email: string
          full_name: string
          id: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          phone: string
          reviewed_at: string | null
          reviewed_by: string | null
          screenshot_url: string
          status: Database["public"]["Enums"]["payment_status"]
        }
        Insert: {
          amount?: number | null
          course_id?: string | null
          created_at?: string
          currency?: string | null
          discount_code?: string | null
          email: string
          full_name: string
          id?: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          phone: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url: string
          status?: Database["public"]["Enums"]["payment_status"]
        }
        Update: {
          amount?: number | null
          course_id?: string | null
          created_at?: string
          currency?: string | null
          discount_code?: string | null
          email?: string
          full_name?: string
          id?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          phone?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          screenshot_url?: string
          status?: Database["public"]["Enums"]["payment_status"]
        }
        Relationships: [
          {
            foreignKeyName: "payment_submissions_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "paid_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      student_devices: {
        Row: {
          created_at: string
          device_fingerprint: string
          device_name: string
          id: string
          last_seen_at: string
          student_id: string
        }
        Insert: {
          created_at?: string
          device_fingerprint: string
          device_name?: string
          id?: string
          last_seen_at?: string
          student_id: string
        }
        Update: {
          created_at?: string
          device_fingerprint?: string
          device_name?: string
          id?: string
          last_seen_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_devices_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "course_students"
            referencedColumns: ["id"]
          },
        ]
      }
      site_content: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      issue_student_access_token: {
        Args: {
          p_student_id: string
          p_device_fingerprint: string
          p_ttl_hours?: number
        }
        Returns: Json
      }
      get_quiz_progress: {
        Args: {
          p_access_token: string
          p_course_id: string
          p_quiz_id: string
          p_content_version: string
        }
        Returns: Json
      }
      start_quiz_attempt: {
        Args: {
          p_access_token: string
          p_course_id: string
          p_quiz_id: string
          p_content_version: string
          p_client_request_id: string
        }
        Returns: Json
      }
      submit_quiz_answer: {
        Args: {
          p_access_token: string
          p_course_id: string
          p_quiz_id: string
          p_content_version: string
          p_question_id: string
          p_option_id: string
          p_is_correct: boolean
          p_client_request_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "team"
      payment_method: "paypal" | "instapay" | "vodafone_cash"
      payment_status: "pending" | "approved" | "rejected"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "team"],
      payment_method: ["paypal", "instapay", "vodafone_cash"],
      payment_status: ["pending", "approved", "rejected"],
    },
  },
} as const
