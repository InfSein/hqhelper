declare module '*.svg' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<{}, {}, any>;
  export default component;
}

declare module 'virtual:game-data-manifest' {
  export interface CoreShardManifestItem {
    key: "items" | "recipes"
    index: number
    fileName: string
    devLoad?: () => Promise<{ default: Record<number, any> }>
  }

  export interface DescLoaderManifestItem {
    fileName: string
    devLoad?: () => Promise<{ default: Record<number, string> }>
  }

  export const isDev: boolean
  export const coreHash: string
  export const descHash: string
  export const coreShards: CoreShardManifestItem[]
  export const descLoaders: Record<"ja" | "en" | "zh", DescLoaderManifestItem>
}

declare global {
  interface Window {
    __loaderErrors?: string[]
    __loaderTexts?: {
      main: string
      sub: string
      link: string
      error: string
      loadingData?: string
      retry?: string
    }
    __updateLoaderProgress?: (percent: number, stageText?: string) => void
    __showLoaderError?: () => void
  }
}
