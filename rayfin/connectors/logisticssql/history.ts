import { entity, int, role } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@role('authenticated', ['read'])
@entity()
export class history extends Source({ schema: 'dbo', table: 'history', primaryKey: [] }) {
  @int({ optional: true }) ordinal?: number;
  @int({ optional: true }) periodkey?: number;
  @int({ optional: true }) categorykey?: number;
  @int({ optional: true }) value?: number;
  @int({ optional: true }) target?: number;
}
