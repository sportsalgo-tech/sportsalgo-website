begin;
-- Both provider callbacks and staff receipts pass through this transaction.
create function public.apply_receipt() returns trigger language plpgsql set search_path='' as $$
declare b public.bookings%rowtype; paid integer;
begin
 if new.status <> 'paid' or (tg_op='UPDATE' and old.status='paid') then return new; end if;
 if new.amount <= 0 or new.razorpay_payment_id is null then raise exception 'Invalid receipt'; end if;
 if new.purpose='video' then
   if not exists(select 1 from public.videos v join public.event_members m on m.event_id=v.event_id
     where v.id=new.video_id and m.user_id=new.user_id and v.published and v.price=new.amount)
     then raise exception 'Invalid purchase'; end if;
   insert into public.video_purchases(user_id,video_id,payment_id) values(new.user_id,new.video_id,new.id);
 else
   select * into strict b from public.bookings where id=new.booking_id and user_id=new.user_id for update;
   paid:=b.amount_paid+new.amount;
   if b.status not in ('awaiting_advance','booked','awaiting_balance') or b.total_amount is null or paid>b.total_amount
    then raise exception 'Receipt requires reconciliation'; end if;
   update public.bookings set amount_paid=paid,
    status=case when b.status='awaiting_advance' and paid>=b.advance_amount then 'booked'
                when b.status='awaiting_balance' and paid=b.total_amount then 'completed' else b.status end,
    completed_at=case when b.status='awaiting_balance' and paid=b.total_amount then now() else b.completed_at end
    where id=b.id;
 end if;
 return new;
end $$;
revoke all on function public.apply_receipt() from public,anon,authenticated;
create trigger apply_receipt after insert or update of status on public.payments for each row execute function public.apply_receipt();
commit;
