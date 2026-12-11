-- SMS Rwanda starter schema for Supabase PostgreSQL.
-- REVIEW AND TEST IN A DEVELOPMENT PROJECT BEFORE PRODUCTION.
-- This is a foundation, not a fully implemented POS transaction engine.

create extension if not exists pgcrypto;

create schema if not exists private;

create type public.membership_role as enum ('owner', 'manager', 'accountant', 'cashier', 'stock_manager');
create type public.membership_status as enum ('invited', 'active', 'suspended', 'removed');
create type public.sale_status as enum ('draft', 'posted', 'partially_paid', 'paid', 'voided', 'partially_refunded', 'refunded');
create type public.payment_method as enum ('cash', 'mobile_money', 'bank_transfer', 'card', 'credit', 'other');
create type public.payment_status as enum ('pending', 'confirmed', 'failed', 'reversed', 'refunded');
create type public.stock_movement_type as enum ('opening', 'purchase_receipt', 'sale', 'sale_return', 'damage', 'adjustment', 'transfer_in', 'transfer_out');
create type public.purchase_status as enum ('draft', 'received', 'cancelled');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  phone text,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'rw')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 160),
  legal_name text,
  tin text,
  phone text,
  email text,
  address text,
  country_code char(2) not null default 'RW',
  currency_code char(3) not null default 'RWF',
  timezone text not null default 'Africa/Kigali',
  default_language text not null default 'en' check (default_language in ('en', 'rw')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.membership_role not null,
  status public.membership_status not null default 'active',
  branch_id uuid,
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, user_id, branch_id)
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  code text,
  phone text,
  address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, code),
  unique (business_id, id)
);

alter table public.business_memberships
  add constraint business_memberships_branch_fk
  foreign key (business_id, branch_id)
  references public.branches (business_id, id)
  on delete cascade;

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, name),
  unique (business_id, id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  category_id uuid,
  name text not null,
  description text,
  sku text,
  barcode text,
  unit text not null default 'piece',
  unit_cost numeric(14,2) not null default 0 check (unit_cost >= 0),
  selling_price numeric(14,2) not null default 0 check (selling_price >= 0),
  reorder_level numeric(14,3) not null default 0 check (reorder_level >= 0),
  tax_category text,
  is_active boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id),
  constraint products_category_fk foreign key (business_id, category_id)
    references public.product_categories (business_id, id)
);

