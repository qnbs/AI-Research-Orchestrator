import { captureOpenRouterReturn } from './openRouterReturn';

// As early as possible: the one-time code must not stay in the address bar.
captureOpenRouterReturn();
