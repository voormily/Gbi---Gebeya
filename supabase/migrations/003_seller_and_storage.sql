-- GBI Gebeya — Day 2+ Seller Profiles, Approval RPCs & Supabase Storage (GGB-25, GGB-68, GGB-84, GGB-85, GGB-88, GGB-93, GGB-96)
-- Run after 001_core_tables.sql and 002_core_rls.sql.

-- ============================================================================
-- 1. public.seller_profiles (GGB-93)
--    1-to-1 with public.profiles(id). Holds store metadata & application review.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.seller_profiles (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  store_name text NOT NULL CHECK (char_length(trim(store_name)) >= 2),
  bio text,
  campus_pickup_location text NOT NULL CHECK (char_length(trim(campus_pickup_location)) >= 2),
  delivery_available boolean NOT NULL DEFAULT false,
  approval_status text NOT NULL DEFAULT 'pending'
    CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  rejection_reason text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_seller_profiles_updated_at ON public.seller_profiles;
CREATE TRIGGER trg_seller_profiles_updated_at
  BEFORE UPDATE ON public.seller_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.seller_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS seller_profiles_select_public_own_or_admin ON public.seller_profiles;
CREATE POLICY seller_profiles_select_public_own_or_admin
  ON public.seller_profiles
  FOR SELECT
  TO anon, authenticated
  USING (
    approval_status = 'approved'
    OR auth.uid() = user_id
    OR public.is_admin()
  );

-- Approved sellers can update their store details without altering approval_status/review metadata.
DROP POLICY IF EXISTS seller_profiles_update_own_store ON public.seller_profiles;
CREATE POLICY seller_profiles_update_own_store
  ON public.seller_profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND approval_status = 'approved')
  WITH CHECK (
    auth.uid() = user_id
    AND approval_status = 'approved'
  );

-- ============================================================================
-- 2. Seller Application & Admin Review RPCs (GGB-25, GGB-68, GGB-84)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.apply_for_seller(
  p_store_name text,
  p_campus_pickup_location text,
  p_bio text DEFAULT NULL,
  p_delivery_available boolean DEFAULT false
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

CREATE OR REPLACE FUNCTION public.review_seller(
  p_user_id uuid,
  p_approve boolean,
  p_rejection_reason text DEFAULT NULL
)
RETURNS public.seller_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_next_status text := CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END;
  v_result public.seller_profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  UPDATE public.seller_profiles
  SET
    approval_status = v_next_status,
    rejection_reason = CASE WHEN p_approve THEN NULL ELSE NULLIF(trim(COALESCE(p_rejection_reason, '')), '') END,
    reviewed_by = v_admin_id,
    reviewed_at = now()
  WHERE user_id = p_user_id
  RETURNING * INTO v_result;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seller application not found.';
  END IF;

  UPDATE public.profiles
  SET
    seller_status = v_next_status,
    role = CASE
      WHEN p_approve AND role = 'buyer' THEN 'seller'
      ELSE role
    END
  WHERE id = p_user_id;

  RETURN v_result;
END;
$$;

GRANT SELECT ON public.seller_profiles TO anon, authenticated;
GRANT UPDATE ON public.seller_profiles TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_for_seller(text, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_seller(uuid, boolean, text) TO authenticated;

-- Refresh seller_public view to append store_name (PostgreSQL requires existing columns stay in position)
CREATE OR REPLACE VIEW public.seller_public
WITH (security_invoker = false) AS
SELECT
  p.id,
  p.full_name,
  COALESCE(sp.campus_pickup_location, p.campus_location) AS campus_location,
  COALESCE(sp.store_name, NULLIF(p.full_name, ''), 'Campus Seller') AS store_name
FROM public.profiles p
LEFT JOIN public.seller_profiles sp ON sp.user_id = p.id
WHERE p.seller_status = 'approved'
  AND p.account_status = 'active';

GRANT SELECT ON public.seller_public TO anon, authenticated;

-- ============================================================================
-- 3. Supabase Storage Bucket & Policies for Product Images (GGB-96)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-images',
  'product-images',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS product_images_public_read ON storage.objects;
CREATE POLICY product_images_public_read
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS product_images_approved_seller_insert ON storage.objects;
CREATE POLICY product_images_approved_seller_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.is_approved_seller(auth.uid())
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS product_images_approved_seller_update ON storage.objects;
CREATE POLICY product_images_approved_seller_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND public.is_approved_seller(auth.uid())
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'product-images'
    AND public.is_approved_seller(auth.uid())
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS product_images_approved_seller_delete ON storage.objects;
CREATE POLICY product_images_approved_seller_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND (
      (public.is_approved_seller(auth.uid()) AND (storage.foldername(name))[1] = auth.uid()::text)
      OR public.is_admin()
    )
  );
