-- ============================================================================
-- Online Court Case Management System (OCCMS)
-- Supabase PostgreSQL Database Schema
-- ============================================================================
-- Run this script FIRST in the Supabase SQL Editor.
-- Then run rls.sql, and finally seed.sql.
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PROFILES TABLE (extends auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'citizen'
    CHECK (role IN ('admin', 'judge', 'lawyer', 'court_staff', 'citizen')),
  department TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. JUDGES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.judges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  judge_code TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  court_name TEXT NOT NULL,
  courtroom_number TEXT NOT NULL,
  specialization TEXT NOT NULL,
  experience_years INTEGER NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  status TEXT NOT NULL DEFAULT 'Active'
    CHECK (status IN ('Active', 'On Leave', 'Retired')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. LAWYERS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.lawyers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  bar_registration_no TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  specialization TEXT NOT NULL,
  law_firm TEXT,
  experience_years INTEGER NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  status TEXT NOT NULL DEFAULT 'Active'
    CHECK (status IN ('Active', 'Suspended', 'Inactive')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. CASES TABLE
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS public.case_number_seq START WITH 101 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  case_type TEXT NOT NULL
    CHECK (case_type IN ('Civil', 'Criminal', 'Family', 'Commercial', 'Constitutional', 'Property', 'Labor', 'Tax')),
  priority TEXT NOT NULL DEFAULT 'Normal'
    CHECK (priority IN ('Low', 'Normal', 'High', 'Urgent')),
  description TEXT NOT NULL,
  applicant_name TEXT NOT NULL,
  applicant_email TEXT,
  applicant_phone TEXT,
  applicant_address TEXT,
  applicant_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  opposite_party_name TEXT NOT NULL,
  opposite_party_contact TEXT,
  opposite_party_address TEXT,
  filing_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Under Review', 'Ongoing', 'Adjourned', 'Judgment Reserved', 'Completed', 'Dismissed')),
  assigned_judge_id UUID REFERENCES public.judges(id) ON DELETE SET NULL,
  courtroom TEXT,
  next_hearing_date TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cases_case_number ON public.cases(case_number);
CREATE INDEX IF NOT EXISTS idx_cases_status ON public.cases(status);
CREATE INDEX IF NOT EXISTS idx_cases_case_type ON public.cases(case_type);
CREATE INDEX IF NOT EXISTS idx_cases_assigned_judge ON public.cases(assigned_judge_id);
CREATE INDEX IF NOT EXISTS idx_cases_applicant_profile ON public.cases(applicant_profile_id);

-- ============================================================================
-- 5. CASE ASSIGNMENTS TABLE (Lawyers & Judicial Assignments per Case)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.case_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
  lawyer_id UUID REFERENCES public.lawyers(id) ON DELETE CASCADE,
  judge_id UUID REFERENCES public.judges(id) ON DELETE SET NULL,
  assignment_role TEXT NOT NULL
    CHECK (assignment_role IN (
      'Petitioner Counsel',
      'Respondent Counsel',
      'Public Prosecutor',
      'Defense Counsel',
      'Amicus Curiae',
      'Presiding Judge'
    )),
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_case_assignments_case ON public.case_assignments(case_id);
CREATE INDEX IF NOT EXISTS idx_case_assignments_lawyer ON public.case_assignments(lawyer_id);

-- ============================================================================
-- 6. HEARINGS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.hearings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
  judge_id UUID REFERENCES public.judges(id) ON DELETE SET NULL,
  hearing_date TIMESTAMPTZ NOT NULL,
  courtroom TEXT NOT NULL,
  hearing_type TEXT NOT NULL DEFAULT 'Regular Hearing'
    CHECK (hearing_type IN (
      'Initial Hearing',
      'Regular Hearing',
      'Evidence Presentation',
      'Cross Examination',
      'Final Arguments',
      'Judgment Pronouncement',
      'Bail Hearing'
    )),
  status TEXT NOT NULL DEFAULT 'Scheduled'
    CHECK (status IN ('Scheduled', 'In Progress', 'Completed', 'Adjourned', 'Cancelled')),
  remarks TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hearings_case ON public.hearings(case_id);
CREATE INDEX IF NOT EXISTS idx_hearings_judge ON public.hearings(judge_id);
CREATE INDEX IF NOT EXISTS idx_hearings_date ON public.hearings(hearing_date);

-- ============================================================================
-- 7. DOCUMENTS TABLE (Linked to Supabase Storage Bucket: case-documents)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  document_type TEXT NOT NULL
    CHECK (document_type IN (
      'Petition',
      'Evidence',
      'Affidavit',
      'Court Order',
      'Judgment',
      'Summons',
      'Witness Statement',
      'Other'
    )),
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT,
  mime_type TEXT,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  uploader_name TEXT,
  is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_case ON public.documents(case_id);

-- ============================================================================
-- 8. CASE HISTORY TABLE (Audit Trail & Activity Feed)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.case_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  description TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  performer_name TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_history_case ON public.case_history(case_id);
CREATE INDEX IF NOT EXISTS idx_case_history_created ON public.case_history(created_at DESC);

-- ============================================================================
-- TRIGGERS & HELPER FUNCTIONS
-- ============================================================================

-- Automatically update updated_at timestamps
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_judges_updated_at ON public.judges;
CREATE TRIGGER trg_judges_updated_at
  BEFORE UPDATE ON public.judges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_lawyers_updated_at ON public.lawyers;
CREATE TRIGGER trg_lawyers_updated_at
  BEFORE UPDATE ON public.lawyers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_cases_updated_at ON public.cases;
CREATE TRIGGER trg_cases_updated_at
  BEFORE UPDATE ON public.cases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_hearings_updated_at ON public.hearings;
CREATE TRIGGER trg_hearings_updated_at
  BEFORE UPDATE ON public.hearings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Automatically generate unique Case ID when omitted or set to 'AUTO'
CREATE OR REPLACE FUNCTION public.generate_case_number()
RETURNS TRIGGER AS $$
DECLARE
  next_val BIGINT;
BEGIN
  IF NEW.case_number IS NULL OR BTRIM(NEW.case_number) = '' OR NEW.case_number = 'AUTO' THEN
    next_val := NEXTVAL('public.case_number_seq');
    NEW.case_number := 'OCCMS-' || TO_CHAR(COALESCE(NEW.filing_date, CURRENT_DATE), 'YYYY') || '-' || LPAD(next_val::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_generate_case_number ON public.cases;
CREATE TRIGGER trg_generate_case_number
  BEFORE INSERT ON public.cases
  FOR EACH ROW EXECUTE FUNCTION public.generate_case_number();

-- Automatically create a profile row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  requested_role TEXT;
BEGIN
  requested_role := COALESCE(NEW.raw_user_meta_data->>'role', 'citizen');
  IF requested_role NOT IN ('admin', 'judge', 'lawyer', 'court_staff', 'citizen') THEN
    requested_role := 'citizen';
  END IF;

  INSERT INTO public.profiles (id, full_name, email, phone, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(BTRIM(NEW.raw_user_meta_data->>'full_name'), ''), SPLIT_PART(NEW.email, '@', 1)),
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    requested_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- PUBLIC CASE TRACKING RPC (Safe Read-Only Summary for Citizens)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.track_case_public(p_query TEXT)
RETURNS TABLE (
  id UUID,
  case_number TEXT,
  title TEXT,
  case_type TEXT,
  priority TEXT,
  applicant_name TEXT,
  opposite_party_name TEXT,
  filing_date DATE,
  status TEXT,
  courtroom TEXT,
  next_hearing_date TIMESTAMPTZ,
  judge_name TEXT,
  court_name TEXT,
  is_demo BOOLEAN,
  hearings JSONB,
  history JSONB
) AS $$
DECLARE
  clean_q TEXT := '%' || BTRIM(COALESCE(p_query, '')) || '%';
BEGIN
  IF BTRIM(COALESCE(p_query, '')) = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.id,
    c.case_number,
    c.title,
    c.case_type,
    c.priority,
    c.applicant_name,
    c.opposite_party_name,
    c.filing_date,
    c.status,
    c.courtroom,
    c.next_hearing_date,
    j.full_name AS judge_name,
    j.court_name,
    c.is_demo,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', h.id,
          'hearing_date', h.hearing_date,
          'courtroom', h.courtroom,
          'hearing_type', h.hearing_type,
          'status', h.status,
          'remarks', h.remarks
        ) ORDER BY h.hearing_date DESC
      )
      FROM public.hearings h
      WHERE h.case_id = c.id
    ), '[]'::jsonb) AS hearings,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', ch.id,
          'action_type', ch.action_type,
          'description', ch.description,
          'previous_status', ch.previous_status,
          'new_status', ch.new_status,
          'created_at', ch.created_at
        ) ORDER BY ch.created_at DESC
      )
      FROM public.case_history ch
      WHERE ch.case_id = c.id
    ), '[]'::jsonb) AS history
  FROM public.cases c
  LEFT JOIN public.judges j ON j.id = c.assigned_judge_id
  WHERE c.case_number ILIKE clean_q
     OR c.title ILIKE clean_q
     OR c.applicant_name ILIKE clean_q
     OR c.opposite_party_name ILIKE clean_q
  ORDER BY c.filing_date DESC
  LIMIT 20;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.track_case_public(TEXT) TO anon, authenticated;

-- ============================================================================
-- SUPABASE STORAGE BUCKET FOR CASE DOCUMENTS
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'case-documents',
  'case-documents',
  FALSE,
  10485760, -- 10 MB per file
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
)
ON CONFLICT (id) DO NOTHING;
