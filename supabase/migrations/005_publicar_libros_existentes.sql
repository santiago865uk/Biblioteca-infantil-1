-- Publica todo el catálogo ya registrado para que quede visible en la
-- biblioteca para usuarios autenticados.
update public.books
set publicado = true
where publicado is distinct from true;
