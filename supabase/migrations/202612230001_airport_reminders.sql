-- Unset values retain the existing trip clock and ungrouped checklist.
alter table public.bookings add column timezone text;
alter table public.checklist_items
  add column group_name text,
  add column remind_at timestamptz;
alter type public.notification_type add value if not exists 'CHECKLIST_REMINDER';
