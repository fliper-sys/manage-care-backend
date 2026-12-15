import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route (or controller) as reachable without a bearer token.
 * Every route is protected by the global JwtAuthGuard unless it carries
 * this decorator.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
