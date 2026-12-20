-- GBI Gebeya  Decouple Administrator Accounts from Buyer/Seller Flows
-- Ensures administrator accounts are dedicated platform-management accounts
-- and cannot add to cart, place orders, apply as sellers, or sell listings.
-- Run after 001_core_tables.sql .. 007_order_status_state_machine.sql.

-- ============================================================================
-- 1. Exclude admins from approved-seller checks & public seller directory
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_approved_seller(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = target_user_id
      AND role <> 'admin'
      AND seller_status = 'approved'
      AND account_status = 'active'
  );
$$;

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
-- 2. Block admins from cart_items and own seller_profiles updates
-- ============================================================================
DROP POLICY IF EXISTS cart_items_own_all ON public.cart_items;
CREATE POLICY cart_items_own_all
  ON public.cart_items
  FOR ALL
  TO authenticated
  USING (
    auth.uid() = user_id
    AND public.current_account_status() = 'active'
    AND NOT public.is_admin()
  )
  WITH CHECK (
    auth.uid() = user_id
    AND public.current_account_status() = 'active'
    AND NOT public.is_admin()
  );

DROP POLICY IF EXISTS seller_profiles_update_own_store ON public.seller_profiles;
CREATE POLICY seller_profiles_update_own_store
  ON public.seller_profiles
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND approval_status = 'approved'
    AND NOT public.is_admin()
  )
  WITH CHECK (
    auth.uid() = user_id
    AND approval_status = 'approved'
    AND NOT public.is_admin()
  );

-- ============================================================================
-- 3. Guard apply_for_seller() and review_seller() against admin accounts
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

  IF v_profile.role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts cannot apply to become sellers.';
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
  v_target_role text;
  v_result public.seller_profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  SELECT role INTO v_target_role
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  IF p_approve AND v_target_role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts cannot be approved as sellers.';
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

-- ============================================================================
-- 4. Guard place_order() so admin accounts cannot purchase items
-- ============================================================================
CREATE OR REPLACE FUNCTION public.place_order(
  p_fulfillment_method text,
  p_meetup_location text,
  p_contact_phone text,
  p_note text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer_id uuid := auth.uid();
  v_role text;
  v_account_status text;
  v_total numeric(10, 2) := 0;
  v_order_id uuid;
  v_item_count integer := 0;
  v_row record;
BEGIN
  IF v_buyer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.';
  END IF;

  SELECT role, account_status INTO v_role, v_account_status
  FROM public.profiles
  WHERE id = v_buyer_id;

  IF v_account_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Account is not active.';
  END IF;

  IF v_role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts cannot place orders.';
  END IF;

  IF p_fulfillment_method NOT IN ('campus_pickup', 'seller_delivery') THEN
    RAISE EXCEPTION 'Invalid fulfillment method.';
  END IF;

  IF char_length(trim(COALESCE(p_meetup_location, ''))) < 2 THEN
    RAISE EXCEPTION 'Meetup or campus location is required.';
  END IF;

  IF char_length(trim(COALESCE(p_contact_phone, ''))) < 7 THEN
    RAISE EXCEPTION 'A valid contact phone number is required.';
  END IF;

  -- Lock cart rows and referenced products in deterministic ID order to prevent races
  FOR v_row IN
    SELECT
      ci.product_id,
      ci.quantity,
      p.title,
      p.price,
      p.stock_quantity,
      p.status,
      p.seller_id,
      p.campus_pickup_available,
      p.seller_delivery_available,
      sp.seller_status,
      sp.account_status AS seller_account_status
    FROM public.cart_items ci
    JOIN public.products p ON p.id = ci.product_id
    JOIN public.profiles sp ON sp.id = p.seller_id
    WHERE ci.user_id = v_buyer_id
    ORDER BY p.id
    FOR UPDATE OF p
  LOOP
    v_item_count := v_item_count + 1;

    IF v_row.status <> 'active' THEN
      RAISE EXCEPTION 'Product "%" is no longer available.', v_row.title;
    END IF;

    IF v_row.seller_status <> 'approved' OR v_row.seller_account_status <> 'active' THEN
      RAISE EXCEPTION 'Seller for "%" is no longer active.', v_row.title;
    END IF;

    IF p_fulfillment_method = 'campus_pickup' AND NOT v_row.campus_pickup_available THEN
      RAISE EXCEPTION 'Product "%" does not support campus pickup.', v_row.title;
    END IF;

    IF p_fulfillment_method = 'seller_delivery' AND NOT v_row.seller_delivery_available THEN
      RAISE EXCEPTION 'Product "%" does not support seller delivery.', v_row.title;
    END IF;

    IF v_row.stock_quantity < v_row.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for "%". Available: %, requested: %.',
        v_row.title, v_row.stock_quantity, v_row.quantity;
    END IF;

    v_total := v_total + (v_row.price * v_row.quantity);
  END LOOP;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'Your shopping cart is empty.';
  END IF;

  INSERT INTO public.orders (
    buyer_id,
    total_amount,
    fulfillment_method,
    meetup_location,
    contact_phone,
    note,
    status
  )
  VALUES (
    v_buyer_id,
    v_total,
    p_fulfillment_method,
    trim(p_meetup_location),
    trim(p_contact_phone),
    NULLIF(trim(COALESCE(p_note, '')), ''),
    'pending'
  )
  RETURNING id INTO v_order_id;

  INSERT INTO public.order_items (
    order_id,
    product_id,
    seller_id,
    product_title_snapshot,
    unit_price_at_purchase,
    quantity
  )
  SELECT
    v_order_id,
    ci.product_id,
    p.seller_id,
    p.title,
    p.price,
    ci.quantity
  FROM public.cart_items ci
  JOIN public.products p ON p.id = ci.product_id
  WHERE ci.user_id = v_buyer_id;

  UPDATE public.products p
  SET stock_quantity = p.stock_quantity - ci.quantity
  FROM public.cart_items ci
  WHERE ci.user_id = v_buyer_id
    AND ci.product_id = p.id;

  DELETE FROM public.cart_items
  WHERE user_id = v_buyer_id;

  RETURN v_order_id;
END;
$$;
