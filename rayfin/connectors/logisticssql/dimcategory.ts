import { entity, int, role, text } from '@microsoft/rayfin-core';
import { Source } from '@microsoft/rayfin-connectors';

@role('authenticated', ['read'])
@entity()
export class dimcategory extends Source({ schema: 'dbo', table: 'dimcategory', primaryKey: [] }) {
  @int({ optional: true }) categorykey?: number;
  @text({ optional: true }) category?: string;
}
