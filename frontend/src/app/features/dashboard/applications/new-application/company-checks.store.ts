import { Injectable, inject, signal } from '@angular/core';
import { ApplyOptionsService } from '../../../../core/services/apply-options.service';
import { BuildingResponse } from '../../../../core/services/building.service';
import { CompanyCheck, groupByCompany, intakeIdsOf, intakeToKeep, isReady } from './company-checks';

/**
 * Checks each company as its buildings are picked and keeps the intake chosen there (GH-495).
 * Shared by the two forms that submit an application, so both send an intake per company (#591).
 * Provided by the form's component: each form has its own picks.
 */
@Injectable()
export class CompanyChecksStore {
  private readonly applyOptions = inject(ApplyOptionsService);
  private readonly state = signal<CompanyCheck[]>([]);
  private institutionId: number | null = null;

  readonly checks = this.state.asReadonly();

  /** Every picked company checked, with nothing in the way and an intake chosen. */
  get allReady(): boolean {
    return this.checks().length > 0 && this.checks().every(isReady);
  }

  get intakeIds(): Record<number, number> {
    return intakeIdsOf(this.checks());
  }

  /** Groups the picked buildings by company and checks the companies not checked yet. */
  select(buildingIds: number[], buildings: BuildingResponse[], institutionId: number | null): void {
    this.institutionId = institutionId;
    this.state.set(groupByCompany(buildingIds, buildings, this.checks()));
    this.checks()
      .filter((c) => !c.options && !c.loading)
      .forEach((c) => this.load(c));
  }

  chooseIntake(companyId: number, intakeId: number): void {
    this.update(companyId, { chosenIntakeId: intakeId });
  }

  /** Checks every company again, for when the server refused what was submitted. */
  reload(): void {
    this.checks().forEach((c) => this.load(c));
  }

  private load({ companyId, companyName, buildingIds }: CompanyCheck): void {
    this.update(companyId, { loading: true, loadError: null });
    this.applyOptions.getOptions(buildingIds[0], this.institutionId).subscribe({
      next: (options) => {
        const current = this.checks().find((c) => c.companyId === companyId);
        this.update(companyId, {
          loading: false,
          options,
          companyName: options.companyName,
          chosenIntakeId: intakeToKeep(options, current?.chosenIntakeId ?? null),
        });
      },
      error: () =>
        this.update(companyId, {
          loading: false,
          loadError: `We could not check ${companyName}. Remove it or try again later.`,
        }),
    });
  }

  private update(companyId: number, changes: Partial<CompanyCheck>): void {
    this.state.update((checks) =>
      checks.map((c) => (c.companyId === companyId ? { ...c, ...changes } : c))
    );
  }
}
