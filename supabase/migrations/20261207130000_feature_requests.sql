-- Feature requests and bug reports for the developer (owner request, 2026-12-07): committee heads,
-- PMs and admins send the workspace developer feature requests, bug reports (with screenshots) and
-- improvements, follow each one in a single thread, and the developer triages everything from an inbox.
--
-- Who can send: a core member of the term who holds committee.manage (for any live committee, or term
-- wide), admin.configure or roles.manage. Developers can always send.
-- Who is a developer: app_private.developer_members (organization wide, not per term). Seeded below
-- with the member whose normalized_email is keene.xander.brigado@student.ateneo.edu (if that member
-- does not exist yet, add the row later with the same select). Developers see and manage every request
-- of their organization.
-- Visibility: the requester sees their own requests, every comment that is not internal, the status
-- history and the images on those. Developers see everything, including internal notes.
-- Status: new, planned, in_progress, done, declined, needs_info. Only developers change it. When the
-- requester replies to a request that needs info, it moves back to new (recorded in the history).
-- Bugs: details holds "what happened"; bug_expected, bug_steps, device_info (browser, screen) and
-- page_url hold the rest (the client fills device and page in for the person, who can edit them).
--
-- Images: private Storage bucket feature-request-images (10 MB each; png, jpeg, webp, heic, heif).
-- Object path: <term_id>/<request_id>/<random>.<ext>. The client picks the request id up front (it is
-- the create call's p_key), uploads to that folder, then create_feature_request / add_feature_request_comment
-- attach the uploads (only the uploader's own objects in that folder). Storage policies (through
-- public.feature_request_image_* checks):
--   insert  a core member of the term into a folder that is either their own request / any request for a
--           developer, or a new id while they may send requests.
--   select  attached images: the requester and developers (images on internal notes: developers only);
--           not yet attached: only the uploader.
--   update/delete: no policy, so refused. The client shows images through signed URLs.
-- Unattached uploads (a person who gave up before sending) stay in the bucket; nothing reads them.
--
-- Notifications: not sent yet. public.notifications only routes work items (target_kind check and the
-- app_private.notification_row projection), so a feature request cannot be enqueued without changing the
-- shared notification projection. People see replies and status changes when they open the page.
--
-- Tables live in app_private with RLS forced and every privilege revoked; only the security definer
-- functions below read or write them. Each table is registered in the disposition catalog.
begin;

-- ---------- tables ----------

create table app_private.developer_members (
  member_id uuid primary key references public.members(id),
  organization_id uuid not null references public.organizations(id),
  added_at timestamptz not null default statement_timestamp()
);
create index developer_members_organization on app_private.developer_members(organization_id);
alter table app_private.developer_members enable row level security;
alter table app_private.developer_members force row level security;
revoke all on app_private.developer_members from public, anon, authenticated, service_role;

insert into app_private.developer_members(member_id, organization_id)
select m.id, m.organization_id from public.members m
where m.normalized_email = 'keene.xander.brigado@student.ateneo.edu'
on conflict (member_id) do nothing;

create table app_private.feature_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  term_id uuid not null references public.terms(id),
  requester_id uuid not null references public.term_memberships(id),
  -- The committee the requester headed when they sent it (for the inbox); null for PMs and admins.
  unit_id uuid references public.org_units(id),
  kind text not null check (kind in ('feature', 'bug', 'improvement')),
  title text not null check (length(btrim(title)) between 3 and 140),
  -- For a bug: what happened.
  details text not null check (length(btrim(details)) between 1 and 4000),
  area text check (area is null or length(btrim(area)) between 1 and 120),
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'high')),
  status text not null default 'new' check (status in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info')),
  link_url text check (link_url is null or (length(link_url) <= 500 and link_url ~ '^https://[^[:space:]]+$')),
  bug_expected text check (bug_expected is null or length(btrim(bug_expected)) between 1 and 2000),
  bug_steps text check (bug_steps is null or length(btrim(bug_steps)) between 1 and 4000),
  device_info text check (device_info is null or length(btrim(device_info)) between 1 and 500),
  page_url text check (page_url is null or length(btrim(page_url)) between 1 and 500),
  client_key uuid,
  version integer not null default 1,
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  unique (requester_id, client_key)
);
create index feature_requests_term on app_private.feature_requests(term_id, updated_at desc);
create index feature_requests_requester on app_private.feature_requests(requester_id, created_at desc);
create index feature_requests_unit on app_private.feature_requests(unit_id);
create index feature_requests_organization on app_private.feature_requests(organization_id);
alter table app_private.feature_requests enable row level security;
alter table app_private.feature_requests force row level security;
revoke all on app_private.feature_requests from public, anon, authenticated, service_role;
create trigger turnover_freeze_guard before insert or update or delete on app_private.feature_requests
  for each row execute function app_private.turnover_frozen_guard();

