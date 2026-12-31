/** S-3：潜る地点。メニューの「ポイント」（DivePoint）も、水上で好きな場所から潜る地点も同じ形で表す。 */
import { DIVE_POINTS, zoneAt, type DivePoint } from '../world/layout';

export type DiveSite = {
  /** DIVE_POINTS の id（光景の抽選・エリア名）。好きな場所では zoneAt の結果（offshore→dropoff） */
  area: string;
  name: string;
  x: number;
  z: number;
  /** 潜り始めの向き（カメラの yaw） */
  yaw: number;
  ads: boolean;
  /** 係留したボートの位置と向き */
  boat: { x: number; z: number; yaw: number };
};

/** 潜り始めの位置は船尾の後ろ（船の中心から後ろへ） */
export const SITE_BEHIND = 12;

/** 今の潜り方をそのまま作る（見た目と挙動を変えない） */
export function siteOfPoint(dp: DivePoint): DiveSite {
  const yaw = dp.yaw ?? Math.PI;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return {
    area: dp.id,
    name: dp.name,
    x: dp.x,
    z: dp.z,
    yaw,
    ads: dp.requires === 'ads',
    // ボートは潜り始めの向きの後ろ（少し右）
    boat: { x: dp.x + s * SITE_BEHIND + c * 2, z: dp.z + c * SITE_BEHIND - s * 2, yaw: yaw + 0.15 },
  };
}

/** エリアの id。offshore は dropoff の扱い */
export function areaIdAt(x: number, z: number): string {
  const a = zoneAt(x, z);
  return a === 'offshore' ? 'dropoff' : a;
}

/** 好きな場所（水上で停めたボートの位置と向き）から潜る地点。ボートは船首が +(sin yaw, cos yaw) 向き */
export function siteAt(bx: number, bz: number, boatYaw: number, ads = false): DiveSite {
  const area = areaIdAt(bx, bz);
  const dp = DIVE_POINTS.find((d) => d.id === area);
  const x = bx - Math.sin(boatYaw) * SITE_BEHIND;
  const z = bz - Math.cos(boatYaw) * SITE_BEHIND;
  return { area, name: dp?.name ?? '沖の海', x, z, yaw: boatYaw, ads, boat: { x: bx, z: bz, yaw: boatYaw } };
}
