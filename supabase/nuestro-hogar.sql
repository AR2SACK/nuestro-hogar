-- Nuestro Hogar 2.5 | Base privada y sincronización (Supabase)
-- Ejecutar en SQL Editor de un proyecto Supabase controlado por sus propietarios.
-- No incluye correos, contraseñas, tokens ni datos financieros reales.
create table if not exists public.nh_households (
 id uuid primary key default gen_random_uuid(),
 title text not null default 'Nuestro Hogar',
 created_at timestamptz not null default now()
);

create table if not exists public.nh_members (
 household_id uuid not null references public.nh_households(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'member' check (role in ('owner','member')),
 created_at timestamptz not null default now(),
 primary key (household_id,user_id)
);
create index if not exists nh_members_user_idx on public.nh_members(user_id);

create table if not exists public.nh_documents (
 household_id uuid not null references public.nh_households(id) on delete cascade,
 doc_key text not null check (doc_key in ('budget','tracking')),
 payload jsonb not null check (jsonb_typeof(payload)='object'),
 revision bigint not null default 1 check (revision>=1),
 modified_by uuid references auth.users(id) on delete set null,
 updated_at timestamptz not null default now(),
 primary key (household_id,doc_key)
);

alter table public.nh_households enable row level security;
alter table public.nh_members enable row level security;
alter table public.nh_documents enable row level security;

revoke all on public.nh_households from anon,authenticated;
revoke all on public.nh_members from anon,authenticated;
revoke all on public.nh_documents from anon,authenticated;

grant select on public.nh_members to authenticated;
grant select on public.nh_households to authenticated;
grant select on public.nh_documents to authenticated;

-- Nadie puede leer filas sin una sesión autenticada y membresía explícita.
drop policy if exists nh_member_read_self on public.nh_members;
create policy nh_member_read_self on public.nh_members
 for select to authenticated using (user_id=(select auth.uid()));

drop policy if exists nh_households_read on public.nh_households;
create policy nh_households_read on public.nh_households
 for select to authenticated
 using (exists (
   select 1 from public.nh_members m
   where m.household_id=id and m.user_id=(select auth.uid())
 ));

drop policy if exists nh_documents_read on public.nh_documents;
create policy nh_documents_read on public.nh_documents
 for select to authenticated
 using (exists (
   select 1 from public.nh_members m
   where m.household_id=nh_documents.household_id and m.user_id=(select auth.uid())
 ));

-- No se otorgan INSERT, UPDATE ni DELETE directos a los clientes.
-- Una función con permisos restringidos guarda con control de revisión.
create or replace function public.nh_save_document(
 p_household_id uuid,
 p_doc_key text,
 p_payload jsonb,
 p_expected_revision bigint
) returns bigint
language plpgsql security definer set search_path=''
as $$
declare v_rev bigint;
begin
 if (select auth.uid()) is null then
   raise exception 'Sesión requerida' using errcode='42501';
 end if;

 if not exists (
   select 1 from public.nh_members m
   where m.household_id=p_household_id and m.user_id=(select auth.uid())
 ) then
   raise exception 'No autorizado para este hogar' using errcode='42501';
 end if;

 if p_doc_key not in ('budget','tracking')
    or p_payload is null or jsonb_typeof(p_payload)<>'object'
    or octet_length(p_payload::text)>1500000 then
   raise exception 'Documento inválido o demasiado grande' using errcode='22023';
 end if;

 if p_expected_revision=0 then
   if not exists (
    select 1 from public.nh_members m
    where m.household_id=p_household_id
      and m.user_id=(select auth.uid()) and m.role='owner'
   ) then
     raise exception 'Solo el propietario puede iniciar los documentos compartidos' using errcode='42501';
   end if;
   insert into public.nh_documents(household_id,doc_key,payload,revision,modified_by)
   values (p_household_id,p_doc_key,p_payload,1,(select auth.uid()))
   on conflict do nothing returning revision into v_rev;
 else
   update public.nh_documents
   set payload=p_payload,
       revision=revision+1,
       updated_at=now(),
       modified_by=(select auth.uid())
   where household_id=p_household_id
     and doc_key=p_doc_key and revision=p_expected_revision
   returning revision into v_rev;
 end if;

 if v_rev is null then
   raise exception 'Conflicto de versión: recarga antes de sobrescribir cambios ajenos'
     using errcode='40001';
 end if;

 return v_rev;
end;
$$;

revoke all on function public.nh_save_document(uuid,text,jsonb,bigint) from public,anon;
grant execute on function public.nh_save_document(uuid,text,jsonb,bigint) to authenticated;

-- Tras ejecutar el SQL:
-- 1. En Authentication > Users, invita a quien será propietario.
-- 2. Identifica su UUID (auth.users.id). No uses un PIN fijo en el código JS.
-- 3. Crea el hogar:
--    insert into public.nh_households(title)
--    values ('Nuestro Hogar') returning id;
-- 4. Agrega al propietario (sustituye ambos marcadores por UUID reales):
--    insert into public.nh_members(household_id,user_id,role)
--    values ('<HOUSEHOLD_UUID>','<OWNER_AUTH_UID>','owner');
-- 5. Invita al segundo integrante y agrega su UUID con role='member':
--    insert into public.nh_members(household_id,user_id,role)
--    values ('<HOUSEHOLD_UUID>','<OTHER_AUTH_UID>','member');
-- NOTA: No agregues políticas permisivas de anon a las tablas anteriores.
-- Realtime: en Database > Publications, habilita supabase_realtime
-- para nh_documents si deseas actualizaciones casi instantáneas.