create unique index products_business_sku_uq on public.products (business_id, lower(sku)) where sku is not null;
create unique index products_business_barcode_uq on public.products (business_id, barcode) where barcode is not null;

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  address text,
  tin text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id)
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  branch_id uuid not null,
  customer_id uuid,
  cashier_user_id uuid not null references auth.users(id) on delete restrict,
  receipt_number text not null,
  status public.sale_status not null default 'draft',
  currency_code char(3) not null default 'RWF',
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(14,2) not null default 0 check (discount_total >= 0),
  tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  notes text,
  idempotency_key text not null,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, branch_id, receipt_number),
  unique (business_id, idempotency_key),
  foreign key (business_id, branch_id) references public.branches (business_id, id),
  foreign key (business_id, customer_id) references public.customers (business_id, id)
);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  sale_id uuid not null,
  product_id uuid not null,
  product_name_snapshot text not null,
  sku_snapshot text,
  quantity numeric(14,3) not null check (quantity > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost_snapshot numeric(14,2) not null check (unit_cost_snapshot >= 0),
  discount_amount numeric(14,2) not null default 0 check (discount_amount >= 0),
  tax_rate numeric(7,4),
  tax_category_snapshot text,
  tax_amount numeric(14,2) not null default 0 check (tax_amount >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  foreign key (business_id, sale_id) references public.sales (business_id, id) on delete restrict,
  foreign key (business_id, product_id) references public.products (business_id, id) on delete restrict
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  sale_id uuid,
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  amount numeric(14,2) not null check (amount > 0),
  currency_code char(3) not null default 'RWF',
  provider text,
  provider_reference text,
  idempotency_key text,
  confirmed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (business_id, sale_id) references public.sales (business_id, id) on delete restrict
);
create unique index payments_provider_reference_uq on public.payments (provider, provider_reference) where provider_reference is not null;
create unique index payments_business_idempotency_uq on public.payments (business_id, idempotency_key) where idempotency_key is not null;

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  branch_id uuid not null,
  supplier_id uuid,
  reference_number text,
  status public.purchase_status not null default 'draft',
  currency_code char(3) not null default 'RWF',
  subtotal numeric(14,2) not null default 0 check (subtotal >= 0),
  tax_total numeric(14,2) not null default 0 check (tax_total >= 0),
  total numeric(14,2) not null default 0 check (total >= 0),
  received_by uuid references auth.users(id) on delete set null,
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, branch_id) references public.branches (business_id, id),
  foreign key (business_id, supplier_id) references public.suppliers (business_id, id)
);

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  purchase_id uuid not null,
  product_id uuid not null,
  product_name_snapshot text not null,
  quantity_received numeric(14,3) not null check (quantity_received > 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  line_total numeric(14,2) not null check (line_total >= 0),
  created_at timestamptz not null default now(),
  foreign key (business_id, purchase_id) references public.purchases (business_id, id) on delete restrict,
  foreign key (business_id, product_id) references public.products (business_id, id) on delete restrict
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  branch_id uuid not null,
  product_id uuid not null,
  movement_type public.stock_movement_type not null,
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  unit_cost_snapshot numeric(14,2) check (unit_cost_snapshot is null or unit_cost_snapshot >= 0),
  source_type text,
  source_id uuid,
  reason text,
  idempotency_key text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (business_id, branch_id) references public.branches (business_id, id),
  foreign key (business_id, product_id) references public.products (business_id, id)
);
create unique index stock_movements_business_idempotency_uq on public.stock_movements (business_id, idempotency_key) where idempotency_key is not null;
create index stock_movements_lookup_idx on public.stock_movements (business_id, branch_id, product_id, created_at desc);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  branch_id uuid,
  category text not null,
  description text,
  payee text,
  amount numeric(14,2) not null check (amount > 0),
  currency_code char(3) not null default 'RWF',
  payment_method public.payment_method not null default 'cash',
  expense_date date not null default current_date,
  reference_number text,
  attachment_path text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, branch_id) references public.branches (business_id, id)
);

create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  branch_id uuid not null,
  cashier_user_id uuid not null references auth.users(id) on delete restrict,
  opening_amount numeric(14,2) not null default 0 check (opening_amount >= 0),
  expected_closing_amount numeric(14,2),
  actual_closing_amount numeric(14,2),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  notes text,
  foreign key (business_id, branch_id) references public.branches (business_id, id)
);

create table public.business_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  tax_mode text not null default 'not_configured' check (tax_mode in ('not_configured', 'inclusive', 'exclusive')),
  default_tax_rate numeric(7,4) check (default_tax_rate is null or default_tax_rate >= 0),
  receipt_footer text,
  receipt_prefix text not null default 'SMS',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete restrict,
  branch_id uuid,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  request_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  foreign key (business_id, branch_id) references public.branches (business_id, id)
);
create index audit_logs_business_time_idx on public.audit_logs (business_id, created_at desc);
create index sales_business_time_idx on public.sales (business_id, created_at desc);
create index purchases_business_time_idx on public.purchases (business_id, created_at desc);
create index expenses_business_date_idx on public.expenses (business_id, expense_date desc);
create index memberships_user_idx on public.business_memberships (user_id, status);
create unique index memberships_global_user_uq on public.business_memberships (business_id, user_id) where branch_id is null;
create unique index memberships_branch_user_uq on public.business_memberships (business_id, user_id, branch_id) where branch_id is not null;
create index products_business_name_idx on public.products (business_id, name);

-- Membership helpers are SECURITY DEFINER and intentionally live in a non-exposed schema.
-- They return only booleans, pin search_path, and must be reviewed before production.
create or replace function private.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function private.can_access_branch(p_business_id uuid, p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (m.branch_id is null or p_branch_id is null or m.branch_id = p_branch_id)
  );
