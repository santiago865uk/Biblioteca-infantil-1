-- Repara usuarios creados antes de que existiera el trigger de profiles.
-- Sin esta fila, Auth mantiene la sesión pero la aplicación no puede obtener
-- el rol ni los datos del perfil para la navegación.
insert into public.profiles (id, email, nombre_completo, rol)
select
  usuario.id,
  usuario.email,
  coalesce(
    usuario.raw_user_meta_data ->> 'nombre_completo',
    usuario.raw_user_meta_data ->> 'full_name'
  ),
  'usuario'::user_role
from auth.users as usuario
where not exists (
  select 1
  from public.profiles as perfil
  where perfil.id = usuario.id
)
on conflict (id) do nothing;
