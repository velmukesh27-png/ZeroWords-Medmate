-- Preserve v1 contract and restrict both entry points to the trusted server.
alter function medmate(uuid,text,jsonb) rename to medmate_v1;
alter table qr_access_tokens add column purpose text not null default 'caregiver' check(purpose in ('caregiver','handoff'));
create unique index audio_path_lookup on public.audio_assets(audio_storage_path);
grant select on public.medication_instructions to service_role;
grant select,insert,update on public.audio_assets to service_role;
create index plan_review_lookup on medication_plans(prescription_id,approval_status);
create index event_cohort on analytics_events(language,event_timestamp,event_name);
create index queue_by_status on prescriptions(review_status,created_at);
create function medmate(u uuid,a text,d jsonb) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare result jsonb; r text; k uuid; p uuid;
begin
if a in ('handoff','redeem') then
select role into strict r from public.user_roles join public.profiles on profiles.id=user_id where user_id=u and account_status='active';
if a='handoff' and r='pharmacist' and exists(select from public.pharmacist_profiles where user_id=u and verified) then
select id,patient_id into strict k,p from public.medication_plans where prescription_id=(d->>'id')::uuid and approval_status='approved' and approved_by=u;
insert into public.qr_access_tokens(patient_id,plan_id,purpose,token_hash,expiry_time) values(p,k,'handoff',d->>'hash',now()+interval '10 minutes');
elsif a='redeem' and r='patient' then
update public.qr_access_tokens set revoked_at=now() where patient_id=u and purpose='handoff' and token_hash=d->>'hash' and expiry_time>now() and revoked_at is null and plan_id in (select id from public.medication_plans where approval_status='approved') returning plan_id into strict k;
else raise exception 'denied';end if;
insert into public.audit_logs(actor_id,action,resource_id) values(u,a,k);
return jsonb_build_object('plan',k);
end if;
if a='accept' and not exists(select from public.qr_access_tokens where token_hash=d->>'hash' and purpose='caregiver') then raise exception 'wrong purpose';end if;
result=public.medmate_v1(u,a,d);
if a='state' then
r=result->>'role';
result=result||jsonb_build_object('name',(select nullif(split_part(full_name,' ',1),'') from public.profiles where id=u));
if r='pharmacist' then
result=result||jsonb_build_object('cases',coalesce((select jsonb_object_agg(y.id,jsonb_build_object('person',left(y.patient_id::text,8),'owned',exists(select from public.medication_plans l where l.prescription_id=y.id and l.approved_by=u and l.approval_status='approved'))) from public.prescriptions y where y.patient_id<>u and y.review_status<>'rejected'),'{}'));
elsif r='caregiver' then
result=result||jsonb_build_object('patients',coalesce((select jsonb_object_agg(c.patient_id,q.email) from public.caregiver_relationships c join public.profiles q on q.id=c.patient_id where c.caregiver_id=u and c.revoked_at is null),'{}'));
elsif r='administrator' then
result=result||jsonb_build_object('growth',coalesce((select jsonb_agg(z order by z.day) from (select created_at::date as day,count(*) as total from public.profiles group by 1) z),'[]'),'consenting',(select count(*) from public.participants));
end if;
end if;
return result;
end $$;
revoke all on function public.medmate(uuid,text,jsonb) from public,authenticated,anon;
revoke all on function public.medmate_v1(uuid,text,jsonb) from public,authenticated,anon,service_role;
grant execute on function public.medmate(uuid,text,jsonb) to service_role;
