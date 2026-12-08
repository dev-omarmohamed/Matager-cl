import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { StorageService } from './storage.service';

@ApiTags('Storage & CDN Uploads')
@ApiBearerAuth()
@Controller('uploads')
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload an image or PDF with MIME + magic-byte validation and CDN URL return' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 15 * 1024 * 1024, files: 1 },
    }),
  )
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File,
    @Query('storeId') storeId?: string,
    @Query('folder') folder?: string,
  ) {
    return this.storageService.handleUpload(user, file, { storeId, folder });
  }

  @Get(':fileId/signed-url')
  @ApiOperation({ summary: 'Generate a signed download URL for a stored file (ownership verified for private files)' })
  getSignedUrl(@CurrentUser() user: AuthenticatedUser, @Param('fileId') fileId: string) {
    return this.storageService.getSignedDownload(user, fileId);
  }

  @Delete(':fileId')
  @ApiOperation({ summary: 'Delete a stored file (ownership verified)' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param('fileId') fileId: string) {
    return this.storageService.removeFile(user, fileId);
  }
}
