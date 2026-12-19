-- GBI Gebeya — Admin Dashboard Metrics RPC & Public Seller Profile Enrichment
-- Covers: GGB-66 (admin summary metrics), GGB-85 (store bio & delivery on public listings)
-- Run after 001_core_tables.sql .. 005_profile_avatars.sql.

-- ============================================================================
-- 1. Enrich public.seller_public view (GGB-85)
--    Keep existing columns in exact order (id, full_name, campus_location, store_name)
--    and append sanitized bio (strip internal [Type/Email/Phone/Doc] metadata line)
--    and delivery_available.
-- ============================================================================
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
WHERE p.seller_status = 'approved'
  AND p.account_status = 'active';

GRANT SELECT ON public.seller_public TO anon, authenticated;

-- ============================================================================
-- 2. Admin Dashboard Summary Metrics RPC (GGB-66)
--    Returns total users, pending/approved sellers, active products,
--    active categories, total orders, and recent orders (last 7 days).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_metrics()
RETURNS TABLE (
  total_users bigint,
  pending_sellers bigint,
  approved_sellers bigint,
  active_products bigint,
  active_categories bigint,
  total_orders bigint,
  recent_orders_7d bigint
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
    (SELECT count(*) FROM public.profiles)::bigint AS total_users,
    (SELECT count(*) FROM public.seller_profiles WHERE approval_status = 'pending')::bigint AS pending_sellers,
    (SELECT count(*) FROM public.seller_profiles WHERE approval_status = 'approved')::bigint AS approved_sellers,
    (SELECT count(*) FROM public.products WHERE status = 'active')::bigint AS active_products,
    (SELECT count(*) FROM public.categories WHERE is_active = true)::bigint AS active_categories,
    (SELECT count(*) FROM public.orders)::bigint AS total_orders,
    (SELECT count(*) FROM public.orders WHERE created_at >= now() - interval '7 days')::bigint AS recent_orders_7d;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_metrics() TO authenticated;
