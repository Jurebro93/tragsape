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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_emails: {
        Row: {
          created_at: string
          email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
        }
        Update: {
          created_at?: string
          email?: string
        }
        Relationships: []
      }
      article_cta: {
        Row: {
          article_id: string
          cta_key: string
          slot: string
        }
        ComputedFields: never
        Insert: {
          article_id: string
          cta_key: string
          slot: string
        }
        Update: {
          article_id?: string
          cta_key?: string
          slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_cta_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "article_cta_cta_key_fkey"
            columns: ["cta_key"]
            isOneToOne: false
            referencedRelation: "cta_blocks"
            referencedColumns: ["key"]
          },
        ]
      }
      article_sources: {
        Row: {
          accessed_on: string
          article_id: string
          claim: string | null
          id: string
          position: number
          publisher: string | null
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          accessed_on: string
          article_id: string
          claim?: string | null
          id?: string
          position?: number
          publisher?: string | null
          title: string
          url: string
        }
        Update: {
          accessed_on?: string
          article_id?: string
          claim?: string | null
          id?: string
          position?: number
          publisher?: string | null
          title?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_sources_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      article_views_daily: {
        Row: {
          article_id: string
          day: string
          views: number
        }
        ComputedFields: never
        Insert: {
          article_id: string
          day: string
          views?: number
        }
        Update: {
          article_id?: string
          day?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "article_views_daily_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      articles: {
        Row: {
          animals: string[]
          body_md: string
          cluster: string
          created_at: string
          excerpt: string | null
          id: string
          locale: string
          needs_vet_review: boolean
          owner_approved_at: string | null
          published_at: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: string
          title: string
          updated_at: string
          vet_reviewed_at: string | null
          vet_reviewed_by: string | null
        }
        ComputedFields: never
        Insert: {
          animals?: string[]
          body_md?: string
          cluster: string
          created_at?: string
          excerpt?: string | null
          id?: string
          locale?: string
          needs_vet_review?: boolean
          owner_approved_at?: string | null
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
          vet_reviewed_at?: string | null
          vet_reviewed_by?: string | null
        }
        Update: {
          animals?: string[]
          body_md?: string
          cluster?: string
          created_at?: string
          excerpt?: string | null
          id?: string
          locale?: string
          needs_vet_review?: boolean
          owner_approved_at?: string | null
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
          vet_reviewed_at?: string | null
          vet_reviewed_by?: string | null
        }
        Relationships: []
      }
      candles: {
        Row: {
          created_at: string
          day: string
          memorial_id: string
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          memorial_id: string
          visitor_hash: string
        }
        Update: {
          created_at?: string
          day?: string
          memorial_id?: string
          visitor_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "candles_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      correction_reports: {
        Row: {
          admin_note: string | null
          claim_token: string
          coupon_sent_at: string | null
          created_at: string
          email: string | null
          id: string
          ip_hash: string | null
          message: string
          page: string
          promo_code_id: string | null
          resolved_at: string | null
          status: string
          subject: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          claim_token?: string
          coupon_sent_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          ip_hash?: string | null
          message: string
          page: string
          promo_code_id?: string | null
          resolved_at?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          claim_token?: string
          coupon_sent_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          ip_hash?: string | null
          message?: string
          page?: string
          promo_code_id?: string | null
          resolved_at?: string | null
          status?: string
          subject?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "correction_reports_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      cta_blocks: {
        Row: {
          active: boolean
          body: string | null
          button_label: string
          heading: string
          key: string
          target: string
          updated_at: string
          variant: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body?: string | null
          button_label: string
          heading: string
          key: string
          target?: string
          updated_at?: string
          variant?: string
        }
        Update: {
          active?: boolean
          body?: string | null
          button_label?: string
          heading?: string
          key?: string
          target?: string
          updated_at?: string
          variant?: string
        }
        Relationships: []
      }
      donation_entries: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          order_line_id: string
          shelter_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          order_line_id: string
          shelter_id?: string | null
          status?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          order_line_id?: string
          shelter_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "donation_entries_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: true
            referencedRelation: "order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "donation_entries_shelter_id_fkey"
            columns: ["shelter_id"]
            isOneToOne: false
            referencedRelation: "shelters"
            referencedColumns: ["id"]
          },
        ]
      }
      donation_payouts: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          note: string | null
          paid_on: string
          proof_path: string | null
          published: boolean
          shelter_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          note?: string | null
          paid_on: string
          proof_path?: string | null
          published?: boolean
          shelter_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          note?: string | null
          paid_on?: string
          proof_path?: string | null
          published?: boolean
          shelter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "donation_payouts_shelter_id_fkey"
            columns: ["shelter_id"]
            isOneToOne: false
            referencedRelation: "shelters"
            referencedColumns: ["id"]
          },
        ]
      }
      draft_claims: {
        Row: {
          anon_user_id: string
          created_at: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          anon_user_id: string
          created_at?: string
          token_hash: string
        }
        Update: {
          anon_user_id?: string
          created_at?: string
          token_hash?: string
        }
        Relationships: []
      }
      email_coupons: {
        Row: {
          created_at: string
          email_normalized: string
          id: string
          promo_code_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_normalized: string
          id?: string
          promo_code_id: string
          source: string
        }
        Update: {
          created_at?: string
          email_normalized?: string
          id?: string
          promo_code_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_coupons_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      entitlements: {
        Row: {
          applied_at: string | null
          created_at: string
          id: string
          memorial_id: string | null
          order_line_id: string
          owner_id: string | null
          status: string
          tier: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string
          id?: string
          memorial_id?: string | null
          order_line_id: string
          owner_id?: string | null
          status?: string
          tier: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          id?: string
          memorial_id?: string | null
          order_line_id?: string
          owner_id?: string | null
          status?: string
          tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "entitlements_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entitlements_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: false
            referencedRelation: "order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      families: {
        Row: {
          created_at: string
          intro: string | null
          is_public: boolean
          owner_id: string
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          intro?: string | null
          is_public?: boolean
          owner_id: string
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          intro?: string | null
          is_public?: boolean
          owner_id?: string
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      funnel_events: {
        Row: {
          attribution: Json | null
          id: number
          internal: boolean
          memorial_id: string | null
          name: string
          occurred_at: string
          order_id: string | null
        }
        ComputedFields: never
        Insert: {
          attribution?: Json | null
          id?: never
          internal?: boolean
          memorial_id?: string | null
          name: string
          occurred_at?: string
          order_id?: string | null
        }
        Update: {
          attribution?: Json | null
          id?: never
          internal?: boolean
          memorial_id?: string | null
          name?: string
          occurred_at?: string
          order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "funnel_events_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "funnel_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      gestures: {
        Row: {
          created_at: string
          display_name: string
          expires_at: string
          id: string
          kind: string
          memorial_id: string
          message: string | null
          order_line_id: string | null
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          expires_at: string
          id?: string
          kind: string
          memorial_id: string
          message?: string | null
          order_line_id?: string | null
          starts_at?: string
          status?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          expires_at?: string
          id?: string
          kind?: string
          memorial_id?: string
          message?: string | null
          order_line_id?: string | null
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "gestures_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gestures_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: false
            referencedRelation: "order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      gifts: {
        Row: {
          buyer_name: string | null
          code: string
          created_at: string
          entitlement_id: string
          id: string
          message: string | null
          order_line_id: string
          recipient_email: string
          recipient_name: string | null
          redeemed_at: string | null
          redeemed_by: string | null
          send_at: string
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_name?: string | null
          code: string
          created_at?: string
          entitlement_id: string
          id?: string
          message?: string | null
          order_line_id: string
          recipient_email: string
          recipient_name?: string | null
          redeemed_at?: string | null
          redeemed_by?: string | null
          send_at?: string
          sent_at?: string | null
        }
        Update: {
          buyer_name?: string | null
          code?: string
          created_at?: string
          entitlement_id?: string
          id?: string
          message?: string | null
          order_line_id?: string
          recipient_email?: string
          recipient_name?: string | null
          redeemed_at?: string | null
          redeemed_by?: string | null
          send_at?: string
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gifts_entitlement_id_fkey"
            columns: ["entitlement_id"]
            isOneToOne: false
            referencedRelation: "entitlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gifts_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: true
            referencedRelation: "order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      guestbook_entries: {
        Row: {
          author_email: string | null
          author_name: string
          body: string
          created_at: string
          id: string
          ip_hash: string | null
          memorial_id: string
          moderated_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          author_email?: string | null
          author_name: string
          body: string
          created_at?: string
          id?: string
          ip_hash?: string | null
          memorial_id: string
          moderated_at?: string | null
          status?: string
        }
        Update: {
          author_email?: string | null
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          ip_hash?: string | null
          memorial_id?: string
          moderated_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "guestbook_entries_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      internal_accounts: {
        Row: { created_at: string; note: string | null; user_id: string }
        Insert: { created_at?: string; note?: string | null; user_id: string }
        Update: { created_at?: string; note?: string | null; user_id?: string }
        Relationships: []
      }
      job_runs: {
        Row: {
          failed_parts: string[]
          finished_at: string
          job: string
          last_ok_at: string | null
          ok: boolean
          started_at: string
          summary: Json
        }
        ComputedFields: never
        Insert: {
          failed_parts?: string[]
          finished_at: string
          job: string
          last_ok_at?: string | null
          ok: boolean
          started_at: string
          summary?: Json
        }
        Update: {
          failed_parts?: string[]
          finished_at?: string
          job?: string
          last_ok_at?: string | null
          ok?: boolean
          started_at?: string
          summary?: Json
        }
        Relationships: []
      }
      letters: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          memorial_id: string
          title: string | null
          updated_at: string
          visibility: string
          written_on: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          memorial_id: string
          title?: string | null
          updated_at?: string
          visibility?: string
          written_on?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          memorial_id?: string
          title?: string | null
          updated_at?: string
          visibility?: string
          written_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "letters_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      meadow_flowers: {
        Row: {
          anniversary_last_year: number | null
          anniversary_opt_in: boolean
          claim_token: string
          confirmed_at: string | null
          consent_text: string | null
          created_at: string
          day_key: string
          dedication: string | null
          dedication_status: string
          email: string | null
          email_confirmed_at: string | null
          email_saved_at: string | null
          id: string
          ip_hash: string | null
          memorial_id: string | null
          memorial_slug: string | null
          name: string
          newsletter_opt_in: boolean
          number: number | null
          petal: string
          remember_day: number | null
          remember_month: number | null
          species: string
          status: string
          view_key: string
          zone_index: number | null
        }
        ComputedFields: never
        Insert: {
          anniversary_last_year?: number | null
          anniversary_opt_in?: boolean
          claim_token?: string
          confirmed_at?: string | null
          consent_text?: string | null
          created_at?: string
          day_key?: string
          dedication?: string | null
          dedication_status?: string
          email?: string | null
          email_confirmed_at?: string | null
          email_saved_at?: string | null
          id?: string
          ip_hash?: string | null
          memorial_id?: string | null
          memorial_slug?: string | null
          name: string
          newsletter_opt_in?: boolean
          number?: number | null
          petal: string
          remember_day?: number | null
          remember_month?: number | null
          species: string
          status?: string
          view_key?: string
          zone_index?: number | null
        }
        Update: {
          anniversary_last_year?: number | null
          anniversary_opt_in?: boolean
          claim_token?: string
          confirmed_at?: string | null
          consent_text?: string | null
          created_at?: string
          day_key?: string
          dedication?: string | null
          dedication_status?: string
          email?: string | null
          email_confirmed_at?: string | null
          email_saved_at?: string | null
          id?: string
          ip_hash?: string | null
          memorial_id?: string | null
          memorial_slug?: string | null
          name?: string
          newsletter_opt_in?: boolean
          number?: number | null
          petal?: string
          remember_day?: number | null
          remember_month?: number | null
          species?: string
          status?: string
          view_key?: string
          zone_index?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "meadow_flowers_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: true
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      memorial_members: {
        Row: {
          accepted_at: string | null
          created_at: string
          invite_token_hash: string | null
          invited_email: string
          memorial_id: string
          role: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          invite_token_hash?: string | null
          invited_email: string
          memorial_id: string
          role?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          invite_token_hash?: string | null
          invited_email?: string
          memorial_id?: string
          role?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "memorial_members_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      memorial_photos: {
        Row: {
          caption: string | null
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          kind: string
          memorial_id: string
          sort_order: number
          source_photo_id: string | null
          storage_path: string
          taken_on: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          kind?: string
          memorial_id: string
          sort_order?: number
          source_photo_id?: string | null
          storage_path: string
          taken_on?: string | null
          width?: number | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          kind?: string
          memorial_id?: string
          sort_order?: number
          source_photo_id?: string | null
          storage_path?: string
          taken_on?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "memorial_photos_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memorial_photos_source_photo_id_fkey"
            columns: ["source_photo_id"]
            isOneToOne: false
            referencedRelation: "memorial_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      memorials: {
        Row: {
          adoption_date: string | null
          attribution: Json | null
          birth_date: string | null
          birth_precision: string
          breed: string | null
          candle_count: number
          cover_photo_id: string | null
          created_at: string
          death_date: string | null
          death_precision: string
          dedication: string | null
          draft_step: number
          favorite_place: string | null
          favorite_toy: string | null
          favorite_treat: string | null
          funny_habits: string | null
          guestbook_mode: string
          id: string
          name: string
          nicknames: string[]
          owner_id: string
          published_at: string | null
          sex: string | null
          share_key: string
          slug: string
          species: string | null
          status: string
          story_md: string | null
          theme: string
          tier: string
          traits: string[]
          unhide_to_draft: boolean
          updated_at: string
          video_url: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          adoption_date?: string | null
          attribution?: Json | null
          birth_date?: string | null
          birth_precision?: string
          breed?: string | null
          candle_count?: number
          cover_photo_id?: string | null
          created_at?: string
          death_date?: string | null
          death_precision?: string
          dedication?: string | null
          draft_step?: number
          favorite_place?: string | null
          favorite_toy?: string | null
          favorite_treat?: string | null
          funny_habits?: string | null
          guestbook_mode?: string
          id?: string
          name?: string
          nicknames?: string[]
          owner_id: string
          published_at?: string | null
          sex?: string | null
          share_key?: string
          slug: string
          species?: string | null
          status?: string
          story_md?: string | null
          theme?: string
          tier?: string
          traits?: string[]
          unhide_to_draft?: boolean
          updated_at?: string
          video_url?: string | null
          visibility?: string
        }
        Update: {
          adoption_date?: string | null
          attribution?: Json | null
          birth_date?: string | null
          birth_precision?: string
          breed?: string | null
          candle_count?: number
          cover_photo_id?: string | null
          created_at?: string
          death_date?: string | null
          death_precision?: string
          dedication?: string | null
          draft_step?: number
          favorite_place?: string | null
          favorite_toy?: string | null
          favorite_treat?: string | null
          funny_habits?: string | null
          guestbook_mode?: string
          id?: string
          name?: string
          nicknames?: string[]
          owner_id?: string
          published_at?: string | null
          sex?: string | null
          share_key?: string
          slug?: string
          species?: string | null
          status?: string
          story_md?: string | null
          theme?: string
          tier?: string
          traits?: string[]
          unhide_to_draft?: boolean
          updated_at?: string
          video_url?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "memorials_cover_photo_fk"
            columns: ["cover_photo_id"]
            isOneToOne: false
            referencedRelation: "memorial_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          confirm_token: string
          confirmation_sent_at: string | null
          confirmed_at: string | null
          consent_text: string
          consented_at: string
          created_at: string
          email: string
          email_normalized: string | null
          id: string
          source: string | null
          status: string
          unsubscribe_token: string
          unsubscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          confirm_token?: string
          confirmation_sent_at?: string | null
          confirmed_at?: string | null
          consent_text: string
          consented_at?: string
          created_at?: string
          email: string
          email_normalized?: never
          id?: string
          source?: string | null
          status?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Update: {
          confirm_token?: string
          confirmation_sent_at?: string | null
          confirmed_at?: string | null
          consent_text?: string
          consented_at?: string
          created_at?: string
          email?: string
          email_normalized?: never
          id?: string
          source?: string | null
          status?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      order_lines: {
        Row: {
          discount_cents: number
          discount_reason: string | null
          id: string
          kind: string
          memorial_id: string | null
          meta: NonNullable<Json>
          order_id: string
          position: number
          product_key: string
          total_cents: number
          unit_amount_cents: number
        }
        ComputedFields: never
        Insert: {
          discount_cents?: number
          discount_reason?: string | null
          id?: string
          kind: string
          memorial_id?: string | null
          meta?: NonNullable<Json>
          order_id: string
          position?: number
          product_key: string
          total_cents: number
          unit_amount_cents: number
        }
        Update: {
          discount_cents?: number
          discount_reason?: string | null
          id?: string
          kind?: string
          memorial_id?: string | null
          meta?: NonNullable<Json>
          order_id?: string
          position?: number
          product_key?: string
          total_cents?: number
          unit_amount_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_lines_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_lines_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_lines_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["key"]
          },
        ]
      }
      orders: {
        Row: {
          attribution: Json | null
          created_at: string
          currency: string
          discount_cents: number
          email: string | null
          id: string
          paid_at: string | null
          promo_code_id: string | null
          refunded_at: string | null
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          subtotal_cents: number
          total_cents: number
          user_id: string | null
          withdrawal_waiver_at: string | null
        }
        ComputedFields: never
        Insert: {
          attribution?: Json | null
          created_at?: string
          currency?: string
          discount_cents?: number
          email?: string | null
          id?: string
          paid_at?: string | null
          promo_code_id?: string | null
          refunded_at?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subtotal_cents: number
          total_cents: number
          user_id?: string | null
          withdrawal_waiver_at?: string | null
        }
        Update: {
          attribution?: Json | null
          created_at?: string
          currency?: string
          discount_cents?: number
          email?: string | null
          id?: string
          paid_at?: string | null
          promo_code_id?: string | null
          refunded_at?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subtotal_cents?: number
          total_cents?: number
          user_id?: string | null
          withdrawal_waiver_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_promo_code_id_fkey"
            columns: ["promo_code_id"]
            isOneToOne: false
            referencedRelation: "promo_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      page_views_daily: {
        Row: {
          day: string
          page: string
          views: number
        }
        ComputedFields: never
        Insert: {
          day: string
          page: string
          views?: number
        }
        Update: {
          day?: string
          page?: string
          views?: number
        }
        Relationships: []
      }
      partner_commissions: {
        Row: {
          base_cents: number
          commission_cents: number
          created_at: string
          id: string
          order_id: string
          paid_at: string | null
          partner_id: string
          payout_note: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          base_cents: number
          commission_cents: number
          created_at?: string
          id?: string
          order_id: string
          paid_at?: string | null
          partner_id: string
          payout_note?: string | null
          status?: string
        }
        Update: {
          base_cents?: number
          commission_cents?: number
          created_at?: string
          id?: string
          order_id?: string
          paid_at?: string | null
          partner_id?: string
          payout_note?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_commissions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_commissions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          active: boolean
          commission_type: string
          commission_value: number
          contact: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          commission_type?: string
          commission_value?: number
          contact?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          type: string
        }
        Update: {
          active?: boolean
          commission_type?: string
          commission_value?: number
          contact?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          type?: string
        }
        Relationships: []
      }
      pet_photo_comments: {
        Row: {
          author: string
          body: string
          created_at: string
          id: string
          owner_hidden_at: string | null
          photo_id: string
          reviewed_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          author: string
          body: string
          created_at?: string
          id?: string
          owner_hidden_at?: string | null
          photo_id: string
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          author?: string
          body?: string
          created_at?: string
          id?: string
          owner_hidden_at?: string | null
          photo_id?: string
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pet_photo_comments_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "pet_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      pet_photo_reactions: {
        Row: {
          day: string
          kind: string
          photo_id: string
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          kind: string
          photo_id: string
          visitor_hash: string
        }
        Update: {
          day?: string
          kind?: string
          photo_id?: string
          visitor_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "pet_photo_reactions_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "pet_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      pet_photo_reports: {
        Row: {
          closed_at: string | null
          comment_id: string | null
          created_at: string
          id: string
          photo_id: string
          reason: string
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          comment_id?: string | null
          created_at?: string
          id?: string
          photo_id: string
          reason: string
          visitor_hash: string
        }
        Update: {
          closed_at?: string | null
          comment_id?: string | null
          created_at?: string
          id?: string
          photo_id?: string
          reason?: string
          visitor_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "pet_photo_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "pet_photo_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pet_photo_reports_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "pet_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      pet_photos: {
        Row: {
          consent_text: string
          consented_at: string
          created_at: string
          decided_at: string | null
          deleted_files_at: string | null
          email: string | null
          gallery_at: string | null
          gallery_consent_text: string | null
          gallery_consented_at: string | null
          gallery_invited_at: string | null
          gallery_no: number
          gallery_reviewed_at: string | null
          gallery_status: string
          height: number
          id: string
          ip_hash: string | null
          living: boolean
          notified_at: string | null
          pet_name: string
          post_url: string | null
          posted_at: string | null
          sentence: string | null
          social: boolean
          species: string
          status: string
          storage_path: string
          width: number
          withdraw_token: string
        }
        ComputedFields: never
        Insert: {
          consent_text: string
          consented_at?: string
          created_at?: string
          decided_at?: string | null
          deleted_files_at?: string | null
          email?: string | null
          gallery_at?: string | null
          gallery_consent_text?: string | null
          gallery_consented_at?: string | null
          gallery_invited_at?: string | null
          gallery_no?: never
          gallery_reviewed_at?: string | null
          gallery_status?: string
          height: number
          id?: string
          ip_hash?: string | null
          living: boolean
          notified_at?: string | null
          pet_name: string
          post_url?: string | null
          posted_at?: string | null
          sentence?: string | null
          social?: boolean
          species: string
          status?: string
          storage_path: string
          width: number
          withdraw_token?: string
        }
        Update: {
          consent_text?: string
          consented_at?: string
          created_at?: string
          decided_at?: string | null
          deleted_files_at?: string | null
          email?: string | null
          gallery_at?: string | null
          gallery_consent_text?: string | null
          gallery_consented_at?: string | null
          gallery_invited_at?: string | null
          gallery_no?: never
          gallery_reviewed_at?: string | null
          gallery_status?: string
          height?: number
          id?: string
          ip_hash?: string | null
          living?: boolean
          notified_at?: string | null
          pet_name?: string
          post_url?: string | null
          posted_at?: string | null
          sentence?: string | null
          social?: boolean
          species?: string
          status?: string
          storage_path?: string
          width?: number
          withdraw_token?: string
        }
        Relationships: []
      }
      price_list_versions: {
        Row: {
          csv: string
          id: number
          published_at: string
          replaced_at: string | null
        }
        ComputedFields: never
        Insert: {
          csv: string
          id?: never
          published_at?: string
          replaced_at?: string | null
        }
        Update: {
          csv?: string
          id?: never
          published_at?: string
          replaced_at?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
          active: boolean
          base_amount_cents: number
          key: string
          name: string
          offered_on: string | null
          unit_amount_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          base_amount_cents: number
          key: string
          name: string
          offered_on?: string | null
          unit_amount_cents: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          base_amount_cents?: number
          key?: string
          name?: string
          offered_on?: string | null
          unit_amount_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id: string
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      promo_codes: {
        Row: {
          active: boolean
          applies_to: string[]
          code: string
          created_at: string
          discount_type: string
          discount_value: number
          id: string
          kind: string
          max_redemptions: number | null
          partner_id: string | null
          redeemed_count: number
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          applies_to?: string[]
          code: string
          created_at?: string
          discount_type: string
          discount_value: number
          id?: string
          kind?: string
          max_redemptions?: number | null
          partner_id?: string | null
          redeemed_count?: number
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          active?: boolean
          applies_to?: string[]
          code?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          id?: string
          kind?: string
          max_redemptions?: number | null
          partner_id?: string | null
          redeemed_count?: number
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promo_codes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          count: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          key: string
          window_start: string
        }
        Update: {
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      reminder_log: {
        Row: {
          kind: string
          memorial_id: string
          sent_at: string
          user_id: string
          year: number
        }
        ComputedFields: never
        Insert: {
          kind: string
          memorial_id: string
          sent_at?: string
          user_id: string
          year: number
        }
        Update: {
          kind?: string
          memorial_id?: string
          sent_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "reminder_log_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_prefs: {
        Row: {
          adoption: boolean
          anniversary: boolean
          birthday: boolean
          memorial_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          adoption?: boolean
          anniversary?: boolean
          birthday?: boolean
          memorial_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          adoption?: boolean
          anniversary?: boolean
          birthday?: boolean
          memorial_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_prefs_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          handled_by: string | null
          id: string
          ip_hash: string | null
          memorial_id: string | null
          reason: string
          reporter_email: string | null
          status: string
          target_id: string
          target_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          handled_by?: string | null
          id?: string
          ip_hash?: string | null
          memorial_id?: string | null
          reason: string
          reporter_email?: string | null
          status?: string
          target_id: string
          target_type: string
        }
        Update: {
          created_at?: string
          details?: string | null
          handled_by?: string | null
          id?: string
          ip_hash?: string | null
          memorial_id?: string | null
          reason?: string
          reporter_email?: string | null
          status?: string
          target_id?: string
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      service_notices: {
        Row: {
          attempts: number
          claimed_at: string | null
          failed_at: string | null
          key: string
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          failed_at?: string | null
          key: string
          sent_at?: string | null
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          failed_at?: string | null
          key?: string
          sent_at?: string | null
        }
        Relationships: []
      }
      settings: {
        Row: {
          active_shelter_id: string | null
          donation_per_memorial_cents: number
          id: boolean
          repeat_discount_pct: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_shelter_id?: string | null
          donation_per_memorial_cents?: number
          id?: boolean
          repeat_discount_pct?: number
          updated_at?: string
        }
        Update: {
          active_shelter_id?: string | null
          donation_per_memorial_cents?: number
          id?: boolean
          repeat_discount_pct?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "settings_active_shelter_id_fkey"
            columns: ["active_shelter_id"]
            isOneToOne: false
            referencedRelation: "shelters"
            referencedColumns: ["id"]
          },
        ]
      }
      shelters: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          url?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          url?: string | null
        }
        Relationships: []
      }
      stripe_events: {
        Row: {
          error: string | null
          event_id: string
          order_id: string | null
          processed_at: string | null
          received_at: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          event_id: string
          order_id?: string | null
          processed_at?: string | null
          received_at?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          type: string
        }
        Update: {
          error?: string | null
          event_id?: string
          order_id?: string | null
          processed_at?: string | null
          received_at?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          type?: string
        }
        Relationships: []
      }
      timeline_events: {
        Row: {
          body: string | null
          created_at: string
          date_precision: string
          event_date: string | null
          id: string
          memorial_id: string
          photo_id: string | null
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          date_precision?: string
          event_date?: string | null
          id?: string
          memorial_id: string
          photo_id?: string | null
          sort_order?: number
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          date_precision?: string
          event_date?: string | null
          id?: string
          memorial_id?: string
          photo_id?: string | null
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "timeline_events_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timeline_events_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "memorial_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      topic_requests: {
        Row: {
          article_slug: string | null
          consent_text: string
          created_at: string
          email: string
          id: string
          ip_hash: string | null
          notified_at: string | null
          page: string | null
          question: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          article_slug?: string | null
          consent_text: string
          created_at?: string
          email: string
          id?: string
          ip_hash?: string | null
          notified_at?: string | null
          page?: string | null
          question: string
          status?: string
          updated_at?: string
        }
        Update: {
          article_slug?: string | null
          consent_text?: string
          created_at?: string
          email?: string
          id?: string
          ip_hash?: string | null
          notified_at?: string | null
          page?: string | null
          question?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      upgrade_card_dismissals: {
        Row: {
          hidden_at: string
          memorial_id: string
        }
        ComputedFields: never
        Insert: {
          hidden_at?: string
          memorial_id: string
        }
        Update: {
          hidden_at?: string
          memorial_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "upgrade_card_dismissals_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: true
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
      upgrade_offers: {
        Row: {
          attempts: number
          delivered_at: string | null
          failed_at: string | null
          memorial_id: string | null
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          delivered_at?: string | null
          failed_at?: string | null
          memorial_id?: string | null
          sent_at?: string
          user_id: string
        }
        Update: {
          attempts?: number
          delivered_at?: string | null
          failed_at?: string | null
          memorial_id?: string | null
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "upgrade_offers_memorial_id_fkey"
            columns: ["memorial_id"]
            isOneToOne: false
            referencedRelation: "memorials"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_member_invite: { Args: { p_token: string }; Returns: string }
      add_pet_photo_comment: {
        Args: { p_author: string; p_body: string; p_no: number }
        Returns: {
          created_at: string
          id: string
        }[]
      }
      admin_attention: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_attribution_report: {
        Args: { p_since?: string }
        Returns: {
          drafts: number
          paid_orders: number
          published: number
          revenue_cents: number
          source: string
        }[]
      }
      admin_dashboard: { Args: { p_since: string }; Returns: Json }
      admin_funnel_counts: {
        Args: { p_since: string }
        Returns: {
          from_meadow: number
          name: string
          total: number
        }[]
      }
      admin_meadow_dedications: {
        Args: { p_status?: string }
        Returns: {
          created_at: string
          dedication: string
          dedication_status: string
          id: string
          name: string
          number: number
        }[]
      }
      admin_meadow_funnel: { Args: { p_since: string }; Returns: Json }
      admin_meadow_visitor_flowers: { Args: { p_ids: string[] }; Returns: string[] }
      admin_memorial_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          drafts: number
          hidden: number
          published_free: number
          published_paid: number
        }[]
      }
      admin_set_memorial_hidden: {
        Args: { p_hidden: boolean; p_id: string }
        Returns: undefined
      }
      admin_set_pet_comment: {
        Args: { p_id: string; p_status: string }
        Returns: boolean
      }
      admin_set_pet_gallery: {
        Args: { p_id: string; p_status: string }
        Returns: boolean
      }
      admin_statistics_days: { Args: { p_from: string; p_to: string }; Returns: Json }
      admin_statistics_period: { Args: { p_from: string; p_to: string }; Returns: Json }
      admin_storage_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      apply_entitlement: {
        Args: { p_entitlement_id: string; p_memorial_id: string }
        Returns: undefined
      }
      can_edit_memorial: { Args: { p_memorial_id: string }; Returns: boolean }
      can_view_memorial: { Args: { p_memorial_id: string }; Returns: boolean }
      candles_since: {
        Args: { p_memorial_id: string; p_since: string }
        Returns: number
      }
      check_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number }
        Returns: boolean
      }
      claim_correction_coupon: {
        Args: {
          p_code: string
          p_email: string
          p_percent: number
          p_token: string
          p_valid_to: string
        }
        Returns: {
          code: string
          reused: boolean
          valid_to: string
        }[]
      }
      claim_drafts: { Args: { p_token: string }; Returns: number }
      claim_service_notice: {
        Args: {
          p_key: string
          p_max_attempts: number
          p_retry_minutes: number
        }
        Returns: boolean
      }
      confirm_meadow_email: {
        Args: { p_token: string }
        Returns: {
          email: string
          newly_confirmed: boolean
          newsletter_opt_in: boolean
        }[]
      }
      confirm_meadow_flower: {
        Args: { p_token: string }
        Returns: {
          email: string
          name: string
          newly_confirmed: boolean
          newsletter_opt_in: boolean
          number: number
          species: string
          zone_index: number
        }[]
      }
      count_article_view: { Args: { p_slug: string }; Returns: undefined }
      count_page_view: { Args: { p_page: string }; Returns: undefined }
      create_draft_claim: { Args: Record<PropertyKey, never>; Returns: string }
      create_memorial_draft: { Args: { p_attribution?: Json }; Returns: string }
      create_order: { Args: { p_lines: Json; p_order: Json }; Returns: string }
      csv_amount: { Args: { p_cents: number }; Returns: string }
      csv_field: { Args: { p_value: string }; Returns: string }
      donation_totals: {
        Args: Record<PropertyKey, never>
        Returns: {
          accrued_cents: number
          paid_out_cents: number
        }[]
      }
      evening_candle_summary: {
        Args: { p_since: string; p_until: string }
        Returns: {
          candles: number
          pets: number
        }[]
      }
      evening_candles: {
        Args: { p_limit?: number; p_since: string }
        Returns: {
          breed: string
          candles: number
          cover_photo_id: string
          memorial_id: string
          name: string
          slug: string
          species: string
        }[]
      }
      finalize_publish: { Args: { p_id: string }; Returns: string }
      fulfill_order: {
        Args: { p_email: string; p_order_id: string; p_payment_intent: string }
        Returns: Json
      }
      gift_preview: {
        Args: { p_code: string }
        Returns: {
          buyer_name: string
          entitlement_id: string
          entitlement_status: string
          message: string
          recipient_name: string
          redeemed: boolean
          redeemed_by_me: boolean
          tier: string
        }[]
      }
      hide_own_pet_comment: {
        Args: { p_comment: string; p_token: string }
        Returns: boolean
      }
      hide_upgrade_card: { Args: { p_memorial_id: string }; Returns: boolean }
      invite_member: {
        Args: { p_email: string; p_memorial_id: string }
        Returns: string
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      internal_email_list: { Args: Record<PropertyKey, never>; Returns: string[] }
      internal_user_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      is_internal_email: { Args: { p_email: string }; Returns: boolean }
      is_internal_user: { Args: { p_user_id: string }; Returns: boolean }
      is_member: { Args: { p_memorial_id: string }; Returns: boolean }
      is_paid_memorial: { Args: { p_memorial_id: string }; Returns: boolean }
      issue_email_coupon: {
        Args: {
          p_code: string
          p_email: string
          p_percent: number
          p_source: string
          p_valid_to: string
        }
        Returns: {
          code: string
          reused: boolean
          valid_to: string
        }[]
      }
      livada_breeds: {
        Args: { p_species?: string }
        Returns: {
          breed: string
          total: number
        }[]
      }
      livada_by_breeds: {
        Args: {
          p_breeds: string[]
          p_limit?: number
          p_offset?: number
          p_species?: string
        }
        Returns: {
          birth_date: string
          birth_precision: string
          breed: string
          candle_count: number
          cover_photo_id: string
          death_date: string
          death_precision: string
          id: string
          name: string
          slug: string
          species: string
        }[]
      }
      meadow_flower_by_view_key: { Args: { p_key: string }; Returns: number }
      meadow_flower_card: {
        Args: { p_number: number }
        Returns: {
          birth_date: string
          birth_precision: string
          candle_count: number
          cover_photo_id: string
          death_date: string
          death_precision: string
          slug: string
        }[]
      }
      meadow_zone: { Args: { p_species: string }; Returns: string }
      memorial_share_key: { Args: { p_id: string }; Returns: string }
      next_meadow_zone_index: { Args: { p_species: string }; Returns: number }
      order_memorials: { Args: { p_order_id: string }; Returns: Json }
      orders_awaiting_receipt: {
        Args: { p_limit: number; p_max_attempts: number; p_since: string }
        Returns: string[]
      }
      owner_upgrade_card: {
        Args: { p_memorial_id: string }
        Returns: {
          letter_count: number
          timeline_count: number
        }[]
      }
      pet_gallery: {
        Args: { p_before?: number; p_limit?: number }
        Returns: {
          comments: number
          gallery_at: string
          gallery_no: number
          height: number
          living: boolean
          pet_name: string
          sapa: number
          sentence: string
          species: string
          srce: number
          width: number
          zagrljaj: number
        }[]
      }
      pet_gallery_comments: {
        Args: { p_no: number }
        Returns: {
          author: string
          body: string
          created_at: string
          id: string
        }[]
      }
      pet_gallery_photo: {
        Args: { p_no: number }
        Returns: {
          comments: number
          gallery_at: string
          gallery_no: number
          height: number
          living: boolean
          pet_name: string
          sapa: number
          sentence: string
          species: string
          srce: number
          width: number
          zagrljaj: number
        }[]
      }
      photo_limit_for_tier: { Args: { p_tier: string }; Returns: number }
      photo_upload_check: { Args: { p_memorial_id: string }; Returns: string }
      price_list_csv: { Args: Record<PropertyKey, never>; Returns: string }
      public_meadow_trail: {
        Args: { p_number: number }
        Returns: {
          confirmed_at: string
          created_at: string
          dedication: string
          memorial_slug: string
          name: string
          number: number
          petal: string
          species: string
          zone_index: number
        }[]
      }
      publish_memorial: { Args: { p_id: string }; Returns: string }
      publish_pet_photo: {
        Args: {
          p_consent: string
          p_daily_max: number
          p_hold?: boolean
          p_token: string
        }
        Returns: {
          gallery_no: number
          gallery_status: string
          id: string
        }[]
      }
      redeem_gift: { Args: { p_code: string }; Returns: string }
      refund_order: { Args: { p_order_id: string }; Returns: Json }
      release_rate_limit: {
        Args: { p_key: string; p_window_seconds: number }
        Returns: undefined
      }
      report_pet_photo: {
        Args: {
          p_comment?: string
          p_hide_at: number
          p_no: number
          p_reason: string
          p_visitor: string
        }
        Returns: {
          first_report: string
          hidden: boolean
        }[]
      }
      request_share_key: { Args: Record<PropertyKey, never>; Returns: string }
      save_family: {
        Args: { p_intro: string; p_is_public: boolean; p_title: string }
        Returns: string
      }
      set_meadow_remember_day: {
        Args: {
          p_consent: string
          p_day: number
          p_key: string
          p_month: number
          p_number: number
        }
        Returns: boolean
      }
      set_memorial_visibility: {
        Args: { p_id: string; p_visibility: string }
        Returns: undefined
      }
      set_pet_photo_reaction: {
        Args: { p_kind: string; p_no: number; p_on: boolean; p_visitor: string }
        Returns: {
          sapa: number
          srce: number
          zagrljaj: number
        }[]
      }
      set_photo_order: {
        Args: {
          p_at_end?: boolean
          p_memorial_id: string
          p_photo_ids: string[]
        }
        Returns: boolean
      }
      slugify: { Args: { p: string }; Returns: string }
      track_checkout_started: {
        Args: { p_order_id: string }
        Returns: undefined
      }
      track_funnel: {
        Args: { p_memorial_id: string; p_name: string }
        Returns: undefined
      }
      try_uuid: { Args: { p: string }; Returns: string }
      unpublish_memorial: { Args: { p_id: string }; Returns: undefined }
      withdraw_pet_photo: {
        Args: { p_token: string }
        Returns: {
          decided_at: string
          deleted_files_at: string
          id: string
          pet_name: string
          post_url: string
          storage_path: string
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

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
