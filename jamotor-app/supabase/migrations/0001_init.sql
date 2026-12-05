-- JAMotor Workshop System - jalankan seluruh file ini di Supabase > SQL Editor
create table profiles(id uuid primary key references auth.users on delete cascade, nama text not null default '',
 role text not null default 'mekanik' check(role in('owner','kepala_mekanik','kepala_admin','mekanik','admin')),
 aktif boolean not null default false, created_at timestamptz default now());
create function my_role() returns text language sql stable security definer set search_path=public as $$select role from profiles where id=auth.uid() and aktif$$;
create function role_of(u uuid) returns text language sql stable security definer set search_path=public as $$select role from profiles where id=u$$;
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,nama) values(new.id,coalesce(new.raw_user_meta_data->>'nama',split_part(new.email,'@',1))); return new; end$$;
create trigger on_auth_user after insert on auth.users for each row execute function handle_new_user();
alter table profiles enable row level security;
create policy p_sel on profiles for select to authenticated using(true);
create policy p_upd on profiles for update to authenticated using(my_role()='owner') with check(my_role()='owner');

create sequence wo_seq;
create table work_orders(id uuid primary key default gen_random_uuid(), no_wo text unique, pelanggan text not null, telp text,
 tipe_motor text not null, nopol text not null, km int, keluhan text not null, mekanik_id uuid references profiles,
 status text not null default 'baru_masuk' check(status in('baru_masuk','menunggu_pemeriksaan','sedang_dikerjakan','menunggu_persetujuan_pelanggan','menunggu_sparepart','menunggu_verifikasi','selesai','sudah_diserahkan')),
 diagnosis text, catatan text, hasil_uji text, verified_by uuid references profiles, verified_at timestamptz,
 created_by uuid default auth.uid() references profiles, created_at timestamptz default now(), updated_at timestamptz default now());
create index on work_orders(nopol);
create table wo_checklist(id uuid primary key default gen_random_uuid(), wo_id uuid not null references work_orders on delete cascade, item text not null, ok boolean not null default false, unique(wo_id,item));
create table wo_parts(id uuid primary key default gen_random_uuid(), wo_id uuid not null references work_orders on delete cascade, nama text not null, qty int not null default 1, ket text, created_by uuid default auth.uid(), created_at timestamptz default now());
create table wo_photos(id uuid primary key default gen_random_uuid(), wo_id uuid not null references work_orders on delete cascade,
 jenis text not null check(jenis in('before','after')), path text not null, uploaded_by uuid default auth.uid(), created_at timestamptz default now(),
 check(path like 'wo/'||wo_id::text||'/'||jenis||'/%'));
create table wo_log(id bigserial primary key, wo_id uuid not null references work_orders on delete cascade, dari text, ke text, oleh uuid default auth.uid(), nama text, waktu timestamptz default now());

create function can_see_wo(w uuid) returns boolean language sql stable security definer set search_path=public as $$
select exists(select 1 from work_orders o where o.id=w and (my_role() in('owner','kepala_mekanik','kepala_admin','admin') or (my_role()='mekanik' and o.mekanik_id=auth.uid())))$$;
create function can_work_wo(w uuid) returns boolean language sql stable security definer set search_path=public as $$
select exists(select 1 from work_orders o where o.id=w and o.status not in('selesai','sudah_diserahkan') and (my_role() in('owner','kepala_mekanik') or (my_role()='mekanik' and o.mekanik_id=auth.uid())))$$;

create function wo_before_ins() returns trigger language plpgsql as $$
begin new.no_wo:='WO-'||to_char(now() at time zone 'Asia/Jakarta','YYMM')||'-'||lpad(nextval('wo_seq')::text,4,'0');
 new.nopol:=upper(regexp_replace(new.nopol,'\s','','g')); new.status:='baru_masuk'; return new; end$$;
create trigger t_wo_ins before insert on work_orders for each row execute function wo_before_ins();
create function wo_after_ins() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into wo_checklist(wo_id,item) select new.id,unnest(array['Rem depan & belakang','Lampu & lampu sein','Klakson','Oli mesin','Oli gardan / CVT','Rantai / V-belt','Ban & tekanan angin','Aki & kelistrikan','Busi & pengapian','Suspensi','Kebocoran / suara aneh','Tes jalan']);
 insert into wo_log(wo_id,dari,ke,nama) values(new.id,null,'baru_masuk',(select nama from profiles where id=auth.uid())); return new; end$$;
create trigger t_wo_ins2 after insert on work_orders for each row execute function wo_after_ins();

