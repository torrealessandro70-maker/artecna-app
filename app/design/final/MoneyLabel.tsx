import { displayFixedEuro } from './presentation'
/** Display only: receives the exact two-decimal string produced by the existing caller. */
export default function MoneyLabel({fixed}: {fixed: string}) { return <span data-visual-money>{displayFixedEuro(fixed)}</span> }
