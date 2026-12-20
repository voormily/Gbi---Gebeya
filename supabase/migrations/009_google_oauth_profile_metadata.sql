-- GBI Gebeya  Support Google OAuth metadata in handle_new_user()
-- Non-destructive update: falls back to `name` when `full_name` is absent
-- and populates profile_image_url from `avatar_url` / `picture` if provided.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    profile_image_url,
    role,
    seller_status,
    account_status
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
      ''
    ),
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
      NULLIF(trim(NEW.raw_user_meta_data ->> 'picture'), '')
    ),
    'buyer',
    'none',
    'active'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;
