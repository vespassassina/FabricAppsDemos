import { entity, int, role, text } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@role('authenticated', ['read'])
@entity()
export class journeys extends Source({ schema: 'dbo', table: 'journeys', primaryKey: [] }) {
  @int({ optional: true }) ordinal?: number;
  @text({ optional: true }) shipment?: string;
  @text({ optional: true }) origin?: string;
  @text({ optional: true }) destination?: string;
  @int({ optional: true }) promisehours?: number;
  @int({ optional: true }) estimatehours?: number;
  @int({ optional: true }) slackhours?: number;
  @int({ optional: true }) revisionhours?: number;
}
