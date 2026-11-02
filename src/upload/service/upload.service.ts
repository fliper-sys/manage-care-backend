
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { extname } from 'path';
import { Client as MinioClient } from 'minio';
import {
  MINIO_CLIENT,
  MINIO_PUBLIC_CLIENT,
} from './upload.constants';

@Injectable()
export class UploadService {
  private readonly bucketName =
    process.env.MINIO_BUCKET || 'managecare-files';

  private readonly publicUrlBase =
    (process.env.PUBLIC_URL || '').replace(/\/+$/, '');

  private bucketReady?: Promise<void>;

  constructor(
    @Optional()
    @Inject(MINIO_CLIENT)
    private readonly minioClient?: MinioClient,

    @Optional()
    @Inject(MINIO_PUBLIC_CLIENT)
    private readonly minioPublicClient?: MinioClient,
  ) {}

  /**
   * Ensure the MinIO bucket exists.
   * Concurrent requests share the same initialization promise.
   */
  private async ensureBucket(): Promise<void> {
    if (!this.minioClient) return;

    if (!this.bucketReady) {
      this.bucketReady = (async () => {
        const exists = await this.minioClient!.bucketExists(
          this.bucketName,
        );

        if (!exists) {
          await this.minioClient!.makeBucket(this.bucketName);
          console.log('[MinIO] Created bucket', this.bucketName);
        }
      })().catch((error) => {
        this.bucketReady = undefined;
        throw error;
      });
    }

    await this.bucketReady;
  }

  /**
   * Generate a unique object key for the uploaded file.
   */
  private generateFilename(
    businessId: string,
    folder: string | undefined,
    originalName: string,
  ): string {
    const timestamp = Date.now();
    const extension = extname(originalName).replace(/^\./, '');

    // Prevent folder input from escaping the business directory.
    const safeFolder = (folder || 'uploads')
      .split('/')
      .filter((segment) =>
        segment &&
        segment !== '.' &&
        segment !== '..' &&
        /^[a-zA-Z0-9_-]+$/.test(segment),
      )
      .join('/');

    const targetFolder = safeFolder || 'uploads';
    const randomSuffix = randomBytes(4).toString('hex');

    return `${businessId}/${targetFolder}/${timestamp}-${randomSuffix}${extension ? `.${extension}` : ''}`;
  }

  async uploadFile(
    businessId: string,
    file: Express.Multer.File | undefined,
    folder?: string,
  ) {
    if (!file) {
      throw new BadRequestException({
        error: 'No file uploaded',
      });
    }

    const filename = this.generateFilename(
      businessId,
      folder,
      file.originalname,
    );

    if (this.minioClient) {
      await this.ensureBucket();

      await this.minioClient.putObject(
        this.bucketName,
        filename,
        file.buffer,
        file.size,
        {
          'Content-Type': file.mimetype,
        },
      );

      const url = this.publicUrlBase
        ? `${this.publicUrlBase}/api/public-files?bucket=${encodeURIComponent(this.bucketName)}&key=${encodeURIComponent(filename)}`
        : null;

      return {
        url,
        filename,
        originalName: file.originalname,
        size: file.size,
        mimetype: file.mimetype,
      };
    }

    // Fallback when MinIO is not configured.
    const base64 = file.buffer.toString('base64');
    const dataUrl = `data:${file.mimetype};base64,${base64}`;

    return {
      url: dataUrl,
      filename,
      originalName: file.originalname,
      size: file.size,
      mimetype: file.mimetype,
      note: 'Stored as base64. Configure MinIO for production file storage.',
    };
  }

  async getFileMetadata(
    businessId: string,
    filename: string,
  ) {
    if (!this.minioClient) {
      throw new ServiceUnavailableException({
        error: 'MinIO not configured',
      });
    }

    try {
      const stat = await this.minioClient.statObject(
        this.bucketName,
        `${businessId}/uploads/${filename}`,
      );

      return {
        filename,
        size: stat.size,
        mimetype:
          stat.metaData?.['content-type'] ??
          stat.metaData?.['Content-Type'],
        lastModified: stat.lastModified,
      };
    } catch (error: any) {
      if (
        error?.code === 'NotFound' ||
        error?.code === 'NoSuchKey'
      ) {
        throw new NotFoundException({
          error: 'File not found',
        });
      }

      throw error;
    }
  }
}
