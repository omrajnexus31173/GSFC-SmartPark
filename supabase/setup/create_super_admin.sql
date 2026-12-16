-- ============================================================
-- GSFC SmartPark — Super Admin provisioning (run once, protected)
-- ============================================================
-- The initial Super Admin is created securely — there is NO public
-- Super Admin registration.
--
-- Option A — Environment-based provisioning (recommended):
--   1. Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in your
--      server environment (never in the frontend).
--   2. Register the account through Supabase Auth (sign-up), then
--      run Option B with that email to promote it.
--
-- Option B — Promote an existing user by email (run in the
-- Supabase SQL editor or via `supabase db push`):
--
--   SELECT public.promote_to_super_admin('admin@gsfcuniversity.ac.in');
--
-- The function below is SECURITY DEFINER and records an audit entry.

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
