-- GBI Gebeya — Account Suspension Reason, Ban/Reactivate RPC & Seller Activity Summary
-- Covers: GGB-27 (Account Suspension & Reactivation) + Admin Seller Activity Inspection
-- Non-destructive, idempotent migration. Run after 013_production_hardening.sql.

-- ============================================================================
-- 1. Add suspension audit columns to public.profiles
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS suspension_reason text,
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS suspended_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

-- ============================================================================
-- 2. Admin RPC: Suspend / Ban or Reactivate a non-admin account with reason
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_set_account_status(
  p_user_id uuid,
  p_status text,
  p_reason text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_clean_reason text := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_target public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user ID is required.';
  END IF;

  IF p_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'Account status must be "active" or "suspended".';
  END IF;

  IF p_user_id = v_admin_id THEN
    RAISE EXCEPTION 'Administrators cannot suspend or modify their own account status.';
  END IF;

  SELECT * INTO v_target
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found.';
  END IF;

  IF v_target.role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts cannot be suspended.';
  END IF;

  IF p_status = 'suspended' AND (v_clean_reason IS NULL OR char_length(v_clean_reason) < 3) THEN
    RAISE EXCEPTION 'A suspension reason of at least 3 characters is required.';
  END IF;

  UPDATE public.profiles
  SET
    account_status = p_status,
    suspension_reason = CASE WHEN p_status = 'suspended' THEN v_clean_reason ELSE NULL END,
    suspended_at = CASE WHEN p_status = 'suspended' THEN now() ELSE NULL END,
    suspended_by = CASE WHEN p_status = 'suspended' THEN v_admin_id ELSE NULL END
  WHERE id = p_user_id
  RETURNING * INTO v_target;

  RETURN v_target;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_account_status(uuid, text, text) TO authenticated;

-- ============================================================================
-- 3. Admin RPC: Per-seller activity summary (listings, orders, revenue)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_seller_activity_summary()
RETURNS TABLE (
  seller_id uuid,
  total_products bigint,
  active_products bigint,
  distinct_orders bigint,
  pending_orders bigint,
  completed_orders bigint,
  cancelled_orders bigint,
  gross_revenue numeric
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
  WITH product_stats AS (
    SELECT
      p.seller_id,
      count(*)::bigint AS total_products,
      count(*) FILTER (WHERE p.status = 'active')::bigint AS active_products
    FROM public.products p
    GROUP BY p.seller_id
  ),
  order_stats AS (
    SELECT
      oi.seller_id,
      count(DISTINCT oi.order_id)::bigint AS distinct_orders,
      count(DISTINCT oi.order_id) FILTER (WHERE o.status = 'pending')::bigint AS pending_orders,
      count(DISTINCT oi.order_id) FILTER (WHERE o.status = 'completed')::bigint AS completed_orders,
      count(DISTINCT oi.order_id) FILTER (WHERE o.status = 'cancelled')::bigint AS cancelled_orders,
      COALESCE(sum(oi.unit_price_at_purchase * oi.quantity) FILTER (WHERE o.status <> 'cancelled'), 0)::numeric AS gross_revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    GROUP BY oi.seller_id
  ),
  all_sellers AS (
    SELECT sp.user_id AS seller_id FROM public.seller_profiles sp
    UNION
    SELECT ps.seller_id FROM product_stats ps
    UNION
    SELECT os.seller_id FROM order_stats os
  )
  SELECT
    s.seller_id,
    COALESCE(ps.total_products, 0)::bigint AS total_products,
    COALESCE(ps.active_products, 0)::bigint AS active_products,
    COALESCE(os.distinct_orders, 0)::bigint AS distinct_orders,
    COALESCE(os.pending_orders, 0)::bigint AS pending_orders,
    COALESCE(os.completed_orders, 0)::bigint AS completed_orders,
    COALESCE(os.cancelled_orders, 0)::bigint AS cancelled_orders,
    COALESCE(os.gross_revenue, 0)::numeric AS gross_revenue
  FROM all_sellers s
  LEFT JOIN product_stats ps ON ps.seller_id = s.seller_id
  LEFT JOIN order_stats os ON os.seller_id = s.seller_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_seller_activity_summary() TO authenticated;
