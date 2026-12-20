-- GBI Gebeya  Order Status State Machine & Atomic Cancellation Handling
-- Covers: GGB-64
-- Run after 001_core_tables.sql .. 006_admin_metrics_and_seller_public.sql.
--
-- Valid transitions:
--   pending   -> confirmed | cancelled
--   confirmed -> ready
--   ready     -> completed
--   completed -> (terminal)
--   cancelled -> (terminal)

-- ============================================================================
-- 1. Pure Transition Validator Helper
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_valid_order_status_transition(
  p_from text,
  p_to text
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_from = 'pending'   AND p_to IN ('confirmed', 'cancelled') THEN true
    WHEN p_from = 'confirmed' AND p_to = 'ready'                     THEN true
    WHEN p_from = 'ready'     AND p_to = 'completed'                 THEN true
    ELSE false
  END;
$$;

-- ============================================================================
-- 2. Trigger Guard on public.orders.status
--    Rejects invalid status transitions even on direct SQL / RPC updates.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.enforce_order_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_valid_order_status_transition(OLD.status, NEW.status) THEN
    RAISE EXCEPTION 'Invalid order status transition from "%" to "%".', OLD.status, NEW.status;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_enforce_status_transition ON public.orders;
CREATE TRIGGER trg_orders_enforce_status_transition
  BEFORE UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_status_transition();

-- ============================================================================
-- 3. Order Status Update RPC (GGB-64)
--    - Admin: any valid transition.
--    - Approved seller with an item in the order: any valid transition.
--    - Buyer: only pending -> cancelled.
--    - Cancelling restores product stock atomically (ordered row locks).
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

  SELECT EXISTS (
    SELECT 1
    FROM public.order_items oi
    WHERE oi.order_id = p_order_id
      AND oi.seller_id = v_uid
  ) INTO v_is_order_seller;

  -- Authorization check
  IF v_is_admin THEN
    NULL;
  ELSIF v_is_order_seller AND public.is_approved_seller(v_uid) THEN
    NULL;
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

GRANT EXECUTE ON FUNCTION public.is_valid_order_status_transition(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_order_status(uuid, text) TO authenticated;
