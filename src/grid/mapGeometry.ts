import type { MapName } from '../types/esports';

export interface MapRect {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface MapSiteBox extends MapRect {
  site: 'A' | 'B' | 'C';
}

export interface MapCallout {
  label: string;
  x: number;
  y: number;
}

export interface TacticalMapLayout {
  mapName: MapName;
  corridors: MapRect[];
  walls: MapRect[];
  sites: MapSiteBox[];
  spawns: {
    atk: MapRect;
    def: MapRect;
  };
  callouts: MapCallout[];
}

export const MAP_LAYOUTS: Record<MapName, TacticalMapLayout> = {
  Ascent: {
    mapName: 'Ascent',
    corridors: [
      { x: 10, y: 12, w: 80, h: 76 },
    ],
    walls: [
      { x: 26, y: 20, w: 12, h: 16 },
      { x: 62, y: 22, w: 13, h: 15 },
      { x: 27, y: 49, w: 13, h: 16 },
      { x: 61, y: 50, w: 14, h: 15 },
      { x: 45, y: 38, w: 10, h: 10 },
      { x: 10, y: 38, w: 8, h: 12 },
      { x: 82, y: 39, w: 8, h: 12 },
    ],
    sites: [
      { site: 'A', x: 14, y: 16, w: 18, h: 18, label: 'A SITE' },
      { site: 'B', x: 68, y: 16, w: 18, h: 18, label: 'B SITE' },
    ],
    spawns: {
      def: { x: 38, y: 8, w: 24, h: 9, label: 'DEF SPAWN' },
      atk: { x: 37, y: 82, w: 26, h: 9, label: 'ATK SPAWN' },
    },
    callouts: [
      { label: 'A Main', x: 17, y: 63 },
      { label: 'A Tree', x: 35, y: 31 },
      { label: 'Catwalk', x: 40, y: 45 },
      { label: 'Mid Courtyard', x: 50, y: 55 },
      { label: 'Market', x: 63, y: 39 },
      { label: 'B Main', x: 82, y: 62 },
      { label: 'A Heaven', x: 26, y: 14 },
      { label: 'B Boat', x: 79, y: 14 },
    ],
  },
  Haven: {
    mapName: 'Haven',
    corridors: [
      { x: 8, y: 12, w: 84, h: 76 },
    ],
    walls: [
      { x: 24, y: 27, w: 9, h: 20 },
      { x: 44, y: 37, w: 12, h: 11 },
      { x: 66, y: 27, w: 9, h: 20 },
      { x: 25, y: 57, w: 11, h: 14 },
      { x: 64, y: 57, w: 11, h: 14 },
    ],
    sites: [
      { site: 'A', x: 10, y: 17, w: 16, h: 17, label: 'A SITE' },
      { site: 'B', x: 42, y: 18, w: 16, h: 15, label: 'B SITE' },
      { site: 'C', x: 74, y: 17, w: 16, h: 17, label: 'C SITE' },
    ],
    spawns: {
      def: { x: 39, y: 7, w: 22, h: 8, label: 'DEF SPAWN' },
      atk: { x: 38, y: 83, w: 24, h: 8, label: 'ATK SPAWN' },
    },
    callouts: [
      { label: 'A Long', x: 14, y: 64 },
      { label: 'A Short', x: 26, y: 49 },
      { label: 'Mid Window', x: 50, y: 52 },
      { label: 'Garage', x: 65, y: 45 },
      { label: 'C Long', x: 84, y: 64 },
      { label: 'A Link', x: 34, y: 22 },
      { label: 'C Link', x: 66, y: 22 },
    ],
  },
};

export function getMapLayout(mapName: MapName): TacticalMapLayout {
  return MAP_LAYOUTS[mapName] ?? MAP_LAYOUTS.Ascent;
}
