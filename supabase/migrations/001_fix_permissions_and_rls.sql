-- ============================================================================
-- OCCMS Migration 001: Fix Table Grants, Function Permissions & RLS Policies
-- ============================================================================
-- Safe, idempotent migration. Preserves all existing tables, records,
-- relationships, and role-based access rules.
-- Run this in the Supabase SQL Editor on existing projects.
-- ============================================================================

-- ============================================================================
-- 1. SCHEMA & TABLE-LEVEL PRIVILEGES (Least Privilege)
-- ============================================================================
-- Allow PostgREST roles to resolve objects in public schema
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Ensure anon has NO direct access to raw tables or sequences
REVOKE ALL ON TABLE
  public.profiles,
  public.judges,
  public.lawyers,
  public.cases,
  public.case_assignments,
  public.hearings,
  public.documents,
  public.case_history
FROM anon, PUBLIC;

REVOKE ALL ON SEQUENCE public.case_number_seq FROM anon, PUBLIC;

-- Grant only required DML privileges to authenticated (enforced row-by-row via RLS)
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.judges TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lawyers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cases TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.case_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hearings TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.documents TO authenticated;
GRANT SELECT, INSERT ON public.case_history TO authenticated;

-- Sequence needed by case_number auto-generator trigger on cases INSERT
GRANT USAGE, SELECT ON SEQUENCE public.case_number_seq TO authenticated;

-- ============================================================================
-- 2. ENSURE RLS IS ENABLED (AND NOT FORCED SO SECURITY DEFINER WORKS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.judges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lawyers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hearings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_history ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profiles NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.judges NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.lawyers NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.cases NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.case_assignments NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.hearings NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.documents NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.case_history NO FORCE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. HARDEN TRIGGER & RLS HELPER FUNCTIONS (SECURITY DEFINER + search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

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

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(public.get_my_role() = 'admin', FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_court_official()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(public.get_my_role() IN ('admin', 'court_staff', 'judge'), FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.is_staff_or_admin()
RETURNS BOOLEAN AS $$
  SELECT COALESCE(public.get_my_role() IN ('admin', 'court_staff'), FALSE);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.can_access_case(p_case_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  u_role TEXT;
BEGIN
  IF auth.uid() IS NULL OR p_case_id IS NULL THEN
    RETURN FALSE;
  END IF;

  u_role := public.get_my_role();

  IF u_role IN ('admin', 'court_staff') THEN
    RETURN TRUE;
  END IF;

  IF u_role = 'judge' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.cases c
      JOIN public.judges j ON j.id = c.assigned_judge_id
      WHERE c.id = p_case_id AND j.profile_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.cases c WHERE c.id = p_case_id AND c.is_demo = TRUE
    );
  END IF;

  IF u_role = 'lawyer' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.case_assignments ca
      JOIN public.lawyers l ON l.id = ca.lawyer_id
      WHERE ca.case_id = p_case_id AND ca.is_active = TRUE AND l.profile_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.cases c WHERE c.id = p_case_id AND c.is_demo = TRUE
    );
  END IF;

  IF u_role = 'citizen' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.cases c
      WHERE c.id = p_case_id
        AND (c.applicant_profile_id = auth.uid() OR c.created_by = auth.uid() OR c.is_demo = TRUE)
    );
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.can_access_storage_document(p_object_name TEXT, p_action TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  case_prefix TEXT;
  target_case_id UUID;
BEGIN
  IF auth.uid() IS NULL OR p_object_name IS NULL THEN
    RETURN FALSE;
  END IF;

  IF public.is_staff_or_admin() THEN
    RETURN TRUE;
  END IF;

  case_prefix := split_part(p_object_name, '/', 1);
  IF case_prefix !~ '^[0-9a-fA-F-]{36}$' THEN
    RETURN FALSE;
  END IF;
  target_case_id := case_prefix::UUID;

  IF p_action = 'INSERT' THEN
    RETURN public.can_access_case(target_case_id);
  END IF;

  IF p_action = 'SELECT' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE d.file_path = p_object_name
        AND public.can_access_case(d.case_id)
        AND (
          d.is_confidential = FALSE
          OR public.is_court_official()
          OR d.uploaded_by = auth.uid()
        )
    );
  END IF;

  IF p_action = 'DELETE' THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.documents d
      WHERE d.file_path = p_object_name
        AND d.uploaded_by = auth.uid()
        AND public.can_access_case(d.case_id)
    );
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

-- Lock down trigger functions & internal RLS functions
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_case_number() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_my_role() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_court_official() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_staff_or_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_case(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_storage_document(TEXT, TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_court_official() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff_or_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_case(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_storage_document(TEXT, TEXT) TO authenticated;

-- Public case tracker RPC intentionally callable by anon & authenticated
GRANT EXECUTE ON FUNCTION public.track_case_public(TEXT) TO anon, authenticated;

-- ============================================================================
-- 4. RECREATE & HARDEN RLS POLICIES (NO USING (true) SHORTCUTS)
-- ============================================================================

-- 4.1 PROFILES
DROP POLICY IF EXISTS "Users can view own profile or staff can view all" ON public.profiles;
CREATE POLICY "Users can view own profile or staff can view all"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_staff_or_admin()
    OR public.get_my_role() = 'judge'
  );

DROP POLICY IF EXISTS "Users can update own profile details" ON public.profiles;
CREATE POLICY "Users can update own profile details"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      id = auth.uid()
      AND role = public.get_my_role()
    )
  );

DROP POLICY IF EXISTS "Admins can insert profiles" ON public.profiles;
CREATE POLICY "Admins can insert profiles"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (id = auth.uid() AND role = 'citizen')
  );

