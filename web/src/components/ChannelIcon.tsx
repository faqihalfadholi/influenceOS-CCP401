import { Mail, MessageCircle } from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import { FaInstagram, FaLinkedin, FaSlack, FaWhatsapp } from 'react-icons/fa6'
import type { ContactChannel } from '../data/types'
import { CHANNEL_LABEL } from '../lib/statuses'

/**
 * All brand marks come from react-icons/fa6 rather than Simple Icons: the
 * installed `si` pack has no LinkedIn or Slack icon at all (3446 icons, zero
 * matches), so mixing packs would have meant inconsistent stroke weight across
 * the channel set.
 *
 * Colours use the theme's ink tokens rather than each brand's official colour —
 * these render at 14px, where full-chroma brand colours lose contrast.
 */
const ICONS: Record<ContactChannel, ComponentType<SVGProps<SVGSVGElement>>> = {
  whatsapp: FaWhatsapp,
  email: Mail,
  instagram: FaInstagram,
  linkedin: FaLinkedin,
  slack: FaSlack,
  other: MessageCircle,
}

const STYLES: Record<ContactChannel, string> = {
  whatsapp: 'text-success-ink',
  email: 'text-accent-ink',
  instagram: 'text-danger-ink',
  linkedin: 'text-accent-ink',
  slack: 'text-warning-ink',
  other: 'text-muted',
}

export function ChannelIcon({
  channel,
  className = 'size-3.5',
}: {
  channel: ContactChannel
  className?: string
}) {
  const Icon = ICONS[channel]
  return (
    <Icon
      aria-label={CHANNEL_LABEL[channel]}
      className={`${STYLES[channel]} ${className} shrink-0`}
      role="img"
    />
  )
}
