-- GBI Gebeya — Security Hardening Migration
-- Fixes:
--   1. Locks public.seller_profiles SELECT to owner + admins only (prevents
--      anon/public reads of contact_email, contact_phone, verification_doc_path,
--      and raw bio metadata). Storefront continues using public.seller_public.
--   2. Restores admin-role block in apply_for_seller() (regressed in 013) and
--      locks contact_email to the caller's verified profiles.email server-side.
--   3. Prevents a single seller from updating/cancelling a shared multi-seller
--      order in update_order_status().
--   4. Adds get_seller_order_seller_counts() helper so the UI can show when an
--      order is shared across multiple sellers.
--
-- Non-destructive, idempotent. Run after 013_production_hardening.sql and
-- 014_account_suspension_reason.sql.

-- ============================================================================
-- 1. Lock down public.seller_profiles SELECT (owner & active admins only)
-- ============================================================================
DROP POLICY IF EXISTS seller_profiles_select_public_own_or_admin ON public.seller_profiles;
DROP POLICY IF EXISTS seller_profiles_select_own_or_admin ON public.seller_profiles;

CREATE POLICY seller_profiles_select_own_or_admin
  ON public.seller_profiles
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_admin()
  );

REVOKE SELECT ON public.seller_profiles FROM anon;

-- Ensure public safe view remains accessible to anon & authenticated
CREATE OR REPLACE VIEW public.seller_public
WITH (security_invoker = false) AS
SELECT
  p.id,
  p.full_name,
  COALESCE(sp.campus_pickup_location, p.campus_location) AS campus_location,
  COALESCE(sp.store_name, NULLIF(p.full_name, ''), 'Campus Seller') AS store_name,
  NULLIF(trim(regexp_replace(COALESCE(sp.bio, ''), E'\\n?\\[[^\\]]*\\]\\s*$', '')), '') AS bio,
  COALESCE(sp.delivery_available, false) AS delivery_available
FROM public.profiles p
LEFT JOIN public.seller_profiles sp ON sp.user_id = p.id
WHERE p.role <> 'admin'
  AND p.seller_status = 'approved'
  AND p.account_status = 'active';

GRANT SELECT ON public.seller_public TO anon, authenticated;

-- ============================================================================
-- 2. Harden apply_for_seller(): block admins + lock contact_email to account
-- ============================================================================
DROP FUNCTION IF EXISTS public.apply_for_seller(text, text, text, boolean);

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
  v_verified_email text;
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

  IF v_profile.role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts cannot apply to become sellers.';
  END IF;

  IF v_profile.seller_status = 'pending' THEN
    RAISE EXCEPTION 'You already have a pending seller application.';
  END IF;

  IF v_profile.seller_status = 'approved' THEN
    RAISE EXCEPTION 'Your account is already an approved seller.';
  END IF;

  -- Always use the verified account email from profiles, ignoring spoofed input
  v_verified_email := NULLIF(trim(COALESCE(v_profile.email, '')), '');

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
    v_verified_email,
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

GRANT EXECUTE ON FUNCTION public.apply_for_seller(text, text, text, boolean, text, text, text, text, text) TO authenticated;

-- ============================================================================
-- 3. Guard update_order_status() against single sellers modifying shared orders
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_order_status(
  p_order_id uuid,
  p_new_status text
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_account_status text;
  v_is_admin boolean;
  v_is_order_seller boolean;
  v_seller_count integer;
  v_order public.orders;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT account_status INTO v_account_status
  FROM public.profiles
  WHERE id = v_uid;

  IF v_account_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Account is not active.';
  END IF;

  IF p_new_status NOT IN ('pending', 'confirmed', 'ready', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Unknown order status "%".', COALESCE(p_new_status, '');
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  v_is_admin := public.is_admin();

  SELECT
    bool_or(oi.seller_id = v_uid),
    count(DISTINCT oi.seller_id)::integer
  INTO v_is_order_seller, v_seller_count
  FROM public.order_items oi
  WHERE oi.order_id = p_order_id;

  v_is_order_seller := COALESCE(v_is_order_seller, false);
  v_seller_count := COALESCE(v_seller_count, 0);

  -- Authorization check
  IF v_is_admin THEN
    NULL;
  ELSIF v_is_order_seller AND public.is_approved_seller(v_uid) THEN
    IF v_seller_count > 1 THEN
      RAISE EXCEPTION 'This order contains items from multiple sellers. Only an administrator can update or cancel a shared order.';
    END IF;
  ELSIF v_order.buyer_id = v_uid THEN
    IF NOT (v_order.status = 'pending' AND p_new_status = 'cancelled') THEN
      RAISE EXCEPTION 'Only the seller or an administrator can set an order to "%".', p_new_status;
    END IF;
  ELSE
    RAISE EXCEPTION 'You are not authorized to update this order.';
  END IF;

  -- Transition check
  IF NOT public.is_valid_order_status_transition(v_order.status, p_new_status) THEN
    RAISE EXCEPTION 'Invalid order status transition from "%" to "%".', v_order.status, p_new_status;
  END IF;

  -- Apply update (trigger also enforces transition invariant)
  UPDATE public.orders
  SET status = p_new_status
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  -- Restore product stock atomically on cancellation (deterministic lock order)
  IF p_new_status = 'cancelled' THEN
    PERFORM 1
    FROM public.products p
    JOIN public.order_items oi ON oi.product_id = p.id
    WHERE oi.order_id = p_order_id
    ORDER BY p.id
    FOR UPDATE OF p;

    UPDATE public.products p
    SET stock_quantity = p.stock_quantity + agg.total_qty
    FROM (
      SELECT oi.product_id, sum(oi.quantity)::integer AS total_qty
      FROM public.order_items oi
      WHERE oi.order_id = p_order_id
      GROUP BY oi.product_id
    ) agg
    WHERE p.id = agg.product_id;
  END IF;

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_order_status(uuid, text) TO authenticated;

-- ============================================================================
-- 4. Helper RPC: distinct seller counts for the caller's incoming orders
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_seller_order_seller_counts()
RETURNS TABLE (
  order_id uuid,
  seller_count integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NOT public.is_approved_seller(v_uid) THEN
    RAISE EXCEPTION 'Approved seller privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    oi.order_id,
    count(DISTINCT oi.seller_id)::integer AS seller_count
  FROM public.order_items oi
  WHERE oi.order_id IN (
    SELECT DISTINCT mine.order_id
    FROM public.order_items mine
    WHERE mine.seller_id = v_uid
  )
  GROUP BY oi.order_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_seller_order_seller_counts() TO authenticated;
