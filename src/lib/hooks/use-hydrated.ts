"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/** False on the server and during hydration, true afterwards. For values only the browser knows, like the URL fragment. */
export const useHydrated = (): boolean => useSyncExternalStore(subscribe, () => true, () => false);