create function wo_before_upd() returns trigger language plpgsql security definer set search_path=public as $$
declare r text:=my_role(); nb int; na int; nc int;
begin
 if r is null then raise exception 'Akses ditolak'; end if;
 new.updated_at:=now();
 if r='mekanik' then
  if (new.mekanik_id,new.pelanggan,new.telp,new.tipe_motor,new.nopol,new.km,new.keluhan) is distinct from (old.mekanik_id,old.pelanggan,old.telp,old.tipe_motor,old.nopol,old.km,old.keluhan) then raise exception 'Mekanik tidak boleh mengubah data ini'; end if;
  if new.status<>old.status and new.status not in('sedang_dikerjakan','menunggu_persetujuan_pelanggan','menunggu_sparepart','menunggu_verifikasi') then raise exception 'Status tidak diizinkan untuk mekanik'; end if;
 elsif r in('admin','kepala_admin') then
  if (new.mekanik_id,new.diagnosis,new.catatan,new.hasil_uji) is distinct from (old.mekanik_id,old.diagnosis,old.catatan,old.hasil_uji) then raise exception 'Admin tidak boleh mengubah data teknis'; end if;
  if new.status<>old.status and not(old.status='selesai' and new.status='sudah_diserahkan') then raise exception 'Admin hanya dapat menyerahkan WO yang sudah selesai'; end if;
 elsif r='kepala_mekanik' then
  if new.status='selesai' and old.status<>'menunggu_verifikasi' then raise exception 'WO harus melalui status menunggu verifikasi'; end if;
 end if;
 if old.mekanik_id is null and new.mekanik_id is not null and new.status='baru_masuk' then new.status:='menunggu_pemeriksaan'; end if;
 if new.status<>old.status and new.status in('menunggu_verifikasi','selesai') then
  select count(*) filter(where jenis='before'),count(*) filter(where jenis='after') into nb,na from wo_photos where wo_id=new.id;
  select count(*) filter(where not ok) into nc from wo_checklist where wo_id=new.id;
  if nb<3 or na<3 then raise exception 'Foto BEFORE dan AFTER minimal 3 lembar (sekarang % / %)',nb,na; end if;
  if nc>0 then raise exception 'Checklist pemeriksaan belum lengkap (% item)',nc; end if;
  if coalesce(trim(new.diagnosis),'')='' or coalesce(trim(new.hasil_uji),'')='' then raise exception 'Diagnosis dan hasil pengujian wajib diisi'; end if;
 end if;
 if new.status='selesai' and old.status<>'selesai' then new.verified_by:=auth.uid(); new.verified_at:=now(); end if;
 return new; end$$;
create trigger t_wo_upd before update on work_orders for each row execute function wo_before_upd();
create function wo_after_upd() returns trigger language plpgsql security definer set search_path=public as $$
begin if new.status<>old.status then insert into wo_log(wo_id,dari,ke,nama) values(new.id,old.status,new.status,(select nama from profiles where id=auth.uid())); end if; return new; end$$;
create trigger t_wo_upd2 after update on work_orders for each row execute function wo_after_upd();

alter table work_orders enable row level security; alter table wo_checklist enable row level security; alter table wo_parts enable row level security; alter table wo_photos enable row level security; alter table wo_log enable row level security;
create policy w_sel on work_orders for select to authenticated using(can_see_wo(id));
create policy w_ins on work_orders for insert to authenticated with check(my_role() in('owner','admin','kepala_admin'));
create policy w_upd on work_orders for update to authenticated using(can_see_wo(id)) with check(can_see_wo(id));
create policy c_sel on wo_checklist for select to authenticated using(can_see_wo(wo_id));
create policy c_upd on wo_checklist for update to authenticated using(can_work_wo(wo_id));
create policy pa_sel on wo_parts for select to authenticated using(can_see_wo(wo_id));
create policy pa_ins on wo_parts for insert to authenticated with check(can_work_wo(wo_id));
create policy pa_del on wo_parts for delete to authenticated using(can_work_wo(wo_id));
create policy ph_sel on wo_photos for select to authenticated using(can_see_wo(wo_id));
create policy ph_ins on wo_photos for insert to authenticated with check(can_work_wo(wo_id));
create policy l_sel on wo_log for select to authenticated using(can_see_wo(wo_id));

-- Checklist harian
create table checklist_templates(id uuid primary key default gen_random_uuid(), peran text not null check(peran in('admin','mekanik')),
 fase text not null check(fase in('datang','operasional','pulang')), urut int not null default 0, item text not null,
 tipe text not null default 'cek' check(tipe in('cek','foto','nominal')), aktif boolean not null default true);
create table daily_logs(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references profiles,
 tanggal date not null default (now() at time zone 'Asia/Jakarta')::date, template_id uuid not null references checklist_templates,
 selesai boolean not null default true, foto_path text, nominal numeric, created_at timestamptz default now(), approved_by uuid references profiles, approved_at timestamptz,
 unique(user_id,tanggal,template_id));
