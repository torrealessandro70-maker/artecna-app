'use client';
import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Palette, Check, Copy, RotateCcw, Trash2, X } from 'lucide-react';
import * as E from './engine';
import { useArtecnaTheme } from './ThemeProvider';

export function AppearanceSettings() {
  const {prefs, ready, message, commit} = useArtecnaTheme();
  const [error,setError] = useState(''), [deleting,setDeleting] = useState(false);
  const id = useId(), theme = E.active(prefs), personal = prefs.custom.some(t=>t.id===theme.id);
  const update = (operation:()=>E.Preferences) => { try { commit(operation()); setError(''); setDeleting(false); } catch (e) { setError(e instanceof Error?e.message:'Impostazione non valida.'); } };
  const appearance = (part:Partial<E.Preferences['appearance']>) => update(()=>({...prefs,appearance:{...prefs.appearance,...part}}));
  function copy() {
    let n=1; while(prefs.custom.some(t=>t.name===`Tema personale ${n}`))n++;
    update(()=>E.putTheme(prefs,{...theme,name:`Tema personale ${n}`},{create:true}));
  }
  function color(key:'primary'|'secondary'|'menu', value:string) {
    if(personal)update(()=>E.putTheme(prefs,{...theme,[key]:value}));
  }
  return <section className="ao-settings" aria-labelledby={id+'-title'}>
    <header><span className="ao-eyebrow">Impostazioni · Solo questo browser</span><h2 id={id+'-title'}><Palette size={22} aria-hidden="true"/> Aspetto e personalizzazione</h2><p>Un tema condiviso da pagine e menu. Le preferenze si salvano automaticamente, senza modificare i dati dell’applicazione.</p></header>
    <fieldset disabled={!ready}><legend>Temi predefiniti</legend><div className="ao-presets">{E.PRESETS.map(t=><button type="button" key={t.id} className="ao-theme-card" aria-pressed={prefs.selectedId===t.id} onClick={()=>update(()=>({...prefs,selectedId:t.id}))}><span className="ao-swatch" aria-hidden="true"><i style={{background:t.menu}}/><i style={{background:t.primary}}/><i style={{background:t.secondary}}/></span><span>{t.name}</span>{prefs.selectedId===t.id&&<Check size={16} aria-hidden="true"/>}</button>)}</div></fieldset>
    <fieldset disabled={!ready}><legend>Temi personali <small>({prefs.custom.length}/20)</small></legend><div className="ao-personal-list">{prefs.custom.map(t=><button type="button" key={t.id} aria-pressed={t.id===prefs.selectedId} onClick={()=>update(()=>({...prefs,selectedId:t.id}))}>{t.name}{t.id===prefs.selectedId&&<Check size={15} aria-hidden="true"/>}</button>)}<button type="button" onClick={copy} disabled={prefs.custom.length>=E.MAX_THEMES}><Copy size={16} aria-hidden="true"/> Crea copia personale</button></div>
      {personal?<div className="ao-editor"><label>Nome del tema<input key={theme.id} defaultValue={theme.name} maxLength={40} onBlur={e=>update(()=>E.putTheme(prefs,{...theme,name:e.target.value}))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label><div className="ao-colors">{(['primary','secondary','menu'] as const).map((key,i)=><label key={key}>{['Colore primario','Colore secondario','Colore del menu'][i]}<span><input type="color" aria-label={['Colore primario','Colore secondario','Colore del menu'][i]} value={theme[key]} onChange={e=>color(key,e.target.value)}/><output>{theme[key].toUpperCase()}</output></span></label>)}</div><p>I colori del menu sono indipendenti dalle pagine. Il contrasto viene adattato per mantenere leggibili testi e grafici; successo, errori, avvisi e duplicati conservano il proprio significato.</p><div className="ao-actions">{deleting?<><span>Eliminare «{theme.name}»?</span><button type="button" className="ao-danger" onClick={()=>update(()=>E.removeTheme(prefs,theme.id))}>Conferma eliminazione</button><button type="button" onClick={()=>setDeleting(false)}>Annulla</button></>:<button type="button" className="ao-danger" onClick={()=>setDeleting(true)}><Trash2 size={16} aria-hidden="true"/> Elimina tema personale</button>}</div></div>:<p className="ao-hint">Per personalizzare i colori crea una copia del tema selezionato. Tutti i temi predefiniti restano sempre disponibili.</p>}
    </fieldset>
    <fieldset disabled={!ready}><legend>Visualizzazione</legend><div className="ao-options"><label>Modalità<select aria-label="Modalità" value={prefs.appearance.mode} onChange={e=>appearance({mode:e.target.value as E.Preferences['appearance']['mode']})}><option value="light">Chiara</option><option value="dark">Scura</option><option value="auto">Automatica · segue il sistema</option></select></label><label>Dimensione caratteri<select aria-label="Dimensione caratteri" value={prefs.appearance.fontSize} onChange={e=>appearance({fontSize:Number(e.target.value)})}>{[14,16,18,20].map(v=><option key={v} value={v}>{v} px</option>)}</select></label><label>Densità grafica<select aria-label="Densità grafica" value={prefs.appearance.density} onChange={e=>appearance({density:e.target.value as E.Preferences['appearance']['density']})}><option value="compact">Compatta</option><option value="comfortable">Confortevole</option><option value="airy">Ariosa</option></select></label><label>Arrotondamento<select aria-label="Arrotondamento" value={prefs.appearance.radius} onChange={e=>appearance({radius:Number(e.target.value)})}>{[0,8,12,16].map(v=><option value={v} key={v}>{v===0?'Netto':`${v} px`}</option>)}</select></label></div></fieldset>
    <div className="ao-actions"><button type="button" disabled={!ready} onClick={()=>update(()=>E.reset(prefs))}><RotateCcw size={16} aria-hidden="true"/> Ripristina ARTECNA</button><span className="ao-hint">Ripristina l’aspetto originale e conserva i temi personali.</span></div>
    <p role="status" aria-live="polite">{message}</p>{error&&<p role="alert" className="ao-error">{error}</p>}
  </section>;
}

export function AppearanceLauncher() {
  const dialog=useRef<HTMLDialogElement>(null), button=useRef<HTMLButtonElement>(null);
  const {ready}=useArtecnaTheme();
  return <><button type="button" className="ao-launcher" ref={button} disabled={!ready} onClick={()=>dialog.current?.showModal()}><Palette size={18} aria-hidden="true"/> Aspetto e personalizzazione</button>{ready&&createPortal(<dialog className="ao-dialog" ref={dialog} onClose={()=>button.current?.focus()} aria-label="Aspetto e personalizzazione"><button className="ao-close" type="button" onClick={()=>dialog.current?.close()} aria-label="Chiudi personalizzazione"><X size={20} aria-hidden="true"/></button><AppearanceSettings/></dialog>,document.body)}</>;
}
