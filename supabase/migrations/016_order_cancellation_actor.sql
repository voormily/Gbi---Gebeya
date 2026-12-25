-- GBI Gebeya — Order Cancellation Actor Tracking
-- Records who cancelled an order (buyer, seller, or admin) so buyers, sellers,
-- and admins can see whether a cancelled order was cancelled by the seller,
-- buyer, or an administrator.
--
-- Non-destructive, idempotent. Run after 015_security_hardening.sql.

-- ============================================================================
-- 1. Add cancellation audit columns to public.orders
-- ============================================================================
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancelled_by_role text,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS chk_orders_cancelled_by_role;
ALTER TABLE public.orders
  ADD CONSTRAINT chk_orders_cancelled_by_role
  CHECK (cancelled_by_role IS NULL OR cancelled_by_role IN ('buyer', 'seller', 'admin'));

-- ============================================================================
-- 2. Record cancellation actor in cancel_pending_order()
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cancel_pending_order(p_order_id uuid)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_account_status text;
  v_cancelled_by_role text;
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

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF v_order.buyer_id = v_uid THEN
    v_cancelled_by_role := 'buyer';
  ELSIF public.is_admin() THEN
    v_cancelled_by_role := 'admin';
  ELSE
    RAISE EXCEPTION 'You are not authorized to cancel this order.';
  END IF;

  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending orders can be cancelled.';
  END IF;

  UPDATE public.orders
  SET
    status = 'cancelled',
    cancelled_by = v_uid,
    cancelled_by_role = v_cancelled_by_role,
    cancelled_at = now()
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  -- Restore product stock atomically (deterministic lock order)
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

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_pending_order(uuid) TO authenticated;

-- ============================================================================
-- 3. Record cancellation actor in update_order_status()
--    Preserves shared multi-seller guard from 015_security_hardening.sql.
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
  v_cancelled_by_role text;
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
    cancelled_at = CASE WHEN p_new_status = 'cancelled' THEN now() ELSE cancelled_at END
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
-- 4. Expose cancelled_by_role in get_seller_order_items()
-- ============================================================================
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
