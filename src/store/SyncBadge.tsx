import { CloudCheckIcon, CloudSlashIcon, DeviceMobileIcon, type Icon } from '@phosphor-icons/react';
import { href } from '@/lib/route';
import { useSync } from './sync';
/** One line that says where the data is. */
export function SyncBadge() {
  const { server, user, state, locked } = useSync(); if (server === null) return null;
  const [Icon, text]: [Icon, string] = user ? (state === 'offline' ? [CloudSlashIcon, 'Offline, saved here'] : state === 'error' ? [CloudSlashIcon, 'Sync has a problem'] : [CloudCheckIcon, state === 'busy' ? 'Syncing' : locked ? 'Synced' : `Synced as ${user}`]) : state === 'signedout' ? [CloudSlashIcon, 'Sign in to sync'] : [DeviceMobileIcon, server ? 'Only on this device' : 'Saved on this device'];
  return <a href={href('settings', 'account')}><Icon size={20} aria-hidden />{text}</a>;
}
