-- Vodič: nova tema „Prehrana” (hrana, deklaracija, odabir).
alter table public.articles drop constraint articles_cluster_check;
alter table public.articles add constraint articles_cluster_check
  check (cluster in ('kraj-zivota', 'nakon-smrti', 'tugovanje', 'prigodni-datumi', 'zdravlje', 'prehrana'));
