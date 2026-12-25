-- GBI Gebeya — Buyer Reports for Inappropriate Listings / Sellers
--
-- Adds:
--   1. public.seller_reports table with anti-spam partial unique index (one open/under_review
--      report per buyer per listing) and least-privilege RLS (read own or admin; writes via RPC).
--   2. submit_seller_report() RPC — derives seller_id server-side from products, blocks self-reports
--      and admin reports, and never auto-bans sellers.
--   3. admin_review_seller_report() RPC — supports under_review, dismiss, hide_listing
--      (sets products.status = 'moderated'), and ban_seller (suspends non-admin seller with reason).
--
-- Non-destructive, idempotent. Run after 017_features_batch.sql.

-- ============================================================================
-- 1. public.seller_reports table & RLS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.seller_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_title_snapshot text,
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 3),
  details text,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'under_review', 'dismissed', 'action_taken')),
  action_taken text
    CHECK (action_taken IS NULL OR action_taken IN ('listing_hidden', 'seller_banned')),
  admin_note text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Prevent duplicate open/under_review reports from the same buyer on the same listing.
CREATE UNIQUE INDEX IF NOT EXISTS idx_seller_reports_unique_open
  ON public.seller_reports (reporter_id, product_id)
  WHERE status IN ('open', 'under_review') AND product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_seller_reports_status_created
  ON public.seller_reports (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_seller_reports_updated_at ON public.seller_reports;
CREATE TRIGGER trg_seller_reports_updated_at
  BEFORE UPDATE ON public.seller_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.seller_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS seller_reports_select_own_or_admin ON public.seller_reports;
CREATE POLICY seller_reports_select_own_or_admin
  ON public.seller_reports
  FOR SELECT
  TO authenticated
  USING (auth.uid() = reporter_id OR public.is_admin());

REVOKE INSERT, UPDATE, DELETE ON public.seller_reports FROM anon, authenticated;
GRANT SELECT ON public.seller_reports TO authenticated;

-- ============================================================================
-- 2. Buyer RPC: Submit a report against a listing / seller
-- ============================================================================
CREATE OR REPLACE FUNCTION public.submit_seller_report(
  p_product_id uuid,
  p_reason text,
  p_details text DEFAULT NULL
)
RETURNS public.seller_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_reporter public.profiles;
  v_product public.products;
  v_clean_reason text := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_clean_details text := NULLIF(trim(COALESCE(p_details, '')), '');
  v_report public.seller_reports;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Please sign in to report a listing.';
  END IF;

  IF p_product_id IS NULL THEN
    RAISE EXCEPTION 'Product ID is required.';
  END IF;

  IF v_clean_reason IS NULL OR char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'Please select or enter a report reason.';
  END IF;

  IF v_clean_details IS NOT NULL AND char_length(v_clean_details) > 1000 THEN
    RAISE EXCEPTION 'Report details must be 1000 characters or fewer.';
  END IF;

  SELECT * INTO v_reporter
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND OR v_reporter.account_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Active account required to submit a report.';
  END IF;

  IF v_reporter.role = 'admin' THEN
    RAISE EXCEPTION 'Administrator accounts do not need to submit buyer reports.';
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE id = p_product_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found.';
  END IF;

  IF v_product.seller_id = v_uid THEN
    RAISE EXCEPTION 'You cannot report your own listing.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.seller_reports
    WHERE reporter_id = v_uid
      AND product_id = p_product_id
      AND status IN ('open', 'under_review')
  ) THEN
    RAISE EXCEPTION 'You already have an open report for this listing.';
  END IF;

  INSERT INTO public.seller_reports (
    reporter_id,
    seller_id,
    product_id,
    product_title_snapshot,
    reason,
    details,
    status
  )
  VALUES (
    v_uid,
    v_product.seller_id,
    v_product.id,
    v_product.title,
    v_clean_reason,
    v_clean_details,
    'open'
  )
  RETURNING * INTO v_report;

  RETURN v_report;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_seller_report(uuid, text, text) TO authenticated;

-- ============================================================================
-- 3. Admin RPC: Review a report (under_review / dismiss / hide_listing / ban_seller)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.admin_review_seller_report(
  p_report_id uuid,
  p_action text,
  p_admin_note text DEFAULT NULL
)
RETURNS public.seller_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id uuid := auth.uid();
  v_clean_note text := NULLIF(trim(COALESCE(p_admin_note, '')), '');
  v_report public.seller_reports;
  v_ban_reason text;
  v_seller_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator privileges required.';
  END IF;

  IF p_action NOT IN ('under_review', 'dismiss', 'hide_listing', 'ban_seller') THEN
    RAISE EXCEPTION 'Invalid review action "%".', COALESCE(p_action, '');
  END IF;

  SELECT * INTO v_report
  FROM public.seller_reports
  WHERE id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.';
  END IF;

  IF p_action = 'under_review' THEN
    UPDATE public.seller_reports
    SET
      status = 'under_review',
      admin_note = COALESCE(v_clean_note, admin_note),
      reviewed_by = v_admin_id,
      reviewed_at = now()
    WHERE id = p_report_id
    RETURNING * INTO v_report;

  ELSIF p_action = 'dismiss' THEN
    UPDATE public.seller_reports
    SET
      status = 'dismissed',
      action_taken = NULL,
      admin_note = COALESCE(v_clean_note, admin_note),
      reviewed_by = v_admin_id,
      reviewed_at = now()
    WHERE id = p_report_id
    RETURNING * INTO v_report;

  ELSIF p_action = 'hide_listing' THEN
    IF v_report.product_id IS NULL THEN
      RAISE EXCEPTION 'The reported listing no longer exists.';
    END IF;

    UPDATE public.products
    SET status = 'moderated'
    WHERE id = v_report.product_id;

    UPDATE public.seller_reports
    SET
      status = 'action_taken',
      action_taken = 'listing_hidden',
      admin_note = COALESCE(v_clean_note, 'Listing hidden due to reported violation.'),
      reviewed_by = v_admin_id,
      reviewed_at = now()
    WHERE id = p_report_id
    RETURNING * INTO v_report;

  ELSIF p_action = 'ban_seller' THEN
    SELECT role INTO v_seller_role
    FROM public.profiles
    WHERE id = v_report.seller_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Reported seller profile not found.';
    END IF;

    IF v_seller_role = 'admin' THEN
      RAISE EXCEPTION 'Administrator accounts cannot be banned.';
    END IF;

    v_ban_reason := COALESCE(v_clean_note, 'Inappropriate listing: ' || v_report.reason);

    UPDATE public.profiles
    SET
      account_status = 'suspended',
      suspension_reason = v_ban_reason,
      suspended_at = now(),
      suspended_by = v_admin_id
    WHERE id = v_report.seller_id;

    UPDATE public.seller_reports
    SET
      status = 'action_taken',
      action_taken = 'seller_banned',
      admin_note = v_ban_reason,
      reviewed_by = v_admin_id,
      reviewed_at = now()
    WHERE id = p_report_id
    RETURNING * INTO v_report;
  END IF;

  RETURN v_report;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_review_seller_report(uuid, text, text) TO authenticated;
