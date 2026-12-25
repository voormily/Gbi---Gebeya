-- GBI Gebeya — Restrict Admin from Cancelling / Modifying Single-Seller Orders
--
-- Keeps /admin/orders read-only for seller-owned orders while preserving the ability
-- to resolve shared multi-seller orders (v_seller_count > 1) that individual sellers
-- are blocked from modifying.
--
-- Non-destructive, idempotent. Run after 017_features_batch.sql.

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
    IF v_seller_count <= 1 THEN
      RAISE EXCEPTION 'Administrators cannot update or cancel a single-seller order.';
    END IF;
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
