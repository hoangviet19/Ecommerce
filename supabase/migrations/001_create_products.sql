-- FORM / Buoc 1: bang san pham va quyen doc cong khai.
-- Chay toan bo file trong SQL Editor cua project form-store.
-- File nay khong them san pham mau va khong thay doi Frontend.
-- Quyen ghi cho Admin se duoc them sau khi thiet lap Supabase Auth.
-- stock_quantity tam thoi la 0; buoc bien the se bo sung cach tinh tong ton kho.

begin;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  short_description text not null default '',
  description text not null default '',
  material text not null default '',
  care_instructions text not null default '',
  price integer not null,
  sale_price integer,
  cover_image_path text,
  category text not null default 't-shirt',
  fit text not null default 'Regular fit',
  stock_quantity integer not null default 0,
  is_visible boolean not null default false,
  badge text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint products_slug_format check (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ),
  constraint products_name_not_blank check (length(btrim(name)) > 0),
  constraint products_price_nonnegative check (price >= 0),
  constraint products_sale_price_valid check (
    sale_price is null or (sale_price >= 0 and sale_price < price)
  ),
  constraint products_stock_nonnegative check (stock_quantity >= 0),
  constraint products_sort_order_nonnegative check (sort_order >= 0)
);

create index if not exists products_visible_sort_idx
  on public.products (sort_order, id)
  where is_visible = true;

-- Ham noi bo: tu dong cap nhat thoi gian khi sua san pham.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.form_set_product_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

revoke all on function private.form_set_product_updated_at()
  from public, anon, authenticated;

do $block$
begin
  if not exists (
    select 1
    from pg_catalog.pg_trigger
    where tgrelid = 'public.products'::regclass
      and tgname = 'form_products_set_updated_at'
      and not tgisinternal
  ) then
    create trigger form_products_set_updated_at
      before update on public.products
      for each row
      execute function private.form_set_product_updated_at();
  end if;
end;
$block$;

-- Chan quyen ghi tu trinh duyet, ke ca khi da dang nhap.
alter table public.products enable row level security;
revoke all on table public.products from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on table public.products to anon, authenticated;

-- Khach chi doc duoc san pham duoc danh dau hien thi.
do $block$
begin
  if not exists (
    select 1
    from pg_catalog.pg_policies
    where schemaname = 'public'
      and tablename = 'products'
      and policyname = 'form_products_public_read'
  ) then
    create policy form_products_public_read
      on public.products
      for select
      to anon, authenticated
      using (is_visible = true);
  end if;
end;
$block$;

commit;

-- Ket qua mong doi: public.products / true / true / false.
-- Chi kiem tra cau hinh; kiem thu RLS voi tung vai tro se thuc hien o buoc sau.
select
  'public.products' as table_name,
  relrowsecurity as rls_enabled,
  has_table_privilege('anon', 'public.products', 'SELECT') as guest_can_select,
  has_table_privilege('anon', 'public.products', 'INSERT') as guest_can_insert
from pg_catalog.pg_class
where oid = 'public.products'::regclass;
