-- Small helpers shared by the test files.
create schema test;
grant usage on schema test to anon, authenticated, service_role;
create function test.ok(p_pass boolean, p_name text) returns void language plpgsql as $$
begin
  if p_pass is not true then raise exception 'FAIL: %', p_name; end if;
  raise notice 'PASS: %', p_name;
end $$;
-- Runs a statement and reports whether it was refused.
create function test.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege or raise_exception then
  return true;
end $$;
grant execute on all functions in schema test to anon, authenticated, service_role;

