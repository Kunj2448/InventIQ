const isProdBuild = import.meta.env.MODE === 'production';

export const APP_INFO = {
  name: 'InventIQ',
  edition: isProdBuild ? 'InventIQ 3.0' : 'InventIQ 3.0 Dev',
  version: isProdBuild ? 'v3.0.0' : 'v3.0.0-dev',
};
