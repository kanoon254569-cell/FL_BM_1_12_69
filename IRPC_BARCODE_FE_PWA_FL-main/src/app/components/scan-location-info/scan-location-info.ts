import { Component, inject, signal, ViewChild, ElementRef, AfterViewInit, OnInit, OnDestroy, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { firstValueFrom } from 'rxjs';
import { driver, DriveStep } from 'driver.js';
import { LoadingService } from '../../service/loading.service';
import { CrudService } from '../../service/crud.service';
import { TourService } from '../../service/tour.service';
import * as Type from '../../../models/variables-type';

//  สภาพหน้าจอของแต่ละ step ใน guided tour (ดู applyTourScene)
interface SliTourScene {
  mode: 'truck' | 'location';
  scanned?: boolean;
  manual?: boolean;
  pallets?: Type.PalletByLocationItem[];
}

interface SliTourStep {
  scene: SliTourScene;
  element?: string | (() => Element);
  title: string;
  description: string;
}

@Component({
  selector: 'app-scan-location-info',
  standalone: false,
  templateUrl: './scan-location-info.html',
  styleUrl: './scan-location-info.css'
})
export class ScanLocationInfoComponent implements OnInit, AfterViewInit, OnDestroy {
  private router = inject(Router);
  private loadingService = inject(LoadingService);
  private crudService = inject(CrudService);
  private tourService = inject(TourService);

  @ViewChild('_scanInput') _scanInput!: ElementRef;

  protected readonly _forkliftId = signal(
    sessionStorage.getItem('_FORKLIFT_ID') || 'FL-01'
  );
  protected readonly _selectedWarehouse = signal(
    sessionStorage.getItem('_SELECTED_WAREHOUSE') || 'None'
  );

  //  Permission ที่ decode มาจาก JWT ตอน login (เก็บไว้ที่ sessionStorage '_USER_INFO')
  //  ใช้แยกปุ่ม Truck / Location ในหน้านี้ตามสิทธิ์ที่ผู้ใช้มี
  private readonly userPermission = this.loadUserPermission();
  protected readonly _hasTruckPermission = this.hasPermission('truckInfo');
  protected readonly _hasLocationPermission = this.hasPermission('locationInfo');

  // activeMode can be 'truck' or 'location' -> เริ่มที่ Location ก่อน (ถ้าไม่มีสิทธิ์ Location ค่อยเป็น Truck)
  _activeMode = signal<'truck' | 'location'>(this._hasLocationPermission || !this._hasTruckPermission ? 'location' : 'truck');

  // Scanning state (รูปแบบเดียวกับหน้า pallet-management: ช่องซ่อนรับปืนสแกน + toggle พิมพ์เอง)
  _isScanning = signal(false);
  _isManualInputMode = signal(false);

  // States to represent whether we have scanned the item yet
  _isTruckScanned = signal(false);
  _isLocationScanned = signal(false);

  // Mock data for Truck mode
  _truckData = signal({
    shipment: '123456XXX',
    do: '123456XXX',
    grade: '12JK21',
    lot: '120745',
    name: 'Driver 01',
    licensePlate: 'XX 1234',
    shipTo: 'N/A',
    soldTo: 'N/A',
    dock: 'DOCK A1',
    sealNo: '123456XXX'
  });

  //  ข้อมูล Location ที่สแกน + Pallet ที่อยู่ใน Location นั้น
  //  (tr_pallet.current_location_type = 'MWH' AND current_location_id = location_id ของ location ที่สแกน)
  _locationData = signal<{
    locationDesc: string;
    warehouse: string;
    zone: string;
    floor: string;
    area: string;
    pallets: Type.PalletByLocationItem[];
  }>({ locationDesc: '', warehouse: '-', zone: '-', floor: '-', area: '-', pallets: [] });

  // =========================================
  // GUIDED TOUR (ปุ่ม "?" ที่ header) -- แนวเดียวกับหน้า pallet-management
  // =========================================
  //  สาธิตด้วยข้อมูลตัวอย่างเสมอ (ไม่เรียก API) แต่ละ step มี scene = โหมด / สแกนแล้วหรือยัง / โหมดพิมพ์ / pallet ใน location
  //  ตั้ง signal ตรงๆ แล้วรอ render 1 tick ค่อย moveTo -- จบ/ปิด tour คืนสภาพเดิมของผู้ใช้ทั้งหมด
  //  ระหว่าง tour: _tourActive บล็อกสแกน/พิมพ์/สลับโหมด + disableActiveInteraction กันกดปุ่มที่ไฮไลต์
  private _tourActive = false;

  ngOnInit(): void {
    this.tourService.register(() => this.startTour());
  }

  ngOnDestroy(): void {
    this.tourService.register(null);
  }

  private tourPallet(id: number, tonNo: number, qty: number): Type.PalletByLocationItem {
    return {
      id: -id, pallet_no: `PLA-ตัวอย่าง-${id}`, cost_center: '1312', grade: 'GRADE-A', lot: 'LOT001',
      ton_no: tonNo, qty, create_datetime: '',
    };
  }

  private applyTourScene(sc: SliTourScene): void {
    this._activeMode.set(sc.mode);
    this._isManualInputMode.set(!!sc.manual);
    this._isScanning.set(false);
    this._isTruckScanned.set(sc.mode === 'truck' && !!sc.scanned);
    this._isLocationScanned.set(sc.mode === 'location' && !!sc.scanned);
    this._locationData.set({
      locationDesc: 'WH42E05', warehouse: 'WH42', zone: 'E', floor: '05', area: 'WH42E05',
      pallets: sc.pallets ?? [],
    });
  }

  private startTour(): void {
    if (this._tourActive) return;
    this._tourActive = true;

    const saved = {
      mode: this._activeMode(), manual: this._isManualInputMode(), truck: this._isTruckScanned(),
      location: this._isLocationScanned(), locationData: this._locationData(),
    };

    const pallets = [this.tourPallet(1, 1, 1000), this.tourPallet(2, 2, 1000), this.tourPallet(3, 3, 750)];
    const locEmpty: SliTourScene = { mode: 'location' };
    const locScanned: SliTourScene = { mode: 'location', scanned: true, pallets };
    const truckEmpty: SliTourScene = { mode: 'truck' };
    const truckScanned: SliTourScene = { mode: 'truck', scanned: true };
    const firstPallet = () => document.querySelector('.main-content .pallet-item') as Element;

    const steps: SliTourStep[] = [
      // ---------- เลือกโหมด ----------
      { scene: locEmpty, element: '.main-content .mode-toggle-group', title: 'เลือกโหมด Truck / Location',
        description: '<b>tour นี้ใช้ข้อมูลตัวอย่างทั้งหมด ไม่มีการเรียกข้อมูลจากระบบ และหน้าจอเดิมจะกลับมาเมื่อจบ tour</b><br><br>'
          + 'หน้านี้มี 2 โหมด เลือกก่อนสแกน:<br>'
          + '• <b>Truck</b> = สแกนรถ ดูข้อมูลการขนส่ง<br>'
          + '• <b>Location</b> = สแกนตำแหน่งในคลัง ดูว่ามี Pallet อะไรวางอยู่<br>'
          + 'ปุ่มที่เป็นสีจาง = บัญชีนี้ไม่มีสิทธิ์โหมดนั้น กดแล้วจะขึ้นเตือน' },
      { scene: locEmpty, element: '.main-content .mode-btn:nth-of-type(2)', title: 'ปุ่ม Location',
        description: 'โหมดเริ่มต้นของหน้านี้ ปุ่มที่ถูกเลือกอยู่จะเป็นสีเข้ม การ์ดด้านล่างและด้านขวาจะเปลี่ยนเป็นข้อมูล Location' },

      // ---------- สแกน ----------
      { scene: locEmpty, element: '.main-content .scan-action-card', title: 'Scan Location',
        description: 'เข้าหน้านี้มาพร้อมสแกนทันที (ปุ่มขึ้น "พร้อมสแกน...") ยิงปืนสแกนที่ QR ป้าย Location ได้เลย '
          + 'ถ้าโฟกัสหลุด (เช่นแตะที่อื่น) แตะปุ่มนี้อีกครั้งเพื่อกลับมาพร้อมสแกน<br>'
          + 'QR ป้ายขึ้นต้นด้วย M เช่น <b>M42E05</b> ระบบจะแปลงเป็น <b>WH42E05</b> ให้เองก่อนค้นหา' },
      { scene: { ...locEmpty, manual: true }, element: '.main-content .scan-action-card', title: 'สวิตช์ พิมพ์',
        description: 'เปิดสวิตช์ "พิมพ์" ที่หัวการ์ด = เปลี่ยนปุ่มสแกนเป็นช่องพิมพ์ + ปุ่ม "ยืนยัน" (ตามตัวอย่างนี้) '
          + 'ใช้กรณีป้าย QR ชำรุดสแกนไม่ติด พิมพ์รหัส Location เช่น M42E05 แล้วกดยืนยันหรือ Enter '
          + 'ปิดสวิตช์ = กลับไปใช้ปืนสแกน' },

      // ---------- ผลลัพธ์ Location ----------
      { scene: locScanned, element: '.main-content .location-scanned-layout', title: 'ข้อมูล Location',
        description: 'หลังสแกนสำเร็จ การ์ดซ้ายจะบอกตำแหน่งที่สแกน: Warehouse, Zone, Floor และ Area '
          + 'ตรวจว่าตรงกับป้ายที่ยืนอยู่จริง' },
      { scene: locScanned, element: '.main-content .capacity-header', title: 'Pallet ใน Location',
        description: 'หัวการ์ดขวาบอกรหัส Location และจำนวน Pallet ทั้งหมดที่ระบบบันทึกว่าวางอยู่ตรงนี้ (ตัวอย่าง: 3 Pallet)' },
      { scene: locScanned, element: firstPallet, title: 'รายการ Pallet',
        description: 'แต่ละแถว = 1 Pallet บอก เกรด, ล็อต, ตันที่, Cost Center และ Qty (กก.) '
          + 'ใช้เทียบกับของจริงที่วางอยู่ ถ้าไม่ตรงให้แจ้งผู้ดูแลระบบ หรือไปตรวจ/แก้ที่หน้า "จัดการ Pallet"' },
      { scene: { mode: 'location', scanned: true, pallets: [] }, element: '.main-content .pallet-scroll-list', title: 'Location ว่าง',
        description: 'ถ้า Location นี้ไม่มี Pallet ในระบบ จะขึ้น "ไม่มี Pallet ใน Location นี้" '
          + 'ถ้าสแกนรหัสที่ไม่มีในระบบเลย จะขึ้นเตือน "ไม่พบ Location" แทน' },

      // ---------- Truck ----------
      { scene: truckEmpty, element: '.main-content .mode-btn:nth-of-type(1)', title: 'ปุ่ม Truck',
        description: 'สลับมาโหมดรถ การ์ดสแกนจะเปลี่ยนเป็น "Scan Truck" ยิง QR ของรถ (หรือเปิด "พิมพ์" แล้วพิมพ์ Truck ID)' },
      { scene: truckScanned, element: '.main-content .scanned-info-container.truck-mode', title: 'รถที่สแกน',
        description: 'หลังสแกนสำเร็จ การ์ดซ้ายแสดงรถที่สแกนได้' },
      { scene: truckScanned, element: '.main-content .truck-details-scroll-list', title: 'ข้อมูลรถ',
        description: 'ข้อมูลการขนส่งของรถคันนี้: Shipment, DO, Grade, Lot, ชื่อคนขับ (Name), ทะเบียนรถ (License Plate), '
          + 'Ship To, Sold To, Dock ที่เข้าจอด และเลขซีล (Seal No.) เลื่อนลงเพื่อดูครบทุกช่อง' },

      { scene: locEmpty, title: 'จบการสาธิต',
        description: 'ข้อมูลตัวอย่างจะถูกล้างออก และหน้าจอกลับเป็นเหมือนก่อนเริ่ม tour '
          + 'กดปุ่ม "?" ที่ header เพื่อดูซ้ำได้ทุกเมื่อ' },
    ];

    const go = (d: ReturnType<typeof driver>, i: number) => {
      if (i < 0) return;
      if (i >= steps.length) { d.destroy(); return; }
      this.applyTourScene(steps[i].scene);
      setTimeout(() => d.moveTo(i));
    };

    const drv = driver({
      showProgress: true,
      nextBtnText: 'ถัดไป',
      prevBtnText: 'ย้อนกลับ',
      doneBtnText: 'เสร็จสิ้น',
      disableActiveInteraction: true,
      steps: steps.map(({ element, title, description }) => ({ element, popover: { title, description } }) as DriveStep),
      onNextClick: (_el, _step, { driver: d }) => go(d, (d.getActiveIndex() ?? 0) + 1),
      onPrevClick: (_el, _step, { driver: d }) => go(d, (d.getActiveIndex() ?? 0) - 1),
      onDestroyed: () => {
        this._activeMode.set(saved.mode);
        this._isManualInputMode.set(saved.manual);
        this._isTruckScanned.set(saved.truck);
        this._isLocationScanned.set(saved.location);
        this._locationData.set(saved.locationData);
        this._tourActive = false;
        this.armWhenIdle(150);
      },
    });

    this.applyTourScene(steps[0].scene);
    setTimeout(() => drv.drive());
  }

  _onBack() {
    this.router.navigate(['/system-menu']);
  }

  //  สลับโหมด Truck / Location -> ถ้าไม่มีสิทธิ์โหมดนั้น แจ้งเตือนแทนการสลับ
  _onSelectMode(mode: 'truck' | 'location'): void {
    if (this._tourActive) return;
    const hasPermission = mode === 'truck' ? this._hasTruckPermission : this._hasLocationPermission;

    if (!hasPermission) {
      Swal.fire({
        icon: 'warning',
        title: 'บัญชีนี้ไม่มีสิทธิ์เข้าใช้งาน',
        confirmButtonText: 'ตกลง',
      });
      return;
    }

    this._activeMode.set(mode);
    this.armWhenIdle();
  }

  private focusInput(ref?: ElementRef) {
    setTimeout(() => ref?.nativeElement?.focus(), 0);
  }

  //  AUTO-ARM SCANNER (เหมือนหน้า pallet-management): ผู้ใช้ไม่ต้องกดปุ่มสแกนเอง
  //  โฟกัสหลุด (popup / loading / แตะที่ว่าง) -> รอจน popup/loading ปิดแล้ว arm กลับให้เอง
  //  ยกเว้นโหมดพิมพ์ หรือผู้ใช้ไปแตะช่องพิมพ์อื่น -> ไม่แย่งโฟกัส
  private isTypingField(el: Element | null): boolean {
    return !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.classList.contains('hidden-scanner-field');
  }

  private armWhenIdle(delay = 0) {
    const tick = () => {
      if (this._tourActive) return;
      if (this._isManualInputMode()) return;
      if (Swal.isVisible() || this.loadingService.isShowing) {
        setTimeout(tick, 300);
        return;
      }
      if (this.isTypingField(document.activeElement)) return;
      this._isScanning.set(true);
      this._scanInput?.nativeElement?.focus();
    };
    setTimeout(tick, delay);
  }

  @HostListener('window:focus')
  onWindowFocus(): void {
    this.armWhenIdle();
  }

  onScannerBlur(event: FocusEvent) {
    this._isScanning.set(false);
    if (this.isTypingField(event.relatedTarget as Element | null)) return;
    this.armWhenIdle();
  }

  //  เข้าหน้านี้มาให้พร้อมสแกนได้ทันที ไม่ต้องกดปุ่มสแกนเองก่อน
  ngAfterViewInit(): void {
    this.onClickScanButton();
  }

  onClickScanButton() {
    this._isScanning.set(true);
    this.focusInput(this._scanInput);
  }

  onToggleManualInputMode(checked: boolean) {
    this._isManualInputMode.set(checked);
    this._isScanning.set(false);
    if (!checked) this.armWhenIdle(150);
  }

  //  ปืนสแกนยิงโค้ดเข้าช่องซ่อน + Enter
  async onScannerEnter(input: HTMLInputElement) {
    const code = (input.value ?? '').trim();
    input.value = '';
    if (this._tourActive || !code || !this._isScanning()) return;
    await this.handleScanCode(code);
  }

  //  โหมดพิมพ์: ยืนยันโค้ดที่พิมพ์เอง -> logic เดียวกับสแกนจริง
  async onSubmitManualInput(input: HTMLInputElement) {
    const code = (input.value ?? '').trim();
    if (this._tourActive || !code) return;
    input.value = '';
    await this.handleScanCode(code);
  }

  //  สแกนเสร็จ (สำเร็จหรือ error) -> arm กลับเองเมื่อ loading/popup ปิดหมด สแกนถัดไปได้เลย
  //  (โหมดพิมพ์ armWhenIdle ไม่ทำอะไร)
  private async handleScanCode(code: string) {
    if (this._activeMode() === 'truck') await this.loadTruck();
    else await this.loadLocation(code);
    this.armWhenIdle();
  }

  // Mock Scan (Truck ยังไม่ต่อ API)
  private async loadTruck(): Promise<boolean> {
    this.loadingService.show('กำลังโหลดข้อมูล...');
    await new Promise((resolve) => setTimeout(resolve, 500));
    this.loadingService.hide();
    this._isTruckScanned.set(true);
    return true;
  }

  //  QR Location ที่สแกนได้ขึ้นต้นด้วย 'M' (เช่น M42E05) แต่ location_desc ใน master เป็น 'WH' (WH42E05)
  //  -> แปลง 'M' ตัวหน้าเป็น 'WH' ก่อนค้น (ถ้าขึ้นต้นด้วย 'WH' อยู่แล้วใช้ตามเดิม)
  private toLocationDesc(code: string): string {
    const upper = code.trim().toUpperCase();
    if (upper.startsWith('WH')) return upper;
    return upper.startsWith('M') ? `WH${upper.substring(1)}` : upper;
  }

  //  QR Location -> location_desc -> หา location_id จาก master MWH ก่อน แล้วค่อยดึง Pallet ใน location นั้น
  private async loadLocation(code: string): Promise<boolean> {
    this.loadingService.show('กำลังโหลดข้อมูล...');
    try {
      const locationDesc = this.toLocationDesc(code);
      const locRes = await firstValueFrom(this.crudService.GetMasterWhLocation(locationDesc));
      const candidates = locRes?.data ?? [];
      //  locationDesc ฝั่ง WMS+ อาจค้นแบบ contains -> เลือกตัวที่ตรงเป๊ะก่อน ไม่งั้นใช้แถวแรก
      const location =
        candidates.find((l) => (l.location_desc ?? '').trim().toUpperCase() === locationDesc) ?? candidates[0];

      if (!location?.location_id) {
        this._isLocationScanned.set(false);
        this.showError('ไม่พบ Location', { message: `ไม่พบ Location "${code}" (${locationDesc}) ในระบบ` });
        return false;
      }

      const palletRes = await firstValueFrom(this.crudService.GetPalletByLocation(location.location_id, 'MWH'));

      this._locationData.set({
        locationDesc: location.location_desc || code,
        warehouse: location.wh_code || '-',
        zone: location.area_code || '-',
        floor: location.level_code || '-',
        area: location.location_code || '-',
        pallets: palletRes?.data ?? [],
      });
      this._isLocationScanned.set(true);
      return true;
    } catch (err) {
      this._isLocationScanned.set(false);
      this.showError('ไม่สามารถโหลดข้อมูล Location ได้', err);
      return false;
    } finally {
      this.loadingService.hide();
    }
  }

  private showError(title: string, err: any) {
    Swal.fire({
      icon: 'error',
      title,
      text: err?.error?.message ?? err?.message ?? 'กรุณาลองใหม่อีกครั้ง',
      confirmButtonColor: '#d32f2f',
    });
  }

  //  โหลด permission จาก session (เก็บไว้ตอน login ใน login.component.ts)
  private loadUserPermission(): Type.JwtPermission | null {
    try {
      const raw = sessionStorage.getItem('_USER_INFO');
      if (!raw) return null;
      const userInfo: Type.UserSessionInfo = JSON.parse(raw);
      return userInfo?.permission ?? null;
    } catch (err) {
      console.error('ไม่สามารถอ่านข้อมูล user permission จาก session ได้:', err);
      return null;
    }
  }

  private hasPermission(key: keyof Type.JwtPermission): boolean {
    return this.userPermission?.[key] === 'Y';
  }
}
