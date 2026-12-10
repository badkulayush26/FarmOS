begin;
select set_config('request.jwt.claim.sub', (select m.user_id::text from public.organization_members m join public.organizations o on o.id=m.organization_id where o.name='QA Other Farm 04155757' and m.role='owner' limit 1), true);
set local role authenticated;
select public.record_harvest_lot(gen_random_uuid(), l.field_season_id, l.warehouse_id, 'QA-VIEWER-POSITIVE', l.harvest_date, 8, 'kg', null)
from public.harvest_lots l join public.organizations o on o.id=l.organization_id
where o.name='QA Other Farm 04155757' and l.lot_code='QA-LAYOUT-10';
commit;