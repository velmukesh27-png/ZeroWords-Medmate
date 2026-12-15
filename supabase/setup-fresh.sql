-- Fresh projects only. Run once instead of running the three migrations separately.
begin;
create table profiles(created_at timestamptz default clock_timestamp(),id uuid primary key references auth.users on delete cascade,full_name text,email text,phone_number text,profile_image_url text,preferred_language text default 'en',account_status text default 'active',updated_at timestamptz default now());
alter table profiles enable row level security;
revoke all on profiles from anon,authenticated;
create table user_roles(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),user_id uuid unique references profiles on delete cascade,role text not null default 'patient' check(role in ('patient','caregiver','pharmacist','administrator')),assigned_by uuid references profiles on delete set null);
alter table user_roles enable row level security;
revoke all on user_roles from anon,authenticated;
create table patient_profiles(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),user_id uuid unique references profiles on delete cascade,accessibility jsonb,preferred_audio_language text);
alter table patient_profiles enable row level security;
revoke all on patient_profiles from anon,authenticated;
create table pharmacist_profiles(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),user_id uuid unique references profiles on delete cascade,verified boolean default false,metadata jsonb);
alter table pharmacist_profiles enable row level security;
revoke all on pharmacist_profiles from anon,authenticated;
create table caregiver_profiles(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),user_id uuid unique references profiles on delete cascade);
alter table caregiver_profiles enable row level security;
revoke all on caregiver_profiles from anon,authenticated;
create table caregiver_relationships(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),patient_id uuid references profiles on delete cascade,caregiver_id uuid references profiles on delete cascade,permissions text default 'read',revoked_at timestamptz,unique(patient_id,caregiver_id));
alter table caregiver_relationships enable row level security;
revoke all on caregiver_relationships from anon,authenticated;
create table consent_records(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),user_id uuid references profiles on delete cascade,consent_type text,purpose text,consent_status boolean,consent_version int default 1,withdrawn_at timestamptz);
alter table consent_records enable row level security;
revoke all on consent_records from anon,authenticated;
create table prescriptions(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),patient_id uuid references profiles on delete cascade,uploaded_by uuid references profiles,storage_path text unique,original_file_name text,extraction_status text,review_status text default 'pending');
alter table prescriptions enable row level security;
revoke all on prescriptions from anon,authenticated;
create table prescription_extractions(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),prescription_id uuid unique references prescriptions on delete cascade,extracted_data jsonb,extraction_confidence real,missing_fields jsonb,provider text);
alter table prescription_extractions enable row level security;
revoke all on prescription_extractions from anon,authenticated;
create table dataset_sources(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),dataset_name text,source_url text,licence text,attribution text,last_verified_at date);
alter table dataset_sources enable row level security;
revoke all on dataset_sources from anon,authenticated;
create table medicines(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),generic_name text,brand_name text,strength text,dosage_form text,manufacturer text,barcode text,reference_source uuid references dataset_sources,verification_status boolean default false,updated_at timestamptz default now());
alter table medicines enable row level security;
revoke all on medicines from anon,authenticated;
create table medicine_images(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),medicine_id uuid unique references medicines,image_storage_path text,image_source text,licence text,attribution text,verification_status boolean default false);
alter table medicine_images enable row level security;
revoke all on medicine_images from anon,authenticated;
create table medication_plans(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),patient_id uuid references profiles on delete cascade,prescription_id uuid references prescriptions on delete cascade,created_by uuid references profiles,approved_by uuid references profiles,approval_status text default 'approved',language text,start_date date,end_date date,version int,updated_at timestamptz default now(),unique(prescription_id,version),check(patient_id<>approved_by and end_date>=start_date));
alter table medication_plans enable row level security;
revoke all on medication_plans from anon,authenticated;
create table medication_instructions(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),plan_id uuid unique references medication_plans on delete cascade,medicine_id uuid references medicines,dose text,frequency text,route text,food_instruction text,duration int,additional_instruction text,verified_status boolean);
alter table medication_instructions enable row level security;
revoke all on medication_instructions from anon,authenticated;
create table medication_schedules(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),instruction_id uuid unique references medication_instructions on delete cascade,scheduled_time time,schedule_label text,reminder_enabled boolean default false);
alter table medication_schedules enable row level security;
revoke all on medication_schedules from anon,authenticated;
create table audio_assets(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),instruction_id uuid references medication_instructions on delete cascade,language text,audio_storage_path text,provider text,generation_status text);
alter table audio_assets enable row level security;
revoke all on audio_assets from anon,authenticated;
create table qr_access_tokens(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),patient_id uuid references profiles on delete cascade,plan_id uuid references medication_plans on delete cascade,token_hash text unique,expiry_time timestamptz,revoked_at timestamptz);
alter table qr_access_tokens enable row level security;
revoke all on qr_access_tokens from anon,authenticated;
create table notifications(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),user_id uuid references profiles on delete cascade,notification_type text,message_reference uuid,read_status boolean default false);
alter table notifications enable row level security;
revoke all on notifications from anon,authenticated;
create table audit_logs(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),actor_id uuid references profiles on delete set null,action text,resource_type text,resource_id uuid,metadata jsonb);
alter table audit_logs enable row level security;
revoke all on audit_logs from anon,authenticated;
create table analytics_events(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),anonymous_user_id uuid,event_name text,event_category text,event_timestamp timestamptz default now(),application_version text default '4.0',platform text default 'web',language text,metadata jsonb);
alter table analytics_events enable row level security;
revoke all on analytics_events from anon,authenticated;
create table analytics_daily_aggregates(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),reporting_date date,metric_name text,dimension text,dimension_value text,metric_value int,aggregation_version int);
alter table analytics_daily_aggregates enable row level security;
revoke all on analytics_daily_aggregates from anon,authenticated;
create table dose_reports(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),plan_id uuid references medication_plans on delete cascade,day date,result text check(result in ('taken','missed')),unique(plan_id,day));
alter table dose_reports enable row level security;
revoke all on dose_reports from anon,authenticated;
create table participants(created_at timestamptz default clock_timestamp(),id uuid primary key default gen_random_uuid(),user_id uuid unique references profiles on delete cascade);
alter table participants enable row level security;
revoke all on participants from anon,authenticated;
create index on prescriptions(patient_id);
create index on medication_plans(patient_id);
create index on analytics_events(event_timestamp);
create index on consent_records(user_id,created_at);
insert into storage.buckets(id,name,public) values ('medical','medical',false);
alter table analytics_events add constraint participant_reference foreign key(anonymous_user_id) references participants(id) on delete cascade;
create index on analytics_events(anonymous_user_id);
create index on caregiver_relationships(caregiver_id);
create index on notifications(user_id);
create function medmate(u uuid,a text,d jsonb) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare r text; p uuid; x uuid; m uuid; i uuid; k uuid; v int; t date; h text; lang text; b boolean; outp jsonb='{}'; ev text;
begin
insert into profiles(id,email,full_name) select id,email,raw_user_meta_data->>'full_name' from auth.users where id=u on conflict do nothing;
insert into user_roles(user_id) values(u) on conflict do nothing;
select role,preferred_language into strict r,lang from user_roles join profiles on profiles.id=user_id where user_id=u and account_status='active' for update;
if r='pharmacist' and not exists(select from pharmacist_profiles where user_id=u and verified) then raise exception 'unverified'; end if;
if r='patient' then insert into patient_profiles(user_id) values(u) on conflict do nothing; end if;
x=(d->>'id')::uuid;
if a='state' then
outp=jsonb_build_object('role',r,'language',lang,'uid',u,'analytics',exists(select from participants where user_id=u));
if r='caregiver' then
outp=outp||jsonb_build_object('alerts',coalesce((select jsonb_agg(row_to_json(z)) from (
select n.id,n.created_at from notifications n join medication_plans l on l.id=n.message_reference join caregiver_relationships c on c.patient_id=l.patient_id and c.caregiver_id=u and c.revoked_at is null and c.permissions='notify' where n.user_id=u and not n.read_status and l.approval_status='approved' order by n.created_at desc limit 10) z),'[]'));
end if;
if r in ('patient','caregiver') then
outp=outp||jsonb_build_object('plans',coalesce((select jsonb_agg(to_jsonb(z) order by z.start_date desc) from (
select l.id,l.patient_id,l.language,l.start_date,l.end_date,l.version,l.approval_status,g.generic_name,g.brand_name,g.strength,g.dosage_form,j.dose,j.route,j.food_instruction,j.additional_instruction,s.scheduled_time,s.reminder_enabled,f.image_storage_path,f.attribution,
(select jsonb_object_agg(day,result) from dose_reports where plan_id=l.id) reports
from medication_plans l join medication_instructions j on j.plan_id=l.id join medicines g on g.id=j.medicine_id join medication_schedules s on s.instruction_id=j.id left join medicine_images f on f.medicine_id=g.id and f.verification_status
where (r='patient' and l.patient_id=u) or (r='caregiver' and l.approval_status='approved' and exists(select from caregiver_relationships c where c.patient_id=l.patient_id and caregiver_id=u and revoked_at is null))) z),'[]'),
'links',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'email',q.email,'notify',permissions='notify')) from caregiver_relationships c join profiles q on q.id=case when r='patient' then caregiver_id else patient_id end where revoked_at is null and ((r='patient' and patient_id=u) or (r='caregiver' and caregiver_id=u))),'[]'));
end if;
if r in ('patient','pharmacist') then
outp=outp||jsonb_build_object('queue',coalesce((select jsonb_agg(jsonb_build_object('id',y.id,'status',review_status,'created',y.created_at,'ocr',extraction_status,'data',case when r='pharmacist' then extracted_data end,'path',case when r='pharmacist' then storage_path end,'confidence',extraction_confidence) order by y.created_at desc) from prescriptions y left join prescription_extractions e on e.prescription_id=y.id where (r='patient' and patient_id=u) or (r='pharmacist' and patient_id<>u and review_status<>'rejected')),'[]'));
end if;
if r in ('administrator','pharmacist') then outp=outp||jsonb_build_object('library',coalesce((select jsonb_agg(to_jsonb(g)||jsonb_build_object('photo',image_storage_path,'checked',f.verification_status,'source',image_source,'licence',f.licence,'credit',f.attribution)) from medicines g left join medicine_images f on f.medicine_id=g.id),'[]'));end if;
if r='administrator' then
outp=outp||jsonb_build_object('accounts',(select jsonb_agg(jsonb_build_object('id',q.id,'email',email,'role',role)) from profiles q join user_roles on user_id=q.id),'audit',(select jsonb_agg(z) from (select action,created_at from audit_logs order by created_at desc limit 30) z));
end if;
elsif a='assign' and r='administrator' and x<>u then
update user_roles set role=d->>'role',assigned_by=u where user_id=x;
update pharmacist_profiles set verified=false where user_id=x;
if d->>'role'='pharmacist' then insert into pharmacist_profiles(user_id,verified,metadata) values(x,true,jsonb_build_object('by',u)) on conflict(user_id) do update set verified=true,metadata=excluded.metadata; end if;
elsif a='consent' then
b=(d->>'enabled')::boolean;
insert into consent_records(user_id,consent_type,purpose,consent_status,withdrawn_at) values(u,'analytics','Optional usage and reported outcomes',b,case when not b then now() end);
if b then insert into participants(user_id) values(u) on conflict do nothing;ev='participation';
else delete from analytics_events where anonymous_user_id=(select id from participants where user_id=u);delete from participants where user_id=u;end if;
elsif a='language' then update profiles set preferred_language=d->>'language' where id=u;
elsif a='upload' and r='patient' then
insert into consent_records(user_id,consent_type,purpose,consent_status) values(u,'review','Verified pharmacist review',true);insert into prescriptions(patient_id,uploaded_by,storage_path,extraction_status) values(u,u,d->>'path',d->>'status') returning id into x;
insert into prescription_extractions(prescription_id,extracted_data,extraction_confidence,missing_fields,provider) values(x,d->'data',(d->>'confidence')::real,d->'data'->'missing','Tesseract English');
ev='upload';insert into analytics_events(anonymous_user_id,event_name,language,event_category) select id,case when d->>'status'='extracted' then 'ocr-readable' else 'manual-review' end,lang,'review' from participants where user_id=u;
elsif a='add' and r='administrator' then
insert into dataset_sources(dataset_name,source_url,licence,attribution,last_verified_at) values(d->>'name',d->>'source',d->>'licence',d->>'credit',current_date) returning id into k;
insert into medicines(generic_name,brand_name,strength,dosage_form,manufacturer,barcode,reference_source) values(d->>'name',d->>'brand',d->>'strength',d->>'form',d->>'manufacturer',d->>'barcode',k) returning id into x;
insert into medicine_images(medicine_id,image_storage_path,image_source,licence,attribution) values(x,d->>'path',d->>'source',d->>'licence',d->>'credit');
elsif a='verify' and r='pharmacist' then
update medicines set verification_status=true where id=x;
update medicine_images set verification_status=true where medicine_id=x;
elsif a in ('approve','reject') and r='pharmacist' then
select patient_id into strict p from prescriptions where id=x and patient_id<>u and review_status<>'rejected' for update;
if a='reject' then update prescriptions set review_status='rejected' where id=x and review_status='pending';
else
select id into strict m from medicines where id=(d->>'medicine')::uuid and verification_status;
update prescriptions set review_status='approved' where id=x;
select coalesce(max(version),0)+1 into v from medication_plans where prescription_id=x;
update medication_plans set approval_status='superseded' where prescription_id=x;
t=(d->>'start')::date;
insert into medication_plans(patient_id,prescription_id,created_by,approved_by,language,start_date,end_date,version) values(p,x,u,u,d->>'language',t,t+(d->>'days')::int-1,v) returning id into k;
insert into medication_instructions(plan_id,medicine_id,dose,route,frequency,food_instruction,duration,additional_instruction,verified_status) values(k,m,d->>'dose',d->>'route','daily',d->>'food',(d->>'days')::int,d->>'script',true) returning id into i;
insert into medication_schedules(instruction_id,scheduled_time) values(i,(d->>'time')::time);
end if;
insert into analytics_events(anonymous_user_id,event_name,language,event_category)
select c.id,a,q.preferred_language,'review' from participants c join profiles q on q.id=c.user_id where c.user_id=p;
if a='approve' then
insert into analytics_events(anonymous_user_id,event_name,language,event_category)
select c.id,'food-'||(d->>'food'),q.preferred_language,'medication' from participants c join profiles q on q.id=c.user_id where c.user_id=p;
end if;
elsif a='invite' and r='patient' then
insert into qr_access_tokens(patient_id,token_hash,expiry_time) values(u,d->>'hash',now()+interval '10 minutes');
elsif a='accept' and r in ('patient','caregiver') then
update qr_access_tokens set revoked_at=now() where token_hash=d->>'hash' and revoked_at is null and expiry_time>now() and patient_id<>u returning patient_id into strict p;
if exists(select from prescriptions where patient_id=u) then raise exception 'patient';end if;
update user_roles set role='caregiver' where user_id=u;
insert into caregiver_profiles(user_id) values(u) on conflict do nothing;
insert into caregiver_relationships(patient_id,caregiver_id) values(p,u) on conflict(patient_id,caregiver_id) do update set revoked_at=null,permissions='read';
insert into consent_records(user_id,consent_type,purpose,consent_status) values(p,'sharing','Read current plans and reports',true);ev='QR';
elsif a='alerts' and r='patient' then
b=(d->>'enabled')::boolean;
update caregiver_relationships set permissions=case when b then 'notify' else 'read' end where id=x and patient_id=u and revoked_at is null returning caregiver_id into strict k;
insert into consent_records(user_id,consent_type,purpose,consent_status) values(u,'notifications','Share report changes with linked caregiver',b);
delete from notifications where user_id=k and message_reference in (select id from medication_plans where patient_id=u);
elsif a='dismiss' and r='caregiver' then
update notifications set read_status=true where user_id=u and id=x;
elsif a='revoke' then
delete from notifications where user_id in (select caregiver_id from caregiver_relationships where id=x and (patient_id=u or caregiver_id=u)) and message_reference in (select id from medication_plans where patient_id in (select patient_id from caregiver_relationships where id=x));update caregiver_relationships set revoked_at=now() where (patient_id=u or caregiver_id=u) and id=x;
update qr_access_tokens set revoked_at=now() where patient_id=u;
insert into consent_records(user_id,consent_type,purpose,consent_status,withdrawn_at) values(u,'sharing','Cancel access or invitations',false,now());
elsif a in ('report','reminder') and r='patient' then
select start_date into strict t from medication_plans where id=x and patient_id=u and approval_status='approved' and (now() at time zone 'Asia/Kolkata')::date between start_date and end_date;
if a='report' then
insert into dose_reports(plan_id,day,result) values(x,(now() at time zone 'Asia/Kolkata')::date,d->>'result') on conflict(plan_id,day) do update set result=excluded.result;ev=d->>'result';
insert into notifications(user_id,notification_type,message_reference) select caregiver_id,'report updated',x from caregiver_relationships where patient_id=u and permissions='notify' and revoked_at is null;
else update medication_schedules set reminder_enabled=(d->>'enabled')::boolean where instruction_id in (select id from medication_instructions where plan_id=x);ev='reminder';end if;
elsif a='event' then ev=d->>'metric';
elsif a='stats' and r='administrator' then
outp=jsonb_build_object('rows',coalesce((select jsonb_agg(z) from (
select event_name metric,language,event_timestamp::date as day,count(*) total,count(distinct anonymous_user_id) people from analytics_events where event_timestamp::date between (d->>'from')::date and (d->>'to')::date and (d->>'language'='' or language=d->>'language') group by 1,2,3 having count(distinct anonymous_user_id)>=5 order by 3) z),'[]'));
else raise exception 'denied';end if;
if ev is not null then insert into analytics_events(anonymous_user_id,event_name,language,event_category) select id,ev,lang,r from participants where user_id=u;end if;
if a<>'event' then insert into audit_logs(actor_id,action,resource_id) values(u,a,x);end if;
return outp;
end $$;
revoke execute on function medmate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function medmate(uuid,text,jsonb) to service_role;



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

