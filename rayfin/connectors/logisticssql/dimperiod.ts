import { entity, int, role, text } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@role('authenticated', ['read'])
@entity()
export class dimperiod extends Source({ schema: 'dbo', table: 'dimperiod', primaryKey: [] }) {
  @int({ optional: true }) periodkey?: number;
  @text({ optional: true }) period?: string;
}
