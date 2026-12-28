'use client';
import { ChevronDown, PanelsTopLeft, Zap, ChartNoAxesCombined, Tags } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSitePreferences } from './useSitePreferences';
import type { DISCLOSURES } from './preferences';
export default function SiteDisclosure({ id, title, hidden = false, children }: {
    id: typeof DISCLOSURES[number];
    title: string;
    hidden?: boolean;
    children: ReactNode;
}) { const { prefs, save } = useSitePreferences(); return <details hidden={hidden} className="sc-disclosure" open={prefs.open[id]} onToggle={e => { const open = e.currentTarget.open; if (open !== prefs.open[id])
    save({ ...prefs, open: { ...prefs.open, [id]: open } }); }}><summary data-guida={{ areas: 'ca-aree', sal: 'ca-avanzamento', quick: 'ca-rapide', source: 'ca-classificazione' }[id]}>{id === 'quick' ? <Zap size={17}/> : id === 'source' ? <Tags size={17}/> : id === 'sal' ? <ChartNoAxesCombined size={17}/> : <PanelsTopLeft size={17}/>}<span>{title}</span><ChevronDown size={16}/></summary>{children}</details>; }
