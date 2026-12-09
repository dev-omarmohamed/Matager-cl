import { Module } from '@nestjs/common';
import { PosModule } from '../pos/pos.module';
import { BarcodeController } from './barcode.controller';
import { ScannerRemoteController } from './scanner-remote.controller';
import { BarcodeGeneratorService } from './services/barcode-generator.service';
import { BarcodeIdentifierService } from './services/barcode-identifier.service';
import { LabelTemplateService } from './services/label-template.service';
import { ScanProcessorService } from './services/scan-processor.service';
import { ScannerPairingService } from './services/scanner-pairing.service';

@Module({
  imports: [PosModule],
  controllers: [BarcodeController, ScannerRemoteController],
  providers: [
    BarcodeGeneratorService,
    BarcodeIdentifierService,
    ScanProcessorService,
    ScannerPairingService,
    LabelTemplateService,
  ],
  exports: [
    BarcodeGeneratorService,
    BarcodeIdentifierService,
    ScanProcessorService,
    ScannerPairingService,
    LabelTemplateService,
  ],
})
export class BarcodeModule {}
