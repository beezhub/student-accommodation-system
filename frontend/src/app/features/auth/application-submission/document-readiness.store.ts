import { Injectable, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { BuildingResponse } from '../../../core/services/building.service';
import { DocumentService } from '../../../core/services/document.service';
import { DocumentTypeService } from '../../../core/services/document-type.service';

export interface RequiredDocType {
  id: number;
  name: string;
}

/**
 * The document readiness checklist on step 4: the types the picked company requires and whether
 * the student has uploaded each one. Provided by the component, so each form has its own.
 */
@Injectable()
export class DocumentReadinessStore {
  private readonly documentService = inject(DocumentService);
  private readonly documentTypeService = inject(DocumentTypeService);

  readonly requiredTypes = signal<RequiredDocType[]>([]);
  /** Uploaded document type names (lowercase), used for name-based matching */
  readonly uploadedNames = signal<Set<string>>(new Set());
  readonly loading = signal(false);
  /** Derived from the first selected building, used to fetch tenant-specific required types */
  tenantId: number | null = null;

  readonly missing = computed(() => this.requiredTypes().filter((dt) => !this.isUploaded(dt.name)));

  get hasAll(): boolean {
    return this.missing().length === 0;
  }

  isUploaded(typeName: string): boolean {
    return this.uploadedNames().has(typeName.toLowerCase());
  }

  load(tenantId?: number): void {
    this.loading.set(true);
    forkJoin({
      requiredTypes: this.documentTypeService.getRequiredDocumentTypes(tenantId),
      uploadedDocs: this.documentService.getUploadedDocuments(),
    }).subscribe({
      next: ({ requiredTypes, uploadedDocs }) => {
        this.requiredTypes.set(requiredTypes.map((t) => ({ id: Number(t.id), name: t.name })));
        // Name-based matching: compare type names case-insensitively.
        // Student's uploaded docs reference platform type names; tenant shadows
        // may have different IDs but the same name, so ID-based matching would fail.
        // The two endpoints name the same field differently, so both spellings are read. Typed
        // rather than cast: the fallback chain is the uncertainty, not the whole object (GH-158).
        this.uploadedNames.set(
          new Set(
            uploadedDocs.map((d) => {
              const named = d as { typeName?: string; documentTypeName?: string; name?: string };
              return String(
                named.typeName ?? named.documentTypeName ?? named.name ?? ''
              ).toLowerCase();
            })
          )
        );
        this.loading.set(false);
      },
      // Non-blocking: if we can't load, show checklist as unchecked
      error: () => this.loading.set(false),
    });
  }

  /**
   * Derives the target tenant from the first picked building and reloads the checklist with that
   * tenant's effective required types. With nothing picked, it goes back to the default types.
   */
  followPicks(buildingIds: number[], buildings: BuildingResponse[]): void {
    if (buildingIds.length === 0) {
      this.tenantId = null;
      this.load();
      return;
    }
    const tenantId = buildings.find((b) => b.id === buildingIds[0])?.tenantId ?? null;
    if (tenantId !== this.tenantId) {
      this.tenantId = tenantId;
      this.load(tenantId ?? undefined);
    }
  }
}
