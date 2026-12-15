-- GBI Gebeya — Shopping Cart, Orders, Atomic Checkout & Seller Order Views
-- Covers: GGB-54, GGB-57, GGB-59, GGB-60, GGB-61, GGB-62, GGB-63, GGB-98, GGB-101, GGB-102
-- Run after 001_core_tables.sql, 002_core_rls.sql, and 003_seller_and_storage.sql.

-- ============================================================================
-- 1. public.cart_items (GGB-59)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_cart_items_user_id ON public.cart_items (user_id);

DROP TRIGGER IF EXISTS trg_cart_items_updated_at ON public.cart_items;
CREATE TRIGGER trg_cart_items_updated_at
  BEFORE UPDATE ON public.cart_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cart_items_own_all ON public.cart_items;
CREATE POLICY cart_items_own_all
  ON public.cart_items
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id AND public.current_account_status() = 'active')
  WITH CHECK (auth.uid() = user_id AND public.current_account_status() = 'active');

-- ============================================================================
-- 2. public.orders & public.order_items (GGB-60)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  total_amount numeric(10, 2) NOT NULL CHECK (total_amount >= 0),
  fulfillment_method text NOT NULL
    CHECK (fulfillment_method IN ('campus_pickup', 'seller_delivery')),
  meetup_location text NOT NULL CHECK (char_length(trim(meetup_location)) >= 2),
  contact_phone text NOT NULL CHECK (char_length(trim(contact_phone)) >= 7),
  note text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'ready', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_id_created ON public.orders (buyer_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  product_title_snapshot text NOT NULL,
  unit_price_at_purchase numeric(10, 2) NOT NULL CHECK (unit_price_at_purchase > 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_seller_id ON public.order_items (seller_id);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS orders_select_buyer_or_admin ON public.orders;
CREATE POLICY orders_select_buyer_or_admin
  ON public.orders
  FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_id OR public.is_admin());

DROP POLICY IF EXISTS order_items_select_buyer_seller_or_admin ON public.order_items;
CREATE POLICY order_items_select_buyer_seller_or_admin
  ON public.order_items
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = seller_id
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.buyer_id = auth.uid()
    )
    OR public.is_admin()
  );

-- ============================================================================
-- 3. Transactional Checkout RPC (GGB-54, GGB-61, GGB-62, GGB-63, GGB-101, GGB-102)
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
  v_account_status text;
  v_total numeric(10, 2) := 0;
  v_order_id uuid;
  v_item_count integer := 0;
  v_row record;
BEGIN
  IF v_buyer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order.';
  END IF;

  SELECT account_status INTO v_account_status
  FROM public.profiles
  WHERE id = v_buyer_id;

  IF v_account_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Account is not active.';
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

-- ============================================================================
-- 4. Buyer Order Cancellation RPC (GGB-57)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cancel_pending_order(p_order_id uuid)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.orders;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.';
  END IF;

  IF v_order.buyer_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'You are not authorized to cancel this order.';
  END IF;

  IF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending orders can be cancelled.';
  END IF;

  UPDATE public.orders
  SET status = 'cancelled'
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  UPDATE public.products p
  SET stock_quantity = p.stock_quantity + oi.quantity
  FROM public.order_items oi
  WHERE oi.order_id = p_order_id
    AND oi.product_id = p.id;

  RETURN v_order;
END;
$$;

-- ============================================================================
-- 5. Seller Incoming Order Items RPC (GGB-92 / GGB-98 MVP Order Viewing)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_seller_order_items()
RETURNS TABLE (
  order_item_id uuid,
  order_id uuid,
  product_id uuid,
  product_title_snapshot text,
  unit_price_at_purchase numeric,
  quantity integer,
  order_status text,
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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT SELECT ON public.orders TO authenticated;
GRANT SELECT ON public.order_items TO authenticated;

GRANT EXECUTE ON FUNCTION public.place_order(text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_pending_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_seller_order_items() TO authenticated;
