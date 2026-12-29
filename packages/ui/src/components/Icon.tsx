import type { JSX } from 'solid-js';
import { icons, type IconName } from '../icons';

export function Icon(props: { name: IconName; size?: number }): JSX.Element {
  return (
    <svg aria-hidden="true" width={props.size ?? 20} height={props.size ?? 20}
      viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
      stroke-linecap="round" stroke-linejoin="round" style={{ 'flex-shrink': 0 }}>
      <path d={icons[props.name]} />
    </svg>
  );
}
