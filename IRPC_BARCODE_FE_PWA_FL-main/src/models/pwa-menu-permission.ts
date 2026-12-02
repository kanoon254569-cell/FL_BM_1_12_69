//  สิทธิ์ของแต่ละการ์ดใน system-menu = permission_key ใน ct_role_permission (มีสิทธิ์ key ใด key หนึ่งก็เข้าได้)
//  อ่านสดจาก GET master/me/permission ใช้ร่วมกันทั้ง system-menu (การ์ด) และ permissionGuard (route)
//
//  !! ต้องตรงกับ PWA_MENU_ITEMS ใน WEB_BOARDMAN role-list.ts (modal แก้ไขบทบาท > On Tablet PWA)
//     แก้ที่หนึ่งต้องแก้อีกที่ด้วย
export const PWA_MENU_PERMISSIONS = {
  //  key แยกของ PWA ไม่ใช่ Module Permissions (inbound.* / outbound.* ...) ที่คุมเมนูงานของหน้า WEB
  job: ['pwa.job'],
  //  key แยกของ PWA ไม่ใช่ data.pallet_management ของหน้า WEB
  palletManagement: ['pwa.pallet_management'],
  //  หน้าเดียวมี 2 โหมด (Location / Truck) -> มีโหมดใดโหมดหนึ่งก็เข้าได้
  scanLocationInfo: ['on_function.location_info', 'on_function.truck_info'],
  reportBrokenBag: ['outbound.breakage_replacement'],
} as const;

export type PwaMenuKey = keyof typeof PWA_MENU_PERMISSIONS;

export function hasAnyPermission(granted: ReadonlySet<string>, keys: readonly string[]): boolean {
  return keys.some((key) => granted.has(key));
}
