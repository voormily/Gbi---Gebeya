-- GBI Gebeya — Category Cover Images, Seller Cancellation Reasons,
-- One-Time Ban Appeals & Privacy-Minimized Admin Account Directory
--
-- Covers:
--   1. category-images storage bucket (admin upload, public read) + categories.image_url check
--   2. public.orders.cancellation_reason + update_order_status() & get_seller_order_items()
--   3. public.ban_appeals table + one-time submit_ban_appeal() & admin_review_ban_appeal() RPCs
--   4. admin_list_registered_accounts() RPC (name, email, avatar, role, status only)
--
-- Non-destructive, idempotent. Run after 016_order_cancellation_actor.sql.

-- ============================================================================
-- 1. Category cover images bucket & policies
-- ============================================================================
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS image_url text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'category-images',
  'category-images',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS category_images_public_read ON storage.objects;
CREATE POLICY category_images_public_read
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'category-images');

DROP POLICY IF EXISTS category_images_admin_insert ON storage.objects;
CREATE POLICY category_images_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'category-images'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS category_images_admin_update ON storage.objects;
CREATE POLICY category_images_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'category-images'
    AND public.is_admin()
  )
  WITH CHECK (
    bucket_id = 'category-images'
    AND public.is_admin()
  );

DROP POLICY IF EXISTS category_images_admin_delete ON storage.objects;
CREATE POLICY category_images_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'category-images'
    AND public.is_admin()
  );

-- ============================================================================
-- 2. Order cancellation reason column + updated RPCs
-- ============================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cancellation_reason text;

DROP FUNCTION IF EXISTS public.update_order_status(uuid, text);
DROP FUNCTION IF EXISTS public.update_order_status(uuid, text, text);

