BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='20s';
SELECT encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex')='b16c35a98ee9e8f9e058e748edef6a3f9ab5a7fc0d5c444e8db4d9e7c53434b8' AS corpo_conforme,
 prosecdef,proconfig,proacl,current_setting('transaction_read_only') readonly
FROM pg_proc WHERE oid='public.conferma_incassi_impresa(uuid,uuid,jsonb,text,boolean)'::regprocedure;
ROLLBACK;
