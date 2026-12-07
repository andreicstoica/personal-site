/** Build timestamp injected by Vite `define` in astro.config.mjs. */
declare const __BUILD_DATE__: string;

/** Document-lifetime flags that survive ClientRouter swaps. */
interface Window {
	__siteNameVt?: boolean;
	__weatherBannerSlid?: boolean;
	__weatherBannerOpened?: boolean;
}
