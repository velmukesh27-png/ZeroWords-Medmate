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
