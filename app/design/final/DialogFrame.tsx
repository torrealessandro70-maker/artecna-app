'use client'
import { useEffect, useRef, type HTMLAttributes, type KeyboardEvent } from 'react'
export default function DialogFrame({children,onKeyDown,...props}: HTMLAttributes<HTMLDivElement>) {
  const root=useRef<HTMLDivElement>(null)
  useEffect(()=>{const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;const panel=root.current;if(panel&&!panel.contains(document.activeElement)){const first=panel.querySelector<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]');(first||panel).focus({preventScroll:true})}return()=>{if(previous?.isConnected)previous.focus({preventScroll:true})}},[])
  const keydown=(event:KeyboardEvent<HTMLDivElement>)=>{onKeyDown?.(event);if(event.defaultPrevented||event.key!=='Tab')return;const nodes=[...(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')||[])].filter(node=>node.getClientRects().length&&!node.closest('[hidden],[inert]'));const first=nodes[0],last=nodes.at(-1);if(!first){event.preventDefault();root.current?.focus();return}if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}}
  return <div {...props} ref={root} role={props.role||'dialog'} aria-modal={props['aria-modal']??true} tabIndex={-1} data-e9-dialog onKeyDown={keydown}>{children}</div>
}
