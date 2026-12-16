// Presentation only: percentages describe the positive slices, never a new ledger total.
export const coloriPeriodi=['var(--ao-chart-1)','var(--ao-chart-2)','var(--ao-chart-3)','var(--ao-chart-4)','var(--ao-chart-5)','var(--ao-chart-6)','var(--ao-chart-7)','var(--ao-chart-8)','var(--ao-chart-9)','var(--ao-chart-10)','var(--ao-chart-11)','var(--ao-chart-12)'] as const
export function quotePositive(valori:readonly (number|null)[],completo:boolean){
 const somma=valori.reduce<number>((s,v)=>s+(v!==null&&v>0?v:0),0)
 const base=completo&&Number.isSafeInteger(somma)?somma:null
 return {base,percentuali:valori.map(v=>base===null||v===null||v<0?null:base===0?0:v/base)}
}
export const percentuale=(v:number|null)=>v===null?'—':new Intl.NumberFormat('it-IT',{style:'percent',maximumFractionDigits:1}).format(v)