-- 4.2 JUDGES (No USING (true): officials/lawyers see bench; citizens see judges on their accessible cases)
DROP POLICY IF EXISTS "Role-based select on judges" ON public.judges;
DROP POLICY IF EXISTS "Authenticated users can view judges" ON public.judges;
CREATE POLICY "Role-based select on judges"
  ON public.judges FOR SELECT
  TO authenticated
  USING (
    public.get_my_role() IN ('admin', 'court_staff', 'judge', 'lawyer')
    OR profile_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.cases c
      WHERE c.assigned_judge_id = judges.id
        AND public.can_access_case(c.id)
    )
  );

DROP POLICY IF EXISTS "Admins and court staff can insert judges" ON public.judges;
CREATE POLICY "Admins and court staff can insert judges"
  ON public.judges FOR INSERT
  TO authenticated
  WITH CHECK (public.is_staff_or_admin());

DROP POLICY IF EXISTS "Admins and court staff can update judges" ON public.judges;
CREATE POLICY "Admins and court staff can update judges"
  ON public.judges FOR UPDATE
  TO authenticated
  USING (public.is_staff_or_admin() OR profile_id = auth.uid())
  WITH CHECK (public.is_staff_or_admin() OR profile_id = auth.uid());

DROP POLICY IF EXISTS "Admins can delete judges" ON public.judges;
CREATE POLICY "Admins can delete judges"
  ON public.judges FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4.3 LAWYERS (No USING (true): officials/lawyers see bar directory; citizens see lawyers on their cases)
DROP POLICY IF EXISTS "Role-based select on lawyers" ON public.lawyers;
DROP POLICY IF EXISTS "Authenticated users can view lawyers" ON public.lawyers;
CREATE POLICY "Role-based select on lawyers"
  ON public.lawyers FOR SELECT
  TO authenticated
  USING (
    public.get_my_role() IN ('admin', 'court_staff', 'judge', 'lawyer')
    OR profile_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.case_assignments ca
      WHERE ca.lawyer_id = lawyers.id
        AND ca.is_active = TRUE
        AND public.can_access_case(ca.case_id)
    )
  );

DROP POLICY IF EXISTS "Admins and court staff can insert lawyers" ON public.lawyers;
CREATE POLICY "Admins and court staff can insert lawyers"
  ON public.lawyers FOR INSERT
  TO authenticated
  WITH CHECK (public.is_staff_or_admin());

DROP POLICY IF EXISTS "Staff or lawyer owner can update lawyer" ON public.lawyers;
CREATE POLICY "Staff or lawyer owner can update lawyer"
  ON public.lawyers FOR UPDATE
  TO authenticated
  USING (public.is_staff_or_admin() OR profile_id = auth.uid())
  WITH CHECK (public.is_staff_or_admin() OR profile_id = auth.uid());

DROP POLICY IF EXISTS "Admins can delete lawyers" ON public.lawyers;
CREATE POLICY "Admins can delete lawyers"
  ON public.lawyers FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4.4 CASES
DROP POLICY IF EXISTS "Role-based select on cases" ON public.cases;
CREATE POLICY "Role-based select on cases"
  ON public.cases FOR SELECT
  TO authenticated
  USING (
    public.is_staff_or_admin()
    OR created_by = auth.uid()
    OR applicant_profile_id = auth.uid()
    OR public.can_access_case(id)
  );

