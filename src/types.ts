export type UserRole = 'librarian' | 'member';

export interface MemberRecord {
  id: number;
  user_id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  membership_start_date: string;
  status: 'active' | 'suspended';
  active_loans_count?: number;
  unpaid_fines_cents?: number;
}

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  member: MemberRecord | null;
}

export interface BookRecord {
  id: number;
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  category: string;
  publication_year: number;
  total_copies: number;
  available_copies: number;
  shelf_location: string;
  added_date: string;
  cover_image?: string;
}

export interface IssueRecord {
  id: number;
  book_id: number | null;
  member_id: number | null;
  issue_date: string;
  due_date: string;
  status: 'issued' | 'returned' | 'overdue';
  notes: string;
  book_title: string;
  book_isbn: string;
  book_author?: string;
  book_category?: string;
  book_cover_image?: string;
  member_name: string;
  member_email: string;
  member_status: string;
  return_date?: string | null;
  days_late?: number | null;
  fine_cents?: number | null;
}

export interface ReturnRecord {
  id: number;
  issue_id: number;
  return_date: string;
  days_late: number;
  fine_cents: number;
  issue_date: string;
  due_date: string;
  book_id: number | null;
  member_id: number | null;
  book_title: string;
  book_isbn: string;
  book_author?: string;
  book_category?: string;
  book_cover_image?: string;
  member_name: string;
  fine_id: number | null;
  fine_status: 'unpaid' | 'paid' | null;
}

export interface FineRecord {
  id: number;
  member_id: number | null;
  return_id: number | null;
  amount_cents: number;
  reason: string;
  status: 'unpaid' | 'paid';
  created_date: string;
  paid_date: string | null;
  member_name: string;
  member_email?: string;
}

export interface LibrarySettings {
  id: number;
  library_name: string;
  loan_period_days: number;
  max_active_loans: number;
  daily_fine_cents: number;
  max_fine_cap_cents: number | null;
}

export interface LibrarianDashboardData {
  role: 'librarian';
  totals: {
    total_books: number;
    total_copies: number;
    copies_on_loan: number;
    available_copies: number;
    active_members: number;
    active_loans: number;
    overdue_loans: number;
    unpaid_fines_cents: number;
    fines_collected_this_month_cents: number;
  };
  overdueList: Array<{
    id: number;
    issue_date: string;
    due_date: string;
    book_title: string;
    member_name: string;
    member_email: string;
  }>;
  recentActivity: Array<{
    event_type: 'issue' | 'return';
    id: number;
    event_date: string;
    book_title: string;
    member_name: string;
    detail: string;
  }>;
}

export interface MemberDashboardData {
  role: 'member';
  member: MemberRecord;
  totals: {
    active_loans: number;
    overdue_loans: number;
    next_due_date: string | null;
    unpaid_fines_cents: number;
  };
  activeLoans: IssueRecord[];
}

export interface ReportData {
  settings: LibrarySettings;
  period: {
    start_date: string;
    end_date: string;
    generated_at: string;
  };
  inventory: {
    total_titles: number;
    total_copies: number;
    available_copies: number;
    on_loan_copies: number;
    books: BookRecord[];
  };
  issuedInPeriod: Array<{
    id: number;
    issue_date: string;
    due_date: string;
    status: string;
    book_title: string;
    member_name: string;
  }>;
  returnedInPeriod: Array<{
    id: number;
    return_date: string;
    days_late: number;
    fine_cents: number;
    book_title: string;
    member_name: string;
  }>;
  overdueItems: Array<{
    id: number;
    issue_date: string;
    due_date: string;
    book_title: string;
    member_name: string;
    member_email: string;
  }>;
  finesSummary: {
    collected_in_period_cents: number;
    assessed_in_period_cents: number;
    total_outstanding_cents: number;
  };
}
