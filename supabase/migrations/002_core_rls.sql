-- GBI Gebeya — Day 1 Core Row Level Security (RLS) Migration (GGB-29, GGB-46, GGB-45)
-- Enforces role-based access control at the PostgreSQL layer.

-- ============================================================================
-- 1. Security-Definer Helper Functions (prevent RLS recursion)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND account_status = 'active'
  );
$$;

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
      AND seller_status = 'approved'
      AND account_status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_seller_status()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT seller_status FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_account_status()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT account_status FROM public.profiles WHERE id = auth.uid();
$$;

-- Safe public view of approved sellers (never exposes email or phone publicly)
CREATE OR REPLACE VIEW public.seller_public
WITH (security_invoker = false) AS
SELECT
  id,
  full_name,
  campus_location
FROM public.profiles
WHERE seller_status = 'approved'
  AND account_status = 'active';

GRANT SELECT ON public.seller_public TO anon, authenticated;

-- ============================================================================
-- 2. RLS on public.profiles
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_admin());

-- Prevent client role, seller_status, or account_status self-escalation.
DROP POLICY IF EXISTS profiles_update_own_safe ON public.profiles;
CREATE POLICY profiles_update_own_safe
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id AND account_status = 'active')
  WITH CHECK (
    auth.uid() = id
    AND role = public.current_user_role()
    AND seller_status = public.current_seller_status()
    AND account_status = public.current_account_status()
  );

DROP POLICY IF EXISTS profiles_admin_update_all ON public.profiles;
CREATE POLICY profiles_admin_update_all
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ============================================================================
-- 3. RLS on public.categories
-- ============================================================================
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS categories_select_active_or_admin ON public.categories;
CREATE POLICY categories_select_active_or_admin
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS categories_admin_insert ON public.categories;
CREATE POLICY categories_admin_insert
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS categories_admin_update ON public.categories;
CREATE POLICY categories_admin_update
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS categories_admin_delete ON public.categories;
CREATE POLICY categories_admin_delete
  ON public.categories
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 4. RLS on public.products
--    Pending/rejected sellers cannot publish publicly visible products.
-- ============================================================================
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS products_select_public_owner_or_admin ON public.products;
CREATE POLICY products_select_public_owner_or_admin
  ON public.products
  FOR SELECT
  TO anon, authenticated
  USING (
    (status = 'active' AND public.is_approved_seller(seller_id))
    OR auth.uid() = seller_id
    OR public.is_admin()
  );

DROP POLICY IF EXISTS products_insert_approved_seller ON public.products;
CREATE POLICY products_insert_approved_seller
  ON public.products
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = seller_id
    AND public.is_approved_seller(auth.uid())
    AND status IN ('active', 'inactive')
  );

DROP POLICY IF EXISTS products_update_owner_or_admin ON public.products;
CREATE POLICY products_update_owner_or_admin
  ON public.products
  FOR UPDATE
  TO authenticated
  USING (
    (auth.uid() = seller_id AND public.is_approved_seller(auth.uid()) AND status <> 'moderated')
    OR public.is_admin()
  )
  WITH CHECK (
    (auth.uid() = seller_id AND public.is_approved_seller(auth.uid()) AND status IN ('active', 'inactive'))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS products_delete_owner_or_admin ON public.products;
CREATE POLICY products_delete_owner_or_admin
  ON public.products
  FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = seller_id AND public.is_approved_seller(auth.uid()))
    OR public.is_admin()
  );

-- ============================================================================
-- 5. Least-Privilege Table Grants for PostgREST (anon & authenticated)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.categories TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT SELECT ON public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.products TO authenticated;
