-- Local synthetic schema only. Policy names, roles and true/empty expressions
-- reproduce the READ ONLY Production catalog observed on 2026-11-29.
-- RLS remains disabled here; these policies do not protect reads in that state.
CREATE POLICY "allow delete cantieri" ON public.cantieri FOR DELETE TO anon USING(true);
CREATE POLICY "allow insert cantieri" ON public.cantieri FOR INSERT TO anon WITH CHECK(true);
CREATE POLICY "allow select cantieri" ON public.cantieri FOR SELECT TO anon USING(true);
CREATE POLICY "allow update cantieri" ON public.cantieri FOR UPDATE TO anon USING(true) WITH CHECK(true);
CREATE POLICY "delete cantieri" ON public.cantieri FOR DELETE TO anon USING(true);
CREATE POLICY "allow all" ON public.preventivi_cantiere FOR ALL TO PUBLIC USING(true) WITH CHECK(true);
CREATE POLICY "allow delete preventivi" ON public.preventivi_cantiere FOR DELETE TO anon USING(true);
CREATE POLICY "allow insert preventivi" ON public.preventivi_cantiere FOR INSERT TO anon WITH CHECK(true);
CREATE POLICY "allow select preventivi" ON public.preventivi_cantiere FOR SELECT TO anon USING(true);
CREATE POLICY "allow update preventivi" ON public.preventivi_cantiere FOR UPDATE TO anon USING(true) WITH CHECK(true);