create function approve_daily(p_user uuid,p_tgl date) returns void language plpgsql security definer set search_path=public as $$
declare r text:=my_role(); t text:=role_of(p_user);
begin if not(r='owner' or (r='kepala_mekanik' and t='mekanik') or (r='kepala_admin' and t='admin')) then raise exception 'Tidak berwenang menyetujui'; end if;
 update daily_logs set approved_by=auth.uid(),approved_at=now() where user_id=p_user and tanggal=p_tgl; end$$;
create table reports(id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references profiles,
 kategori text not null, kronologi text not null, foto_paths text[] default '{}', created_at timestamptz default now());
alter table checklist_templates enable row level security; alter table daily_logs enable row level security; alter table reports enable row level security;
create policy t_sel on checklist_templates for select to authenticated using(true);
create policy t_all on checklist_templates for all to authenticated using(my_role()='owner') with check(my_role()='owner');
create policy d_sel on daily_logs for select to authenticated using(user_id=auth.uid() or my_role()='owner' or (my_role()='kepala_mekanik' and role_of(user_id)='mekanik') or (my_role()='kepala_admin' and role_of(user_id)='admin'));
create policy d_ins on daily_logs for insert to authenticated with check(user_id=auth.uid() and my_role() is not null and approved_at is null and tanggal=(now() at time zone 'Asia/Jakarta')::date);
create policy d_upd on daily_logs for update to authenticated using(user_id=auth.uid() and approved_at is null and tanggal=(now() at time zone 'Asia/Jakarta')::date) with check(user_id=auth.uid() and approved_at is null);
create policy r_sel on reports for select to authenticated using(user_id=auth.uid() or my_role() in('owner','kepala_mekanik','kepala_admin'));
create policy r_ins on reports for insert to authenticated with check(user_id=auth.uid() and my_role() is not null);

insert into checklist_templates(peran,fase,urut,item,tipe) values
('admin','datang',1,'Absen datang','cek'),('admin','datang',2,'Cek seragam','cek'),('admin','datang',3,'Cek lampu bengkel dan area depan','foto'),('admin','datang',4,'Cek token dan kondisi listrik','foto'),
('admin','datang',5,'Cek air, toilet, dan saluran pembuangan','foto'),('admin','datang',6,'Cek kebersihan area dan ruang tunggu','foto'),('admin','datang',7,'Cek komputer, printer, kertas, aplikasi kasir','foto'),
('admin','datang',8,'Cek alat tulis: spidol, streples, pulpen, stempel, bon manual','cek'),('admin','datang',9,'Cek uang kas awal (Rp)','nominal'),
('admin','operasional',1,'Setiap motor masuk sudah dibuatkan WO','cek'),('admin','operasional',2,'Keluhan dan estimasi biaya sudah dikonfirmasi','cek'),('admin','operasional',3,'Pekerjaan tertunda sudah dipantau','cek'),('admin','operasional',4,'Komplain pelanggan sudah dicatat','cek'),
('admin','pulang',1,'Rekap transaksi dan kas (Rp kas akhir)','nominal'),('admin','pulang',2,'Status seluruh WO sudah diperiksa','cek'),('admin','pulang',3,'Meja dan dokumen sudah rapi','cek'),('admin','pulang',4,'Perangkat dimatikan sesuai SOP','cek'),('admin','pulang',5,'Laporan sudah diserahkan ke Owner','cek'),
('mekanik','datang',1,'Absen datang','cek'),('mekanik','datang',2,'Cek seragam','cek'),('mekanik','datang',3,'Seragam dan APD dipakai','cek'),('mekanik','datang',4,'Area kerja bersih','cek'),('mekanik','datang',5,'Kelengkapan alat diperiksa','cek'),('mekanik','datang',6,'Ikut briefing dan pembagian WO','cek'),
('mekanik','pulang',1,'Catatan WO dilengkapi','cek'),('mekanik','pulang',2,'Alat dirapikan','cek'),('mekanik','pulang',3,'Area kerja dibersihkan','cek'),('mekanik','pulang',4,'Pekerjaan tertunda dilaporkan','cek'),('mekanik','pulang',5,'Absen pulang','cek');

-- Storage foto (privat)
insert into storage.buckets(id,name,public) values('wo-photos','wo-photos',false) on conflict do nothing;
create policy s_ins on storage.objects for insert to authenticated with check(bucket_id='wo-photos' and my_role() is not null);
create policy s_sel on storage.objects for select to authenticated using(bucket_id='wo-photos' and case
 when split_part(name,'/',1)='wo' then can_see_wo(split_part(name,'/',2)::uuid)
 else my_role() in('owner','kepala_mekanik','kepala_admin') or split_part(name,'/',2)=auth.uid()::text end);
alter publication supabase_realtime add table work_orders;
-- Setelah membuat akun pertama Anda di Authentication > Users, jadikan Owner:
-- update profiles set role='owner',aktif=true,nama='Nama Owner' where id=(select id from auth.users where email='EMAIL_ANDA');
