import { ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { CrudService } from '../../services/crud.service';
import { JobSpecialDetail } from './job-special-detail';

describe('JobSpecialDetail', () => {
  it('marks a changed lot as unsaved and includes it in the top save request', () => {
    const processUpdateSpecialJob = jasmine
      .createSpy()
      .and.returnValue(of({ status: 'success' }));
    const component = new JobSpecialDetail(
      {} as ActivatedRoute,
      { navigate: jasmine.createSpy() } as unknown as Router,
      { processUpdateSpecialJob } as unknown as CrudService,
      { detectChanges: jasmine.createSpy() } as unknown as ChangeDetectorRef,
    );
    const job = {
      id: 80,
      docNo: 'SPEC-80',
      no: '1',
      date: '01/12/2026',
      customer: 'Customer',
      seq: '3',
      palletSize: 'Pallet',
      arranged: true,
      wrapFilm: false,
      taped: false,
      saleDate: '01/12/2026',
      remark: 'Old remark',
      invoice: 'INV-OLD',
      orderedBy: '',
      prepStatus: '',
      incompleteDetail: '',
      tonPerCart: 1,
      cartQty: 1,
      pallets: [{ bags: [{ grade: '1126NK', lot: 'L0001', qty: 1000, bag: 40 }] }],
      dateObj: new Date(2026, 11, 1),
      saleDateObj: new Date(2026, 11, 1) as Date | null,
      statusName: 'SPC Approve',
      statusId: 1,
      isArrived: false,
      hasLocation: false,
      prepareZone: '',
      totalPallet: 1,
      completePallet: 0,
      completeBag: 0,
      createdAt: null,
      whLots: [],
      isArriving: false,
    };
    component._job = job as any;
    (component as any)._savedSnapshot = (component as any).snapshot();
    job.pallets[0].bags[0].lot = 'L0002';
    job.arranged = false;
    job.saleDate = '';
    job.saleDateObj = null;
    job.remark = '';
    job.invoice = '';

    expect(component.isDirty()).toBe(true);

    component.onSave();

    expect(processUpdateSpecialJob).toHaveBeenCalledWith(
      80,
      jasmine.objectContaining({
        pallets: [
          {
            bags: [
              {
                grade: '1126NK',
                lot: 'L0002',
                lots: [{ lot: 'L0002', qty: 1000 }],
                qty: 1000,
                bag: 40,
              },
            ],
          },
        ],
        arranged: false,
        saleDate: '',
        remark: '',
        invoice: '',
      }),
    );
  });
});
