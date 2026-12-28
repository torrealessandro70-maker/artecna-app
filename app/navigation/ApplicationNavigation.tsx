'use client';
import { useEffect, useLayoutEffect, useRef, type ReactNode, type KeyboardEvent } from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen, X, Bell } from 'lucide-react';
import { useNavigationPreferences } from './useNavigationPreferences';
import BrandLogo from '../branding/BrandLogo';
import { GuidaBarra } from '../guida/PulsanteGuida';
import InstallaApp from '../components/avvio/InstallaApp';
import './navigation.css';

type ControlledPreferences={expanded:boolean;group:string|null};
const same=(a:ControlledPreferences|null,b:ControlledPreferences)=>a?.expanded===b.expanded&&a.group===b.group;
export default function ApplicationNavigation({title,activeLabel,mobile,mobileOpen,onMobileOpen,expanded,onExpandedChange,group,onGroupChange,children}:{title:string;activeLabel:string;mobile:boolean;mobileOpen:boolean;onMobileOpen:(open:boolean)=>void;expanded:boolean;onExpandedChange:(expanded:boolean)=>void;group:string|null;onGroupChange:(group:string|null)=>void;children:ReactNode}){
  const nav=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null),header=useRef<HTMLElement>(null),returnTo=useRef<'toggle'|'content'>('toggle');
  const {message,ready,expanded:storedExpanded,group:storedGroup,replace}=useNavigationPreferences();
  const lastStore=useRef<ControlledPreferences|null>(null),lastControl=useRef<ControlledPreferences|null>(null),pending=useRef<ControlledPreferences|null>(null);
  // Keep the original stable React setters and handlers in the application.
  // Restore external preferences before paint; never save initial defaults over them.
  useLayoutEffect(()=>{
    if(!ready)return;
    const stored={expanded:storedExpanded,group:storedGroup},controlled={expanded,group};
    if(!same(lastStore.current,stored)){
      lastStore.current=stored;pending.current=stored;
      if(!same(controlled,stored)){onExpandedChange(stored.expanded);onGroupChange(stored.group);return;}
    }
    if(pending.current){if(!same(controlled,pending.current))return;pending.current=null;lastControl.current=controlled;return;}
    if(!same(lastControl.current,controlled)){lastControl.current=controlled;lastStore.current=controlled;replace({version:1,expanded,group:group as typeof storedGroup});}
  },[ready,storedExpanded,storedGroup,expanded,group,onExpandedChange,onGroupChange,replace]);
  useEffect(()=>{
    if(!mobile||!mobileOpen)return;
    const main=document.getElementById('area-lavoro-principale'),previous=main?.inert;
    if(main)main.inert=true;if(header.current)header.current.inert=true;
    nav.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const currentHeader=header.current,currentToggle=toggle.current;
    return()=>{if(main)main.inert=previous??false;if(currentHeader)currentHeader.inert=false;if(returnTo.current==='content')main?.focus({preventScroll:true});else currentToggle?.focus({preventScroll:true});returnTo.current='toggle';};
  },[mobile,mobileOpen]);
  function keydown(event:KeyboardEvent<HTMLElement>){
    if(!mobile||!mobileOpen||(event.target as HTMLElement).closest('dialog[open]'))return;
    if(event.key==='Escape'){event.preventDefault();onMobileOpen(false);return;}
    if(event.key==='Tab'){
      const all=[...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(e=>e.getClientRects().length&&!e.closest('[inert]'));
      const first=all[0],last=all.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    }
  }
  return <>
    <a className="ao-skip" href="#area-lavoro-principale">Vai al contenuto</a>
    <header className="ao-app-header" ref={header}>
      <button type="button" className="ao-shell-toggle" ref={toggle} aria-controls="menu-laterale-principale" aria-expanded={mobile?mobileOpen:expanded} aria-label={mobile?'Apri menu':expanded?'Riduci menu alle icone':'Espandi menu'} onClick={()=>mobile?onMobileOpen(!mobileOpen):onExpandedChange(!expanded)}>{mobile?<Menu size={21}/>:expanded?<PanelLeftClose size={20}/>:<PanelLeftOpen size={20}/>}</button>
      <div className="ao-breadcrumb"><span>{title}</span><strong>{activeLabel}</strong></div>
      <div style={{marginInlineStart:'auto', flexShrink:0, display:'flex', alignItems:'center', gap:6}}>
        <InstallaApp compact />
        <GuidaBarra titolo={activeLabel} />
      </div>
    </header>
    {mobile&&mobileOpen&&<button type="button" tabIndex={-1} className="ao-nav-backdrop" onClick={()=>onMobileOpen(false)} aria-label="Chiudi menu laterale"/>}
    <aside id="menu-laterale-principale" className="ao-navigation" aria-label="Menu principale" role={mobile&&mobileOpen?'dialog':undefined} aria-modal={mobile&&mobileOpen?true:undefined} ref={nav} data-expanded={expanded} data-mobile-open={mobileOpen} inert={mobile&&!mobileOpen} onKeyDown={keydown}
      onClickCapture={e=>{if(!expanded&&(e.target as HTMLElement).closest('[data-nav-expand]'))onExpandedChange(true);}}
      onClick={e=>{if(mobile&&mobileOpen&&(e.target as HTMLElement).closest('[data-nav-leaf="true"]')){returnTo.current='content';onMobileOpen(false);}}}>
      <div className="ao-nav-brand"><BrandLogo/><button type="button" className="ao-nav-close" aria-label="Chiudi menu" onClick={()=>onMobileOpen(false)}><X size={20}/></button></div>
      <nav className="ao-nav-items" aria-label="Aree applicative">{children}</nav>
      {message&&<p className="ao-nav-message" role="status">{message}</p>}
    </aside>
  </>;
}

export function NavigationNotifications({children}:{children:ReactNode}){return <div className="ao-nav-notifications"><span className="ao-notification-visual" aria-hidden="true"><Bell size={19}/><span className="ao-nav-text">Centro notifiche</span></span>{children}</div>;}
