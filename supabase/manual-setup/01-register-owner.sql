-- Nuestro Hogar | Paso manual tras crear el usuario en Authentication > Users.
-- Este archivo NO debe colocarse en supabase/migrations; se ejecuta a mano una sola vez.
-- Sustituye el texto TU_CORREO_AUTORIZADO por tu correo, SOLO en el SQL Editor privado.
-- No escribas correos reales ni credenciales dentro de archivos públicos de GitHub.

do $setup$
declare
  v_email text := lower(trim('TU_CORREO_AUTORIZADO'));
  v_user uuid;
  v_home uuid;
begin
  if v_email = 'tu_correo_autorizado' or position('@' in v_email) < 2 then
    raise exception 'Primero escribe el correo del propietario.';
  end if;

  select id into v_user
    from auth.users
   where lower(email) = v_email
   limit 1;

  if v_user is null then
    raise exception 'El correo no existe en Authentication > Users. Invítalo primero.';
  end if;

  select m.household_id into v_home
    from public.nh_members m
   where m.user_id = v_user and m.role = 'owner'
   order by m.created_at
   limit 1;

  if v_home is null then
    insert into public.nh_households(title)
    values ('Nuestro Hogar')
    returning id into v_home;

    insert into public.nh_members(household_id,user_id,role)
    values (v_home,v_user,'owner');
  end if;

  raise notice 'Hogar configurado. household_id = %', v_home;
end
$setup$;

-- Verificación opcional en el SQL Editor, reemplazando el correo:
-- select h.id as household_id, m.role
--   from public.nh_members m
--   join public.nh_households h on h.id=m.household_id
--   join auth.users u on u.id=m.user_id
--  where lower(u.email)=lower('TU_CORREO_AUTORIZADO');