$$;

create or replace function private.has_business_role(p_business_id uuid, p_roles public.membership_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.business_memberships m
    where m.business_id = p_business_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = any(p_roles)
  );
$$;

revoke all on function private.is_business_member(uuid) from public;
revoke all on function private.can_access_branch(uuid, uuid) from public;
revoke all on function private.has_business_role(uuid, public.membership_role[]) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_business_member(uuid) to authenticated;
grant execute on function private.can_access_branch(uuid, uuid) to authenticated;
grant execute on function private.has_business_role(uuid, public.membership_role[]) to authenticated;

-- Enable RLS for all exposed application tables.
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.business_memberships enable row level security;
alter table public.branches enable row level security;
alter table public.product_categories enable row level security;
alter table public.products enable row level security;
alter table public.suppliers enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.expenses enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.business_settings enable row level security;
alter table public.audit_logs enable row level security;

-- Explicit Data API grants for signed-in application users only.
-- RLS below determines which rows/actions they can actually use.
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Profile: a user can read and update their own profile.
create policy profiles_select_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert_self on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Memberships: users see their own memberships only. Invitations/role changes are trusted workflows.
create policy memberships_select_self on public.business_memberships for select to authenticated using (user_id = (select auth.uid()));

-- Business and branch reads.
create policy businesses_select_member on public.businesses for select to authenticated using (private.is_business_member(id));
create policy branches_select_member on public.branches for select to authenticated using (private.can_access_branch(business_id, id));
create policy branches_insert_admin on public.branches for insert to authenticated
  with check (private.has_business_role(business_id, array['owner','manager']::public.membership_role[]));
create policy branches_update_admin on public.branches for update to authenticated
  using (private.has_business_role(business_id, array['owner','manager']::public.membership_role[]))
  with check (private.has_business_role(business_id, array['owner','manager']::public.membership_role[]));

-- Product catalogue: member read, authorised roles write; archive instead of hard delete.
create policy categories_select_member on public.product_categories for select to authenticated using (private.is_business_member(business_id));
create policy categories_insert_stock_roles on public.product_categories for insert to authenticated
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.membership_role[]));
create policy categories_update_stock_roles on public.product_categories for update to authenticated
  using (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.membership_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.membership_role[]));

