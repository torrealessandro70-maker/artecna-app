BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='20s';
SELECT p.oid::regprocedure::text funzione,pg_get_userbyid(p.proowner) proprietario,p.prosecdef,p.proconfig,p.proacl,
 encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex') corpo_canonico_sha256,
 current_setting('transaction_read_only') readonly
FROM pg_proc p WHERE p.oid='public.conferma_incassi_impresa(uuid,uuid,jsonb,text,boolean)'::regprocedure;
ROLLBACK;
