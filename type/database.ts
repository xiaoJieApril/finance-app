/**
 * Ledger database contract v1. Keep the existing table definitions and
 * relationship names stable; future features should add tables alongside these.
 */
export type Database = {
  public: {
    Tables: {
      categories: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          icon: string;
          type: 'income' | 'expense';
          updated_at: string;
          archived_at: string | null;
        };
        Insert: {
          id: string;
          user_id: string;
          name: string;
          icon: string;
          type: 'income' | 'expense';
          updated_at?: string;
          archived_at?: string | null;
        };
        Update: {
          name?: string;
          icon?: string;
          updated_at?: string;
          archived_at?: string | null;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          category_id: string;
          amount: number;
          note: string;
          date: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id: string;
          user_id: string;
          category_id: string;
          amount: number;
          note: string;
          date: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          category_id?: string;
          amount?: number;
          note?: string;
          date?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_category_user_id_fkey';
            columns: ['category_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      zero_spend_settings: {
        Row: { user_id: string; enabled: boolean; enabled_from_local_date: string | null; updated_at: string };
        Insert: { user_id: string; enabled?: boolean; enabled_from_local_date?: string | null; updated_at?: string };
        Update: { enabled?: boolean; enabled_from_local_date?: string | null; updated_at?: string };
        Relationships: [];
      };
      zero_spend_days: {
        Row: { id: string; user_id: string; local_date: string; created_at: string; deleted_at: string | null };
        Insert: { id: string; user_id: string; local_date: string; created_at?: string; deleted_at?: string | null };
        Update: { id?: string; local_date?: string; created_at?: string; deleted_at?: string | null };
        Relationships: [];
      };
      planned_expenses: {
        Row: { id: string; user_id: string; month: string; title: string; amount: number; category_id: string; include_in_summary: boolean; updated_at: string; deleted_at: string | null };
        Insert: { id: string; user_id: string; month: string; title: string; amount: number; category_id: string; include_in_summary?: boolean; updated_at?: string; deleted_at?: string | null };
        Update: { month?: string; title?: string; amount?: number; category_id?: string; include_in_summary?: boolean; updated_at?: string; deleted_at?: string | null };
        Relationships: [{ foreignKeyName: 'planned_expenses_category_user_id_fkey'; columns: ['category_id', 'user_id']; isOneToOne: false; referencedRelation: 'categories'; referencedColumns: ['id', 'user_id'] }];
      };
      planned_expense_transactions: {
        Row: { id: string; user_id: string; planned_expense_id: string; transaction_id: string; updated_at: string; deleted_at: string | null };
        Insert: { id: string; user_id: string; planned_expense_id: string; transaction_id: string; updated_at?: string; deleted_at?: string | null };
        Update: { planned_expense_id?: string; transaction_id?: string; updated_at?: string; deleted_at?: string | null };
        Relationships: [
          { foreignKeyName: 'planned_expense_transactions_plan_user_id_fkey'; columns: ['planned_expense_id', 'user_id']; isOneToOne: false; referencedRelation: 'planned_expenses'; referencedColumns: ['id', 'user_id'] },
          { foreignKeyName: 'planned_expense_transactions_transaction_user_id_fkey'; columns: ['transaction_id']; isOneToOne: false; referencedRelation: 'transactions'; referencedColumns: ['id'] }
        ];
      };
      financial_goals: {
        Row: { user_id: string; kind: 'investment' | 'emergency_fund'; balance: number; target: number | null; updated_at: string };
        Insert: { user_id: string; kind: 'investment' | 'emergency_fund'; balance?: number; target?: number | null; updated_at?: string };
        Update: { balance?: number; target?: number | null; updated_at?: string };
        Relationships: [];
      };
      home_calculation_settings: {
        Row: { user_id: string; daily_allowance_enabled: boolean; planned_expense_deduction_enabled: boolean; updated_at: string };
        Insert: { user_id: string; daily_allowance_enabled?: boolean; planned_expense_deduction_enabled?: boolean; updated_at?: string };
        Update: { daily_allowance_enabled?: boolean; planned_expense_deduction_enabled?: boolean; updated_at?: string };
        Relationships: [];
      };
      monthly_spending_budgets: {
        Row: { user_id: string; month: string; monthly_budget: number; weekday_allowance: number; weekend_allowance: number; updated_at: string };
        Insert: { user_id: string; month: string; monthly_budget: number; weekday_allowance: number; weekend_allowance: number; updated_at?: string };
        Update: { monthly_budget?: number; weekday_allowance?: number; weekend_allowance?: number; updated_at?: string };
        Relationships: [];
      };
      financial_report_notifications: {
        Row: { id: string; user_id: string; kind: 'week' | 'month' | 'year'; period_start: string; period_end: string; title: string; body: string; created_at: string; read_at: string | null };
        Insert: { id: string; user_id: string; kind: 'week' | 'month' | 'year'; period_start: string; period_end: string; title: string; body: string; created_at?: string; read_at?: string | null };
        Update: { read_at?: string | null };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
