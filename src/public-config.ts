import type { CloudConfig } from './core/sync-types'
declare const __KANO_PUBLIC_CONFIG__: CloudConfig | null
// Build-time public connection settings only. No password, secret key or token.
export const PUBLIC_CONFIG = __KANO_PUBLIC_CONFIG__