create table app_private.feature_request_comments (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  request_id uuid not null references app_private.feature_requests(id),
  author_id uuid not null references public.term_memberships(id),
  -- Empty only when the comment carries images (checked in add_feature_request_comment).
  body text not null default '' check (length(body) <= 4000),
  -- Developer-only note: never shown to the requester.
  internal boolean not null default false,
  client_key uuid,
  created_at timestamptz not null default statement_timestamp(),
  unique (request_id, client_key)
);
create index feature_request_comments_request on app_private.feature_request_comments(request_id, created_at);
create index feature_request_comments_author on app_private.feature_request_comments(author_id);
create index feature_request_comments_term on app_private.feature_request_comments(term_id);
alter table app_private.feature_request_comments enable row level security;
alter table app_private.feature_request_comments force row level security;
revoke all on app_private.feature_request_comments from public, anon, authenticated, service_role;
create trigger turnover_freeze_guard before insert or update or delete on app_private.feature_request_comments
  for each row execute function app_private.turnover_frozen_guard();

-- Status history, shown to the requester as a timeline.
create table app_private.feature_request_events (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  request_id uuid not null references app_private.feature_requests(id),
  from_status text check (from_status is null or from_status in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info')),
  to_status text not null check (to_status in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info')),
  changed_by uuid not null references public.term_memberships(id),
  note text check (note is null or length(btrim(note)) between 1 and 1000),
  created_at timestamptz not null default statement_timestamp()
);
create index feature_request_events_request on app_private.feature_request_events(request_id, created_at);
create index feature_request_events_changed_by on app_private.feature_request_events(changed_by);
create index feature_request_events_term on app_private.feature_request_events(term_id);
alter table app_private.feature_request_events enable row level security;
alter table app_private.feature_request_events force row level security;
revoke all on app_private.feature_request_events from public, anon, authenticated, service_role;
create trigger turnover_freeze_guard before insert or update or delete on app_private.feature_request_events
  for each row execute function app_private.turnover_frozen_guard();

-- Images attached to a request (comment_id null) or to one comment.
create table app_private.feature_request_images (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.terms(id),
  request_id uuid not null references app_private.feature_requests(id),
  comment_id uuid references app_private.feature_request_comments(id),
  storage_path text not null unique check (length(storage_path) <= 300),
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  width integer check (width is null or width between 1 and 20000),
  height integer check (height is null or height between 1 and 20000),
  uploaded_by uuid not null references public.term_memberships(id),
  created_at timestamptz not null default statement_timestamp()
);
create index feature_request_images_request on app_private.feature_request_images(request_id, created_at);
create index feature_request_images_comment on app_private.feature_request_images(comment_id);
create index feature_request_images_uploaded_by on app_private.feature_request_images(uploaded_by);
create index feature_request_images_term on app_private.feature_request_images(term_id);
alter table app_private.feature_request_images enable row level security;
alter table app_private.feature_request_images force row level security;
revoke all on app_private.feature_request_images from public, anon, authenticated, service_role;
create trigger turnover_freeze_guard before insert or update or delete on app_private.feature_request_images
  for each row execute function app_private.turnover_frozen_guard();

-- ---------- access helpers ----------

create function app_private.feature_request_is_developer(p_membership uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.term_memberships tm
    join app_private.developer_members d on d.member_id = tm.member_id and d.organization_id = tm.organization_id
    where tm.id = p_membership)
$$;

-- Heads (committee.manage for any live committee or term wide), admins and PMs, and developers.
create function app_private.feature_request_can_submit(p_term uuid, p_membership uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app_private.feature_request_is_developer(p_membership)
    or coalesce(public.has_capability(p_term, 'admin.configure'), false)
    or coalesce(public.has_capability(p_term, 'roles.manage'), false)
    or coalesce(public.has_capability(p_term, 'committee.manage'), false)
    or exists(select 1 from public.org_units u where u.term_id = p_term and u.archived_at is null
      and coalesce(public.has_capability(p_term, 'committee.manage', u.id), false))
$$;

-- The first live committee the member heads now (by name), if any.
create function app_private.feature_request_head_unit(p_term uuid, p_membership uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.unit_memberships d join public.org_units u on u.id = d.unit_id and u.archived_at is null
  where d.term_id = p_term and d.term_membership_id = p_membership and d.deployment_type = 'head' and d.status = 'active'
    and d.effective_from <= statement_timestamp() and d.effective_to > statement_timestamp()
  order by u.name, u.id limit 1
$$;

create function app_private.feature_request_person(p_membership uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'name', m.display_name,
    'developer', app_private.feature_request_is_developer(tm.id))
  from public.term_memberships tm join public.members m on m.id = tm.member_id where tm.id = p_membership
$$;

-- The request the caller may read (requester or developer of the same organization), or 42501.
create function app_private.feature_request_visible(p_request uuid, p_write boolean,
  out r app_private.feature_requests, out developer boolean, out actor public.term_memberships)
language plpgsql security definer set search_path = '' as $$
begin
  select * into r from app_private.feature_requests where id = p_request;
  if r.id is null then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  actor := app_private.request_actor(r.term_id, p_write);
  developer := app_private.feature_request_is_developer(actor.id) and actor.organization_id = r.organization_id;
  if not developer and r.requester_id <> actor.id then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
end;
$$;

create function app_private.feature_request_text(p_value text, p_max integer) returns text
language sql immutable set search_path = '' as $$
  select case when p_value is null or length(btrim(p_value)) = 0 then null else left(btrim(p_value), p_max + 1) end
$$;

-- ---------- storage ----------

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('feature-request-images', 'feature-request-images', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do nothing;
do $$begin
  if not exists(select 1 from storage.buckets where id = 'feature-request-images' and not public and file_size_limit = 10485760) then
    raise exception 'Feature request image bucket configuration mismatch'; end if;
end$$;

-- <term_id>/<request_id>/<file>: the two ids, or null when the name is not in that shape.
create function app_private.feature_request_image_path(p_name text, out term_id uuid, out request_id uuid)
language plpgsql immutable set search_path = '' as $$
declare parts text[] := string_to_array(coalesce(p_name, ''), '/');
  pattern text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if cardinality(parts) = 3 and parts[1] ~ pattern and parts[2] ~ pattern
    and parts[3] ~ '^[A-Za-z0-9_-]{8,80}[.](png|jpg|jpeg|webp|heic|heif)$' then
    term_id := parts[1]::uuid; request_id := parts[2]::uuid;
  end if;
end;
$$;

-- Storage insert check. Called by the storage policy as the signed-in person.
create function public.feature_request_image_can_upload(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p record; membership uuid; r app_private.feature_requests;
begin
  select * into p from app_private.feature_request_image_path(p_name);
  if p.term_id is null then return false; end if;
  membership := public.current_term_membership(p.term_id);
  if membership is null or not public.has_capability(p.term_id, 'workspace.read')
    or not exists(select 1 from public.terms t where t.id = p.term_id and t.state = 'active')
    or not exists(select 1 from public.term_memberships tm where tm.id = membership and tm.membership_kind = 'core') then
    return false; end if;
  select * into r from app_private.feature_requests where id = p.request_id;
  if r.id is null then
    -- A request about to be sent: the folder is the create call's key.
    return app_private.feature_request_can_submit(p.term_id, membership);
  end if;
  return r.term_id = p.term_id and (r.requester_id = membership or app_private.feature_request_is_developer(membership))
    and (select count(*) from app_private.feature_request_images i where i.request_id = r.id) < 40;
end;
$$;

-- Storage select check (also what signed URLs need).
create function public.feature_request_image_can_read(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p record; membership uuid; r app_private.feature_requests; img app_private.feature_request_images; dev boolean;
begin
  select * into p from app_private.feature_request_image_path(p_name);
  if p.term_id is null then return false; end if;
  membership := public.current_term_membership(p.term_id);
  if membership is null then return false; end if;
  select * into img from app_private.feature_request_images where storage_path = p_name;
  if img.id is null then
    -- Not attached yet: only the person who uploaded it.
    return exists(select 1 from storage.objects o where o.bucket_id = 'feature-request-images' and o.name = p_name
      and o.owner_id = auth.uid()::text);
  end if;
  select * into r from app_private.feature_requests where id = img.request_id;
  dev := app_private.feature_request_is_developer(membership);
  if not (dev or r.requester_id = membership) then return false; end if;
  return dev or img.comment_id is null
    or not exists(select 1 from app_private.feature_request_comments c where c.id = img.comment_id and c.internal);
end;
$$;

create policy feature_request_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'feature-request-images' and public.feature_request_image_can_upload(name));
create policy feature_request_images_read on storage.objects for select to authenticated
  using (bucket_id = 'feature-request-images' and public.feature_request_image_can_read(name));

-- Records the caller's own uploads in the request folder against the request (and comment).
-- p_images: [{path, width?, height?}]. Mime type and size come from Storage, not the client.
create function app_private.feature_request_attach(r app_private.feature_requests, p_comment uuid, p_actor uuid, p_images jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare item jsonb; o record; n integer := 0; v_path text; w integer; h integer;
begin
  if p_images is null or jsonb_typeof(p_images) <> 'array' then return 0; end if;
  if jsonb_array_length(p_images) > 10 then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  for item in select value from jsonb_array_elements(p_images) loop
    v_path := item->>'path';
    if v_path is null or v_path not like r.term_id::text || '/' || r.id::text || '/%'
      or (select x.request_id from app_private.feature_request_image_path(v_path) x) is distinct from r.id then
      raise exception using errcode = '22023', message = 'feature_request_image_invalid'; end if;
    if exists(select 1 from app_private.feature_request_images i where i.storage_path = v_path) then continue; end if;
    select so.metadata into o from storage.objects so
      where so.bucket_id = 'feature-request-images' and so.name = v_path and so.owner_id = auth.uid()::text;
    if not found then raise exception using errcode = '22023', message = 'feature_request_image_missing'; end if;
    w := case when (item->>'width') ~ '^[0-9]{1,5}$' then (item->>'width')::integer end;
    h := case when (item->>'height') ~ '^[0-9]{1,5}$' then (item->>'height')::integer end;
    insert into app_private.feature_request_images(term_id, request_id, comment_id, storage_path, mime_type, size_bytes, width, height, uploaded_by)
    values (r.term_id, r.id, p_comment, v_path, lower(coalesce(o.metadata->>'mimetype', 'image/jpeg')),
      greatest(1, coalesce((o.metadata->>'size')::integer, 1)), nullif(w, 0), nullif(h, 0), p_actor);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- projections ----------

create function app_private.feature_request_image_json(i app_private.feature_request_images) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'path', i.storage_path, 'mimeType', i.mime_type, 'sizeBytes', i.size_bytes,
    'width', i.width, 'height', i.height, 'createdAt', i.created_at)
$$;

create function app_private.feature_request_summary(r app_private.feature_requests, p_developer boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'termId', r.term_id, 'kind', r.kind, 'title', r.title, 'area', r.area, 'urgency', r.urgency,
    'status', r.status, 'createdAt', r.created_at, 'updatedAt', r.updated_at, 'version', r.version,
    'requester', app_private.feature_request_person(r.requester_id),
    'committee', (select u.name from public.org_units u where u.id = r.unit_id),
    'commentCount', (select count(*) from app_private.feature_request_comments c where c.request_id = r.id and (p_developer or not c.internal)),
    'imageCount', (select count(*) from app_private.feature_request_images i where i.request_id = r.id and i.comment_id is null),
    'lastReplyFromDeveloper', (select app_private.feature_request_is_developer(c.author_id) from app_private.feature_request_comments c
      where c.request_id = r.id and not c.internal order by c.created_at desc, c.id desc limit 1))
$$;

create function app_private.feature_request_detail(r app_private.feature_requests, p_developer boolean, p_actor uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app_private.feature_request_summary(r, p_developer) || jsonb_build_object(
    'details', r.details, 'linkUrl', r.link_url,
    'bug', case when r.kind = 'bug' then jsonb_build_object('expected', r.bug_expected, 'steps', r.bug_steps,
      'device', r.device_info, 'pageUrl', r.page_url) end,
    'images', coalesce((select jsonb_agg(app_private.feature_request_image_json(i) order by i.created_at, i.id)
      from app_private.feature_request_images i where i.request_id = r.id and i.comment_id is null), '[]'::jsonb),
    'viewer', jsonb_build_object('developer', p_developer, 'requester', r.requester_id = p_actor,
      'memberId', (select tm.member_id from public.term_memberships tm where tm.id = p_actor)),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'internal', c.internal,
        'createdAt', c.created_at, 'author', app_private.feature_request_person(c.author_id),
        'images', coalesce((select jsonb_agg(app_private.feature_request_image_json(i) order by i.created_at, i.id)
          from app_private.feature_request_images i where i.comment_id = c.id), '[]'::jsonb)) order by c.created_at, c.id)
      from app_private.feature_request_comments c where c.request_id = r.id and (p_developer or not c.internal)), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'from', e.from_status, 'to', e.to_status, 'note', e.note,
        'createdAt', e.created_at, 'by', app_private.feature_request_person(e.changed_by)) order by e.created_at, e.id)
      from app_private.feature_request_events e where e.request_id = r.id), '[]'::jsonb))
