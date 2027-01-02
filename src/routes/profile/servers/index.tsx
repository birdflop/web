import type { RequestHandler } from '@qwik.dev/router';

// The servers are a section of the profile page now.
export const onGet: RequestHandler = ({ redirect }) => {
  throw redirect(301, '/profile/#my-servers');
};
