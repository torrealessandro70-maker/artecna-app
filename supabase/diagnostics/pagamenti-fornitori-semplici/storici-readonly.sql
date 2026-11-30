BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT jsonb_build_object('marker','ARTECNA_FORNITORI_STORICI_READONLY','readonly',current_setting('transaction_read_only'),
 'backend_ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),
 'righe',coalesce((SELECT jsonb_agg(jsonb_build_object('id',d.id,'fattura_id',d.fattura_id,'fornitore',d.fornitore_nome,
 'origine',d.origine_debito,'totale',d.importo_totale,'pagato',d.importo_pagato,'data_documento',d.data_documento,
 'scadenza',d.data_scadenza,'verifica_gestionale',d.verificato_at IS NOT NULL,'annullato',d.annullato_at IS NOT NULL,
 'motivo',CASE WHEN d.fattura_id IS NULL THEN 'Senza collegamento fattura' WHEN f.id IS NULL THEN 'Fattura assente'
 WHEN d.origine_debito IS NULL THEN 'Origine non verificata' WHEN d.importo_pagato IS NULL THEN 'Cumulativo sconosciuto' ELSE 'Importi da verificare' END) ORDER BY d.id)
 FROM public.pagamenti_fornitori d LEFT JOIN public.fatture_fornitori f ON f.id=d.fattura_id
 WHERE d.fattura_id IS NULL OR f.id IS NULL OR d.origine_debito IS NULL OR d.importo_pagato IS NULL
 OR d.importo_pagato<0 OR d.importo_pagato>d.importo_totale),'[]'::jsonb),'rollback_proven_by_row',false);
ROLLBACK;
