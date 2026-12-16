import Image from 'next/image'

export type CompanyBrandIdentity = Readonly<{
  src: string
  accessibleName: string
  width: number
  height: number
}>

export const ARTECNA_BRAND: CompanyBrandIdentity = {
  src: '/branding/artecna-original.png',
  accessibleName: 'ARTECNA — Lavori edili',
  width: 2172,
  height: 724,
}

/** A local original asset; future company identities share this component. */
export default function BrandLogo({
  identity = ARTECNA_BRAND,
}: {
  identity?: CompanyBrandIdentity
}) {
  return (
    <span className="ao-brand-logo">
      <Image
        className="ao-brand-logo-image"
        src={identity.src}
        alt={identity.accessibleName}
        width={identity.width}
        height={identity.height}
        unoptimized
        loading="eager"
        draggable={false}
      />
    </span>
  )
}
