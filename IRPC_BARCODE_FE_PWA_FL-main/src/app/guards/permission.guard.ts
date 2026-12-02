import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import Swal from 'sweetalert2';
import { CrudService } from '../service/crud.service';
import { hasAnyPermission } from '../../models/pwa-menu-permission';

//  Route guard ตาม permission_key ใน ct_role_permission (role-list ของ Boardman)
//  อ่านสดจาก GET master/me/permission -- แหล่งเดียวกับที่การ์ดใน system-menu ใช้ และที่ API [RequirePermission] เช็ค
//  ใช้: canActivate: [permissionGuard(PWA_MENU_PERMISSIONS.palletManagement)] -- key ชุดเดียวกับการ์ดใน system-menu
//    - มีสิทธิ์ key ใด key หนึ่ง          -> เข้าได้
//    - ไม่มี token (ยังไม่ login)        -> กลับหน้า login
//    - ไม่มีสิทธิ์                        -> แจ้งเตือน แล้วกลับ system-menu
//    - โหลดสิทธิ์ไม่สำเร็จ (เน็ตหลุด ฯลฯ) -> ใช้ผลล่าสุดที่โหลดได้ของ token นี้ ; ยังไม่เคยโหลดได้เลย = ไม่มีสิทธิ์
//      (หน้า scan-pallet / load-to-truck ฯลฯ navigate กลับ job-accept ทุกครั้งที่สแกนเสร็จ ไม่ให้เด้งออกกลางงาน
//       เพราะ wifi บนรถ forklift สะดุดครั้งเดียว)

//  ผล me/permission ล่าสุด ผูกกับ token ที่ใช้โหลด (login ใหม่ = token ใหม่ ไม่ใช้ของ user คนก่อน)
let lastGranted: { token: string; keys: ReadonlySet<string> } | null = null;

export function permissionGuard(permissionKeys: readonly string[]): CanActivateFn {
  return () => {
    const router = inject(Router);
    const crudService = inject(CrudService);

    const token = sessionStorage.getItem('_ACCESS_TOKEN');
    if (!token) {
      return router.createUrlTree(['']);
    }

    const deny = () => {
      Swal.fire({
        icon: 'info',
        title: 'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งาน',
        confirmButtonText: 'ตกลง',
      });
      return router.createUrlTree(['/system-menu']);
    };

    const decide = (keys: ReadonlySet<string>) => (hasAnyPermission(keys, permissionKeys) ? true : deny());

    return crudService.GetMyPermission().pipe(
      map((res) => {
        const keys = new Set(res?.data ?? []);
        lastGranted = { token, keys };
        return decide(keys);
      }),
      catchError((err) => {
        console.error('ไม่สามารถโหลด permission (me/permission) ได้:', err);
        return of(lastGranted?.token === token ? decide(lastGranted.keys) : deny());
      }),
    );
  };
}
