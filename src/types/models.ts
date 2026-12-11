export type Role = "patient" | "admin" | "superadmin";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  created_at: string;
  updated_at?: string;
  avatar_url?: string | null;
  address?: string | null;
  gender?: string | null;
  professional_title?: string | null;
};

export type Article = {
  id: string;
  title: string;
  disease_name: string;
  category: string;
  summary: string | null;
  source_name: string | null;
  source_url: string | null;
  is_published: boolean;
  read_time_minutes: number;
  video_url?: string | null;
  section_education?: unknown;
  section_prevention?: unknown;
};

export type Medicine = {
  id: string;
  patient_id: string;
  name: string;
  dosage: string;
  concentration: string | null;
  form: string;
  frequency: string;
  schedule_times: string[];
  instructions: string | null;
  start_date: string;
  end_date: string | null;
  current_stock: number;
  total_stock: number;
  notes: string | null;
  patient_effect: string | null;
};

export type QuizQuestion = {
  id: string;
  quiz_id: string;
  position: number;
  question: string;
  options: Record<"A" | "B" | "C" | "D", string>;
  answer_key: "A" | "B" | "C" | "D";
};

export type Quiz = {
  id: string;
  title: string;
  description: string | null;
  is_published: boolean;
  created_at: string;
  quiz_questions?: QuizQuestion[];
};