DROP POLICY IF EXISTS "Authorized roles can file cases" ON public.cases;
CREATE POLICY "Authorized roles can file cases"
  ON public.cases FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_staff_or_admin()
    OR (
      public.get_my_role() IN ('citizen', 'lawyer')
      AND (created_by = auth.uid() OR applicant_profile_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Officials can update cases" ON public.cases;
CREATE POLICY "Officials can update cases"
  ON public.cases FOR UPDATE
  TO authenticated
  USING (
    public.is_staff_or_admin()
    OR (public.get_my_role() = 'judge' AND public.can_access_case(id))
  )
  WITH CHECK (
    public.is_staff_or_admin()
    OR (public.get_my_role() = 'judge' AND public.can_access_case(id))
  );

DROP POLICY IF EXISTS "Admins can delete cases" ON public.cases;
CREATE POLICY "Admins can delete cases"
  ON public.cases FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4.5 CASE ASSIGNMENTS
DROP POLICY IF EXISTS "Users can view assignments for accessible cases" ON public.case_assignments;
CREATE POLICY "Users can view assignments for accessible cases"
  ON public.case_assignments FOR SELECT
  TO authenticated
  USING (public.can_access_case(case_id));

DROP POLICY IF EXISTS "Staff and admin can manage case assignments" ON public.case_assignments;
CREATE POLICY "Staff and admin can manage case assignments"
  ON public.case_assignments FOR ALL
  TO authenticated
  USING (public.is_staff_or_admin())
  WITH CHECK (public.is_staff_or_admin());

-- 4.6 HEARINGS
DROP POLICY IF EXISTS "Users can view hearings for accessible cases" ON public.hearings;
CREATE POLICY "Users can view hearings for accessible cases"
  ON public.hearings FOR SELECT
  TO authenticated
  USING (public.can_access_case(case_id));

DROP POLICY IF EXISTS "Court officials can insert hearings" ON public.hearings;
CREATE POLICY "Court officials can insert hearings"
  ON public.hearings FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_staff_or_admin()
    OR (public.get_my_role() = 'judge' AND public.can_access_case(case_id))
  );

DROP POLICY IF EXISTS "Court officials can update hearings" ON public.hearings;
CREATE POLICY "Court officials can update hearings"
  ON public.hearings FOR UPDATE
  TO authenticated
  USING (public.is_court_official() AND public.can_access_case(case_id))
  WITH CHECK (public.is_court_official() AND public.can_access_case(case_id));

DROP POLICY IF EXISTS "Admins can delete hearings" ON public.hearings;
CREATE POLICY "Admins can delete hearings"
  ON public.hearings FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- 4.7 DOCUMENTS
DROP POLICY IF EXISTS "Users can view documents for accessible cases" ON public.documents;
CREATE POLICY "Users can view documents for accessible cases"
  ON public.documents FOR SELECT
  TO authenticated
  USING (
    public.can_access_case(case_id)
    AND (
      is_confidential = FALSE
      OR public.is_court_official()
      OR uploaded_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Authorized users can upload documents" ON public.documents;
CREATE POLICY "Authorized users can upload documents"
  ON public.documents FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_access_case(case_id)
    AND public.get_my_role() IN ('admin', 'court_staff', 'judge', 'lawyer', 'citizen')
    AND (uploaded_by IS NULL OR uploaded_by = auth.uid())
  );

DROP POLICY IF EXISTS "Officials or uploader can delete documents" ON public.documents;
CREATE POLICY "Officials or uploader can delete documents"
  ON public.documents FOR DELETE
  TO authenticated
  USING (public.is_staff_or_admin() OR uploaded_by = auth.uid());

-- 4.8 CASE HISTORY
DROP POLICY IF EXISTS "Users can view case history for accessible cases" ON public.case_history;
CREATE POLICY "Users can view case history for accessible cases"
  ON public.case_history FOR SELECT
  TO authenticated
  USING (public.can_access_case(case_id));

DROP POLICY IF EXISTS "Authenticated participants can append case history" ON public.case_history;
CREATE POLICY "Authenticated participants can append case history"
  ON public.case_history FOR INSERT
  TO authenticated
  WITH CHECK (
    public.can_access_case(case_id)
    AND (performed_by IS NULL OR performed_by = auth.uid())
  );

-- ============================================================================
-- 5. STORAGE BUCKET POLICIES (case-documents)
-- ============================================================================
DROP POLICY IF EXISTS "Authorized users can read case documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read case documents" ON storage.objects;
CREATE POLICY "Authorized users can read case documents"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'case-documents'
    AND public.can_access_storage_document(name, 'SELECT')
  );

DROP POLICY IF EXISTS "Authorized users can upload case documents" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload case documents" ON storage.objects;
CREATE POLICY "Authorized users can upload case documents"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'case-documents'
    AND public.can_access_storage_document(name, 'INSERT')
  );

DROP POLICY IF EXISTS "Authorized users can delete case documents" ON storage.objects;
DROP POLICY IF EXISTS "Staff or owner can delete case documents" ON storage.objects;
CREATE POLICY "Authorized users can delete case documents"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'case-documents'
    AND public.can_access_storage_document(name, 'DELETE')
  );