CREATE OR REPLACE FUNCTION public.update_order_status(
  p_order_id uuid,
  p_new_status text,
  p_cancellation_reason text DEFAULT NULL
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
  v_cancelled_by_role text;
  v_clean_reason text := NULLIF(trim(COALESCE(p_cancellation_reason, '')), '');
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

  -- Authorization check & determine actor role
  IF v_is_admin THEN
    v_cancelled_by_role := 'admin';
  ELSIF v_is_order_seller AND public.is_approved_seller(v_uid) THEN
    IF v_seller_count > 1 THEN
      RAISE EXCEPTION 'This order contains items from multiple sellers. Only an administrator can update or cancel a shared order.';
    END IF;
    v_cancelled_by_role := 'seller';
  ELSIF v_order.buyer_id = v_uid THEN
    IF NOT (v_order.status = 'pending' AND p_new_status = 'cancelled') THEN
      RAISE EXCEPTION 'Only the seller or an administrator can set an order to "%".', p_new_status;
    END IF;
    v_cancelled_by_role := 'buyer';
  ELSE
    RAISE EXCEPTION 'You are not authorized to update this order.';
  END IF;

  -- Require a short reason when a seller cancels an order
  IF p_new_status = 'cancelled' AND v_cancelled_by_role = 'seller' THEN
    IF v_clean_reason IS NULL OR char_length(v_clean_reason) < 3 THEN
      RAISE EXCEPTION 'Please provide a cancellation reason of at least 3 characters.';
    END IF;
  END IF;

  -- Transition check
  IF NOT public.is_valid_order_status_transition(v_order.status, p_new_status) THEN
    RAISE EXCEPTION 'Invalid order status transition from "%" to "%".', v_order.status, p_new_status;
  END IF;

  -- Apply update (trigger also enforces transition invariant)
  UPDATE public.orders
  SET
    status = p_new_status,
    cancelled_by = CASE WHEN p_new_status = 'cancelled' THEN v_uid ELSE cancelled_by END,
    cancelled_by_role = CASE WHEN p_new_status = 'cancelled' THEN v_cancelled_by_role ELSE cancelled_by_role END,
    cancelled_at = CASE WHEN p_new_status = 'cancelled' THEN now() ELSE cancelled_at END,
    cancellation_reason = CASE WHEN p_new_status = 'cancelled' THEN v_clean_reason ELSE cancellation_reason END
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

GRANT EXECUTE ON FUNCTION public.update_order_status(uuid, text, text) TO authenticated;

-- Expose cancellation_reason in get_seller_order_items()
DROP FUNCTION IF EXISTS public.get_seller_order_items();

CREATE OR REPLACE FUNCTION public.get_seller_order_items()
RETURNS TABLE (
  order_item_id uuid,
  order_id uuid,
  product_id uuid,
  product_title_snapshot text,
  unit_price_at_purchase numeric,
  quantity integer,
  order_status text,
  cancelled_by_role text,
  cancellation_reason text,
  fulfillment_method text,
  meetup_location text,
  contact_phone text,
  note text,
  buyer_name text,
  ordered_at timestamptz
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
    oi.id AS order_item_id,
    o.id AS order_id,
    oi.product_id,
    oi.product_title_snapshot,
    oi.unit_price_at_purchase,
    oi.quantity,
    o.status AS order_status,
    o.cancelled_by_role,
    o.cancellation_reason,
    o.fulfillment_method,
    o.meetup_location,
    o.contact_phone,
    o.note,
    NULLIF(bp.full_name, '') AS buyer_name,
    o.created_at AS ordered_at
  FROM public.order_items oi
  JOIN public.orders o ON o.id = oi.order_id
  JOIN public.profiles bp ON bp.id = o.buyer_id
  WHERE oi.seller_id = v_uid
  ORDER BY o.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_seller_order_items() TO authenticated;

-- ============================================================================
-- 3. One-time Ban Appeals table & RPCs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ban_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  suspension_reason_snapshot text,
  message text NOT NULL CHECK (char_length(trim(message)) >= 10),
  status text NOT NULL DEFAULT 'received'
    CHECK (status IN ('received', 'under_review', 'approved', 'rejected')),
  admin_note text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ban_appeals_one_per_user
  ON public.ban_appeals (user_id);

DROP TRIGGER IF EXISTS trg_ban_appeals_updated_at ON public.ban_appeals;
CREATE TRIGGER trg_ban_appeals_updated_at
  BEFORE UPDATE ON public.ban_appeals
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.ban_appeals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ban_appeals_select_own_or_admin ON public.ban_appeals;
CREATE POLICY ban_appeals_select_own_or_admin
  ON public.ban_appeals
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

REVOKE INSERT, UPDATE, DELETE ON public.ban_appeals FROM anon, authenticated;
GRANT SELECT ON public.ban_appeals TO authenticated;

-- Banned user submits their single allowed appeal
CREATE OR REPLACE FUNCTION public.submit_ban_appeal(p_message text)
RETURNS public.ban_appeals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_clean_msg text := NULLIF(trim(COALESCE(p_message, '')), '');
  v_appeal public.ban_appeals;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF v_clean_msg IS NULL OR char_length(v_clean_msg) < 10 THEN
    RAISE EXCEPTION 'Please write an appeal message of at least 10 characters.';
  END IF;

  IF char_length(v_clean_msg) > 1000 THEN
    RAISE EXCEPTION 'Appeal message must be 1000 characters or fewer.';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  IF v_profile.account_status IS DISTINCT FROM 'suspended' THEN
    RAISE EXCEPTION 'Only banned accounts can submit an appeal.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.ban_appeals WHERE user_id = v_uid) THEN
    RAISE EXCEPTION 'You have already submitted an appeal. Each banned account may only appeal once.';
  END IF;

  INSERT INTO public.ban_appeals (
    user_id,
    suspension_reason_snapshot,
    message,
    status
  )
  VALUES (
    v_uid,
    v_profile.suspension_reason,
    v_clean_msg,
    'received'
  )
  RETURNING * INTO v_appeal;

  RETURN v_appeal;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_ban_appeal(text) TO authenticated;

-- Admin updates appeal status (under_review / approved -> reactivate / rejected)
CREATE OR REPLACE FUNCTION public.admin_review_ban_appeal(
  p_appeal_id uuid,
  p_status text,
  p_admin_note text DEFAULT NULL
)
RETURNS public.ban_appeals
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_clean_note text := NULLIF(trim(COALESCE(p_admin_note, '')), '');
  v_appeal public.ban_appeals;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  IF p_status NOT IN ('received', 'under_review', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid appeal status "%".', COALESCE(p_status, '');
  END IF;

  SELECT * INTO v_appeal
  FROM public.ban_appeals
  WHERE id = p_appeal_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appeal not found.';
  END IF;

  UPDATE public.ban_appeals
  SET
    status = p_status,
    admin_note = COALESCE(v_clean_note, admin_note),
    reviewed_by = v_admin_id,
    reviewed_at = now()
  WHERE id = p_appeal_id
  RETURNING * INTO v_appeal;

  -- Returning / approving an appeal reactivates the account automatically
  IF p_status = 'approved' THEN
    UPDATE public.profiles
    SET
      account_status = 'active',
      suspension_reason = NULL,
      suspended_at = NULL,
      suspended_by = NULL
    WHERE id = v_appeal.user_id
      AND role <> 'admin';
  END IF;

  RETURN v_appeal;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_review_ban_appeal(uuid, text, text) TO authenticated;

-- ============================================================================
-- 4. Privacy-minimized admin RPC to list registered accounts
--    Exposes ONLY id, full_name, email, profile_image_url, role, account_status,
--    and created_at (omits phone numbers, addresses, and private metadata).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_list_registered_accounts()
RETURNS TABLE (
  id uuid,
  full_name text,
  email text,
  profile_image_url text,
  role text,
  account_status text,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.full_name,
    p.email,
    p.profile_image_url,
    p.role,
    p.account_status,
    p.created_at
  FROM public.profiles p
  ORDER BY p.created_at DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_registered_accounts() TO authenticated;
