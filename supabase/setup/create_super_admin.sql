-- ============================================================
-- GSFC SmartPark — Super Admin provisioning (run once, protected)
-- ============================================================
-- The initial Super Admin is created securely — there is NO public
-- Super Admin registration.
--
-- Option A — Environment-based provisioning (recommended):
--   1. Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in your
--      server environment (never in the frontend).
--   2. Create the auth user with public.create_auth_user(...) below
--      (it creates the GoTrue user AND the required email identity —
--      a raw INSERT into auth.users alone breaks password login).
--   3. Run public.promote_to_super_admin(<email>) to grant the role.
--
-- Option B — Promote an existing user by email (run in the
-- Supabase SQL editor or via `supabase db push`):
--
--   SELECT public.promote_to_super_admin('admin@gsfcuniversity.ac.in');
--
-- Both functions are SECURITY DEFINER and record audit entries.

-- ---------- Create a login-capable auth user (user + identity) ----------
-- NOTE: GoTrue requires '' (not NULL) in its token columns — a bare INSERT
-- into auth.users leaves them NULL and every password sign-in then fails
-- with 500 "Database error querying schema" (supabase/auth issue #1940).
CREATE OR REPLACE FUNCTION public.create_auth_user(
  p_email TEXT,
  p_password TEXT,
  p_full_name TEXT,
  p_staff_id TEXT DEFAULT NULL,
  p_enrollment_no TEXT DEFAULT NULL,
  p_person public.person_type DEFAULT 'staff'
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_id UUID := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password,
                          email_confirmed_at, confirmed_at,
                          confirmation_token, recovery_token, email_change,
                          email_change_token_new, email_change_token_current,
                          phone_change, phone_change_token, reauthentication_token,
                          email_change_confirm_status,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
          lower(p_email), crypt(p_password, gen_salt('bf')), now(), now(),
          '', '', '', '', '', '', '', '', 0,
          '{"provider":"email","providers":["email"]}',
          jsonb_build_object('full_name', p_full_name, 'person_type', p_person::text,
                             'staff_id', p_staff_id, 'enrollment_no', p_enrollment_no),
          now(), now());

  -- GoTrue requires an email identity row for password login
  INSERT INTO auth.identities (id, provider_id, user_id, identity_data, provider,
                               last_sign_in_at, created_at, updated_at)
  VALUES (gen_random_uuid(), lower(p_email), v_id,
          jsonb_build_object('sub', v_id::text, 'email', lower(p_email), 'email_verified', true),
          'email', now(), now(), now());

  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_auth_user(TEXT, TEXT, TEXT, TEXT, TEXT, public.person_type) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_auth_user(TEXT, TEXT, TEXT, TEXT, TEXT, public.person_type) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_auth_user(TEXT, TEXT, TEXT, TEXT, TEXT, public.person_type) TO service_role;

-- Example:
--   SELECT public.create_auth_user('admin@gsfcuniversity.ac.in', '<strong-password>',
--                                  'Super Admin', 'GSFC-ADMIN-001', NULL, 'staff');
--   SELECT public.promote_to_super_admin('admin@gsfcuniversity.ac.in');

CREATE OR REPLACE FUNCTION public.promote_to_super_admin(p_email TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_user UUID;
BEGIN
  SELECT id INTO v_user FROM public.profiles WHERE lower(email) = lower(p_email);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'no profile found for %', p_email;
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user, 'super_admin')
  ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin', granted_at = now();

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, details)
  VALUES (v_user, 'super_admin_provisioned', 'user_roles', v_user::text,
          jsonb_build_object('email', p_email, 'method', 'setup_script'));
END;
$$;

-- Restrict execution to the service role / SQL editor only:
REVOKE EXECUTE ON FUNCTION public.promote_to_super_admin(TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.promote_to_super_admin(TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_to_super_admin(TEXT) TO service_role;
