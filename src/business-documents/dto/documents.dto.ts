import {
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateDocumentDto {
  /** Optional client-chosen id (Firestore-style .doc(id).set()). */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9_.:-]+$/)
  id?: string;

  @IsObject()
  data!: Record<string, unknown>;
}

export class DocumentDataDto {
  @IsObject()
  data!: Record<string, unknown>;
}
