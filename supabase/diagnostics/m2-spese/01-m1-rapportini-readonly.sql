BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
WITH gruppi AS (
 SELECT r.id,r.data,r.stato_operativo,count(p.id) totale,
 count(p.id) FILTER(WHERE p.rimossa_at IS NULL) attive,
 count(p.id) FILTER(WHERE p.rimossa_at IS NOT NULL) rimosse,
 round(sum(p.ore*p.costo_orario_interno_storico) FILTER(WHERE p.rimossa_at IS NULL),2) costo
 FROM public.rapportini r JOIN public.rapportino_prestazioni p ON p.rapportino_id=r.id
 GROUP BY r.id,r.data,r.stato_operativo
)
SELECT jsonb_build_object('marker','ARTECNA_M2_M1_COPERTURA_READONLY','readonly',current_setting('transaction_read_only'),
 'backend_ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),
 'criterio','Anno data rapportino; i rapportini con sole prestazioni rimosse non sono movimenti di maturato attivo',
 'anni',(SELECT jsonb_agg(a ORDER BY anno) FROM (
 SELECT substring(data::text FROM 1 FOR 4) anno,count(*) rapporti_complessivi,count(*) FILTER(WHERE attive>0) rapporti_con_attive,
 count(*) FILTER(WHERE attive=0) rapporti_solo_rimossi,sum(totale) prestazioni,sum(attive) attive,sum(rimosse) rimosse,sum(costo) costo_attivo,
 count(*) FILTER(WHERE stato_operativo='bozza' AND attive>0) rapporti_bozza FROM gruppi GROUP BY substring(data::text FROM 1 FOR 4)) a),
 'rapporti_solo_rimossi',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'data',data,'rimosse',rimosse) ORDER BY id),'[]') FROM gruppi WHERE attive=0),
 'legacy_non_collegate',(SELECT count(*) FROM public.timbrature t WHERE t.prestazione_rapportino_id IS NULL)) evidence;
ROLLBACK;
