export {};

declare global {
  interface Window {
    WISH?: { lang?: string; theme?: string };
    NewYearSound?: {
      preload: () => void;
      setEnabled: (v: boolean) => void;
      unlock: () => void;
      playSound: (type: string, scale?: number) => void;
      readonly enabled: boolean;
      readonly ctx: AudioContext | null;
    };
    Fireworks?: {
      play: (list: object[], end?: () => void) => void;
      write: (text: string, c: number | number[], hold: number, delay?: number, instant?: boolean, tag?: string, yOffset?: number, fontScale?: number, silent?: boolean) => number;
      launch: (x: number, y: number, kind: string, c: number, delay?: number, then?: (x: number, y: number) => void, scale?: number) => void;
      salvo: (n: number) => void;
      sound: { set: (on: boolean) => void; on: boolean };
      loop: (v: boolean) => void;
      lively: (v: number) => void;
      pause?: (v: boolean) => void;
      clear: (onlyTag?: string) => void;
      resize: () => void;
      colors: Record<string, number>;
      readonly size: [number, number, number];
    };
  }
}
