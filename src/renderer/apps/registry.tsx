/** Application registry: one entry per module. Adding a module = adding an entry here. */
import type { ComponentType } from 'react';
import type { AppId } from '../../core/apps';
import type { AppProps } from '../shell/AppFrame';
import { IconCamera, IconDrone, IconGlobe, IconMap, IconPerson, IconPlus, IconRadio, IconSatellite, IconSearch, IconText, type IconComponent } from '../components/icons';
import { Landing } from './Landing';
import { makePlaceholder } from './Placeholder';
import { Coms } from './Coms';
import { SysFunc } from './SysFunc';
import { Office } from './Office';
import { Lookup } from './Lookup';
import { Medical } from './Medical';
import { ImageAnalyse } from './ImageAnalyse';
import { Uav } from './Uav';
import { Maps } from './Maps';
import { Browser } from './Browser';

export interface AppDef {
  id: AppId;
  title: string;
  Icon: IconComponent;
  fkey?: string;
  /** Red "!" in the launcher (e.g. browser is insecure during operations). */
  warn?: boolean;
  /** Launcher entry shown in red. */
  red?: boolean;
  Component: ComponentType<AppProps>;
}

export const APPS: AppDef[] = [
  { id: 'uav', title: 'UAV Cockpit', Icon: IconDrone, fkey: 'F5', Component: Uav },
  { id: 'maps', title: 'Maps Offline + Weather', Icon: IconMap, fkey: 'F6', Component: Maps },
  { id: 'sat', title: 'SatSystem', Icon: IconSatellite, Component: makePlaceholder('sat') },
  { id: 'coms', title: 'Coms', Icon: IconRadio, Component: Coms },
  { id: 'image', title: 'Image Analyse', Icon: IconCamera, Component: ImageAnalyse },
  { id: 'lookup', title: 'Lookup', Icon: IconSearch, fkey: 'F7', Component: Lookup },
  { id: 'browser', title: 'Internet Browser', Icon: IconGlobe, warn: true, Component: Browser },
  { id: 'office', title: 'Office', Icon: IconText, fkey: 'F8', Component: Office },
  { id: 'sysfunc', title: 'SysFunc Admin', Icon: IconPerson, Component: SysFunc },
  { id: 'medical', title: 'Medical Logs', Icon: IconPlus, red: true, Component: Medical },
];

export const LANDING: Omit<AppDef, 'Icon'> = { id: 'landing', title: 'Landing', Component: Landing };

export function appDef(id: AppId): AppDef | Omit<AppDef, 'Icon'> {
  return id === 'landing' ? LANDING : APPS.find((a) => a.id === id)!;
}
