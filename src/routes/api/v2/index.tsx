import type { RequestHandler } from '@qwik.dev/router';

import { rgbOptions } from './rgb';
import { serverListOptions } from './servers';

export const apiEndpoints = {
  endpoints: {
    '/api/v2/rgb': {
      methods: {
        POST: 'Generate a gradient.',
        GET: 'Equivalent to POST, but with query parameters.',
      },
      options: rgbOptions,
      html: undefined as string[] | undefined,
    },
  },
};

// Apart from the RGB endpoint, whose docs page is built from the above.
const serverEndpoints = {
  '/api/v2/servers': {
    methods: { GET: 'List the servers on the server list.' },
    options: serverListOptions,
  },
  '/api/v2/servers/{id}': {
    methods: { GET: 'Look up one server, with its rank and icon.' },
  },
};

export const onGet: RequestHandler = ({ json }) => {
  throw json(200, {
    endpoints: { ...apiEndpoints.endpoints, ...serverEndpoints },
  });
};