create policy products_select_member on public.products for select to authenticated using (private.is_business_member(business_id));
create policy products_insert_stock_roles on public.products for insert to authenticated
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.membership_role[]));
create policy products_update_stock_roles on public.products for update to authenticated
  using (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.membership_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager']::public.membership_role[]));

-- Suppliers: stock/procurement roles maintain supplier details.
create policy suppliers_select_member on public.suppliers for select to authenticated using (private.is_business_member(business_id));
create policy suppliers_insert_roles on public.suppliers for insert to authenticated
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager','accountant']::public.membership_role[]));
create policy suppliers_update_roles on public.suppliers for update to authenticated
  using (private.has_business_role(business_id, array['owner','manager','stock_manager','accountant']::public.membership_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','stock_manager','accountant']::public.membership_role[]));

-- Customer records: cashiers may add/update customer contact records, but cannot delete history.
create policy customers_select_member on public.customers for select to authenticated using (private.is_business_member(business_id));
create policy customers_insert_roles on public.customers for insert to authenticated
  with check (private.has_business_role(business_id, array['owner','manager','cashier']::public.membership_role[]));
create policy customers_update_roles on public.customers for update to authenticated
  using (private.has_business_role(business_id, array['owner','manager','cashier']::public.membership_role[]))
  with check (private.has_business_role(business_id, array['owner','manager','cashier']::public.membership_role[]));

-- Posted transaction data is read-only through the ordinary client Data API.
-- Create/void/refund/receive/adjust operations must be transactional RPCs or Edge Functions.
create policy sales_select_member on public.sales for select to authenticated
  using (private.can_access_branch(business_id, branch_id));
create policy sale_items_select_member on public.sale_items for select to authenticated
  using (private.is_business_member(business_id));
create policy payments_select_finance_roles on public.payments for select to authenticated
  using (private.has_business_role(business_id, array['owner','manager','accountant']::public.membership_role[]));

create policy purchases_select_procurement_roles on public.purchases for select to authenticated
  using (private.can_access_branch(business_id, branch_id)
    and private.has_business_role(business_id, array['owner','manager','stock_manager','accountant']::public.membership_role[]));
create policy purchase_items_select_procurement_roles on public.purchase_items for select to authenticated
  using (private.has_business_role(business_id, array['owner','manager','stock_manager','accountant']::public.membership_role[]));

create policy stock_movements_select_stock_roles on public.stock_movements for select to authenticated
  using (private.can_access_branch(business_id, branch_id)
    and private.has_business_role(business_id, array['owner','manager','stock_manager']::public.membership_role[]));

create policy expenses_select_finance_roles on public.expenses for select to authenticated
  using (private.can_access_branch(business_id, branch_id)
    and private.has_business_role(business_id, array['owner','manager','accountant']::public.membership_role[]));
create policy expenses_insert_finance_roles on public.expenses for insert to authenticated
  with check (private.can_access_branch(business_id, branch_id)
    and private.has_business_role(business_id, array['owner','manager','accountant']::public.membership_role[]));
create policy expenses_update_finance_roles on public.expenses for update to authenticated
  using (private.can_access_branch(business_id, branch_id)
    and private.has_business_role(business_id, array['owner','manager','accountant']::public.membership_role[]))
  with check (private.can_access_branch(business_id, branch_id)
    and private.has_business_role(business_id, array['owner','manager','accountant']::public.membership_role[]));

-- Cash sessions are read-only through direct table access; open/close through validated RPCs.
create policy cash_sessions_select_member on public.cash_sessions for select to authenticated
  using (private.can_access_branch(business_id, branch_id));

create policy settings_select_member on public.business_settings for select to authenticated
  using (private.is_business_member(business_id));
create policy settings_update_admin on public.business_settings for update to authenticated
  using (private.has_business_role(business_id, array['owner','manager']::public.membership_role[]))
  with check (private.has_business_role(business_id, array['owner','manager']::public.membership_role[]));

create policy audit_logs_select_admin on public.audit_logs for select to authenticated
  using (private.has_business_role(business_id, array['owner','manager','accountant']::public.membership_role[]));

-- Append-only tables deliberately have no client UPDATE/DELETE/INSERT policies where
-- writes must go through trusted transaction workflows: sales, sale_items, payments,
-- purchases, purchase_items, stock_movements, cash_sessions and audit_logs.
-- The absence of a matching policy means authenticated direct writes are denied by RLS.

-- Updated-at triggers.
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger businesses_set_updated_at before update on public.businesses for each row execute function public.set_updated_at();
create trigger memberships_set_updated_at before update on public.business_memberships for each row execute function public.set_updated_at();
create trigger branches_set_updated_at before update on public.branches for each row execute function public.set_updated_at();
create trigger categories_set_updated_at before update on public.product_categories for each row execute function public.set_updated_at();
create trigger products_set_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger suppliers_set_updated_at before update on public.suppliers for each row execute function public.set_updated_at();
create trigger customers_set_updated_at before update on public.customers for each row execute function public.set_updated_at();
create trigger sales_set_updated_at before update on public.sales for each row execute function public.set_updated_at();
create trigger purchases_set_updated_at before update on public.purchases for each row execute function public.set_updated_at();
create trigger expenses_set_updated_at before update on public.expenses for each row execute function public.set_updated_at();

-- Additional production work required before real users:
-- 1. Add transactional RPCs for create-business, receive-purchase, adjust-stock and finalize-sale.
-- 2. Review and expand operation-specific policies before production; this starter policy set is intentionally restrictive.
-- 3. Add a secure onboarding flow to create business + owner membership atomically.
-- 4. Add Storage buckets and storage.objects RLS policies.
-- 5. Add integration idempotency/webhook tables and provider verification.
-- 6. Test every policy using at least two tenant accounts and all roles.
