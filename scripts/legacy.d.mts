export declare const MODULES: Record<string, string>;
export declare function moduleJs(name: string): string | null;
export declare function legacyPage(opt?: { iconHref?: string; modBase?: string }): string;
export declare function writeLegacy(outDir: string): void;
