-- Email-code sign-in: newer Supabase Auth versions can store a password hash on accounts created by
-- signInWithOtp. is_school_identity() rejects code-only accounts that have a password (it could have
-- been set by someone else before the student confirmed), which locked out new members.
-- Fix: when the current session was proven with an email code (JWT amr method otp/magiclink) and the
-- account has only an email identity, clear the stored password, then resolve as before. A session
-- proven with a password never clears it, so a pre-set password can't be used to get in.
begin;

create function app_private.clear_code_session_password(p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare code_session boolean;
begin
  if p_actor is null then return; end if;
  select exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) a
    where a->>'method' in ('otp','magiclink'))
    and not exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) a
    where a->>'method' = 'password')
  into code_session;
  if not code_session then return; end if;
  update auth.users u set encrypted_password = ''
  where u.id = p_actor and u.email_confirmed_at is not null and coalesce(u.encrypted_password,'') <> ''
    and exists(select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')
    and not exists(select 1 from auth.identities i where i.user_id = u.id and i.provider <> 'email');
end;
$$;
revoke all on function app_private.clear_code_session_password(uuid) from public, anon, authenticated, service_role;

do $$
declare def text;
begin
  def := pg_get_functiondef('app_private.resolve_auth_context()'::regprocedure);
  if strpos(def, 'if actor is null or not app_private.is_school_identity(actor)') = 0 then
    raise exception using errcode = '55000', message = 'resolve_auth_context_patch_missing';
  end if;
  execute replace(def, 'if actor is null or not app_private.is_school_identity(actor)',
    'perform app_private.clear_code_session_password(actor);
  if actor is null or not app_private.is_school_identity(actor)');
end $$;

commit;
