export type UserRole = 'student' | 'teacher' | 'admin';

export type TeacherStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type QuestionType = 'mcq' | 'true_false';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type AttemptStatus = 'in_progress' | 'submitted' | 'auto_submitted' | 'abandoned';

export type AccountStatus = 'active' | 'suspended' | 'deactivated';

export interface Profile {
  id: string;
  email: string;
  username: string | null;
  full_name: string;
  phone: string;
  avatar_url: string;
  role: UserRole;
  subscription_status: boolean;
  bio: string;
  board_id: string | null;
  class_id: string | null;
  district: string;
  school: string;
  date_of_birth: string | null;
  account_status: AccountStatus;
  created_at: string;
  updated_at: string;
}

export interface TeacherProfile {
  id: string;
  user_id: string;
  status: TeacherStatus;
  qualifications: string;
  experience_years: number;
  specialization: string;
  rejection_reason: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EducationCategory {
  id: string;
  name: string;
  name_asm: string | null;
  name_hin: string | null;
  slug: string;
  description: string;
  description_asm: string | null;
  description_hin: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Board {
  id: string;
  category_id: string;
  name: string;
  name_asm: string | null;
  name_hin: string | null;
  slug: string;
  description: string;
  description_asm: string | null;
  description_hin: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Exam {
  id: string;
  board_id: string;
  name: string;
  name_asm: string | null;
  name_hin: string | null;
  slug: string;
  description: string;
  description_asm: string | null;
  description_hin: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClassLevel {
  id: string;
  exam_id: string;
  name: string;
  name_asm: string | null;
  name_hin: string | null;
  slug: string;
  level: number;
  description: string;
  description_asm: string | null;
  description_hin: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  class_id: string;
  name: string;
  name_asm: string | null;
  name_hin: string | null;
  slug: string;
  code: string;
  description: string;
  description_asm: string | null;
  description_hin: string | null;
  icon: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Chapter {
  id: string;
  subject_id: string;
  name: string;
  name_asm: string | null;
  name_hin: string | null;
  slug: string;
  chapter_number: number;
  description: string;
  description_asm: string | null;
  description_hin: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Topic {
  id: string;
  chapter_id: string;
  name: string;
  name_asm: string | null;
  name_hin: string | null;
  slug: string;
  topic_number: number;
  description: string;
  description_asm: string | null;
  description_hin: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TeacherAssignment {
  id: string;
  teacher_id: string;
  board_id: string | null;
  exam_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  chapter_id: string | null;
  topic_id: string | null;
  assigned_by: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Question {
  id: string;
  subject_id: string | null;
  chapter_id: string | null;
  topic_id: string | null;
  board_id: string | null;
  exam_id: string | null;
  class_id: string | null;
  question_type: QuestionType;
  question_text: string;
  question_text_asm: string | null;
  question_text_hin: string | null;
  explanation: string;
  explanation_asm: string | null;
  explanation_hin: string | null;
  marks: number;
  negative_marks: number;
  difficulty: Difficulty;
  question_number: number | null;
  image_url: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuestionOption {
  id: string;
  question_id: string;
  option_text: string;
  option_text_asm: string | null;
  option_text_hin: string | null;
  image_url?: string | null;
  option_label: string;
  is_correct: boolean;
  display_order: number;
  created_at: string;
}

export interface StudentQuestionOption {
  id: string;
  question_id: string;
  option_text: string;
  option_label: string;
  display_order: number;
}

export interface MockTest {
  id: string;
  title: string;
  description: string;
  subject_id: string | null;
  chapter_id: string | null;
  topic_id: string | null;
  duration_minutes: number;
  timer_enabled: boolean;
  /** null = unlimited attempts */
  max_attempts: number | null;
  is_free: boolean;
  is_published: boolean;
  total_marks: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface MockTestQuestion {
  id: string;
  test_id: string;
  question_id: string;
  marks: number;
  negative_marks: number;
  display_order: number;
  created_at: string;
}

export interface TestAttempt {
  id: string;
  test_id: string;
  student_id: string;
  status: AttemptStatus;
  score: number;
  total_marks: number;
  percentage: number;
  correct_count: number;
  wrong_count: number;
  unanswered_count: number;
  started_at: string;
  submitted_at: string | null;
  time_taken_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface AttemptAnswer {
  id: string;
  attempt_id: string;
  question_id: string;
  selected_option_id: string | null;
  is_correct: boolean;
  is_answered: boolean;
  marks_awarded: number;
  time_spent_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface TestWithRelations extends MockTest {
  subject?: Subject | null;
  chapter?: Chapter | null;
  topic?: Topic | null;
  question_count?: number;
}

export interface QuestionWithRelations extends Question {
  subject?: Subject | null;
  chapter?: Chapter | null;
  topic?: Topic | null;
  board?: Board | null;
  exam?: Exam | null;
  class_level?: ClassLevel | null;
  question_options?: QuestionOption[];
}

export interface AttemptWithRelations extends TestAttempt {
  test?: MockTest | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  target_id: string | null;
  action: string;
  old_status: string;
  new_status: string;
  reason: string;
  created_at: string;
}

export interface ProfileWithBoardClass extends Profile {
  board?: Board | null;
  class_level?: ClassLevel | null;
}

export type PaymentStatus = 'pending' | 'paid' | 'rejected' | 'refunded';
export type SubscriptionStatus = 'active' | 'expired' | 'revoked';
export type NotificationAudience = 'all' | 'students' | 'teachers' | 'user';
export type NotificationType = 'info' | 'success' | 'warning' | 'promo';

export interface Package {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  duration_days: number;
  /** null = all subjects, otherwise the number of subjects a student can pick */
  subject_limit: number | null;
  features: string[];
  is_popular: boolean;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  max_uses: number | null;
  used_count: number;
  valid_from: string;
  valid_until: string | null;
  package_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  user_id: string;
  package_id: string | null;
  coupon_id: string | null;
  package_name: string;
  original_amount: number;
  discount_amount: number;
  amount: number;
  method: string;
  reference: string;
  subject_ids: string[];
  status: PaymentStatus;
  admin_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  package_id: string | null;
  payment_id: string | null;
  package_name: string;
  status: SubscriptionStatus;
  source: 'payment' | 'admin_grant' | 'coupon';
  all_subjects: boolean;
  subject_ids: string[];
  starts_at: string;
  ends_at: string;
  revoked_reason: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  audience: NotificationAudience;
  target_user_id: string | null;
  type: NotificationType;
  created_by: string | null;
  created_at: string;
}

export interface CouponCheck {
  valid: boolean;
  message: string;
  code?: string;
  original?: number;
  discount?: number;
  final?: number;
}

export interface AccessInfo {
  active: boolean;
  all_subjects: boolean;
  subject_ids: string[];
  ends_at: string | null;
}

export interface AttemptOption {
  id: string;
  label: string;
  text: string;
  text_asm: string | null;
  text_hin: string | null;
  image_url: string | null;
}

export interface AttemptQuestion {
  question_id: string;
  question_type: QuestionType;
  question_text: string;
  question_text_asm: string | null;
  question_text_hin: string | null;
  image_url: string | null;
  marks: number;
  negative_marks: number;
  options: AttemptOption[];
}

export interface AttemptPayload {
  attempt_id: string;
  status: AttemptStatus;
  test?: { id: string; title: string; duration_minutes: number; timer_enabled: boolean; total_marks: number };
  started_at?: string;
  server_now?: string;
  deadline?: string | null;
  questions?: AttemptQuestion[];
  answers?: Record<string, string>;
}

export interface ReviewOption extends AttemptOption {
  is_correct: boolean;
}

export interface ReviewItem {
  question_id: string;
  question_text: string;
  question_text_asm: string | null;
  question_text_hin: string | null;
  image_url: string | null;
  explanation: string | null;
  explanation_asm: string | null;
  explanation_hin: string | null;
  marks: number;
  negative_marks: number;
  marks_awarded: number;
  is_answered: boolean;
  is_correct: boolean;
  selected_option_id: string | null;
  options: ReviewOption[];
}

export interface ReviewPayload {
  attempt: TestAttempt;
  test: { id: string; title: string; max_attempts: number | null; duration_minutes: number };
  items: ReviewItem[];
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'replied' | 'archived';
  handled_by: string | null;
  created_at: string;
  updated_at: string;
}

export type Lang = 'en' | 'asm' | 'hin';