do $verify$
begin
 if not exists (select from storage.buckets where id='medical' and public=false)
 or has_function_privilege('authenticated','public.medmate(uuid,text,jsonb)','EXECUTE')
 or has_function_privilege('anon','public.medmate(uuid,text,jsonb)','EXECUTE')
 or not has_function_privilege('service_role','public.medmate(uuid,text,jsonb)','EXECUTE')
 or exists(select from pg_class where relnamespace='public'::regnamespace and relname in ('profiles','prescriptions','medication_plans','user_roles') and not relrowsecurity)
 then raise exception 'MedMate privileges check failed'; end if;
end $verify$;
-- Apply once after 002_portals. One revision per prescription, one plan per medicine.
alter table public.medication_plans
 drop constraint medication_plans_prescription_id_version_key,
 add column line_no integer not null default 1 check(line_no between 1 and 15),
 add unique(prescription_id,version,line_no);

alter function public.medmate(uuid,text,jsonb) rename to medmate_v2;
revoke all on function public.medmate_v2(uuid,text,jsonb) from public,anon,authenticated,service_role;
create function public.medmate(u uuid,a text,d jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 result jsonb; rx uuid; patient uuid; revision integer; line jsonb; idx integer:=0;
 plan uuid; instruction uuid; start_day date; med uuid; current_count integer;
begin
 if a in ('publish','approve') then
  rx := (d->>'id')::uuid;
  select patient_id into strict patient from public.prescriptions
    where id=rx and patient_id<>u and review_status<>'rejected' for update;
  select coalesce(max(version),0),count(*) into revision,current_count
    from public.medication_plans where prescription_id=rx and approval_status='approved';
  if a='approve' then
   if current_count>1 then raise exception 'review all medicines';end if;
   return public.medmate_v2(u,a,d);
  end if;
  if revision is distinct from (d->>'revision')::int then raise exception 'stale review';end if;
  if jsonb_typeof(d->'items') is distinct from 'array' or jsonb_array_length(d->'items') not between 1 and 15
    or (select count(distinct (v->>'medicine')::uuid) from jsonb_array_elements(d->'items') v)<>jsonb_array_length(d->'items')
    then raise exception 'invalid medicine list';end if;
  for line in select value from jsonb_array_elements(d->'items') loop
   idx:=idx+1;
   if line->'confirmed' is distinct from 'true'::jsonb or
      exists(select 1 from unnest(array['medicine','time','start','dose','route','days','language','food','script']) as field where nullif(btrim(line->>field),'') is null)
      or (line->>'days')::integer not between 1 and 365
      or line->>'language' not in ('en','hi','kn','te','ta','ml')
      or line->>'food' not in ('before','after','with','empty','unspecified')
      or line->>'time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      then raise exception 'incomplete review';end if;
   select g.id into strict med from public.medicines g join public.medicine_images f on f.medicine_id=g.id
     where g.id=(line->>'medicine')::uuid and g.verification_status and f.verification_status for share of g,f;
   if idx=1 then
    -- Existing verified pharmacist check, supersession, first schedule and audit.
    result:=public.medmate_v2(u,'approve',line||jsonb_build_object('id',rx));
    select version into strict revision from public.medication_plans where prescription_id=rx and approval_status='approved';
   else
    start_day:=(line->>'start')::date;
    insert into public.medication_plans(patient_id,prescription_id,created_by,approved_by,language,start_date,end_date,version,line_no)
    values(patient,rx,u,u,line->>'language',start_day,start_day+(line->>'days')::int-1,revision,idx) returning id into plan;
    insert into public.medication_instructions(plan_id,medicine_id,dose,route,frequency,food_instruction,duration,additional_instruction,verified_status)
    values(plan,med,line->>'dose',line->>'route','daily',line->>'food',(line->>'days')::int,line->>'script',true) returning id into instruction;
    insert into public.medication_schedules(instruction_id,scheduled_time) values(instruction,(line->>'time')::time);
    insert into public.analytics_events(anonymous_user_id,event_name,language,event_category)
    select c.id,'food-'||(line->>'food'),q.preferred_language,'medication' from public.participants c join public.profiles q on q.id=c.user_id where c.user_id=patient;
   end if;
  end loop;
  return jsonb_build_object('count',idx,'version',revision);
 end if;
 if a='handoff' then
  select l.id,l.patient_id into strict plan,patient from public.medication_plans l
   join public.pharmacist_profiles f on f.user_id=u and f.verified
   join public.user_roles r on r.user_id=u and r.role='pharmacist'
   join public.profiles p on p.id=u and p.account_status='active'
   where l.prescription_id=(d->>'id')::uuid and l.line_no=1 and l.approved_by=u and l.approval_status='approved';
  insert into public.qr_access_tokens(patient_id,plan_id,purpose,token_hash,expiry_time) values(patient,plan,'handoff',d->>'hash',now()+interval '10 minutes');
  insert into public.audit_logs(actor_id,action,resource_id) values(u,a,plan);
  return jsonb_build_object('plan',plan);
 end if;
 result:=public.medmate_v2(u,a,d);
 if a='redeem' then
  result:=result||jsonb_build_object('plans',(select jsonb_agg(l.id order by l.line_no) from public.medication_plans l
   join public.medication_plans base on base.id=(result->>'plan')::uuid and l.prescription_id=base.prescription_id and l.version=base.version
   where l.patient_id=u and l.approval_status='approved'));
 elsif a='state' and result ? 'queue' then
  result:=result||jsonb_build_object('queue',coalesce((select jsonb_agg(item||jsonb_build_object('revision',coalesce(s.rev,0),'medicineCount',s.n) order by pos)
    from jsonb_array_elements(result->'queue') with ordinality q(item,pos)
    cross join lateral (select max(version) rev,count(*) n from public.medication_plans where prescription_id=(item->>'id')::uuid and approval_status='approved') s),'[]'::jsonb));
 end if;
 return result;
end $$;
revoke all on function public.medmate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.medmate(uuid,text,jsonb) to service_role;
commit;
select 'MedMate schema ready' as result;
