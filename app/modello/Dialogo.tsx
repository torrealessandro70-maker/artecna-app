'use client'

import {useEffect, useRef, type ComponentProps} from 'react'
import Editor from './Editor'
import css from './Modello.module.css'

export default function Dialogo(props: ComponentProps<typeof Editor>) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  },[])
  return <dialog aria-label="Modello aziendale" className={css.dialogo} ref={ref}
    onCancel={e=>{ e.preventDefault(); if (!e.currentTarget.querySelector('fieldset:disabled')) props.onChiudi() }}>
    <Editor {...props}/>
  </dialog>
}