$$;

-- ---------- RPCs ----------

-- The caller's own requests, whether they may send one, and whether they are a developer.
-- {canSubmit, developer, developerName, items: [summary]}
create function public.read_my_feature_requests(p_term_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; dev boolean;
begin
  actor := app_private.request_actor(p_term_id, false);
  dev := app_private.feature_request_is_developer(actor.id);
  return jsonb_build_object(
    'canSubmit', app_private.feature_request_can_submit(p_term_id, actor.id),
    'developer', dev,
    'developerName', (select m.display_name from app_private.developer_members d join public.members m on m.id = d.member_id
      where d.organization_id = actor.organization_id order by d.added_at, m.display_name limit 1),
    'items', coalesce((select jsonb_agg(app_private.feature_request_summary(r, dev) order by r.updated_at desc, r.id)
      from app_private.feature_requests r where r.term_id = p_term_id and r.requester_id = actor.id), '[]'::jsonb));
end;
$$;

-- p_key is required: it becomes the request id (the image folder) and makes retries safe.
-- p_bug (kind bug): {expected, steps, device, pageUrl}. p_images: see feature_request_attach.
create function public.create_feature_request(p_term_id uuid, p_kind text, p_title text, p_details text,
  p_area text default null, p_urgency text default 'normal', p_link_url text default null, p_key uuid default null,
  p_bug jsonb default null, p_images jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor public.term_memberships; r app_private.feature_requests; dev boolean;
  v_title text; v_details text; v_area text; v_link text; v_expected text; v_steps text; v_device text; v_page text;
begin
  actor := app_private.request_actor(p_term_id, true);
  if not app_private.feature_request_can_submit(p_term_id, actor.id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  dev := app_private.feature_request_is_developer(actor.id);
  if p_key is null then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  select * into r from app_private.feature_requests where id = p_key;
  if r.id is not null then
    if r.requester_id <> actor.id then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
    return app_private.feature_request_detail(r, dev, actor.id);
  end if;
  v_title := app_private.feature_request_text(p_title, 140);
  v_details := app_private.feature_request_text(p_details, 4000);
  v_area := app_private.feature_request_text(p_area, 120);
  v_link := app_private.feature_request_text(p_link_url, 500);
  if p_kind = 'bug' and p_bug is not null and jsonb_typeof(p_bug) = 'object' then
    v_expected := app_private.feature_request_text(p_bug->>'expected', 2000);
    v_steps := app_private.feature_request_text(p_bug->>'steps', 4000);
    v_device := left(app_private.feature_request_text(p_bug->>'device', 500), 500);
    v_page := left(app_private.feature_request_text(p_bug->>'pageUrl', 500), 500);
  end if;
  if p_kind is null or p_kind not in ('feature', 'bug', 'improvement') or coalesce(p_urgency, 'normal') not in ('low', 'normal', 'high')
    or v_title is null or length(v_title) not between 3 and 140 or v_details is null or length(v_details) > 4000
    or length(v_area) > 120 or length(v_expected) > 2000 or length(v_steps) > 4000
    or (v_link is not null and (length(v_link) > 500 or v_link !~ '^https://[^[:space:]]+$')) then
    raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  if (select count(*) from app_private.feature_requests x where x.requester_id = actor.id
      and x.created_at > statement_timestamp() - interval '1 hour') >= 10 then
    raise exception using errcode = 'P0001', message = 'feature_request_limit'; end if;

  insert into app_private.feature_requests(id, organization_id, term_id, requester_id, unit_id, kind, title, details, area, urgency,
    link_url, bug_expected, bug_steps, device_info, page_url, client_key)
  values (p_key, actor.organization_id, p_term_id, actor.id, app_private.feature_request_head_unit(p_term_id, actor.id),
    p_kind, v_title, v_details, v_area, coalesce(p_urgency, 'normal'), v_link, v_expected, v_steps, v_device, v_page, p_key)
  returning * into r;
  insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by)
  values (p_term_id, r.id, null, 'new', actor.id);
  perform app_private.feature_request_attach(r, null, actor.id, p_images);
  return app_private.feature_request_detail(r, dev, actor.id);
end;
$$;

-- One request. The requester sees comments that are not internal; developers see all.
create function public.read_feature_request(p_request_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v record;
begin
  select * into v from app_private.feature_request_visible(p_request_id, false);
  return app_private.feature_request_detail(v.r, v.developer, (v.actor).id);
end;
$$;

-- Adds a reply (or, for developers, an internal note) with optional images. A requester's reply to a
-- request that needs info moves it back to new.
create function public.add_feature_request_comment(p_request_id uuid, p_body text, p_internal boolean default false,
  p_key uuid default null, p_images jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v record; r app_private.feature_requests; v_body text; comment_id uuid;
begin
  select * into v from app_private.feature_request_visible(p_request_id, true);
  if coalesce(p_internal, false) and not v.developer then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  -- Lock the request so a status change and a reply cannot cross.
  select * into r from app_private.feature_requests where id = p_request_id for update;
  if p_key is not null and exists(select 1 from app_private.feature_request_comments c where c.request_id = r.id and c.client_key = p_key) then
    return app_private.feature_request_detail(r, v.developer, (v.actor).id); end if;
  v_body := coalesce(app_private.feature_request_text(p_body, 4000), '');
  if length(v_body) > 4000 or (v_body = '' and coalesce(jsonb_array_length(case when jsonb_typeof(p_images) = 'array' then p_images end), 0) = 0) then
    raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;

  insert into app_private.feature_request_comments(term_id, request_id, author_id, body, internal, client_key)
  values (r.term_id, r.id, (v.actor).id, v_body, coalesce(p_internal, false), p_key)
  returning id into comment_id;
  perform app_private.feature_request_attach(r, comment_id, (v.actor).id, p_images);
  if r.status = 'needs_info' and r.requester_id = (v.actor).id and not coalesce(p_internal, false) then
    insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by)
    values (r.term_id, r.id, 'needs_info', 'new', (v.actor).id);
    update app_private.feature_requests set status = 'new', version = version + 1, updated_at = statement_timestamp()
      where id = r.id returning * into r;
  else
    update app_private.feature_requests set updated_at = statement_timestamp(), version = version + 1
      where id = r.id returning * into r;
  end if;
  return app_private.feature_request_detail(r, v.developer, (v.actor).id);
end;
$$;

-- Developers only. p_version must match (40001 otherwise). An optional note shows in the timeline.
create function public.set_feature_request_status(p_request_id uuid, p_status text, p_version integer, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v record; r app_private.feature_requests; v_note text;
begin
  select * into v from app_private.feature_request_visible(p_request_id, true);
  if not v.developer then raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  if p_status is null or p_status not in ('new', 'planned', 'in_progress', 'done', 'declined', 'needs_info') then
    raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  v_note := app_private.feature_request_text(p_note, 1000);
  if length(v_note) > 1000 then raise exception using errcode = '22023', message = 'feature_request_invalid'; end if;
  select * into r from app_private.feature_requests where id = p_request_id for update;
  if r.version <> p_version then raise exception using errcode = '40001', message = 'stale_version'; end if;
  if r.status = p_status and v_note is null then return app_private.feature_request_detail(r, true, (v.actor).id); end if;
  insert into app_private.feature_request_events(term_id, request_id, from_status, to_status, changed_by, note)
  values (r.term_id, r.id, r.status, p_status, (v.actor).id, v_note);
  update app_private.feature_requests set status = p_status, version = version + 1, updated_at = statement_timestamp()
    where id = r.id returning * into r;
  return app_private.feature_request_detail(r, true, (v.actor).id);
end;
$$;

-- Developers only. Every request in the term, high urgency first then newest activity, with counts by
-- status (counts ignore the filters). p_search matches title, details, area, requester and committee.
create function public.read_feature_request_inbox(p_term_id uuid, p_status text default null, p_kind text default null, p_search text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor public.term_memberships; q text := lower(left(nullif(btrim(coalesce(p_search, '')), ''), 200));
begin
  actor := app_private.request_actor(p_term_id, false);
  if not app_private.feature_request_is_developer(actor.id) then
    raise exception using errcode = '42501', message = 'command_permission_denied'; end if;
  return jsonb_build_object(
    'counts', (select jsonb_build_object(
        'new', count(*) filter (where r.status = 'new'), 'planned', count(*) filter (where r.status = 'planned'),
        'in_progress', count(*) filter (where r.status = 'in_progress'), 'done', count(*) filter (where r.status = 'done'),
        'declined', count(*) filter (where r.status = 'declined'), 'needs_info', count(*) filter (where r.status = 'needs_info'),
        'all', count(*))
      from app_private.feature_requests r where r.term_id = p_term_id and r.organization_id = actor.organization_id),
    'items', coalesce((select jsonb_agg(app_private.feature_request_summary(r, true)
        order by case r.urgency when 'high' then 0 when 'normal' then 1 else 2 end, r.updated_at desc, r.id)
      from app_private.feature_requests r
        join public.term_memberships tm on tm.id = r.requester_id join public.members m on m.id = tm.member_id
        left join public.org_units u on u.id = r.unit_id
      where r.term_id = p_term_id and r.organization_id = actor.organization_id
        and (p_status is null or r.status = p_status) and (p_kind is null or r.kind = p_kind)
        and (q is null or strpos(lower(concat_ws(' ', r.title, r.details, r.area, m.display_name, u.name)), q) > 0)
      ), '[]'::jsonb));
end;
$$;

revoke all on function app_private.feature_request_is_developer(uuid), app_private.feature_request_can_submit(uuid, uuid),
  app_private.feature_request_head_unit(uuid, uuid), app_private.feature_request_person(uuid),
  app_private.feature_request_visible(uuid, boolean), app_private.feature_request_text(text, integer),
  app_private.feature_request_image_path(text),
  app_private.feature_request_attach(app_private.feature_requests, uuid, uuid, jsonb),
  app_private.feature_request_image_json(app_private.feature_request_images),
  app_private.feature_request_summary(app_private.feature_requests, boolean),
  app_private.feature_request_detail(app_private.feature_requests, boolean, uuid),
  public.feature_request_image_can_upload(text), public.feature_request_image_can_read(text),
  public.read_my_feature_requests(uuid),
  public.create_feature_request(uuid, text, text, text, text, text, text, uuid, jsonb, jsonb),
  public.read_feature_request(uuid),
  public.add_feature_request_comment(uuid, text, boolean, uuid, jsonb),
  public.set_feature_request_status(uuid, text, integer, text),
  public.read_feature_request_inbox(uuid, text, text, text)
  from public, anon, authenticated, service_role;
-- The two image checks are granted because the Storage policies run them as the signed-in person.
grant execute on function public.feature_request_image_can_upload(text), public.feature_request_image_can_read(text),
  public.read_my_feature_requests(uuid),
  public.create_feature_request(uuid, text, text, text, text, text, text, uuid, jsonb, jsonb),
  public.read_feature_request(uuid),
  public.add_feature_request_comment(uuid, text, boolean, uuid, jsonb),
  public.set_feature_request_status(uuid, text, integer, text),
  public.read_feature_request_inbox(uuid, text, text, text)
  to authenticated;

insert into app_private.disposition_sources(source_key, category, scope_kind, key_columns, query_sql, structure_hash, preserve)
values
('app_private.developer_members', 'security', 'shared', array['member_id'], null,
  app_private.disposition_structure('app_private.developer_members'), true),
('app_private.feature_requests', 'operational', 'term', array['id'],
  'select app_private.disposition_key(''app_private.feature_requests'',array[x.id::text]) target_hash,
    ''operational'' category,null::uuid root_id,app_private.retention_is_held($1,''operational'',x.id,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.feature_requests x where x.term_id=$1',
  app_private.disposition_structure('app_private.feature_requests'), false),
('app_private.feature_request_comments', 'operational', 'term', array['id'],
  'select app_private.disposition_key(''app_private.feature_request_comments'',array[x.id::text]) target_hash,
    ''operational'' category,x.request_id root_id,app_private.retention_is_held($1,''operational'',x.request_id,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.feature_request_comments x where x.term_id=$1',
  app_private.disposition_structure('app_private.feature_request_comments'), false),
('app_private.feature_request_events', 'operational', 'term', array['id'],
  'select app_private.disposition_key(''app_private.feature_request_events'',array[x.id::text]) target_hash,
    ''operational'' category,x.request_id root_id,app_private.retention_is_held($1,''operational'',x.request_id,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.feature_request_events x where x.term_id=$1',
  app_private.disposition_structure('app_private.feature_request_events'), false),
('app_private.feature_request_images', 'operational', 'term', array['id'],
  'select app_private.disposition_key(''app_private.feature_request_images'',array[x.id::text]) target_hash,
    ''operational'' category,x.request_id root_id,app_private.retention_is_held($1,''operational'',x.request_id,null::uuid) held,
    encode(sha256(convert_to(to_jsonb(x)::text,''UTF8'')),''hex'') state_hash from app_private.feature_request_images x where x.term_id=$1',
  app_private.disposition_structure('app_private.feature_request_images'), false);

do $$
begin
  if not app_private.disposition_catalog_current() then
    raise exception using errcode = '55000', message = 'privacy_disposition_catalog_changed',
      detail = 'A public or app_private table is still missing from app_private.disposition_sources.';
  end if;
end $$;

commit;
