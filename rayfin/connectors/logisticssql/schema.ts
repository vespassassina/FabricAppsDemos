// Source: logisticssql (fabric-sqlanalytics). Entities follow metadata.json: lower-case, keyless, read-only.
import type { GraphQLBackedConnector } from '@microsoft/rayfin-connector-fabric-graphql';
import type { ConnectorConfig } from '@microsoft/rayfin-connectors';

import type { dimcategory } from './dimcategory.js';
import type { dimperiod } from './dimperiod.js';
import type { history } from './history.js';
import type { journeys } from './journeys.js';

export { dimcategory } from './dimcategory.js';
export { dimperiod } from './dimperiod.js';
export { history } from './history.js';
export { journeys } from './journeys.js';

export const connectorConfig = {
  connector: 'fabric-sqlanalytics',
  operations: ['read'],
  // Column lists, as the browser client passes them, keep decorated classes out of the bundle.
  entities: {
    dimcategory: ['categorykey', 'category'],
    dimperiod: ['periodkey', 'period'],
    history: ['ordinal', 'periodkey', 'categorykey', 'value', 'target'],
    journeys: ['ordinal', 'shipment', 'origin', 'destination', 'promisehours', 'estimatehours', 'slackhours', 'revisionhours'],
  },
} as const satisfies ConnectorConfig;

export type LogisticssqlSchema = GraphQLBackedConnector<
  { dimcategory: typeof dimcategory; dimperiod: typeof dimperiod; history: typeof history; journeys: typeof journeys },
  typeof connectorConfig
>;
