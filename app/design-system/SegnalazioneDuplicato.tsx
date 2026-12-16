'use client'
import type { ReactNode } from 'react'
import styles from '../components/SpeseDocumentali.module.css'
export default function SegnalazioneDuplicato({certo,children}:{certo:boolean;children?:ReactNode}){
 return <div className={certo?styles.duplicatoCerto:styles.duplicatoPossibile} role={certo?'alert':'status'}><strong>{certo?'DUPLICATO RILEVATO':'Possibile duplicato'}</strong><p>{certo?'Stessa impronta documentale o obbligazione: aprire la registrazione esistente. La nuova registrazione è bloccata.':'Corrispondenza da verificare: nessuna attribuzione automatica.'}</p>{children}</div>
}
