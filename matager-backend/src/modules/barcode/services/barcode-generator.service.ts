import { BadRequestException, Injectable } from '@nestjs/common';
import * as bwipjs from 'bwip-js';
import { BarcodeFormat, QrErrorCorrectionLevel } from '../barcode.types';
import { validateBarcodeValue } from '../utils/barcode-validator.util';

const BWIP_BCID_MAP: Record<BarcodeFormat, string> = {
  EAN13: 'ean13',
  EAN8: 'ean8',
  UPCA: 'upca',
  UPCE: 'upce',
  CODE128: 'code128',
  CODE39: 'code39',
  ITF14: 'itf14',
  GS1_128: 'gs1-128',
  QR: 'qrcode',
};

export interface RenderBarcodeOptions {
  code: string;
  format: BarcodeFormat;
  scale?: number;
  height?: number;
  includeText?: boolean;
  ecLevel?: QrErrorCorrectionLevel;
  paddingWidth?: number;
  paddingHeight?: number;
}

@Injectable()
export class BarcodeGeneratorService {
  private buildOptions(opts: RenderBarcodeOptions): bwipjs.RenderOptions {
    const validation = validateBarcodeValue(opts.code, opts.format);
    if (!validation.valid) {
      throw new BadRequestException(validation.error || 'Invalid barcode value');
    }

    const bcid = BWIP_BCID_MAP[opts.format];
    const isQr = opts.format === 'QR';
    const base: bwipjs.RenderOptions = {
      bcid,
      text: validation.normalizedCode,
      scale: opts.scale ?? (isQr ? 4 : 3),
      includetext: isQr ? false : (opts.includeText ?? true),
      textxalign: 'center',
      paddingwidth: opts.paddingWidth ?? (isQr ? 2 : 4),
      paddingheight: opts.paddingHeight ?? (isQr ? 2 : 2),
      backgroundcolor: 'FFFFFF',
    };

    if (isQr) {
      (base as unknown as Record<string, unknown>).eclevel = opts.ecLevel ?? 'M';
    } else {
      base.height = opts.height ?? 14;
    }

    if (opts.format === 'GS1_128') {
      (base as unknown as Record<string, unknown>).parse = true;
    }

    return base;
  }

  async renderPng(opts: RenderBarcodeOptions): Promise<Buffer> {
    const bwipOpts = this.buildOptions(opts);
    try {
      return await bwipjs.toBuffer(bwipOpts);
    } catch (err) {
      throw new BadRequestException(
        `Failed to render ${opts.format} PNG: ${(err as Error).message}`,
      );
    }
  }

  renderSvg(opts: RenderBarcodeOptions): string {
    const bwipOpts = this.buildOptions(opts);
    try {
      return bwipjs.toSVG(bwipOpts);
    } catch (err) {
      throw new BadRequestException(
        `Failed to render ${opts.format} SVG: ${(err as Error).message}`,
      );
    }
  }
}
