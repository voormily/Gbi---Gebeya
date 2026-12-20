-- GBI Gebeya — Production Hardening Migration
-- Adds structured seller application columns, verification document storage,
-- Ethiopian phone number validation constraints, and search trigram indexes.

-- ============================================================================
-- 1. Ethiopian phone number validation helper & constraints (NOT VALID so
--    existing rows never block deployment; all new writes are enforced).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_valid_ethiopian_phone(p_phone text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_phone IS NULL OR btrim(p_phone) = '' THEN true
    ELSE (
      regexp_replace(btrim(p_phone), '[\s()-]', '', 'g') ~ '^(0[79][0-9]{8}|\+251[79][0-9]{8})$'
    )
  END;
$$;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS chk_profiles_ethiopian_phone;
ALTER TABLE public.profiles
  ADD CONSTRAINT chk_profiles_ethiopian_phone
  CHECK (public.is_valid_ethiopian_phone(phone)) NOT VALID;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS chk_orders_ethiopian_phone;
ALTER TABLE public.orders
  ADD CONSTRAINT chk_orders_ethiopian_phone
  CHECK (public.is_valid_ethiopian_phone(contact_phone)) NOT VALID;

-- ============================================================================
-- 2. Structured seller application columns on public.seller_profiles
-- ============================================================================
ALTER TABLE public.seller_profiles
  ADD COLUMN IF NOT EXISTS business_type text,
  ADD COLUMN IF NOT EXISTS primary_category text,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS verification_doc_path text;

ALTER TABLE public.seller_profiles
  DROP CONSTRAINT IF EXISTS chk_seller_profiles_ethiopian_phone;
ALTER TABLE public.seller_profiles
  ADD CONSTRAINT chk_seller_profiles_ethiopian_phone
  CHECK (public.is_valid_ethiopian_phone(contact_phone)) NOT VALID;

-- Replace apply_for_seller with optional structured parameters (backwards-compatible)
CREATE OR REPLACE FUNCTION public.apply_for_seller(
  p_store_name text,
  p_campus_pickup_location text,
  p_bio text DEFAULT NULL,
  p_delivery_available boolean DEFAULT false,
  p_business_type text DEFAULT NULL,
  p_primary_category text DEFAULT NULL,
  p_contact_email text DEFAULT NULL,
  p_contact_phone text DEFAULT NULL,
  p_verification_doc_path text DEFAULT NULL
)
RETURNS public.seller_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_result public.seller_profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to apply as a seller.';
  END IF;

  IF char_length(trim(COALESCE(p_store_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Store name must be at least 2 characters.';
  END IF;

  IF char_length(trim(COALESCE(p_campus_pickup_location, ''))) < 2 THEN
    RAISE EXCEPTION 'Campus pickup location is required.';
  END IF;

  IF p_contact_phone IS NOT NULL AND btrim(p_contact_phone) <> '' THEN
    IF NOT public.is_valid_ethiopian_phone(p_contact_phone) THEN
      RAISE EXCEPTION 'Enter a valid Ethiopian phone number (10 digits starting with 09/07, or 12 digits starting with +251).';
    END IF;
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND OR v_profile.account_status <> 'active' THEN
    RAISE EXCEPTION 'Active user profile not found.';
  END IF;

  IF v_profile.seller_status = 'pending' THEN
    RAISE EXCEPTION 'You already have a pending seller application.';
  END IF;

  IF v_profile.seller_status = 'approved' THEN
    RAISE EXCEPTION 'Your account is already an approved seller.';
  END IF;

  INSERT INTO public.seller_profiles (
    user_id,
    store_name,
    bio,
    campus_pickup_location,
    delivery_available,
    business_type,
    primary_category,
    contact_email,
    contact_phone,
    verification_doc_path,
    approval_status,
    rejection_reason,
    reviewed_by,
    reviewed_at
  )
  VALUES (
    v_uid,
    trim(p_store_name),
    NULLIF(trim(COALESCE(p_bio, '')), ''),
    trim(p_campus_pickup_location),
    COALESCE(p_delivery_available, false),
    NULLIF(trim(COALESCE(p_business_type, '')), ''),
    NULLIF(trim(COALESCE(p_primary_category, '')), ''),
    NULLIF(trim(COALESCE(p_contact_email, '')), ''),
    NULLIF(regexp_replace(btrim(COALESCE(p_contact_phone, '')), '[\s()-]', '', 'g'), ''),
    NULLIF(trim(COALESCE(p_verification_doc_path, '')), ''),
    'pending',
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT (user_id) DO UPDATE SET
    store_name = EXCLUDED.store_name,
    bio = EXCLUDED.bio,
    campus_pickup_location = EXCLUDED.campus_pickup_location,
    delivery_available = EXCLUDED.delivery_available,
    business_type = EXCLUDED.business_type,
    primary_category = EXCLUDED.primary_category,
    contact_email = EXCLUDED.contact_email,
    contact_phone = EXCLUDED.contact_phone,
    verification_doc_path = EXCLUDED.verification_doc_path,
    approval_status = 'pending',
    rejection_reason = NULL,
    reviewed_by = NULL,
    reviewed_at = NULL
  RETURNING * INTO v_result;

  UPDATE public.profiles
  SET seller_status = 'pending'
  WHERE id = v_uid;

  RETURN v_result;
END;
$$;

-- ============================================================================
-- 3. Private storage bucket for seller identity/verification documents
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'seller-verification-docs',
  'seller-verification-docs',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS seller_docs_insert_own ON storage.objects;
CREATE POLICY seller_docs_insert_own
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'seller-verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS seller_docs_select_own_or_admin ON storage.objects;
CREATE POLICY seller_docs_select_own_or_admin
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'seller-verification-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- ============================================================================
-- 4. Trigram indexes for fast, scalable product and category search
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_products_title_trgm
  ON public.products USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_products_description_trgm
  ON public.products USING gin (description gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_categories_name_trgm
  ON public.categories USING gin (name gin_trgm_ops);
