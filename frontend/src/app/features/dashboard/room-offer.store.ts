import { Injectable, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, Observable, catchError, filter, map, of, switchMap, tap } from 'rxjs';
import {
  DeclineOfferRequest,
  RoomAllocationResponse,
  RoomAllocationService,
} from '../../core/services/room-allocation.service';
import { ErrorHandlingService } from '../../core/services/error-handling.service';
import { StudentService } from '../../core/services/student.service';
import { AcceptOfferDialogComponent } from './accept-offer-dialog/accept-offer-dialog.component';
import {
  DeclineOfferDialogComponent,
  DeclineOfferDialogData,
} from './decline-offer-dialog/decline-offer-dialog.component';

/**
 * The picker builds a Date at local midnight, and toISOString converts to UTC, so east of
 * Greenwich the backend received the previous day and rejected the student's own "today"
 * (GH-151). The backend field is a LocalDateTime, so it wants a wall-clock string with no
 * offset.
 *
 * <p>End of day rather than noon: the backend accepts (now - 1 hour) .. (now + 7 days), both
 * server-local. A noon stamp on today is rejected every afternoon once now - 1 hour passes
 * 12:00. 23:59 on the first selectable day is always after the lower bound, and 23:59 on the
 * last one is always before the upper bound.
 *
 * <p>Residual: the client compares its own wall clock against the server's. A server in a
 * different zone still has a late-evening edge, which only an integration test could settle.
 */
export function toLocalIsoDateTime(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T23:59:00`;
}

/**
 * The Room card's requests: the student's active allocation, and their answer to an offer with
 * the accept and decline dialogs. Provided by the dashboard; {@link processing} is true while an
 * answer is in flight.
 */
@Injectable()
export class RoomOfferStore {
  private readonly dialog = inject(MatDialog);
  private readonly studentService = inject(StudentService);
  private readonly roomAllocationService = inject(RoomAllocationService);
  private readonly errorService = inject(ErrorHandlingService);

  readonly processing = signal(false);

  /**
   * The student's active allocation, found through their profile for the student ID. Null when
   * they have none yet, which is an expected state. Errors only when the profile fails to load.
   */
  activeAllocation(): Observable<RoomAllocationResponse | null> {
    return this.studentService
      .getStudentProfile()
      .pipe(
        switchMap((student) =>
          this.roomAllocationService
            .getActiveAllocationByStudentId(student.id)
            .pipe(catchError(() => of(null)))
        )
      );
  }

  /**
   * Asks for the move-in date, then accepts the offer. Emits the updated allocation; emits
   * nothing when the dialog is closed or the request fails, which is reported here.
   */
  accept(allocation: RoomAllocationResponse): Observable<RoomAllocationResponse> {
    const dialogRef = this.dialog.open(AcceptOfferDialogComponent, {
      width: '400px',
      data: { allocation },
    });
    return dialogRef.afterClosed().pipe(
      filter((result): result is Date => !!result),
      tap(() => this.processing.set(true)),
      switchMap((date) =>
        this.roomAllocationService.acceptOffer(allocation.id, toLocalIsoDateTime(date)).pipe(
          catchError((err) => {
            console.error('Failed to accept offer', err);
            this.errorService.showErrorSnackbar(this.errorService.parseError(err));
            this.processing.set(false);
            return EMPTY;
          })
        )
      ),
      tap(() => this.processing.set(false))
    );
  }

  /**
   * Asks why, then declines the offer. Emits the updated allocation, or null when the backend
   * closed the application for reaching the maximum number of declines. Either way the
   * application has changed. Emits nothing when the dialog is closed or another error occurs.
   */
  decline(allocation: RoomAllocationResponse): Observable<RoomAllocationResponse | null> {
    // The backend sends the decline count on the allocation itself. It used to be derived from
    // the allocation search endpoint, which students may not call: the 403 aborted the flow and
    // the dialog never opened.
    const dialogData: DeclineOfferDialogData = {
      previousDeclineCount: allocation.previousDeclineCount ?? 0,
      roomNumber: allocation.roomNumber,
      buildingName: allocation.buildingName,
    };
    const dialogRef = this.dialog.open(DeclineOfferDialogComponent, {
      width: '500px',
      data: dialogData,
      disableClose: false,
    });
    return dialogRef.afterClosed().pipe(
      filter(
        (request: DeclineOfferRequest | undefined): request is DeclineOfferRequest => !!request
      ),
      tap(() => this.processing.set(true)),
      switchMap((request) =>
        this.roomAllocationService.declineOffer(allocation.id, request).pipe(
          map((updated): RoomAllocationResponse | null => updated),
          catchError((err) => this.declineFailed(err))
        )
      ),
      tap(() => this.processing.set(false))
    );
  }

  private declineFailed(err: { status?: number }): Observable<null> {
    console.error('Failed to decline offer', err);
    this.processing.set(false);
    // Handle max decline error (403)
    if (err.status === 403) {
      this.errorService.showErrorSnackbar(
        'Your application has been closed due to reaching the maximum number of declines.'
      );
      return of(null);
    }
    this.errorService.showErrorSnackbar(
      'Failed to decline offer. Please try again or contact support.'
    );
    return EMPTY;
  }
}
