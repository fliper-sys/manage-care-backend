
import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileInterceptor,
} from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { UploadService } from '../service/upload.service';

const ALLOWED_MIMES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
];

@Controller('upload')
@UseGuards(BusinessMembershipGuard)
export class UploadController {
  constructor(
    private readonly uploadService: UploadService,
  ) {}

  /**
   * POST /api/upload/:businessId
   * Upload a file.
   */
  @Post(':businessId')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 10 * 1024 * 1024,
      },
      fileFilter: (req, file, callback) => {
        if (!ALLOWED_MIMES.includes(file.mimetype)) {
          return callback(
            new BadRequestException(
              `File type ${file.mimetype} not allowed`,
            ),
            false,
          );
        }

        callback(null, true);
      },
    }),
  )
  async uploadFile(
    @Param('businessId') businessId: string,
    @UploadedFile() file: Express.Multer.File,
    @Query() query: any,
  ) {
    // Folder is sent as a multipart form field, not a query parameter.
    // See the note below for the correct implementation.
    return this.uploadService.uploadFile(
      businessId,
      file,
      query.folder,
    );
  }

  /**
   * GET /api/upload/:businessId/:filename
   * Get file metadata.
   */
  @Get(':businessId/:filename')
  async getFileMetadata(
    @Param('businessId') businessId: string,
    @Param('filename') filename: string,
  ) {
    return this.uploadService.getFileMetadata(
      businessId,
      filename,
    );
  }
}
